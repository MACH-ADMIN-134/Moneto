import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../common/response.js';
import { prisma } from '../../config/database.config.js';
import { NotFoundError, BadRequestError, ForbiddenError } from '../../common/errors.js';

const router = Router();

// GET /api/v1/categories - List system and user categories
router.get('/', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const categories = await prisma.category.findMany({
      where: {
        OR: [
          { isSystem: true },
          { userId },
        ],
        deletedAt: null,
      },
      orderBy: { name: 'asc' },
    });

    sendSuccess(res, categories, 'Categories listed successfully');
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/categories/:id - Get single category by ID
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;

    const category = await prisma.category.findFirst({
      where: {
        id,
        deletedAt: null,
        OR: [{ isSystem: true }, { userId }],
      },
    });

    if (!category) {
      throw new NotFoundError('Category not found');
    }

    sendSuccess(res, category, 'Category fetched successfully');
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/categories - Create custom category
router.post('/', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const { name, type, icon, color } = req.body;

    if (!name || typeof name !== 'string' || name.trim() === '') {
      throw new BadRequestError('Category name is required');
    }

    const category = await prisma.category.create({
      data: {
        userId,
        name: name.trim(),
        type: type || 'expense',
        icon: icon || 'folder',
        color: color || '#10B981',
        isSystem: false,
      },
    });

    sendSuccess(res, category, 'Category created successfully', 201);
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/categories/:id - Update custom category
router.put('/:id', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const { name, type, icon, color } = req.body;

    const existing = await prisma.category.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundError('Category not found');
    }

    if (existing.isSystem || existing.userId !== userId) {
      throw new ForbiddenError('System or foreign reference categories cannot be modified');
    }

    const updated = await prisma.category.update({
      where: { id },
      data: {
        name: name !== undefined ? String(name).trim() : existing.name,
        type: type !== undefined ? type : existing.type,
        icon: icon !== undefined ? icon : existing.icon,
        color: color !== undefined ? color : existing.color,
      },
    });

    sendSuccess(res, updated, 'Category updated successfully');
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/categories/:id - Soft delete custom category
router.delete('/:id', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;

    const existing = await prisma.category.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundError('Category not found');
    }

    if (existing.isSystem || existing.userId !== userId) {
      throw new ForbiddenError('System or foreign reference categories cannot be deleted');
    }

    await prisma.category.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    sendSuccess(res, null, 'Category deleted successfully');
  } catch (err) {
    next(err);
  }
});

export default router;
