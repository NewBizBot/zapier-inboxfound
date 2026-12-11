import fs from 'fs';
import path from 'path';
import type { ZObject } from 'zapier-platform-core';

function readPackageVersion(): string {
  for (const rel of ['../../package.json', '../package.json']) {
    try {
      const parsed = JSON.parse(
        fs.readFileSync(path.resolve(__dirname, rel), 'utf8'),
      ) as { name?: string; version?: string };
      if (
        parsed.name === 'zapier-inboxfound' &&
        typeof parsed.version === 'string' &&
        parsed.version.length > 0
      ) {
        return parsed.version;
      }
    } catch {
      // Try next relative candidate.
    }
  }
  return '1.0.0';
}

export const APP_VERSION = readPackageVersion();
export const USER_AGENT = `zapier-inboxfound/${APP_VERSION}`;
export const DEFAULT_BASE_URL = 'https://inboxfound.com';
export const KEYS_URL = 'https://inboxfound.com/app/keys';
export const BILLING_URL = 'https://inboxfound.com/app/billing';

export const IDEMPOTENCY_KEY_RE = /^[a-zA-Z0-9_-]{16,100}$/;
export const DEFAULT_MAX_TOTAL_WAIT_MS = 26_000;
export const DEFAULT_POLL_INTERVALS_MS = [1_500, 2_000, 2_500, 3_000, 3_500] as const;
export const DEFAULT_MAX_POLL_ATTEMPTS = 8;
const MIN_POLL_REMAINING_MS = 1_000;

const CONTROL_CHAR_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const INVISIBLE_EDGE_RE = /[\u200b\ufeff]/g;
const DOMAIN_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const IPV4_RE = /^\d+(\.\d+){3}$/;
const EMAIL_LOCAL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}$/;

export type Operation = 'find' | 'verify';
export type PublicExecutionState =
  | 'queued'
  | 'running'
  | 'complete'
  | 'incomplete'
  | 'review';
export type PublicBilling = 'reserved' | 'charged' | 'released';
export type MailboxStatus =
  | 'valid'
  | 'invalid'
  | 'catch_all'
  | 'unknown'
  | 'unverified';
export type FindStatus = 'found' | 'not_found' | 'unknown';
export type FindReason =
  | 'qualified'
  | 'all_rejected'
  | 'ambiguous'
  | 'unconfirmed'
  | 'unavailable';
export type VerifyReason =
  | 'recipient_accepted'
  | 'profile_linked'
  | 'recipient_rejected'
  | 'domain_cannot_receive'
  | 'catch_all_domain'
  | 'policy_block'
  | 'temporary_failure'
  | 'insufficient_evidence';
export type ConfidenceTier = 'high' | 'medium' | 'low';

export interface FindResult {
  operation: 'find';
  email: string | null;
  status: FindStatus;
  reason: FindReason;
  confidence: ConfidenceTier | null;
  mailbox: MailboxStatus;
  provider: string | null;
  domain: string | null;
  role: boolean;
  free: boolean;
  disposable: boolean;
}

export interface VerifyResult {
  operation: 'verify';
  email: string | null;
  status: MailboxStatus;
  reason: VerifyReason;
  provider: string | null;
  domain: string | null;
  catch_all: boolean | null;
  role: boolean;
  free: boolean;
  disposable: boolean;
  retryable: boolean;
  checked_at: string | null;
}

export type NormalizedResult = FindResult | VerifyResult;

export interface PublicJob {
  id: string;
  operation: Operation;
  execution_state: PublicExecutionState;
  billing: PublicBilling;
  charged_micros: number;
  rate_micros: number;
  result: NormalizedResult | null;
}

export interface AccountSnapshot {
  id: string;
  currency: 'USD' | string;
  availableMicros: number;
  purchasedMicros: number;
  reservedMicros: number;
  estimates?: {
    finds?: number;
    verifies?: number;
  };
  rates?: {
    findMicros?: number;
    verifyMicros?: number;
    findChargingEnabled?: boolean;
  };
  scopes?: Array<Operation | string>;
  autoTopUpEnabled?: boolean;
  checkedAt?: string;
}

export type FindActionOutput = {
  id: string;
  job_id: string;
  operation: 'find';
  execution_state: PublicExecutionState;
  is_complete: boolean;
  pending: boolean;
  email: string | null;
  status: FindStatus | 'pending';
  reason: string;
  confidence: ConfidenceTier | null;
  mailbox: MailboxStatus;
  provider: string | null;
  domain: string | null;
  role: boolean | null;
  free: boolean | null;
  disposable: boolean | null;
  billing: PublicBilling;
  billable: boolean;
  charged_micros: number;
  charged_usd: number;
  rate_micros: number;
  rate_usd: number;
  result: FindResult | null;
};

export type VerifyActionOutput = {
  id: string;
  job_id: string | null;
  operation: 'verify';
  execution_state: PublicExecutionState | 'skipped';
  is_complete: boolean;
  pending: boolean;
  skipped: boolean;
  upstream_status: string | null;
  email: string | null;
  status: MailboxStatus | 'pending';
  reason: string;
  provider: string | null;
  domain: string | null;
  catch_all: boolean | null;
  role: boolean | null;
  free: boolean | null;
  disposable: boolean | null;
  retryable: boolean;
  checked_at: string | null;
  billing: PublicBilling | 'skipped';
  billable: boolean;
  charged_micros: number;
  charged_usd: number;
  rate_micros: number;
  rate_usd: number;
  result: VerifyResult | null;
};

export type AccountBalanceOutput = {
  id: string;
  account_id: string;
  currency: string;
  available_usd: number;
  purchased_usd: number;
  reserved_usd: number;
  available_micros: number;
  purchased_micros: number;
  reserved_micros: number;
  estimated_finds: number;
  estimated_verifies: number;
  find_rate_usd: number;
  verify_rate_usd: number;
  find_rate_micros: number;
  verify_rate_micros: number;
  find_charging_enabled: boolean;
  scopes: string[];
  auto_top_up_enabled: boolean;
  checked_at: string | null;
};

export type FindRequestPayload =
  | { name: string; domain: string }
  | { first_name: string; last_name: string; domain: string };

export interface SubmitAndWaitOptions {
  idempotencyKey?: string;
  maxTotalWaitMs?: number;
  maxPollAttempts?: number;
  pollIntervalsMs?: readonly number[];
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export function getBaseUrl(): string {
  const override = process.env.INBOXFOUND_BASE_URL?.trim().replace(/\/+$/, '');
  return override || DEFAULT_BASE_URL;
}

export function microsToUsd(micros: number): number {
  if (!Number.isFinite(micros)) return 0;
  return Math.round(micros) / 1_000_000;
}

export function formatUsd(usd: number): string {
  if (!Number.isFinite(usd)) return '$0.00';
  const abs = Math.abs(usd);
  const fractionDigits = abs > 0 && abs < 0.01 ? 4 : 2;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: fractionDigits,
  }).format(usd);
}

export function isPendingExecutionState(state: string | undefined): boolean {
  return state === 'queued' || state === 'running';
}

function validateStrictDomain(raw: string): string {
  const d = raw.toLowerCase().replace(/\.$/, '');
  const labels = d.split('.');
  if (
    d.length > 253 ||
    labels.length < 2 ||
    !labels.every((label) => DOMAIN_LABEL_RE.test(label)) ||
    IPV4_RE.test(d) ||
    /^\d+$/.test(labels[labels.length - 1] ?? '')
  ) {
    throw new Error(
      `Invalid domain "${raw}". Provide a valid company domain or website URL such as "vercel.com" or "https://www.vercel.com/about".`,
    );
  }
  return d;
}

/**
 * Normalize a company domain or website URL into a bare lowercase domain.
 * Mirrors the live InboxFound API (`normalizeFindDomain` in apps/web/src/lib/input.ts).
 */
export function normalizeDomain(raw: string): string {
  if (typeof raw !== 'string' || CONTROL_CHAR_RE.test(raw)) {
    throw new Error('Company domain is required.');
  }
  const cleaned = raw.replace(INVISIBLE_EDGE_RE, '').trim();
  if (
    !cleaned ||
    cleaned.length > 1024 ||
    /[\r\n\t]/.test(cleaned) ||
    cleaned.includes('\\') ||
    cleaned.startsWith('//')
  ) {
    throw new Error(
      `Invalid domain "${raw}". Provide a valid company domain or website URL such as "vercel.com".`,
    );
  }

  let host: string;
  if (cleaned.includes('://')) {
    if (!/^https?:\/\//i.test(cleaned)) {
      throw new Error(
        `Invalid domain URL "${raw}". Only http:// and https:// website URLs or bare domains are supported.`,
      );
    }
    const authority =
      cleaned.slice(cleaned.indexOf('://') + 3).split(/[/?#]/, 1)[0] ?? '';
    if (!authority || authority.includes('@')) {
      throw new Error(`Invalid domain URL "${raw}".`);
    }
    let parsed: URL;
    try {
      parsed = new URL(cleaned);
    } catch {
      throw new Error(`Invalid domain URL "${raw}".`);
    }
    if (
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
      parsed.username ||
      parsed.password
    ) {
      throw new Error(`Invalid domain URL "${raw}".`);
    }
    host = parsed.hostname;
  } else {
    const authority = cleaned.split(/[/?#]/, 1)[0] ?? '';
    if (!authority || /\s/.test(authority) || authority.includes('@')) {
      throw new Error(
        `Invalid domain "${raw}". Provide a company domain or website URL, not an email address.`,
      );
    }
    const withoutPort = authority.replace(/:(\d{1,5})$/, '');
    if (withoutPort.includes(':')) {
      throw new Error(`Invalid domain "${raw}".`);
    }
    let parsed: URL;
    try {
      parsed = new URL(`https://${authority}`);
    } catch {
      throw new Error(`Invalid domain "${raw}".`);
    }
    if (parsed.username || parsed.password) {
      throw new Error(`Invalid domain "${raw}".`);
    }
    host = parsed.hostname;
  }

  const normalized = host.toLowerCase().replace(/\.$/, '');
  if (normalized.endsWith('.')) {
    throw new Error(`Invalid domain "${raw}".`);
  }
  const labels = normalized.split('.');
  const stripped =
    labels.length >= 3 && labels[0] === 'www'
      ? labels.slice(1).join('.')
      : normalized;
  return validateStrictDomain(stripped);
}

function cleanTextField(raw: unknown, label: string, maxLength: number): string {
  if (raw == null) return '';
  if (typeof raw !== 'string') {
    throw new Error(`${label} must be a text value.`);
  }
  if (CONTROL_CHAR_RE.test(raw)) {
    throw new Error(`${label} contains unsupported control characters.`);
  }
  const cleaned = raw.replace(INVISIBLE_EDGE_RE, '').trim().replace(/\s+/g, ' ');
  if (cleaned.length > maxLength) {
    throw new Error(`${label} must be ${maxLength} characters or fewer.`);
  }
  return cleaned;
}

/**
 * Build a strictly valid InboxFound `/api/v1/find` request body.
 * The live API accepts EITHER `{ name, domain }` OR `{ first_name, last_name, domain }`,
 * rejecting mixed payloads with HTTP 400 `unexpected_fields`.
 */
export function buildFindPayload(input: {
  full_name?: unknown;
  first_name?: unknown;
  last_name?: unknown;
  domain?: unknown;
}): FindRequestPayload {
  const domain = normalizeDomain(
    typeof input.domain === 'string' ? input.domain : '',
  );
  const fullName = cleanTextField(input.full_name, 'Full Name', 160);
  const firstName = cleanTextField(input.first_name, 'First Name', 80);
  const lastName = cleanTextField(input.last_name, 'Last Name', 80);

  if (fullName) {
    if (fullName.length < 2) {
      throw new Error('Full Name must be at least 2 characters.');
    }
    return { name: fullName, domain };
  }

  if (firstName && lastName) {
    const combined = `${firstName} ${lastName}`;
    if (combined.length < 2 || combined.length > 160) {
      throw new Error('Combined First Name and Last Name must be 2–160 characters.');
    }
    return { first_name: firstName, last_name: lastName, domain };
  }

  const singlePart = firstName || lastName;
  if (singlePart) {
    if (singlePart.length < 2) {
      throw new Error(
        'Provide either a Full Name (2+ characters) or both First Name and Last Name.',
      );
    }
    return { name: singlePart, domain };
  }

  throw new Error(
    'Provide either a Full Name or both First Name and Last Name to find a work email.',
  );
}

export function normalizeEmail(raw: unknown): { email: string; domain: string } {
  if (typeof raw !== 'string' || CONTROL_CHAR_RE.test(raw)) {
    throw new Error('A valid email address is required.');
  }
  const cleaned = raw.replace(INVISIBLE_EDGE_RE, '').trim();
  if (!cleaned || cleaned.length > 254 || /[\r\n\t]/.test(cleaned)) {
    throw new Error(`Invalid email address "${raw}".`);
  }
  const parts = cleaned.split('@');
  if (parts.length !== 2 || !EMAIL_LOCAL_RE.test(parts[0] ?? '')) {
    throw new Error(`Invalid email address "${raw}".`);
  }
  const domain = validateStrictDomain(parts[1] ?? '');
  return { email: `${parts[0]}@${domain}`, domain };
}

export function validateIdempotencyKey(raw: unknown): string | undefined {
  if (raw == null) return undefined;
  if (typeof raw !== 'string') {
    throw new Error('Idempotency Key must be a string.');
  }
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!IDEMPOTENCY_KEY_RE.test(trimmed)) {
    throw new Error(
      'Idempotency Key must be 16–100 characters using only letters, numbers, underscores (_), and hyphens (-). Leave blank to use InboxFound automatic daily deduplication.',
    );
  }
  return trimmed;
}

export function parseBooleanInput(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw === 1;
  if (typeof raw === 'string') {
    const norm = raw.trim().toLowerCase();
    return norm === 'true' || norm === '1' || norm === 'yes';
  }
  return false;
}

/**
 * Map an upstream email verifier status for Catch-All Second-Pass mode.
 * Returns `'valid'` or `'invalid'` when the upstream verifier already reached a
 * definite verdict and we should short-circuit locally at $0.00; returns `null`
 * for `catch_all`, `risky`, `unknown`, or blank values so InboxFound runs live.
 */
export function classifyUpstreamVerifyStatus(
  raw: unknown,
): 'valid' | 'invalid' | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!normalized) return null;
  if (normalized === 'valid' || normalized === 'deliverable') return 'valid';
  if (normalized === 'invalid' || normalized === 'undeliverable') {
    return 'invalid';
  }
  return null;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveEnvInt(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

/**
 * Submit a `find` or `verify` job with `?wait=true` and transparently poll
 * `GET /api/v1/jobs/:id` on HTTP 202 / pending execution states up to a
 * Zapier-safe deadline (staying safely under Zapier's 30-second execution limit).
 */
export async function submitAndWaitJob(
  z: ZObject,
  operation: Operation,
  payload: FindRequestPayload | { email: string },
  options: SubmitAndWaitOptions = {},
): Promise<PublicJob> {
  const baseUrl = getBaseUrl();
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? defaultSleep;
  const maxTotalWaitMs =
    options.maxTotalWaitMs ??
    resolveEnvInt('INBOXFOUND_ZAPIER_MAX_WAIT_MS', DEFAULT_MAX_TOTAL_WAIT_MS, 50, 28_000);
  const maxPollAttempts =
    options.maxPollAttempts ??
    resolveEnvInt('INBOXFOUND_ZAPIER_MAX_POLL_ATTEMPTS', DEFAULT_MAX_POLL_ATTEMPTS, 0, 20);
  const envPollInterval = process.env.INBOXFOUND_ZAPIER_POLL_INTERVAL_MS
    ? resolveEnvInt('INBOXFOUND_ZAPIER_POLL_INTERVAL_MS', 1_500, 1, 10_000)
    : null;
  const pollIntervals =
    options.pollIntervalsMs ??
    (envPollInterval !== null ? [envPollInterval] : DEFAULT_POLL_INTERVALS_MS);
  const minRemainingMs =
    envPollInterval !== null ? Math.min(MIN_POLL_REMAINING_MS, envPollInterval + 5) : MIN_POLL_REMAINING_MS;

  const startedAt = now();
  const deadline = startedAt + maxTotalWaitMs;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  const submitResp = await z.request<PublicJob>({
    url: `${baseUrl}/api/v1/${operation}?wait=true`,
    method: 'POST',
    headers,
    body: payload,
  });

  let job = submitResp.data;
  if (!job || typeof job.id !== 'string') {
    throw new z.errors.Error(
      'Unexpected response from InboxFound API (missing job ID).',
      'UnexpectedResponseError',
      submitResp.status,
    );
  }

  let attempt = 0;
  while (
    (submitResp.status === 202 || isPendingExecutionState(job.execution_state)) &&
    isPendingExecutionState(job.execution_state) &&
    attempt < maxPollAttempts
  ) {
    const remainingMs = deadline - now();
    if (remainingMs < minRemainingMs) {
      break;
    }

    const baseDelay =
      pollIntervals[Math.min(attempt, pollIntervals.length - 1)] ?? 1_500;
    const waitMs = Math.min(baseDelay, Math.max(0, remainingMs - 250));
    if (waitMs > 0) {
      await sleep(waitMs);
    }

    if (now() >= deadline) {
      break;
    }

    attempt += 1;
    const pollResp = await z.request<PublicJob>({
      url: `${baseUrl}/api/v1/jobs/${encodeURIComponent(job.id)}`,
      method: 'GET',
    });

    if (pollResp.data && typeof pollResp.data.id === 'string') {
      job = pollResp.data;
    } else {
      break;
    }
  }

  return job;
}

export function formatFindJobOutput(job: PublicJob): FindActionOutput {
  const result =
    job.result && job.result.operation === 'find' ? job.result : null;
  const pending = isPendingExecutionState(job.execution_state);

  return {
    id: job.id,
    job_id: job.id,
    operation: 'find',
    execution_state: job.execution_state,
    is_complete: job.execution_state === 'complete',
    pending,
    email: result?.email ?? null,
    status: result?.status ?? (pending ? 'pending' : 'unknown'),
    reason:
      result?.reason ?? (pending ? 'still_processing' : job.execution_state),
    confidence: result?.confidence ?? null,
    mailbox: result?.mailbox ?? 'unknown',
    provider: result?.provider ?? null,
    domain: result?.domain ?? null,
    role: result?.role ?? null,
    free: result?.free ?? null,
    disposable: result?.disposable ?? null,
    billing: job.billing,
    billable: job.billing === 'charged',
    charged_micros: job.charged_micros,
    charged_usd: microsToUsd(job.charged_micros),
    rate_micros: job.rate_micros,
    rate_usd: microsToUsd(job.rate_micros),
    result,
  };
}

export function formatVerifyJobOutput(
  job: PublicJob,
  upstreamStatus?: string | null,
): VerifyActionOutput {
  const result =
    job.result && job.result.operation === 'verify' ? job.result : null;
  const pending = isPendingExecutionState(job.execution_state);

  return {
    id: job.id,
    job_id: job.id,
    operation: 'verify',
    execution_state: job.execution_state,
    is_complete: job.execution_state === 'complete',
    pending,
    skipped: false,
    upstream_status: upstreamStatus ?? null,
    email: result?.email ?? null,
    status: result?.status ?? (pending ? 'pending' : 'unknown'),
    reason:
      result?.reason ?? (pending ? 'still_processing' : job.execution_state),
    provider: result?.provider ?? null,
    domain: result?.domain ?? null,
    catch_all: result?.catch_all ?? null,
    role: result?.role ?? null,
    free: result?.free ?? null,
    disposable: result?.disposable ?? null,
    retryable: result?.retryable ?? pending,
    checked_at: result?.checked_at ?? null,
    billing: job.billing,
    billable: job.billing === 'charged',
    charged_micros: job.charged_micros,
    charged_usd: microsToUsd(job.charged_micros),
    rate_micros: job.rate_micros,
    rate_usd: microsToUsd(job.rate_micros),
    result,
  };
}

export function formatSkippedVerifyOutput(
  email: string,
  domain: string,
  resolvedStatus: 'valid' | 'invalid',
  upstreamStatus: string,
): VerifyActionOutput {
  return {
    id: `skipped:${email}`,
    job_id: null,
    operation: 'verify',
    execution_state: 'skipped',
    is_complete: true,
    pending: false,
    skipped: true,
    upstream_status: upstreamStatus,
    email,
    status: resolvedStatus,
    reason:
      resolvedStatus === 'valid'
        ? 'upstream_already_valid'
        : 'upstream_already_invalid',
    provider: null,
    domain,
    catch_all: null,
    role: null,
    free: null,
    disposable: null,
    retryable: false,
    checked_at: null,
    billing: 'skipped',
    billable: false,
    charged_micros: 0,
    charged_usd: 0,
    rate_micros: 0,
    rate_usd: 0,
    result: null,
  };
}

export async function fetchJobWithWait(
  z: ZObject,
  jobId: string,
  options: { wait?: boolean; retryPending?: boolean } = {},
): Promise<PublicJob> {
  const cleaned = jobId.trim();
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(cleaned)) {
    throw new z.errors.Error(
      'Invalid job_id. Pass the job_id returned by Find Work Email or Verify Email Address.',
      'InvalidInputError',
      400,
    );
  }
  const baseUrl = getBaseUrl();
  const params = new URLSearchParams();
  if (options.wait !== false) params.set('wait', '25');
  if (options.retryPending) params.set('retry_pending', 'true');
  const qs = params.toString();
  const resp = await z.request<PublicJob>({
    url: `${baseUrl}/api/v1/jobs/${encodeURIComponent(cleaned)}${qs ? `?${qs}` : ''}`,
    method: 'GET',
  });
  const job = resp.data;
  if (!job || typeof job.id !== 'string') {
    throw new z.errors.Error(
      'Unexpected response from InboxFound API (missing job ID).',
      'UnexpectedResponseError',
      resp.status,
    );
  }
  return job;
}

export function formatJobStatusOutput(job: PublicJob): FindActionOutput | VerifyActionOutput {
  return job.operation === 'find'
    ? formatFindJobOutput(job)
    : formatVerifyJobOutput(job, null);
}

export function formatAccountOutput(
  account: AccountSnapshot,
): AccountBalanceOutput {
  const availableMicros = Number.isFinite(account.availableMicros)
    ? account.availableMicros
    : 0;
  const purchasedMicros = Number.isFinite(account.purchasedMicros)
    ? account.purchasedMicros
    : 0;
  const reservedMicros = Number.isFinite(account.reservedMicros)
    ? account.reservedMicros
    : 0;
  const findMicros = Number.isFinite(account.rates?.findMicros)
    ? (account.rates?.findMicros ?? 0)
    : 0;
  const verifyMicros = Number.isFinite(account.rates?.verifyMicros)
    ? (account.rates?.verifyMicros ?? 0)
    : 0;

  const estimatedFinds =
    typeof account.estimates?.finds === 'number' &&
    Number.isFinite(account.estimates.finds)
      ? account.estimates.finds
      : findMicros > 0
        ? Math.floor(availableMicros / findMicros)
        : 0;

  const estimatedVerifies =
    typeof account.estimates?.verifies === 'number' &&
    Number.isFinite(account.estimates.verifies)
      ? account.estimates.verifies
      : verifyMicros > 0
        ? Math.floor(availableMicros / verifyMicros)
        : 0;

  return {
    id: account.id,
    account_id: account.id,
    currency: account.currency || 'USD',
    available_usd: microsToUsd(availableMicros),
    purchased_usd: microsToUsd(purchasedMicros),
    reserved_usd: microsToUsd(reservedMicros),
    available_micros: availableMicros,
    purchased_micros: purchasedMicros,
    reserved_micros: reservedMicros,
    estimated_finds: estimatedFinds,
    estimated_verifies: estimatedVerifies,
    find_rate_usd: microsToUsd(findMicros),
    verify_rate_usd: microsToUsd(verifyMicros),
    find_rate_micros: findMicros,
    verify_rate_micros: verifyMicros,
    find_charging_enabled: account.rates?.findChargingEnabled ?? true,
    scopes: Array.isArray(account.scopes) ? account.scopes.map(String) : [],
    auto_top_up_enabled: Boolean(account.autoTopUpEnabled),
    checked_at: account.checkedAt ?? null,
  };
}
