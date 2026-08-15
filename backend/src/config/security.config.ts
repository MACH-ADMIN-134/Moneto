import { HelmetOptions } from 'helmet';

export const HELMET_CONFIG: HelmetOptions = {
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: [
        "'self'",
        "'unsafe-inline'",
        'https://fonts.googleapis.com',
      ],
      fontSrc: [
        "'self'",
        'https://fonts.gstatic.com',
      ],
      imgSrc: [
        "'self'",
        'data:',
        'https:',
      ],
      connectSrc: ["'self'"],
    },
  },

  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },

  frameguard: {
    action: 'deny',
  },

  noSniff: true,

  referrerPolicy: {
    policy: 'no-referrer-when-downgrade',
  },
};

export const ARGON2_CONFIG = {
  type: 2,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4,
} as const;

/*
 * Application/API protection.
 *
 * 300 requests per 15 minutes is significantly safer for
 * Moneto's current UI behavior than the previous 100/15m,
 * while still providing broad protection against accidental
 * request floods.
 *
 * Authentication endpoints are mounted before this limiter
 * and have their own dedicated limiters.
 */
export const RATE_LIMIT_CONFIG = {
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
} as const;

/*
 * Login + registration protection.
 */
export const AUTH_RATE_LIMIT_CONFIG = {
  windowMs: 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    statusCode: 429,
    error: 'Too Many Requests',
    message:
      'Too many authentication attempts. Please try again after 60 seconds.',
  },
} as const;

/*
 * Refresh-token protection.
 *
 * The frontend uses a single-flight refresh mechanism, so this
 * limit is comfortably above normal application behavior while
 * still preventing uncontrolled refresh abuse.
 */
export const REFRESH_RATE_LIMIT_CONFIG = {
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    statusCode: 429,
    error: 'Too Many Requests',
    message:
      'Too many token refresh requests. Please try again shortly.',
  },
} as const;
