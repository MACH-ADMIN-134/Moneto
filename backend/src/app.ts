import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';

import { env } from './config/env.config.js';
import { HELMET_CONFIG } from './config/security.config.js';
import { openApiSpec } from './config/swagger.config.js';
import { requestId } from './middleware/requestId.middleware.js';
import { globalRateLimiter } from './middleware/rateLimiter.middleware.js';
import { auditLogger } from './middleware/auditLogger.middleware.js';
import { errorHandler } from './middleware/errorHandler.middleware.js';

// Import Module Routers
import observabilityRoutes from './modules/observability/observability.routes.js';
import featureFlagsRoutes from './modules/feature-flags/featureFlags.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import usersRoutes from './modules/users/users.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';
import accountsRoutes from './modules/accounts/accounts.routes.js';
import categoriesRoutes from './modules/categories/categories.routes.js';
import transactionsRoutes from './modules/transactions/transactions.routes.js';
import budgetsRoutes from './modules/budgets/budgets.routes.js';
import payablesRoutes from './modules/payables/payables.routes.js';
import lendingRoutes from './modules/lending/lending.routes.js';
import investmentsRoutes from './modules/investments/investments.routes.js';
import goalsRoutes from './modules/goals/goals.routes.js';
import reportsRoutes from './modules/reports/reports.routes.js';
import settingsRoutes from './modules/settings/settings.routes.js';
import notificationsRoutes from './modules/notifications/notifications.routes.js';

const app = express();

/*
 * Moneto is commonly deployed behind Nginx.
 *
 * Trust exactly one reverse-proxy hop so Express can correctly
 * resolve the originating client IP from X-Forwarded-For.
 *
 * This is important for IP-based rate limiting.
 */
app.set('trust proxy', 1);

/*
 * Security & Request Correlation Middleware
 */
app.use(requestId);

app.use(
  helmet(HELMET_CONFIG)
);

const defaultCapacitorOrigins = [
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
];

const configuredOrigins = env.CORS_ORIGIN
  ? env.CORS_ORIGIN.split(',').map((o) => o.trim())
  : [];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (
        configuredOrigins.includes('*') ||
        configuredOrigins.includes(origin) ||
        defaultCapacitorOrigins.includes(origin)
      ) {
        return callback(null, true);
      }
      callback(new Error(`CORS error: Origin ${origin} not allowed`));
    },
    credentials: true,
  })
);

app.use(
  express.json({
    limit: '1mb',
  })
);

app.use(
  express.urlencoded({
    extended: true,
    limit: '1mb',
  })
);

/*
 * Audit all requests before rate-limiting.
 */
app.use(auditLogger);

/*
 * Mount health/observability routes.
 */
app.use(
  env.API_PREFIX,
  observabilityRoutes
);

/*
 * Feature flags and documentation are mounted before the
 * application-wide API limiter.
 */
app.use(
  `${env.API_PREFIX}/feature-flags`,
  featureFlagsRoutes
);

app.use(
  `${env.API_PREFIX}/docs`,
  swaggerUi.serve,
  swaggerUi.setup(openApiSpec)
);

/*
 * IMPORTANT:
 *
 * Authentication routes are mounted BEFORE the global limiter.
 *
 * This means:
 *
 * - Login/Register use authRateLimiter.
 * - Refresh uses refreshRateLimiter.
 * - Normal application traffic cannot consume the global bucket
 *   and lock the user out of login.
 */
app.use(
  `${env.API_PREFIX}/auth`,
  authRoutes
);

/*
 * Global API limiter applies to normal application APIs.
 */
app.use(
  globalRateLimiter
);

/*
 * Mount Application Module Routes
 */
app.use(
  `${env.API_PREFIX}/users`,
  usersRoutes
);

app.use(
  `${env.API_PREFIX}/dashboard`,
  dashboardRoutes
);

app.use(
  `${env.API_PREFIX}/accounts`,
  accountsRoutes
);

app.use(
  `${env.API_PREFIX}/categories`,
  categoriesRoutes
);

app.use(
  `${env.API_PREFIX}/transactions`,
  transactionsRoutes
);

app.use(
  `${env.API_PREFIX}/budgets`,
  budgetsRoutes
);

app.use(
  `${env.API_PREFIX}/payables`,
  payablesRoutes
);

app.use(
  `${env.API_PREFIX}/lending`,
  lendingRoutes
);

app.use(
  `${env.API_PREFIX}/investments`,
  investmentsRoutes
);

app.use(
  `${env.API_PREFIX}/goals`,
  goalsRoutes
);

app.use(
  `${env.API_PREFIX}/reports`,
  reportsRoutes
);

app.use(
  `${env.API_PREFIX}/settings`,
  settingsRoutes
);

app.use(
  `${env.API_PREFIX}/notifications`,
  notificationsRoutes
);

/*
 * Global 404 fallback.
 */
app.use('*', (_req, res) => {
  res.status(404).json({
    success: false,
    statusCode: 404,
    error: 'NotFound',
    message:
      'The requested API endpoint does not exist',
  });
});

/*
 * Global error boundary.
 */
app.use(errorHandler);

export default app;
