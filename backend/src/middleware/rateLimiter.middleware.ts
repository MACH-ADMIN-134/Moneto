import rateLimit from 'express-rate-limit';
import {
  RATE_LIMIT_CONFIG,
  AUTH_RATE_LIMIT_CONFIG,
  REFRESH_RATE_LIMIT_CONFIG,
} from '../config/security.config.js';

export const globalRateLimiter =
  rateLimit({
    ...RATE_LIMIT_CONFIG,

    message: {
      success: false,
      statusCode: 429,
      error: 'Too Many Requests',
      message:
        'Global API rate limit exceeded. Please slow down requests and try again shortly.',
    },
  });

export const authRateLimiter =
  rateLimit(
    AUTH_RATE_LIMIT_CONFIG
  );

export const refreshRateLimiter =
  rateLimit(
    REFRESH_RATE_LIMIT_CONFIG
  );
