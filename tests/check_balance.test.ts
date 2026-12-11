import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import zapier from 'zapier-platform-core';
import App from '../src/index';
import type { AccountBalanceOutput } from '../src/lib/client';
import { startMockApiServer, type MockApiServer } from './helpers/mock-server';

const appTester = zapier.createAppTester(App);
const TEST_API_KEY = 'ak_test_00000000000000000000000000';

describe('check_balance create action', () => {
  let server: MockApiServer;
  const originalBaseUrl = process.env.INBOXFOUND_BASE_URL;

  beforeEach(async () => {
    server = await startMockApiServer();
    process.env.INBOXFOUND_BASE_URL = server.baseUrl;
  });

  afterEach(async () => {
    await server.close();
    if (originalBaseUrl === undefined) {
      delete process.env.INBOXFOUND_BASE_URL;
    } else {
      process.env.INBOXFOUND_BASE_URL = originalBaseUrl;
    }
  });

  it('returns live USD balance, lookup estimates, and rates from GET /api/v1/account', async () => {
    server.enqueue({
      status: 200,
      body: {
        id: '00000000-0000-4000-8000-000000000099',
        currency: 'USD',
        availableMicros: 24_000_000,
        purchasedMicros: 20_000_000,
        reservedMicros: 16_000,
        estimates: { finds: 3000, verifies: 12000 },
        rates: {
          findMicros: 8_000,
          verifyMicros: 2_000,
          findChargingEnabled: true,
        },
        scopes: ['find', 'verify'],
        autoTopUpEnabled: true,
        checkedAt: '2026-12-11T12:00:00.000Z',
      },
    });

    const output = (await appTester(
      App.creates.check_balance.operation.perform as never,
      {
        authData: { apiKey: TEST_API_KEY },
        inputData: {},
      },
    )) as AccountBalanceOutput;

    expect(server.requests).toHaveLength(1);
    expect(server.requests[0]!.method).toBe('GET');
    expect(server.requests[0]!.pathname).toBe('/api/v1/account');

    expect(output).toEqual({
      id: '00000000-0000-4000-8000-000000000099',
      account_id: '00000000-0000-4000-8000-000000000099',
      currency: 'USD',
      available_usd: 24,
      purchased_usd: 20,
      reserved_usd: 0.016,
      available_micros: 24_000_000,
      purchased_micros: 20_000_000,
      reserved_micros: 16_000,
      estimated_finds: 3000,
      estimated_verifies: 12000,
      find_rate_usd: 0.008,
      verify_rate_usd: 0.002,
      find_rate_micros: 8_000,
      verify_rate_micros: 2_000,
      find_charging_enabled: true,
      scopes: ['find', 'verify'],
      auto_top_up_enabled: true,
      checked_at: '2026-12-11T12:00:00.000Z',
    });
  });

  it('computes estimated finds and verifies cleanly when estimates field is omitted', async () => {
    server.enqueue({
      status: 200,
      body: {
        id: '00000000-0000-4000-8000-000000000100',
        currency: 'USD',
        availableMicros: 10_000_000,
        purchasedMicros: 10_000_000,
        reservedMicros: 0,
        rates: {
          findMicros: 8_000,
          verifyMicros: 2_000,
          findChargingEnabled: true,
        },
        scopes: ['verify'],
        autoTopUpEnabled: false,
        checkedAt: '2026-12-11T12:05:00.000Z',
      },
    });

    const output = (await appTester(
      App.creates.check_balance.operation.perform as never,
      {
        authData: { apiKey: TEST_API_KEY },
        inputData: {},
      },
    )) as AccountBalanceOutput;

    expect(output.available_usd).toBe(10);
    expect(output.estimated_finds).toBe(1250);
    expect(output.estimated_verifies).toBe(5000);
    expect(output.find_rate_usd).toBe(0.008);
    expect(output.verify_rate_usd).toBe(0.002);
    expect(output.scopes).toEqual(['verify']);
  });
});
