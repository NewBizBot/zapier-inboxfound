import {
  defineCreate,
  defineInputFields,
  type Bundle,
  type ZObject,
} from 'zapier-platform-core';
import {
  formatAccountOutput,
  getBaseUrl,
  type AccountBalanceOutput,
  type AccountSnapshot,
} from '../lib/client';

const inputFields = defineInputFields([]);

const perform = async (
  z: ZObject,
  _bundle: Bundle<Record<string, unknown>>,
): Promise<AccountBalanceOutput> => {
  const response = await z.request<AccountSnapshot>({
    url: `${getBaseUrl()}/api/v1/account`,
    method: 'GET',
  });

  if (!response.data || typeof response.data.id !== 'string') {
    throw new z.errors.Error(
      'Unexpected response from InboxFound /api/v1/account.',
      'UnexpectedResponseError',
      response.status,
    );
  }

  return formatAccountOutput(response.data);
};

const sample: AccountBalanceOutput = {
  id: '00000000-0000-4000-8000-000000000099',
  account_id: '00000000-0000-4000-8000-000000000099',
  currency: 'USD',
  available_usd: 4,
  purchased_usd: 0,
  reserved_usd: 0,
  available_micros: 4000000,
  purchased_micros: 0,
  reserved_micros: 0,
  estimated_finds: 500,
  estimated_verifies: 2000,
  find_rate_usd: 0.008,
  verify_rate_usd: 0.002,
  find_rate_micros: 8000,
  verify_rate_micros: 2000,
  find_charging_enabled: true,
  scopes: ['find', 'verify'],
  auto_top_up_enabled: false,
  checked_at: '2026-12-11T12:00:00.000Z',
};

export const checkBalance = defineCreate({
  key: 'check_balance',
  noun: 'Account Balance',
  display: {
    label: 'Check Account Balance',
    description:
      'Checks your live InboxFound prepaid USD balance, estimated remaining finds and verifications, current rates, and API key scopes at $0.00.',
  },
  operation: {
    inputFields,
    perform,
    sample,
    outputFields: [
      { key: 'id', label: 'ID', type: 'string' },
      { key: 'account_id', label: 'Account ID', type: 'string' },
      { key: 'currency', label: 'Currency', type: 'string' },
      { key: 'available_usd', label: 'Available Balance (USD)', type: 'number' },
      { key: 'purchased_usd', label: 'Purchased Balance (USD)', type: 'number' },
      { key: 'reserved_usd', label: 'Reserved Balance (USD)', type: 'number' },
      {
        key: 'available_micros',
        label: 'Available Balance (Micros)',
        type: 'integer',
      },
      {
        key: 'purchased_micros',
        label: 'Purchased Balance (Micros)',
        type: 'integer',
      },
      {
        key: 'reserved_micros',
        label: 'Reserved Balance (Micros)',
        type: 'integer',
      },
      {
        key: 'estimated_finds',
        label: 'Estimated Remaining Finds',
        type: 'integer',
      },
      {
        key: 'estimated_verifies',
        label: 'Estimated Remaining Verifications',
        type: 'integer',
      },
      { key: 'find_rate_usd', label: 'Find Rate (USD)', type: 'number' },
      { key: 'verify_rate_usd', label: 'Verify Rate (USD)', type: 'number' },
      { key: 'find_rate_micros', label: 'Find Rate (Micros)', type: 'integer' },
      {
        key: 'verify_rate_micros',
        label: 'Verify Rate (Micros)',
        type: 'integer',
      },
      {
        key: 'find_charging_enabled',
        label: 'Find Charging Enabled',
        type: 'boolean',
      },
      { key: 'scopes', label: 'API Key Scopes', type: 'string', list: true },
      {
        key: 'auto_top_up_enabled',
        label: 'Auto Top-Up Enabled',
        type: 'boolean',
      },
      { key: 'checked_at', label: 'Checked At', type: 'datetime' },
    ],
  },
});

export default checkBalance;
