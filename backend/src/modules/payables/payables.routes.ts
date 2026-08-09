import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../common/response.js';
import { prisma } from '../../config/database.config.js';
import { NotFoundError, BadRequestError } from '../../common/errors.js';

const router = Router();

// GET /api/v1/payables - List bills and payables
router.get('/', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const payables = await prisma.payable.findMany({
      where: { userId, deletedAt: null },
      orderBy: { dueDate: 'asc' },
    });

    const pendingTotal = payables
      .filter((p) => p.status === 'pending' || p.status === 'overdue')
      .reduce((sum, p) => sum + Number(p.amount), 0);

    sendSuccess(res, { payables, pendingTotal }, 'Payables listed successfully');
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/payables/:id - Get single payable by ID
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;

    const payable = await prisma.payable.findFirst({
      where: { id, userId, deletedAt: null },
      include: {
        payments: {
          orderBy: { paymentDate: 'desc' },
        },
      },
    });

    if (!payable) {
      throw new NotFoundError('Payable bill not found');
    }

    sendSuccess(res, payable, 'Payable bill fetched successfully');
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/payables - Create bill
router.post('/', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const { title, billerName, amount, currency, dueDate, frequency } = req.body;

    if (!title || typeof title !== 'string' || title.trim() === '') {
      throw new BadRequestError('Payable title is required');
    }

    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      throw new BadRequestError('Payable amount must be a positive number');
    }

    if (!dueDate) {
      throw new BadRequestError('Due date is required');
    }

    const payable = await prisma.payable.create({
      data: {
        userId,
        title: title.trim(),
        billerName: billerName ? String(billerName).trim() : title.trim(),
        amount: numAmount,
        currency: currency || 'USD',
        dueDate: new Date(dueDate),
        frequency: frequency || 'monthly',
        status: 'pending',
      },
    });

    sendSuccess(res, payable, 'Payable bill created successfully', 201);
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/payables/:id - Update payable bill
router.put('/:id', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const { title, billerName, amount, currency, dueDate, frequency, status } = req.body;

    const existing = await prisma.payable.findFirst({
      where: { id, userId, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundError('Payable bill not found');
    }

    let numAmount = Number(existing.amount);
    if (amount !== undefined) {
      const parsed = Number(amount);
      if (isNaN(parsed) || parsed <= 0) {
        throw new BadRequestError('Payable amount must be a positive number');
      }
      numAmount = parsed;
    }

    const updated = await prisma.payable.update({
      where: { id },
      data: {
        title: title !== undefined ? String(title).trim() : existing.title,
        billerName: billerName !== undefined ? String(billerName).trim() : existing.billerName,
        amount: numAmount,
        currency: currency !== undefined ? currency : existing.currency,
        dueDate: dueDate ? new Date(dueDate) : existing.dueDate,
        frequency: frequency !== undefined ? frequency : existing.frequency,
        status: status !== undefined ? status : existing.status,
      },
    });

    sendSuccess(res, updated, 'Payable bill updated successfully');
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/payables/:id/pay - Mark payable bill as paid (optionally linking account)
router.patch('/:id/pay', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const { accountId, notes } = req.body;

    const payable = await prisma.payable.findFirst({
      where: { id, userId, deletedAt: null },
    });

    if (!payable) {
      throw new NotFoundError('Payable bill not found');
    }

    let transactionId: string | undefined = undefined;

    // Optional account balance deduction & expense transaction generation
    if (accountId) {
      const account = await prisma.account.findFirst({
        where: { id: accountId, userId, deletedAt: null },
      });

      if (!account) {
        throw new NotFoundError('Payment account not found');
      }

      // Find or default Utilities/Bills Category
      const category = await prisma.category.findFirst({
        where: {
          OR: [
            { isSystem: true, name: { contains: 'Utilities', mode: 'insensitive' } },
            { isSystem: true, type: 'expense' },
          ],
        },
      });

      if (category) {
        const tx = await prisma.transaction.create({
          data: {
            userId,
            accountId,
            categoryId: category.id,
            amount: payable.amount,
            currency: payable.currency,
            type: 'expense',
            description: `Payment for bill: ${payable.title} (${payable.billerName})`,
            transactionDate: new Date(),
          },
        });
        transactionId = tx.id;

        // Deduct account balance
        await prisma.account.update({
          where: { id: accountId },
          data: { balance: { decrement: Number(payable.amount) } },
        });
      }
    }

    // Record PayablePayment
    await prisma.payablePayment.create({
      data: {
        payableId: id,
        transactionId: transactionId || null,
        amountPaid: payable.amount,
        paymentDate: new Date(),
        notes: notes || `Marked paid on ${new Date().toISOString().split('T')[0]}`,
      },
    });

    const updated = await prisma.payable.update({
      where: { id },
      data: { status: 'paid' },
      include: { payments: true },
    });

    sendSuccess(res, updated, 'Payable bill marked as paid successfully');
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/payables/:id/cancel - Mark payable bill as cancelled
router.patch('/:id/cancel', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;

    const payable = await prisma.payable.findFirst({
      where: { id, userId, deletedAt: null },
    });

    if (!payable) {
      throw new NotFoundError('Payable bill not found');
    }

    const updated = await prisma.payable.update({
      where: { id },
      data: { status: 'cancelled' },
    });

    sendSuccess(res, updated, 'Payable bill cancelled');
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/payables/:id - Delete payable bill
router.delete('/:id', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;

    const payable = await prisma.payable.findFirst({
      where: { id, userId, deletedAt: null },
    });

    if (!payable) {
      throw new NotFoundError('Payable bill not found');
    }

    await prisma.payable.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    sendSuccess(res, null, 'Payable deleted successfully');
  } catch (err) {
    next(err);
  }
});

export default router;
