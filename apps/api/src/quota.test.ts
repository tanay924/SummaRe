import { describe, expect, it } from 'vitest';
import { InMemoryDailyQuotaStore, QuotaManager, type QuotaPolicy } from './quota.js';

const policy: QuotaPolicy = {
  requestsPerMinute: 2,
  analysesPerUserPerDay: 2,
  analysesGlobalPerDay: 3,
  maxConcurrentAnalyses: 1,
};

describe('quota manager', () => {
  it('enforces concurrency without consuming another daily analysis', async () => {
    const manager = new QuotaManager(new InMemoryDailyQuotaStore(), policy);
    const first = await manager.begin('one', '127.0.0.1', new Date('2026-08-08T10:00:00Z'));
    await expect(
      manager.begin('two', '127.0.0.2', new Date('2026-08-08T10:00:01Z')),
    ).rejects.toMatchObject({ code: 'SERVICE_BUSY' });
    first.release();
    const second = await manager.begin('two', '127.0.0.2', new Date('2026-08-08T10:00:02Z'));
    second.release();
  });

  it('enforces per-user and global daily limits', async () => {
    const manager = new QuotaManager(new InMemoryDailyQuotaStore(), policy);
    for (const minute of [0, 1]) {
      const lease = await manager.begin(
        'one',
        '127.0.0.1',
        new Date(`2026-08-08T10:0${minute}:00Z`),
      );
      lease.release();
    }
    await expect(
      manager.begin('one', '127.0.0.1', new Date('2026-08-08T10:02:00Z')),
    ).rejects.toMatchObject({ code: 'DAILY_LIMIT_REACHED' });

    const third = await manager.begin('two', '127.0.0.2', new Date('2026-08-08T10:03:00Z'));
    third.release();
    await expect(
      manager.begin('three', '127.0.0.3', new Date('2026-08-08T10:04:00Z')),
    ).rejects.toMatchObject({ code: 'PROVIDER_CAPACITY' });
  });

  it('releases a lease only once', async () => {
    const manager = new QuotaManager(new InMemoryDailyQuotaStore(), policy);
    const lease = await manager.begin('one', '127.0.0.1');
    lease.release();
    lease.release();
    const next = await manager.begin('two', '127.0.0.2');
    next.release();
  });
});
