import { createHash } from 'node:crypto';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { ServiceError } from './errors.js';
import { getFirebaseAdminApp } from './firebase-admin.js';

export type QuotaPolicy = {
  requestsPerMinute: number;
  analysesPerUserPerDay: number;
  analysesGlobalPerDay: number;
  maxConcurrentAnalyses: number;
};

export interface DailyQuotaStore {
  consume(userId: string, utcDay: string, policy: QuotaPolicy): Promise<void>;
}

type CountRecord = { count: number };

export class InMemoryDailyQuotaStore implements DailyQuotaStore {
  readonly #global = new Map<string, number>();
  readonly #users = new Map<string, number>();

  async consume(userId: string, utcDay: string, policy: QuotaPolicy): Promise<void> {
    const userKey = `${utcDay}:${userId}`;
    const globalCount = this.#global.get(utcDay) ?? 0;
    const userCount = this.#users.get(userKey) ?? 0;
    assertDailyCapacity(userCount, globalCount, policy);
    this.#global.set(utcDay, globalCount + 1);
    this.#users.set(userKey, userCount + 1);
  }
}

export class FirestoreDailyQuotaStore implements DailyQuotaStore {
  readonly #database: Firestore;
  readonly #collection: string;

  constructor(options?: { database?: Firestore; collection?: string }) {
    this.#database = options?.database ?? getFirestore(getFirebaseAdminApp());
    this.#collection =
      options?.collection ?? process.env.FIRESTORE_QUOTA_COLLECTION ?? 'quotaUsage';
  }

  async consume(userId: string, utcDay: string, policy: QuotaPolicy): Promise<void> {
    const userHash = createHash('sha256').update(userId).digest('hex');
    const collection = this.#database.collection(this.#collection);
    const globalRef = collection.doc(`global_${utcDay}`);
    const userRef = collection.doc(`user_${utcDay}_${userHash}`);

    await this.#database.runTransaction(async (transaction) => {
      const [globalSnapshot, userSnapshot] = await Promise.all([
        transaction.get(globalRef),
        transaction.get(userRef),
      ]);
      const globalCount = (globalSnapshot.data() as CountRecord | undefined)?.count ?? 0;
      const userCount = (userSnapshot.data() as CountRecord | undefined)?.count ?? 0;
      assertDailyCapacity(userCount, globalCount, policy);
      transaction.set(globalRef, { count: globalCount + 1, utcDay }, { merge: true });
      transaction.set(userRef, { count: userCount + 1, utcDay }, { merge: true });
    });
  }
}

function assertDailyCapacity(userCount: number, globalCount: number, policy: QuotaPolicy): void {
  if (userCount >= policy.analysesPerUserPerDay) {
    throw new ServiceError({
      message: 'Your free analysis allowance is used for today. It resets at 00:00 UTC.',
      statusCode: 429,
      code: 'DAILY_LIMIT_REACHED',
    });
  }
  if (globalCount >= policy.analysesGlobalPerDay) {
    throw new ServiceError({
      message: "Today's free analysis capacity has been used. Please try again after 00:00 UTC.",
      statusCode: 503,
      code: 'PROVIDER_CAPACITY',
    });
  }
}

export type QuotaLease = { release(): void };

export class QuotaManager {
  readonly #store: DailyQuotaStore;
  readonly #policy: QuotaPolicy;
  readonly #recentRequests = new Map<string, number[]>();
  #activeAnalyses = 0;
  #nextRequestCleanupAt = 0;

  constructor(store: DailyQuotaStore, policy: QuotaPolicy) {
    this.#store = store;
    this.#policy = policy;
  }

  async begin(userId: string, ip: string, now = new Date()): Promise<QuotaLease> {
    const minuteKey = `${userId}:${ip}`;
    const nowMs = now.getTime();
    if (nowMs >= this.#nextRequestCleanupAt) {
      for (const [key, requestTimes] of this.#recentRequests) {
        const retained = requestTimes.filter((requestTime) => nowMs - requestTime < 60_000);
        if (retained.length > 0) this.#recentRequests.set(key, retained);
        else this.#recentRequests.delete(key);
      }
      this.#nextRequestCleanupAt = nowMs + 60_000;
    }
    const recent = (this.#recentRequests.get(minuteKey) ?? []).filter(
      (requestTime) => nowMs - requestTime < 60_000,
    );
    if (recent.length >= this.#policy.requestsPerMinute) {
      throw new ServiceError({
        message: 'Analysis rate limit reached. Try again in a minute.',
        statusCode: 429,
        code: 'RATE_LIMITED',
        retryAfterSeconds: 60,
      });
    }
    if (this.#activeAnalyses >= this.#policy.maxConcurrentAnalyses) {
      throw new ServiceError({
        message: 'The analysis service is busy. Try again shortly.',
        statusCode: 429,
        code: 'SERVICE_BUSY',
        retryAfterSeconds: 15,
      });
    }

    this.#activeAnalyses += 1;
    try {
      const utcDay = now.toISOString().slice(0, 10);
      await this.#store.consume(userId, utcDay, this.#policy);
      this.#recentRequests.set(minuteKey, [...recent, nowMs]);
    } catch (error) {
      this.#activeAnalyses -= 1;
      throw error;
    }

    let released = false;
    return {
      release: () => {
        if (released) return;
        released = true;
        this.#activeAnalyses -= 1;
      },
    };
  }
}

function positiveInteger(name: string, fallback: number): number {
  const value = process.env[name];
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return parsed;
}

export function quotaPolicyFromEnvironment(): QuotaPolicy {
  return {
    requestsPerMinute: positiveInteger('QUOTA_REQUESTS_PER_MINUTE', 3),
    analysesPerUserPerDay: positiveInteger('QUOTA_ANALYSES_PER_USER_PER_DAY', 5),
    analysesGlobalPerDay: positiveInteger('QUOTA_ANALYSES_GLOBAL_PER_DAY', 100),
    maxConcurrentAnalyses: positiveInteger('QUOTA_MAX_CONCURRENT_ANALYSES', 1),
  };
}

export function createQuotaManager(): QuotaManager {
  const storeName = (process.env.QUOTA_STORE ?? 'memory').toLowerCase();
  const store =
    storeName === 'firestore'
      ? new FirestoreDailyQuotaStore()
      : storeName === 'memory'
        ? new InMemoryDailyQuotaStore()
        : undefined;
  if (!store) throw new Error(`Unknown QUOTA_STORE: ${storeName}`);
  return new QuotaManager(store, quotaPolicyFromEnvironment());
}
