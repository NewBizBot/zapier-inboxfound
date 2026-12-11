import type {
  AfterResponseMiddleware,
  BeforeRequestMiddleware,
  Bundle,
  HttpResponse,
  ZObject,
} from 'zapier-platform-core';
import {
  BILLING_URL,
  KEYS_URL,
  USER_AGENT,
  formatAccountOutput,
  formatUsd,
  getBaseUrl,
  microsToUsd,
  type AccountBalanceOutput,
  type AccountSnapshot,
} from './lib/client';

interface ApiErrorBody {
  error?: string;
  requestId?: string;
}

function readErrorBody(response: HttpResponse): ApiErrorBody {
  const data = response.data as unknown;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const rec = data as Record<string, unknown>;
    return {
      error: typeof rec.error === 'string' ? rec.error : undefined,
      requestId: typeof rec.requestId === 'string' ? rec.requestId : undefined,
    };
  }
  return {};
}

function readHeader(response: HttpResponse, name: string): string | undefined {
  if (typeof response.getHeader === 'function') {
    const val = response.getHeader(name);
    if (val) return val;
  }
  const headers = response.headers as
    | { get?: (key: string) => string | null }
    | undefined;
  if (headers && typeof headers.get === 'function') {
    return headers.get(name) ?? undefined;
  }
  return undefined;
}

function parseRetryAfterSeconds(response: HttpResponse): number | undefined {
  const raw = readHeader(response, 'retry-after');
  if (!raw) return undefined;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return Math.min(parsed, 3600);
}

function setHeaderCaseInsensitive(
  headers: Record<string, string>,
  name: string,
  value: string,
): void {
  const target = name.toLowerCase();
  for (const existingKey of Object.keys(headers)) {
    if (existingKey.toLowerCase() === target && existingKey !== name) {
      delete headers[existingKey];
    }
  }
  headers[name] = value;
}

/**
 * Attach Bearer API key authentication, JSON accept header, and integration
 * User-Agent to every outbound InboxFound API request.
 */
export const includeAuthHeaders: BeforeRequestMiddleware = (
  request,
  _z,
  bundle,
) => {
  request.headers = request.headers ?? {};
  setHeaderCaseInsensitive(request.headers, 'Accept', 'application/json');
  setHeaderCaseInsensitive(request.headers, 'User-Agent', USER_AGENT);

  const apiKey = bundle.authData?.apiKey?.trim();
  if (apiKey) {
    setHeaderCaseInsensitive(
      request.headers,
      'Authorization',
      `Bearer ${apiKey}`,
    );
  }

  return request;
};

/**
 * Map InboxFound HTTP error responses (`401`, `402`, `429`, `403`, `4xx`, `5xx`)
 * to Zapier-native error classes with actionable recovery guidance.
 */
export const handleHttpErrors: AfterResponseMiddleware = (response, z) => {
  if (response.status >= 200 && response.status < 300) {
    return response;
  }

  const { error: code, requestId } = readErrorBody(response);
  const refSuffix = requestId ? ` (Request ID: ${requestId})` : '';

  if (response.status === 401) {
    const detail =
      code === 'valid_api_key_required'
        ? 'Missing or malformed InboxFound API key (expected an `ak_...` key).'
        : 'Your InboxFound API key is invalid or has been revoked.';
    throw new z.errors.RefreshAuthError(
      `${detail} Check or regenerate your key at ${KEYS_URL}.${refSuffix}`,
    );
  }

  if (response.status === 402) {
    throw new z.errors.Error(
      `Insufficient InboxFound credits to run this lookup. Top up your prepaid balance at ${BILLING_URL} and retry.${refSuffix}`,
      'InsufficientCreditsError',
      402,
    );
  }

  if (response.status === 429) {
    const retryAfter = parseRetryAfterSeconds(response);
    const waitHint = retryAfter
      ? ` Retry after ${retryAfter} seconds.`
      : ' Please retry shortly.';
    const reason =
      code === 'job_capacity_limit'
        ? 'InboxFound concurrent job capacity limit reached for this account.'
        : 'InboxFound API rate limit exceeded.';
    throw new z.errors.ThrottledError(
      `${reason}${waitHint}${refSuffix}`,
      retryAfter,
    );
  }

  if (response.status === 403) {
    if (code === 'key_scope_denied') {
      throw new z.errors.Error(
        `Your InboxFound API key does not have permission for this operation. Create a key with both find and verify scopes at ${KEYS_URL}.${refSuffix}`,
        'KeyScopeDeniedError',
        403,
      );
    }
    if (code === 'payment_reconciliation_hold') {
      throw new z.errors.Error(
        `Your InboxFound account has a billing hold. Review your billing status at ${BILLING_URL}.${refSuffix}`,
        'AccountHoldError',
        403,
      );
    }
    throw new z.errors.Error(
      `InboxFound account is currently unavailable (${code ?? 'forbidden'}).${refSuffix}`,
      'ForbiddenError',
      403,
    );
  }

  if (response.status === 409 && code === 'idempotency_conflict') {
    throw new z.errors.Error(
      `Idempotency key conflict: this Idempotency Key was already used with different lookup inputs. Use a unique key per distinct lookup or leave it blank for automatic daily deduplication.${refSuffix}`,
      'IdempotencyConflictError',
      409,
    );
  }

  if (response.status === 400) {
    const friendlyMap: Record<string, string> = {
      invalid_domain:
        'Invalid company domain or URL. Provide a valid domain such as "vercel.com".',
      invalid_email: 'Invalid email address format.',
      invalid_name: 'Name must be between 2 and 160 characters.',
      invalid_first_name: 'First Name is required and must be 80 characters or fewer.',
      invalid_last_name: 'Last Name is required and must be 80 characters or fewer.',
      personal_provider_find_not_supported:
        'InboxFound Find only supports B2B company domains (personal email providers like gmail.com and disposable domains are not supported).',
      idempotency_key_required_16_to_100_characters:
        'Idempotency Key must be 16–100 characters using only letters, numbers, underscores, and hyphens.',
    };
    const msg =
      (code && friendlyMap[code]) ??
      `InboxFound rejected the request (${code ?? 'bad_request'}).`;
    throw new z.errors.Error(`${msg}${refSuffix}`, code ?? 'BadRequestError', 400);
  }

  if (response.status >= 500) {
    throw new z.errors.Error(
      `InboxFound is temporarily unavailable (HTTP ${response.status}${code ? `: ${code}` : ''}). Please retry shortly.${refSuffix}`,
      'ServerError',
      response.status,
    );
  }

  throw new z.errors.Error(
    `InboxFound API returned HTTP ${response.status}${code ? ` (${code})` : ''}.${refSuffix}`,
    code ?? 'ApiError',
    response.status,
  );
};

export const testAuth = async (
  z: ZObject,
  bundle: Bundle,
): Promise<AccountBalanceOutput> => {
  const apiKey = bundle.authData?.apiKey?.trim();
  if (!apiKey) {
    throw new z.errors.RefreshAuthError(
      `Please enter your InboxFound API key from ${KEYS_URL}.`,
    );
  }

  const response = await z.request<AccountSnapshot>({
    url: `${getBaseUrl()}/api/v1/account`,
    method: 'GET',
  });

  if (!response.data || typeof response.data.id !== 'string') {
    throw new z.errors.Error(
      'Unable to verify InboxFound account details from /api/v1/account.',
      'InvalidAccountResponse',
      response.status,
    );
  }

  return formatAccountOutput(response.data);
};

export const getConnectionLabel = async (
  _z: ZObject,
  bundle: Bundle<Record<string, unknown>>,
): Promise<string> => {
  const data = bundle.inputData ?? {};
  const rawId =
    typeof data.account_id === 'string'
      ? data.account_id
      : typeof data.id === 'string'
        ? data.id
        : '';
  const shortId = rawId ? rawId.slice(0, 8) : '';

  let balanceUsd: number | null = null;
  if (typeof data.available_usd === 'number' && Number.isFinite(data.available_usd)) {
    balanceUsd = data.available_usd;
  } else if (
    typeof data.availableMicros === 'number' &&
    Number.isFinite(data.availableMicros)
  ) {
    balanceUsd = microsToUsd(data.availableMicros);
  }

  const parts: string[] = [];
  if (balanceUsd !== null) {
    parts.push(formatUsd(balanceUsd));
  }
  if (shortId) {
    parts.push(`acct ${shortId}`);
  }

  return parts.length > 0 ? `InboxFound (${parts.join(' · ')})` : 'InboxFound';
};

export const authentication = {
  type: 'custom' as const,
  fields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password' as const,
      required: true,
      placeholder: 'ak_live_...',
      helpText: `Create or copy your InboxFound API key at [inboxfound.com/app/keys](${KEYS_URL}). Select both \`find\` and \`verify\` scopes to enable all actions.`,
    },
  ],
  test: testAuth,
  connectionLabel: getConnectionLabel,
  customConfig: {},
};
