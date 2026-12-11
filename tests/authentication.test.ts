import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import zapier from 'zapier-platform-core';
import App from '../src/index';
import { getConnectionLabel } from '../src/authentication';
import { APP_VERSION, BILLING_URL, KEYS_URL } from '../src/lib/client';
import { startMockApiServer, type MockApiServer } from './helpers/mock-server';

const appTester = zapier.createAppTester(App);
const TEST_API_KEY = 'ak_test_00000000000000000000000000';

describe('authentication & HTTP middleware', () => {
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

  it('injects Bearer auth, Accept, and User-Agent headers on GET /api/v1/account', async () => {
    server.enqueue({
      status: 200,
      body: {
        id: '11111111-2222-4333-8444-555555555555',
        currency: 'USD',
        availableMicros: 4_000_000,
        purchasedMicros: 0,
        reservedMicros: 0,
        estimates: { finds: 500, verifies: 2000 },
        rates: {
          findMicros: 8_000,
          verifyMicros: 2_000,
          findChargingEnabled: true,
        },
        scopes: ['find', 'verify'],
        autoTopUpEnabled: false,
        checkedAt: '2026-12-11T12:00:00.000Z',
      },
    });

    const result = await appTester(App.authentication!.test as never, {
      authData: { apiKey: `  ${TEST_API_KEY}  ` },
    });

    expect(server.requests).toHaveLength(1);
    const req = server.requests[0]!;
    expect(req.method).toBe('GET');
    expect(req.pathname).toBe('/api/v1/account');
    expect(req.headers.authorization).toBe(`Bearer ${TEST_API_KEY}`);
    expect(req.headers.accept).toBe('application/json');
    expect(req.headers['user-agent']).toBe(`zapier-inboxfound/${APP_VERSION}`);

    expect(result).toMatchObject({
      id: '11111111-2222-4333-8444-555555555555',
      available_usd: 4,
      estimated_finds: 500,
      estimated_verifies: 2000,
      find_rate_usd: 0.008,
      verify_rate_usd: 0.002,
    });
  });

  it('formats connectionLabel cleanly with USD balance and short account ID', async () => {
    const label = await getConnectionLabel({} as never, {
      authData: { apiKey: TEST_API_KEY },
      inputData: {
        account_id: '8f3a1c2d-9999-4000-8000-000000000000',
        available_usd: 12.5,
      },
    } as never);
    expect(label).toBe('InboxFound ($12.50 · acct 8f3a1c2d)');

    const fromMicros = await getConnectionLabel({} as never, {
      authData: { apiKey: TEST_API_KEY },
      inputData: {
        id: 'abcd1234-9999-4000-8000-000000000000',
        availableMicros: 4_000_000,
      },
    } as never);
    expect(fromMicros).toBe('InboxFound ($4.00 · acct abcd1234)');

    const fallback = await getConnectionLabel({} as never, {
      authData: { apiKey: TEST_API_KEY },
      inputData: {},
    } as never);
    expect(fallback).toBe('InboxFound');
  });

  it('rejects empty API key before calling network with RefreshAuthError', async () => {
    await expect(
      appTester(App.authentication!.test as never, {
        authData: { apiKey: '   ' },
      }),
    ).rejects.toThrow(KEYS_URL);
    expect(server.requests).toHaveLength(0);
  });

  it('maps HTTP 401 to RefreshAuthError with clear invalid-key guidance', async () => {
    server.enqueue({
      status: 401,
      body: {
        error: 'invalid_or_revoked_key',
        requestId: 'req-401-test',
      },
    });

    let caught: Error | undefined;
    try {
      await appTester(App.authentication!.test as never, {
        authData: { apiKey: TEST_API_KEY },
      });
    } catch (err) {
      caught = err as Error;
    }

    expect(caught).toBeDefined();
    expect(caught!.name).toBe('RefreshAuthError');
    expect(caught!.message).toContain('invalid or has been revoked');
    expect(caught!.message).toContain(KEYS_URL);
    expect(caught!.message).toContain('req-401-test');
  });

  it('maps HTTP 402 insufficient_funds to clear InsufficientCreditsError with billing link', async () => {
    server.enqueue({
      status: 402,
      body: {
        error: 'insufficient_funds',
        requestId: 'req-402-test',
      },
    });

    let caught: Error | undefined;
    try {
      await appTester(App.creates.verify_email.operation.perform as never, {
        authData: { apiKey: TEST_API_KEY },
        inputData: { email: 'alex@example.com' },
      });
    } catch (err) {
      caught = err as Error;
    }

    expect(caught).toBeDefined();
    expect(caught!.name).toBe('AppError');
    expect(caught!.message).toContain('Insufficient InboxFound credits');
    expect(caught!.message).toContain(BILLING_URL);
    expect(caught!.message).toContain('"status":402');
    expect(caught!.message).toContain('InsufficientCreditsError');
  });

  it('maps HTTP 429 rate_limit_exceeded with Retry-After to ThrottledError', async () => {
    server.enqueue({
      status: 429,
      headers: { 'Retry-After': '42' },
      body: {
        error: 'rate_limit_exceeded',
        requestId: 'req-429-rate',
      },
    });

    let caught: Error | undefined;
    try {
      await appTester(App.creates.verify_email.operation.perform as never, {
        authData: { apiKey: TEST_API_KEY },
        inputData: { email: 'alex@example.com' },
      });
    } catch (err) {
      caught = err as Error;
    }

    expect(caught).toBeDefined();
    expect(caught!.name).toBe('ThrottledError');
    expect(caught!.message).toContain('rate limit exceeded');
    expect(caught!.message).toContain('42 seconds');
    const parsed = JSON.parse(caught!.message) as { delay?: number };
    expect(parsed.delay).toBe(42);
  });

  it('maps HTTP 429 job_capacity_limit with Retry-After to ThrottledError', async () => {
    server.enqueue({
      status: 429,
      headers: { 'Retry-After': '60' },
      body: {
        error: 'job_capacity_limit',
        requestId: 'req-429-cap',
      },
    });

    let caught: Error | undefined;
    try {
      await appTester(App.searches.find_email.operation.perform as never, {
        authData: { apiKey: TEST_API_KEY },
        inputData: { full_name: 'Ada Lovelace', domain: 'example.com' },
      });
    } catch (err) {
      caught = err as Error;
    }

    expect(caught).toBeDefined();
    expect(caught!.name).toBe('ThrottledError');
    expect(caught!.message).toContain('concurrent job capacity limit');
    const parsed = JSON.parse(caught!.message) as { delay?: number };
    expect(parsed.delay).toBe(60);
  });

  it('maps HTTP 403 key_scope_denied to clear scope error', async () => {
    server.enqueue({
      status: 403,
      body: {
        error: 'key_scope_denied',
        requestId: 'req-403-scope',
      },
    });

    let caught: Error | undefined;
    try {
      await appTester(App.searches.find_email.operation.perform as never, {
        authData: { apiKey: TEST_API_KEY },
        inputData: { full_name: 'Ada Lovelace', domain: 'example.com' },
      });
    } catch (err) {
      caught = err as Error;
    }

    expect(caught).toBeDefined();
    expect(caught!.name).toBe('AppError');
    expect(caught!.message).toContain('KeyScopeDeniedError');
    expect(caught!.message).toContain(KEYS_URL);
  });

  it('maps HTTP 400 personal_provider_find_not_supported and HTTP 409 idempotency_conflict clearly', async () => {
    server.enqueue(
      {
        status: 400,
        body: {
          error: 'personal_provider_find_not_supported',
          requestId: 'req-400-personal',
        },
      },
      {
        status: 409,
        body: {
          error: 'idempotency_conflict',
          requestId: 'req-409-conflict',
        },
      },
    );

    await expect(
      appTester(App.searches.find_email.operation.perform as never, {
        authData: { apiKey: TEST_API_KEY },
        inputData: { full_name: 'Ada Lovelace', domain: 'gmail.com' },
      }),
    ).rejects.toThrow('B2B company domains');

    await expect(
      appTester(App.searches.find_email.operation.perform as never, {
        authData: { apiKey: TEST_API_KEY },
        inputData: {
          full_name: 'Ada Lovelace',
          domain: 'example.com',
          idempotency_key: 'zap_dup_key_00000001',
        },
      }),
    ).rejects.toThrow('IdempotencyConflictError');
  });
});
