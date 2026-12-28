import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

import { logger } from "@/lib/logger";

type LimitName =
  | "login"
  | "register"
  | "passwordReset"
  | "enroll"
  | "progress"
  | "quiz"
  | "reviewWrite"
  | "reviewVote"
  | "notificationPrefs"
  | "adminUsers"
  | "adminEnrollments"
  | "adminCatalog"
  | "adminReviews"
  | "adminAnnouncements";

interface LimitConfig {
  /** Max requests per window. */
  max: number;
  /** Sliding window in seconds. */
  windowSeconds: number;
}

const LIMITS: Record<LimitName, LimitConfig> = {
  login: { max: 10, windowSeconds: 5 * 60 },
  register: { max: 5, windowSeconds: 60 * 60 },
  passwordReset: { max: 5, windowSeconds: 60 * 60 },
  enroll: { max: 20, windowSeconds: 5 * 60 },
  progress: { max: 120, windowSeconds: 60 },
  quiz: { max: 30, windowSeconds: 5 * 60 },
  reviewWrite: { max: 20, windowSeconds: 5 * 60 },
  reviewVote: { max: 60, windowSeconds: 5 * 60 },
  notificationPrefs: { max: 20, windowSeconds: 5 * 60 },
  adminUsers: { max: 30, windowSeconds: 5 * 60 },
  adminEnrollments: { max: 30, windowSeconds: 5 * 60 },
  adminCatalog: { max: 30, windowSeconds: 5 * 60 },
  adminReviews: { max: 60, windowSeconds: 5 * 60 },
  adminAnnouncements: { max: 10, windowSeconds: 5 * 60 },
};

const redis =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
      })
    : null;
