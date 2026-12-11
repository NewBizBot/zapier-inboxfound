import {
  defineCreate,
  defineInputFields,
  type Bundle,
  type ZObject,
} from 'zapier-platform-core';
import {
  classifyUpstreamVerifyStatus,
  formatSkippedVerifyOutput,
  formatVerifyJobOutput,
  normalizeEmail,
  parseBooleanInput,
  submitAndWaitJob,
  validateIdempotencyKey,
  type VerifyActionOutput,
} from '../lib/client';

const inputFields = defineInputFields([
  {
    key: 'email',
    label: 'Email Address',
    type: 'string',
    required: true,
    placeholder: 'alex@example.com',
    helpText: 'The email address to live-verify against the receiving mail host.',
  },
  {
    key: 'only_catch_all_or_risky',
    label: 'Only Verify Catch-All, Risky, or Unknown (Second-Pass Mode)',
    type: 'boolean',
    required: false,
    default: 'false',
    helpText:
      'When enabled together with Upstream Verifier Status below, rows already marked `valid` (`deliverable`) or `invalid` (`undeliverable`) short-circuit locally at $0.00 without calling the InboxFound API.',
  },
  {
    key: 'upstream_status',
    label: 'Upstream Verifier Status',
    type: 'string',
    required: false,
    placeholder: 'catch_all',
    helpText:
      'Optional status from an upstream verifier (e.g., ZeroBounce, NeverBounce, MillionVerifier: `valid`, `invalid`, `catch_all`, `risky`, `unknown`). Only evaluated when Second-Pass Mode is enabled.',
  },
  {
    key: 'idempotency_key',
    label: 'Idempotency Key',
    type: 'string',
    required: false,
    placeholder: 'zap_verify_00000001',
    helpText:
      'Optional 16–100 character key (`A–Z`, `a–z`, `0–9`, `_`, `-`). Leave blank to use InboxFound automatic daily deduplication so retries replay at $0.00.',
  },
]);

const perform = async (
  z: ZObject,
  bundle: Bundle<Record<string, unknown>>,
): Promise<VerifyActionOutput> => {
  let normalized: { email: string; domain: string };
  let idempotencyKey: string | undefined;
  try {
    normalized = normalizeEmail(bundle.inputData.email);
    idempotencyKey = validateIdempotencyKey(bundle.inputData.idempotency_key);
  } catch (err) {
    throw new z.errors.Error(
      err instanceof Error ? err.message : 'Invalid Verify Email input.',
      'InvalidInputError',
      400,
    );
  }

  const upstreamStatusRaw =
    typeof bundle.inputData.upstream_status === 'string'
      ? bundle.inputData.upstream_status.trim()
      : '';
  const onlyCatchAllOrRisky = parseBooleanInput(
    bundle.inputData.only_catch_all_or_risky,
  );

  if (onlyCatchAllOrRisky) {
    const definiteUpstream = classifyUpstreamVerifyStatus(upstreamStatusRaw);
    if (definiteUpstream !== null) {
      return formatSkippedVerifyOutput(
        normalized.email,
        normalized.domain,
        definiteUpstream,
        upstreamStatusRaw,
      );
    }
  }

  const job = await submitAndWaitJob(
    z,
    'verify',
    { email: normalized.email },
    { idempotencyKey },
  );

  return formatVerifyJobOutput(job, upstreamStatusRaw || null);
};

const sample: VerifyActionOutput = {
  id: '00000000-0000-4000-8000-000000000002',
  job_id: '00000000-0000-4000-8000-000000000002',
  operation: 'verify',
  execution_state: 'complete',
  is_complete: true,
  pending: false,
  skipped: false,
  upstream_status: 'catch_all',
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
  billing: 'charged',
  billable: true,
  charged_micros: 2000,
  charged_usd: 0.002,
  rate_micros: 2000,
  rate_usd: 0.002,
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
};

export const verifyEmail = defineCreate({
  key: 'verify_email',
  noun: 'Email Verification',
  display: {
    label: 'Verify Email Address',
    description:
      'Live-verifies an email address including catch-all profile linkage. Supports Catch-All Second-Pass mode to short-circuit already-valid or already-invalid upstream rows locally at $0.00.',
  },
  operation: {
    inputFields,
    perform,
    sample,
    outputFields: [
      { key: 'id', label: 'ID', type: 'string' },
      { key: 'job_id', label: 'Job ID', type: 'string' },
      { key: 'operation', label: 'Operation', type: 'string' },
      { key: 'execution_state', label: 'Execution State', type: 'string' },
      { key: 'is_complete', label: 'Is Complete', type: 'boolean' },
      { key: 'pending', label: 'Still Pending', type: 'boolean' },
      { key: 'skipped', label: 'Locally Skipped ($0.00)', type: 'boolean' },
      { key: 'upstream_status', label: 'Upstream Status', type: 'string' },
      { key: 'email', label: 'Verified Email', type: 'string' },
      { key: 'status', label: 'Verification Status', type: 'string' },
      { key: 'reason', label: 'Verification Reason', type: 'string' },
      { key: 'provider', label: 'Mail Provider', type: 'string' },
      { key: 'domain', label: 'Domain', type: 'string' },
      { key: 'catch_all', label: 'Is Catch-All Domain', type: 'boolean' },
      { key: 'role', label: 'Is Role Address', type: 'boolean' },
      { key: 'free', label: 'Is Free Provider', type: 'boolean' },
      { key: 'disposable', label: 'Is Disposable Domain', type: 'boolean' },
      { key: 'retryable', label: 'Retryable', type: 'boolean' },
      { key: 'checked_at', label: 'Checked At', type: 'datetime' },
      { key: 'billing', label: 'Billing State', type: 'string' },
      { key: 'billable', label: 'Billable', type: 'boolean' },
      { key: 'charged_micros', label: 'Charged (Micros)', type: 'integer' },
      { key: 'charged_usd', label: 'Charged (USD)', type: 'number' },
      { key: 'rate_micros', label: 'Rate (Micros)', type: 'integer' },
      { key: 'rate_usd', label: 'Rate (USD)', type: 'number' },
    ],
  },
});

export default verifyEmail;
