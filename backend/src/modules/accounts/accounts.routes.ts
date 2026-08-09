import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../common/response.js';
import { prisma } from '../../config/database.config.js';
import { NotFoundError, BadRequestError } from '../../common/errors.js';

const router = Router();

// GET /api/v1/accounts - List user accounts
router.get('/', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const accounts = await prisma.account.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    const netBalance = accounts.reduce((acc, curr) => acc + Number(curr.balance), 0);

    sendSuccess(res, { accounts, netBalance }, 'Accounts fetched successfully');
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/accounts/:id - Get single account by ID
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;

    const account = await prisma.account.findFirst({
      where: { id, userId, deletedAt: null },
    });

    if (!account) {
      throw new NotFoundError('Account not found');
    }

    sendSuccess(res, account, 'Account fetched successfully');
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/accounts - Create new account
router.post('/', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const { name, type, balance, currency, institution, accountNumber } = req.body;

    if (!name || typeof name !== 'string' || name.trim() === '') {
      throw new BadRequestError('Account name is required');
    }

    const numBalance = balance !== undefined ? Number(balance) : 0;
    if (isNaN(numBalance)) {
      throw new BadRequestError('Invalid initial balance amount');
    }

    const account = await prisma.account.create({
      data: {
        userId,
        name: name.trim(),
        type: type || 'checking',
        balance: numBalance,
        currency: currency || 'INR',
        institution,
        accountNumber,
      },
    });

    sendSuccess(res, account, 'Account created successfully', 201);
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/accounts/:id - Update account
router.put('/:id', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const { name, type, balance, currency, institution, accountNumber } = req.body;

    const existing = await prisma.account.findFirst({
      where: { id, userId, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundError('Account not found');
    }

    let numBalance = existing.balance;
    if (balance !== undefined) {
      const parsed = Number(balance);
      if (isNaN(parsed)) {
        throw new BadRequestError('Invalid balance amount');
      }
      numBalance = parsed as any;
    }

    const updated = await prisma.account.update({
      where: { id },
      data: {
        name: name !== undefined ? String(name).trim() : existing.name,
        type: type !== undefined ? type : existing.type,
        balance: numBalance,
        currency: currency !== undefined ? currency : existing.currency,
        institution: institution !== undefined ? institution : existing.institution,
        accountNumber: accountNumber !== undefined ? accountNumber : existing.accountNumber,
      },
    });

    sendSuccess(res, updated, 'Account updated successfully');
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/accounts/:id - Soft delete account
router.delete('/:id', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;

    const existing = await prisma.account.findFirst({
      where: { id, userId, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundError('Account not found');
    }

    await prisma.account.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    sendSuccess(res, null, 'Account deleted successfully');
  } catch (err) {
    next(err);
  }
});

export default router;
