import { Router } from 'express';
import { AuthController } from './auth.controller.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import {
  authRateLimiter,
  refreshRateLimiter,
} from '../../middleware/rateLimiter.middleware.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import {
  registerSchema,
  loginSchema,
  refreshTokenSchema,
} from './auth.schema.js';

const router = Router();
const controller =
  new AuthController();

/*
 * Login and registration are deliberately strict.
 */
router.post(
  '/register',
  authRateLimiter,
  validateRequest(registerSchema),
  (req, res, next) =>
    controller.register(
      req,
      res,
      next
    )
);

router.post(
  '/login',
  authRateLimiter,
  validateRequest(loginSchema),
  (req, res, next) =>
    controller.login(
      req,
      res,
      next
    )
);

/*
 * Refresh has its own limiter because access-token expiration
 * can legitimately cause refresh traffic.
 */
router.post(
  '/refresh',
  refreshRateLimiter,
  validateRequest(refreshTokenSchema),
  (req, res, next) =>
    controller.refreshToken(
      req,
      res,
      next
    )
);

router.get(
  '/me',
  authenticate,
  (req, res, next) =>
    controller.getMe(
      req,
      res,
      next
    )
);

router.post(
  '/logout',
  authenticate,
  (req, res, next) =>
    controller.logout(
      req,
      res,
      next
    )
);

export default router;
