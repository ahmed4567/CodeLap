import "server-only";

import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { generateVerificationId } from "@/lib/verification-codes";

/**
 * Certificate data layer (Phase 4 — P4-04). Certificates are issued only
 * after the completion rules pass, carry a globally unique public
 * verification id, and are immutable apart from revocation.
 */

export interface CertificateView {
  id: string;
  verificationId: string;
  studentName: string;
  courseTitle: string;
  instructorName: string;
  issuedAt: Date;
  revokedAt: Date | null;
}

export interface CertificateListRow {
  id: string;
  verificationId: string;
  courseTitle: string;
  issuedAt: Date;
  revokedAt: Date | null;
}

/** The student's certificates with the course titles (dashboard list). */
export async function listUserCertificates(userId: string): Promise<CertificateListRow[]> {
  const rows = await db.certificate.findMany({
    where: { userId },
    orderBy: { issuedAt: "desc" },
    select: {
      id: true,
      verificationId: true,
      issuedAt: true,
      revokedAt: true,
      course: { select: { title: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    verificationId: row.verificationId,
    courseTitle: row.course.title,
    issuedAt: row.issuedAt,
    revokedAt: row.revokedAt,
  }));
}

/** How many certificates the student has earned (dashboard stat). */
export async function countUserCertificates(userId: string): Promise<number> {
  return db.certificate.count({ where: { userId } });
}

/**
 * Public certificate lookup by verification code (verification page + PDF).
 * Returns null for unknown codes; revoked certificates keep their row and
 * are flagged through `revokedAt`.
 */
export async function getCertificateByVerificationId(
  verificationId: string,
): Promise<CertificateView | null> {
  const row = await db.certificate.findUnique({
    where: { verificationId },
    select: {
      id: true,
      verificationId: true,
      issuedAt: true,
      revokedAt: true,
      user: { select: { name: true } },
      course: { select: { title: true, instructorName: true } },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    verificationId: row.verificationId,
    studentName: row.user.name,
    courseTitle: row.course.title,
    instructorName: row.course.instructorName,
    issuedAt: row.issuedAt,
    revokedAt: row.revokedAt,
  };
}

/**
 * Issues the certificate for a completed enrollment — idempotent: if one
 * already exists it is returned unchanged. The unique (userId, courseId)
 * index plus a retry loop keep concurrent issuers from producing duplicates.
 */
export async function issueCertificateForEnrollment(
  userId: string,
  courseId: string,
): Promise<{ issued: boolean; verificationId: string } | null> {
  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { status: true },
  });
  if (!enrollment || enrollment.status !== "COMPLETED") return null;

  const existing = await db.certificate.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { verificationId: true },
  });
  if (existing) return { issued: false, verificationId: existing.verificationId };

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const created = await db.certificate.create({
        data: { userId, courseId, verificationId: generateVerificationId() },
        select: { verificationId: true },
      });
      logger.info("Certificate issued", {
        userId,
        courseId,
        verificationId: created.verificationId,
      });
      return { issued: true, verificationId: created.verificationId };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("certificates_verificationId_key")) {
        // Verification-code collision: regenerate and retry.
        continue;
      }
      if (message.includes("certificates_userId_courseId_key")) {
        // Lost a race with a concurrent issuer: return theirs.
        const raced = await db.certificate.findUnique({
          where: { userId_courseId: { userId, courseId } },
          select: { verificationId: true },
        });
        return raced ? { issued: false, verificationId: raced.verificationId } : null;
      }
      throw error;
    }
  }
  return null;
}
