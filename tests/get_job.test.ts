import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import zapier from 'zapier-platform-core';
import App from '../src/index';
import type { VerifyActionOutput } from '../src/lib/client';
import { startMockApiServer, type MockApiServer } from './helpers/mock-server';

const appTester = zapier.createAppTester(App);
const TEST_API_KEY = 'ak_test_00000000000000000000000000';

describe('get_job create action', () => {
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

  it('retrieves a settled catch-all verify job via GET /api/v1/jobs/:id?wait=25', async () => {
    server.enqueue({
      status: 200,
      body: {
        id: '00000000-0000-4000-8000-000000000077',
        operation: 'verify',
        execution_state: 'complete',
        billing: 'charged',
        billable: true,
        charged_micros: 2000,
        rate_micros: 2000,
        result: {
          operation: 'verify',
          email: 'alex@example.com',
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
    });

    const output = (await appTester(
      App.creates.get_job.operation.perform as never,
      {
        authData: { apiKey: TEST_API_KEY },
        inputData: { job_id: '00000000-0000-4000-8000-000000000077' },
      },
    )) as VerifyActionOutput;

    expect(server.requests).toHaveLength(1);
    expect(server.requests[0]!.method).toBe('GET');
    expect(server.requests[0]!.pathname).toBe(
      '/api/v1/jobs/00000000-0000-4000-8000-000000000077',
    );
    expect(server.requests[0]!.query.wait).toBe('25');
    expect(output.is_complete).toBe(true);
    expect(output.pending).toBe(false);
    expect(output.status).toBe('valid');
    expect(output.reason).toBe('profile_linked');
    expect(output.charged_usd).toBe(0.002);
  });
});
