import {
  defineCreate,
  defineInputFields,
  type Bundle,
  type ZObject,
} from 'zapier-platform-core';
import {
  fetchJobWithWait,
  formatJobStatusOutput,
  parseBooleanInput,
  type FindActionOutput,
  type VerifyActionOutput,
} from '../lib/client';

const inputFields = defineInputFields([
  {
    key: 'job_id',
    label: 'Job ID',
    type: 'string',
    required: true,
    placeholder: '00000000-0000-4000-8000-000000000002',
    helpText:
      'The `job_id` returned by Find Work Email or Verify Email Address when `pending` is `true` (common on catch-all domains, which average ~89s). Always $0.00 to poll.',
  },
  {
    key: 'wait',
    label: 'Wait Up to 25 Seconds for Completion',
    type: 'boolean',
    required: false,
    default: 'true',
    helpText:
      'When enabled, holds the request up to 25 seconds server-side so settling catch-all jobs return completed on the first check.',
  },
  {
    key: 'retry_pending',
    label: 'Return HTTP 408 If Still Running (for Zapier Auto-Retry)',
    type: 'boolean',
    required: false,
    default: 'false',
    helpText:
      'Optional. When enabled and the job is still running after the wait window, returns HTTP 408 so Zapier retry policies can re-check automatically.',
  },
]);

const perform = async (
  z: ZObject,
  bundle: Bundle<Record<string, unknown>>,
): Promise<FindActionOutput | VerifyActionOutput> => {
  const jobId = typeof bundle.inputData.job_id === 'string' ? bundle.inputData.job_id : '';
  const wait =
    bundle.inputData.wait === undefined
      ? true
      : parseBooleanInput(bundle.inputData.wait);
  const retryPending = parseBooleanInput(bundle.inputData.retry_pending);

  const job = await fetchJobWithWait(z, jobId, { wait, retryPending });
  return formatJobStatusOutput(job);
};

const sample: VerifyActionOutput = {
  id: '00000000-0000-4000-8000-000000000002',
  job_id: '00000000-0000-4000-8000-000000000002',
  operation: 'verify',
  execution_state: 'complete',
  is_complete: true,
  pending: false,
  skipped: false,
  upstream_status: null,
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

export const getJob = defineCreate({
  key: 'get_job',
  noun: 'Job Result',
  display: {
    label: 'Get Job Result',
    description:
      'Retrieves the settled verdict for a previously submitted Find or Verify job ($0.00). Chain after Delay by Zapier when a catch-all check returns `pending: true`.',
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
      { key: 'email', label: 'Email', type: 'string' },
      { key: 'status', label: 'Result Status', type: 'string' },
      { key: 'reason', label: 'Result Reason', type: 'string' },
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

export default getJob;
