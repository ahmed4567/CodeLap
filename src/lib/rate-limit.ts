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

const limiters = new Map<LimitName, Ratelimit>();

function getLimiter(name: LimitName): Ratelimit | null {
  if (!redis) {
    return null;
  }

  const existing = limiters.get(name);
  if (existing) return existing;

  const { max, windowSeconds } = LIMITS[name];
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(max, `${windowSeconds} s`),
    prefix: `codelap:ratelimit:${name}`,
  });
  limiters.set(name, limiter);
  return limiter;
}

let warnedNoRedis = false;

export interface RateLimitResult {
  success: boolean;
  remaining: number;
}

/**
 * Rate-limit a sensitive action. When Upstash is not configured the call is
 * allowed through (development mode); production must configure Redis.
 */
export async function checkRateLimit(
  name: LimitName,
  identifier: string,
): Promise<RateLimitResult> {
  const limiter = getLimiter(name);

  if (!limiter) {
    if (!warnedNoRedis) {
      warnedNoRedis = true;
      logger.warn("Rate limiting is disabled: UPSTASH_REDIS_REST_URL/TOKEN not configured");
    }
    return { success: true, remaining: Number.POSITIVE_INFINITY };
  }

  const result = await limiter.limit(identifier);
  return { success: result.success, remaining: result.remaining };
}
