import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import zapier from 'zapier-platform-core';
import App from '../src/index';
import {
  buildFindPayload,
  normalizeDomain,
  type FindActionOutput,
} from '../src/lib/client';
import { startMockApiServer, type MockApiServer } from './helpers/mock-server';

const appTester = zapier.createAppTester(App);
const TEST_API_KEY = 'ak_test_00000000000000000000000000';

describe('find_email search action', () => {
  let server: MockApiServer;
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(async () => {
    savedEnv.INBOXFOUND_BASE_URL = process.env.INBOXFOUND_BASE_URL;
    savedEnv.INBOXFOUND_ZAPIER_POLL_INTERVAL_MS =
      process.env.INBOXFOUND_ZAPIER_POLL_INTERVAL_MS;
    savedEnv.INBOXFOUND_ZAPIER_MAX_WAIT_MS =
      process.env.INBOXFOUND_ZAPIER_MAX_WAIT_MS;
    savedEnv.INBOXFOUND_ZAPIER_MAX_POLL_ATTEMPTS =
      process.env.INBOXFOUND_ZAPIER_MAX_POLL_ATTEMPTS;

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

  it('handles sync HTTP 200 hit on POST /api/v1/find?wait=true', async () => {
    server.enqueue({
      status: 200,
      body: {
        id: '00000000-0000-4000-8000-000000000101',
        operation: 'find',
        execution_state: 'complete',
        billing: 'charged',
        charged_micros: 8000,
        rate_micros: 8000,
        result: {
          operation: 'find',
          email: 'ada.lovelace@example.com',
          status: 'found',
          reason: 'qualified',
          confidence: 'high',
          mailbox: 'valid',
          provider: 'google',
          domain: 'example.com',
          role: false,
          free: false,
          disposable: false,
        },
      },
    });

    const results = (await appTester(
      App.searches.find_email.operation.perform as never,
      {
        authData: { apiKey: TEST_API_KEY },
        inputData: {
          full_name: 'Ada Lovelace',
          domain: 'example.com',
        },
      },
    )) as FindActionOutput[];

    expect(server.requests).toHaveLength(1);
    const req = server.requests[0]!;
    expect(req.method).toBe('POST');
    expect(req.pathname).toBe('/api/v1/find');
    expect(req.query.wait).toBe('true');
    expect(req.headers['idempotency-key']).toBeUndefined();
    expect(req.body).toEqual({
      name: 'Ada Lovelace',
      domain: 'example.com',
    });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      id: '00000000-0000-4000-8000-000000000101',
      job_id: '00000000-0000-4000-8000-000000000101',
      execution_state: 'complete',
      is_complete: true,
      pending: false,
      email: 'ada.lovelace@example.com',
      status: 'found',
      reason: 'qualified',
      confidence: 'high',
      mailbox: 'valid',
      provider: 'google',
      domain: 'example.com',
      billing: 'charged',
      billable: true,
      charged_micros: 8000,
      charged_usd: 0.008,
      rate_usd: 0.008,
    });
  });

  it('transparently polls GET /api/v1/jobs/:id on HTTP 202 until catch-all hit settles', async () => {
    const jobId = '00000000-0000-4000-8000-000000000202';
    server.enqueue(
      {
        status: 202,
        body: {
          id: jobId,
          operation: 'find',
          execution_state: 'running',
          billing: 'reserved',
          charged_micros: 0,
          rate_micros: 8000,
          result: null,
        },
      },
      {
        status: 200,
        body: {
          id: jobId,
          operation: 'find',
          execution_state: 'running',
          billing: 'reserved',
          charged_micros: 0,
          rate_micros: 8000,
          result: null,
        },
      },
      {
        status: 200,
        body: {
          id: jobId,
          operation: 'find',
          execution_state: 'complete',
          billing: 'charged',
          charged_micros: 8000,
          rate_micros: 8000,
          result: {
            operation: 'find',
            email: 'grace.hopper@example.org',
            status: 'found',
            reason: 'qualified',
            confidence: 'high',
            mailbox: 'valid',
            provider: 'google',
            domain: 'example.org',
            role: false,
            free: false,
            disposable: false,
          },
        },
      },
    );

    const results = (await appTester(
      App.searches.find_email.operation.perform as never,
      {
        authData: { apiKey: TEST_API_KEY },
        inputData: {
          full_name: 'Grace Hopper',
          domain: 'example.org',
        },
      },
    )) as FindActionOutput[];

    expect(server.requests).toHaveLength(3);
    expect(server.requests[0]!.pathname).toBe('/api/v1/find');
    expect(server.requests[0]!.query.wait).toBe('true');
    expect(server.requests[1]!.method).toBe('GET');
    expect(server.requests[1]!.pathname).toBe(`/api/v1/jobs/${jobId}`);
    expect(server.requests[2]!.method).toBe('GET');
    expect(server.requests[2]!.pathname).toBe(`/api/v1/jobs/${jobId}`);

    expect(results[0]).toMatchObject({
      job_id: jobId,
      execution_state: 'complete',
      is_complete: true,
      pending: false,
      email: 'grace.hopper@example.org',
      status: 'found',
      billable: true,
      charged_usd: 0.008,
    });
  });

  it('returns structured pending output cleanly if long-tail catch-all exceeds Zapier-safe deadline', async () => {
    process.env.INBOXFOUND_ZAPIER_MAX_POLL_ATTEMPTS = '2';
    const jobId = '00000000-0000-4000-8000-000000000203';
    const pendingBody = {
      id: jobId,
      operation: 'find',
      execution_state: 'running',
      billing: 'reserved',
      charged_micros: 0,
      rate_micros: 8000,
      result: null,
    };
    server.enqueue(
      { status: 202, body: pendingBody },
      { status: 200, body: pendingBody },
      { status: 200, body: pendingBody },
    );

    const results = (await appTester(
      App.searches.find_email.operation.perform as never,
      {
        authData: { apiKey: TEST_API_KEY },
        inputData: {
          full_name: 'Alan Turing',
          domain: 'example.net',
        },
      },
    )) as FindActionOutput[];

    expect(server.requests).toHaveLength(3);
    expect(results[0]).toMatchObject({
      id: jobId,
      job_id: jobId,
      execution_state: 'running',
      is_complete: false,
      pending: true,
      email: null,
      status: 'pending',
      reason: 'still_processing',
      billing: 'reserved',
      billable: false,
      charged_micros: 0,
      charged_usd: 0,
    });
  });

  it('normalizes messy URLs and sends native split first_name + last_name with optional Idempotency-Key', async () => {
    server.enqueue({
      status: 200,
      body: {
        id: '00000000-0000-4000-8000-000000000204',
        operation: 'find',
        execution_state: 'complete',
        billing: 'charged',
        charged_micros: 8000,
        rate_micros: 8000,
        result: {
          operation: 'find',
          email: 'ada.lovelace@vercel.com',
          status: 'found',
          reason: 'qualified',
          confidence: 'high',
          mailbox: 'valid',
          provider: 'google',
          domain: 'vercel.com',
          role: false,
          free: false,
          disposable: false,
        },
      },
    });

    const results = (await appTester(
      App.searches.find_email.operation.perform as never,
      {
        authData: { apiKey: TEST_API_KEY },
        inputData: {
          first_name: '  Ada ',
          last_name: ' Lovelace  ',
          domain: 'https://www.vercel.com/about?utm=zap#team',
          idempotency_key: 'zap_lead_20261211_0001',
        },
      },
    )) as FindActionOutput[];

    expect(server.requests).toHaveLength(1);
    const req = server.requests[0]!;
    expect(req.body).toEqual({
      first_name: 'Ada',
      last_name: 'Lovelace',
      domain: 'vercel.com',
    });
    expect(req.headers['idempotency-key']).toBe('zap_lead_20261211_0001');
    expect(results[0]!.domain).toBe('vercel.com');
  });

  it('returns $0.00 structured miss output when no email qualifies', async () => {
    server.enqueue({
      status: 200,
      body: {
        id: '00000000-0000-4000-8000-000000000205',
        operation: 'find',
        execution_state: 'complete',
        billing: 'released',
        charged_micros: 0,
        rate_micros: 8000,
        result: {
          operation: 'find',
          email: null,
          status: 'not_found',
          reason: 'all_rejected',
          confidence: null,
          mailbox: 'unknown',
          provider: 'microsoft',
          domain: 'example.com',
          role: false,
          free: false,
          disposable: false,
        },
      },
    });

    const results = (await appTester(
      App.searches.find_email.operation.perform as never,
      {
        authData: { apiKey: TEST_API_KEY },
        inputData: {
          full_name: 'Nobody Here',
          domain: 'example.com',
        },
      },
    )) as FindActionOutput[];

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      execution_state: 'complete',
      is_complete: true,
      pending: false,
      email: null,
      status: 'not_found',
      reason: 'all_rejected',
      confidence: null,
      billing: 'released',
      billable: false,
      charged_micros: 0,
      charged_usd: 0,
    });
  });

  it('rejects malformed idempotency keys and missing names locally without calling API', async () => {
    await expect(
      appTester(App.searches.find_email.operation.perform as never, {
        authData: { apiKey: TEST_API_KEY },
        inputData: {
          full_name: 'Ada Lovelace',
          domain: 'example.com',
          idempotency_key: 'too_short',
        },
      }),
    ).rejects.toThrow('16–100 characters');

    await expect(
      appTester(App.searches.find_email.operation.perform as never, {
        authData: { apiKey: TEST_API_KEY },
        inputData: {
          domain: 'example.com',
        },
      }),
    ).rejects.toThrow('Full Name');

    expect(server.requests).toHaveLength(0);
  });

  it('normalizes edge-case URLs and validates payloads accurately', () => {
    expect(normalizeDomain('https://www.vercel.com/about?utm=zap')).toBe(
      'vercel.com',
    );
    expect(normalizeDomain('WWW.EXAMPLE.COM.')).toBe('example.com');
    expect(normalizeDomain('http://sub.company.co.uk:443/team#top')).toBe(
      'sub.company.co.uk',
    );
    expect(normalizeDomain('stripe.com/pricing?ref=zapier')).toBe('stripe.com');
    expect(() => normalizeDomain('user@example.com')).toThrow();
    expect(() => normalizeDomain('ftp://example.com')).toThrow();
    expect(() => normalizeDomain('localhost')).toThrow();
    expect(() => normalizeDomain('127.0.0.1')).toThrow();

    expect(
      buildFindPayload({
        full_name: 'Ada   Lovelace',
        first_name: 'Ada',
        last_name: 'Lovelace',
        domain: 'https://www.example.com/',
      }),
    ).toEqual({ name: 'Ada Lovelace', domain: 'example.com' });

    expect(
      buildFindPayload({
        first_name: 'Ada Lovelace',
        last_name: '',
        domain: 'example.com',
      }),
    ).toEqual({ name: 'Ada Lovelace', domain: 'example.com' });
  });
});
