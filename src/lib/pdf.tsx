import QRCode from "qrcode";
import { Document, Font, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import * as React from "react";

/**
 * Certificate PDF rendering (P4-04) with @react-pdf/renderer.
 *
 * Fonts: the built-in Helvetica covers Latin text. When the certificate
 * carries Arabic characters (student/course/instructor names), the Noto
 * Naskh Arabic face is registered from a public CDN and used instead —
 * Naskh also includes the basic Latin glyphs. Registration failures fall
 * back to Helvetica so PDF generation never hard-fails offline.
 */

const ARABIC_FONT_FAMILY = "NotoNaskhArabic";
const ARABIC_FONT_URL =
  "https://cdn.jsdelivr.net/gh/notofonts/notofonts.github.io/fonts/NotoNaskhArabic/hinted/ttf/NotoNaskhArabic-Regular.ttf";

let arabicFontRegistered: Promise<boolean> | null = null;

function containsArabic(...values: string[]): boolean {
  return values.some((value) => /[\u0600-\u06FF]/.test(value));
}

async function ensureArabicFont(): Promise<boolean> {
  if (!arabicFontRegistered) {
    arabicFontRegistered = (async () => {
      try {
        Font.register({ family: ARABIC_FONT_FAMILY, src: ARABIC_FONT_URL });
        await Font.load({ fontFamily: ARABIC_FONT_FAMILY });
        return true;
      } catch {
        return false;
      }
    })();
  }
  return arabicFontRegistered;
}

export interface CertificatePdfData {
  studentName: string;
  courseTitle: string;
  instructorName: string;
  issuedAt: Date;
  verificationId: string;
  verificationUrl: string;
}

function buildStyles(useArabicFont: boolean) {
  const body = useArabicFont ? { fontFamily: ARABIC_FONT_FAMILY } : { fontFamily: "Helvetica" };
  const bold = useArabicFont
    ? { fontFamily: ARABIC_FONT_FAMILY }
    : { fontFamily: "Helvetica-Bold" };
  return StyleSheet.create({
    page: {
      backgroundColor: "#ffffff",
      padding: 48,
      ...body,
      fontSize: 11,
      color: "#1f2937",
    },
    frame: {
      borderWidth: 3,
      borderColor: "#0e7490",
      borderRadius: 8,
      padding: 40,
      height: "100%",
      alignItems: "center",
    },
    platform: { ...body, fontSize: 16, letterSpacing: 2, color: "#0e7490" },
    title: { ...bold, fontSize: 34, marginTop: 24, color: "#111827" },
    subtitle: { fontSize: 13, marginTop: 18, color: "#4b5563" },
    name: { ...bold, fontSize: 24, marginTop: 10, color: "#111827" },
    completedText: { fontSize: 13, marginTop: 18, color: "#4b5563" },
    course: { ...bold, fontSize: 20, marginTop: 10, color: "#0e7490" },
    metaRow: { flexDirection: "row", marginTop: 40, gap: 36 },
    metaColumn: { alignItems: "center" },
    metaLabel: { fontSize: 9, color: "#6b7280", letterSpacing: 1 },
    metaValue: { ...bold, fontSize: 12, marginTop: 4, color: "#111827" },
    footer: {
      position: "absolute",
      bottom: 56,
      left: 88,
      right: 88,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-end",
    },
    footerColumn: { maxWidth: 320 },
    footerLabel: { fontSize: 8, color: "#6b7280", letterSpacing: 1 },
    footerValue: { fontSize: 10, marginTop: 2, color: "#111827" },
    qr: { width: 84, height: 84 },
  });
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Renders the certificate as an A4-landscape PDF buffer. The QR code encodes
 * the public verification URL; the verification id is printed for offline
 * checking.
 */
export async function buildCertificatePdf(data: CertificatePdfData): Promise<Uint8Array> {
  const useArabicFont =
    containsArabic(data.studentName, data.courseTitle, data.instructorName) &&
    (await ensureArabicFont());

  const styles = buildStyles(useArabicFont);
  const bold = useArabicFont ? { fontFamily: ARABIC_FONT_FAMILY } : { fontFamily: "Helvetica-Bold" };

  const qrDataUrl = await QRCode.toDataURL(data.verificationUrl, { margin: 1, width: 240 });

  const doc = (
    <Document title={`CodeLap Certificate ${data.verificationId}`} author="CodeLap">
      <Page size="A4" orientation="landscape" style={styles.page}>
        <View style={styles.frame}>
          <Text style={styles.platform}>CODELAP</Text>
          <Text style={[styles.title, bold]}>Certificate of Completion</Text>

          <Text style={styles.subtitle}>This certifies that</Text>
          <Text style={[styles.name, bold]}>{data.studentName}</Text>
          <Text style={styles.completedText}>has successfully completed the course</Text>
          <Text style={[styles.course, bold]}>{data.courseTitle}</Text>

          <View style={styles.metaRow}>
            <View style={styles.metaColumn}>
              <Text style={styles.metaLabel}>INSTRUCTOR</Text>
              <Text style={[styles.metaValue, bold]}>{data.instructorName}</Text>
            </View>
            <View style={styles.metaColumn}>
              <Text style={styles.metaLabel}>COMPLETED ON</Text>
              <Text style={[styles.metaValue, bold]}>{formatDate(data.issuedAt)}</Text>
            </View>
            <View style={styles.metaColumn}>
              <Text style={styles.metaLabel}>CERTIFICATE ID</Text>
              <Text style={[styles.metaValue, bold]}>{data.verificationId}</Text>
            </View>
          </View>
        </View>

        <View style={styles.footer} fixed>
          <View style={styles.footerColumn}>
            <Text style={styles.footerLabel}>VERIFY THIS CERTIFICATE</Text>
            <Text style={styles.footerValue}>{data.verificationUrl}</Text>
          </View>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt prop; the QR encodes the verification URL printed beside it */}
          <Image style={styles.qr} src={qrDataUrl} />
        </View>
      </Page>
    </Document>
  );

  const buffer = await renderToBuffer(doc);
  return new Uint8Array(buffer);
}
