import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import zapier from 'zapier-platform-core';
import App from '../src/index';
import type { VerifyActionOutput } from '../src/lib/client';
import { startMockApiServer, type MockApiServer } from './helpers/mock-server';

const appTester = zapier.createAppTester(App);
const TEST_API_KEY = 'ak_test_00000000000000000000000000';

describe('verify_email create action', () => {
  let server: MockApiServer;
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(async () => {
    savedEnv.INBOXFOUND_BASE_URL = process.env.INBOXFOUND_BASE_URL;
    savedEnv.INBOXFOUND_ZAPIER_POLL_INTERVAL_MS =
      process.env.INBOXFOUND_ZAPIER_POLL_INTERVAL_MS;
    savedEnv.INBOXFOUND_ZAPIER_MAX_WAIT_MS =
      process.env.INBOXFOUND_ZAPIER_MAX_WAIT_MS;

    server = await startMockApiServer();
    process.env.INBOXFOUND_BASE_URL = server.baseUrl;
    process.env.INBOXFOUND_ZAPIER_POLL_INTERVAL_MS = '5';
    process.env.INBOXFOUND_ZAPIER_MAX_WAIT_MS = '2000';
  });

  afterEach(async () => {
    await server.close();
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  it('verifies a valid mailbox (sync HTTP 200) and bills $0.002', async () => {
    server.enqueue({
      status: 200,
      body: {
        id: '00000000-0000-4000-8000-000000000301',
        operation: 'verify',
        execution_state: 'complete',
        billing: 'charged',
        charged_micros: 2000,
        rate_micros: 2000,
        result: {
          operation: 'verify',
          email: 'alex@example.com',
          status: 'valid',
          reason: 'recipient_accepted',
          provider: 'google',
          domain: 'example.com',
          catch_all: false,
          role: false,
          free: false,
          disposable: false,
          retryable: false,
          checked_at: '2026-12-11T12:00:00.000Z',
        },
      },
    });

    const output = (await appTester(
      App.creates.verify_email.operation.perform as never,
      {
        authData: { apiKey: TEST_API_KEY },
        inputData: { email: 'alex@EXAMPLE.COM' },
      },
    )) as VerifyActionOutput;

    expect(server.requests).toHaveLength(1);
    expect(server.requests[0]!.method).toBe('POST');
    expect(server.requests[0]!.pathname).toBe('/api/v1/verify');
    expect(server.requests[0]!.query.wait).toBe('true');
    expect(server.requests[0]!.body).toEqual({ email: 'alex@example.com' });

    expect(output).toMatchObject({
      id: '00000000-0000-4000-8000-000000000301',
      job_id: '00000000-0000-4000-8000-000000000301',
      execution_state: 'complete',
      skipped: false,
      email: 'alex@example.com',
      status: 'valid',
      reason: 'recipient_accepted',
      catch_all: false,
      billing: 'charged',
      billable: true,
      charged_usd: 0.002,
    });
  });

  it('verifies invalid and unresolved catch_all outcomes with accurate billing', async () => {
    server.enqueue(
      {
        status: 200,
        body: {
          id: '00000000-0000-4000-8000-000000000302',
          operation: 'verify',
          execution_state: 'complete',
          billing: 'charged',
          charged_micros: 2000,
          rate_micros: 2000,
          result: {
            operation: 'verify',
            email: 'missing@example.com',
            status: 'invalid',
            reason: 'recipient_rejected',
            provider: 'microsoft',
            domain: 'example.com',
            catch_all: false,
            role: false,
            free: false,
            disposable: false,
            retryable: false,
            checked_at: '2026-12-11T12:00:00.000Z',
          },
        },
      },
      {
        status: 200,
        body: {
          id: '00000000-0000-4000-8000-000000000303',
          operation: 'verify',
          execution_state: 'complete',
          billing: 'released',
          charged_micros: 0,
          rate_micros: 2000,
          result: {
            operation: 'verify',
            email: 'mystery@example.org',
            status: 'catch_all',
            reason: 'catch_all_domain',
            provider: 'proofpoint',
            domain: 'example.org',
            catch_all: true,
            role: false,
            free: false,
            disposable: false,
            retryable: false,
            checked_at: '2026-12-11T12:00:00.000Z',
          },
        },
      },
    );

    const invalidOut = (await appTester(
      App.creates.verify_email.operation.perform as never,
      {
        authData: { apiKey: TEST_API_KEY },
        inputData: { email: 'missing@example.com' },
      },
    )) as VerifyActionOutput;
    expect(invalidOut).toMatchObject({
      status: 'invalid',
      reason: 'recipient_rejected',
      billing: 'charged',
      billable: true,
      charged_usd: 0.002,
    });

    const catchAllOut = (await appTester(
      App.creates.verify_email.operation.perform as never,
      {
        authData: { apiKey: TEST_API_KEY },
        inputData: { email: 'mystery@example.org' },
      },
    )) as VerifyActionOutput;
    expect(catchAllOut).toMatchObject({
      status: 'catch_all',
      reason: 'catch_all_domain',
      catch_all: true,
      billing: 'released',
      billable: false,
      charged_usd: 0,
    });
  });

  it('short-circuits locally at $0.00 when only_catch_all_or_risky=true and upstream_status is valid or invalid', async () => {
    const validSkipped = (await appTester(
      App.creates.verify_email.operation.perform as never,
      {
        authData: { apiKey: TEST_API_KEY },
        inputData: {
          email: 'already.good@example.com',
          only_catch_all_or_risky: true,
          upstream_status: 'valid',
        },
      },
    )) as VerifyActionOutput;

    expect(server.requests).toHaveLength(0);
    expect(validSkipped).toMatchObject({
      id: 'skipped:already.good@example.com',
      job_id: null,
      execution_state: 'skipped',
      is_complete: true,
      pending: false,
      skipped: true,
      upstream_status: 'valid',
      email: 'already.good@example.com',
      domain: 'example.com',
      status: 'valid',
      reason: 'upstream_already_valid',
      billing: 'skipped',
      billable: false,
      charged_micros: 0,
      charged_usd: 0,
      rate_usd: 0,
    });

    const invalidSkipped = (await appTester(
      App.creates.verify_email.operation.perform as never,
      {
        authData: { apiKey: TEST_API_KEY },
        inputData: {
          email: 'bounced@example.com',
          only_catch_all_or_risky: 'true',
          upstream_status: 'Undeliverable',
        },
      },
    )) as VerifyActionOutput;

    expect(server.requests).toHaveLength(0);
    expect(invalidSkipped).toMatchObject({
      skipped: true,
      status: 'invalid',
      reason: 'upstream_already_invalid',
      upstream_status: 'Undeliverable',
      billable: false,
      charged_usd: 0,
    });
  });

  it('calls live InboxFound API in second-pass mode when upstream_status is catch_all, risky, or unknown', async () => {
    const jobId = '00000000-0000-4000-8000-000000000304';
    server.enqueue(
      {
        status: 202,
        body: {
          id: jobId,
          operation: 'verify',
          execution_state: 'running',
          billing: 'reserved',
          charged_micros: 0,
          rate_micros: 2000,
          result: null,
        },
      },
      {
        status: 200,
        body: {
          id: jobId,
          operation: 'verify',
          execution_state: 'complete',
          billing: 'charged',
          charged_micros: 2000,
          rate_micros: 2000,
          result: {
            operation: 'verify',
            email: 'rescued@example.com',
            status: 'valid',
            reason: 'profile_linked',
            provider: 'google',
            domain: 'example.com',
            catch_all: true,
            role: false,
            free: false,
            disposable: false,
            retryable: false,
            checked_at: '2026-12-11T12:00:00.000Z',
          },
        },
      },
    );

    const output = (await appTester(
      App.creates.verify_email.operation.perform as never,
      {
        authData: { apiKey: TEST_API_KEY },
        inputData: {
          email: 'rescued@example.com',
          only_catch_all_or_risky: true,
          upstream_status: 'catch_all',
        },
      },
    )) as VerifyActionOutput;

    expect(server.requests).toHaveLength(2);
    expect(server.requests[0]!.pathname).toBe('/api/v1/verify');
    expect(server.requests[1]!.pathname).toBe(`/api/v1/jobs/${jobId}`);
    expect(output).toMatchObject({
      job_id: jobId,
      skipped: false,
      upstream_status: 'catch_all',
      status: 'valid',
      reason: 'profile_linked',
      catch_all: true,
      billable: true,
      charged_usd: 0.002,
    });
  });

  it('calls API normally when only_catch_all_or_risky is false even if upstream_status is valid', async () => {
    server.enqueue({
      status: 200,
      body: {
        id: '00000000-0000-4000-8000-000000000305',
        operation: 'verify',
        execution_state: 'complete',
        billing: 'charged',
        charged_micros: 2000,
        rate_micros: 2000,
        result: {
          operation: 'verify',
          email: 'recheck@example.com',
          status: 'valid',
          reason: 'recipient_accepted',
          provider: 'google',
          domain: 'example.com',
          catch_all: false,
          role: false,
          free: false,
          disposable: false,
          retryable: false,
          checked_at: '2026-12-11T12:00:00.000Z',
        },
      },
    });

    const output = (await appTester(
      App.creates.verify_email.operation.perform as never,
      {
        authData: { apiKey: TEST_API_KEY },
        inputData: {
          email: 'recheck@example.com',
          only_catch_all_or_risky: false,
          upstream_status: 'valid',
        },
      },
    )) as VerifyActionOutput;

    expect(server.requests).toHaveLength(1);
    expect(output.skipped).toBe(false);
    expect(output.charged_usd).toBe(0.002);
  });

  it('rejects invalid email addresses locally without calling API', async () => {
    await expect(
      appTester(App.creates.verify_email.operation.perform as never, {
        authData: { apiKey: TEST_API_KEY },
        inputData: { email: 'not-an-email' },
      }),
    ).rejects.toThrow('Invalid email address');
    expect(server.requests).toHaveLength(0);
  });
});
