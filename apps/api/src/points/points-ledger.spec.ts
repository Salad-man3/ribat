import { idempotencyUuid } from './points-ledger.service';

describe('idempotencyUuid', () => {
  it('is stable and uuid-shaped', () => {
    const a = idempotencyUuid('attendance:abc');
    const b = idempotencyUuid('attendance:abc');
    expect(a).toBe(b);
    expect(a).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});
