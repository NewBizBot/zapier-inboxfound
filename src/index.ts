import { defineApp, version as platformVersion } from 'zapier-platform-core';
import {
  authentication,
  handleHttpErrors,
  includeAuthHeaders,
} from './authentication';
import { checkBalance } from './creates/check_balance';
import { getJob } from './creates/get_job';
import { verifyEmail } from './creates/verify_email';
import { APP_VERSION } from './lib/client';
import { findEmail } from './searches/find_email';

const App = defineApp({
  version: APP_VERSION,
  platformVersion,
  flags: {
    // Allow our afterResponse middleware to inspect 429 bodies (rate_limit_exceeded
    // vs job_capacity_limit) and Retry-After before throwing ThrottledError.
    throwForThrottlingEarly: false,
  },
  authentication,
  beforeRequest: [includeAuthHeaders],
  afterResponse: [handleHttpErrors],
  triggers: {},
  searches: {
    [findEmail.key]: findEmail,
  },
  creates: {
    [verifyEmail.key]: verifyEmail,
    [getJob.key]: getJob,
    [checkBalance.key]: checkBalance,
  },
});

export = App;
