import {
  defineInputFields,
  defineSearch,
  type Bundle,
  type ZObject,
} from 'zapier-platform-core';
import {
  buildFindPayload,
  formatFindJobOutput,
  submitAndWaitJob,
  validateIdempotencyKey,
  type FindActionOutput,
} from '../lib/client';

const inputFields = defineInputFields([
  {
    key: 'full_name',
    label: 'Full Name',
    type: 'string',
    required: false,
    placeholder: 'Ada Lovelace',
    helpText:
      'Prospect full name (2–160 characters). Provide either Full Name OR First Name + Last Name below.',
  },
  {
    key: 'first_name',
    label: 'First Name',
    type: 'string',
    required: false,
    placeholder: 'Ada',
    helpText:
      'Prospect first name. Used together with Last Name when Full Name is blank.',
  },
  {
    key: 'last_name',
    label: 'Last Name',
    type: 'string',
    required: false,
    placeholder: 'Lovelace',
    helpText:
      'Prospect last name. Used together with First Name when Full Name is blank.',
  },
  {
    key: 'domain',
    label: 'Company Domain or Website URL',
    type: 'string',
    required: true,
    placeholder: 'https://www.example.com/about',
    helpText:
      'Bare company domain (e.g. `example.com`) or full website URL (`https://www.example.com/about?utm=zap`). Protocol, `www.`, paths, and query parameters are stripped automatically.',
  },
  {
    key: 'idempotency_key',
    label: 'Idempotency Key',
    type: 'string',
    required: false,
    placeholder: 'zap_lead_0000000001',
    helpText:
      'Optional 16–100 character key (`A–Z`, `a–z`, `0–9`, `_`, `-`). Leave blank to use InboxFound automatic daily deduplication so retries replay at $0.00.',
  },
]);

const perform = async (
  z: ZObject,
  bundle: Bundle<Record<string, unknown>>,
): Promise<FindActionOutput[]> => {
  let payload;
  let idempotencyKey: string | undefined;
  try {
    payload = buildFindPayload({
      full_name: bundle.inputData.full_name,
      first_name: bundle.inputData.first_name,
      last_name: bundle.inputData.last_name,
      domain: bundle.inputData.domain,
    });
    idempotencyKey = validateIdempotencyKey(bundle.inputData.idempotency_key);
  } catch (err) {
    throw new z.errors.Error(
      err instanceof Error ? err.message : 'Invalid Find Email input.',
      'InvalidInputError',
      400,
    );
  }

  const job = await submitAndWaitJob(z, 'find', payload, { idempotencyKey });
  return [formatFindJobOutput(job)];
};

const sample: FindActionOutput = {
  id: '00000000-0000-4000-8000-000000000001',
  job_id: '00000000-0000-4000-8000-000000000001',
  operation: 'find',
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
  role: false,
  free: false,
  disposable: false,
  billing: 'charged',
  billable: true,
  charged_micros: 8000,
  charged_usd: 0.008,
  rate_micros: 8000,
  rate_usd: 0.008,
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
};

export const findEmail = defineSearch({
  key: 'find_email',
  noun: 'Work Email',
  display: {
    label: 'Find Verified Work Email',
    description:
      'Finds and live-verifies a B2B work email address from a name and company domain or URL. Charged only when a verified email is found; misses and unknowns are $0.00.',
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
      { key: 'email', label: 'Verified Work Email', type: 'string' },
      { key: 'status', label: 'Find Status', type: 'string' },
      { key: 'reason', label: 'Reason', type: 'string' },
      { key: 'confidence', label: 'Confidence Tier', type: 'string' },
      { key: 'mailbox', label: 'Mailbox Status', type: 'string' },
      { key: 'provider', label: 'Mail Provider', type: 'string' },
      { key: 'domain', label: 'Resolved Domain', type: 'string' },
      { key: 'role', label: 'Is Role Address', type: 'boolean' },
      { key: 'free', label: 'Is Free Provider', type: 'boolean' },
      { key: 'disposable', label: 'Is Disposable Domain', type: 'boolean' },
      { key: 'billing', label: 'Billing State', type: 'string' },
      { key: 'billable', label: 'Billable', type: 'boolean' },
      { key: 'charged_micros', label: 'Charged (Micros)', type: 'integer' },
      { key: 'charged_usd', label: 'Charged (USD)', type: 'number' },
      { key: 'rate_micros', label: 'Rate (Micros)', type: 'integer' },
      { key: 'rate_usd', label: 'Rate (USD)', type: 'number' },
    ],
  },
});

export default findEmail;
