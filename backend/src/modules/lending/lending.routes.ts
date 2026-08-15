import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../common/response.js';
import { prisma } from '../../config/database.config.js';
import { NotFoundError, BadRequestError, ForbiddenError } from '../../common/errors.js';

const router = Router();

// GET /api/v1/lending - List peer loans & repayments (Separated Ledgers)
router.get('/', authenticate, async (req, res, next) => {
  try {
    const userId = (req as any).user.id;

    const loans = await prisma.lendRequest.findMany({
      where: {
        OR: [
          { userId },
          { counterpartyId: userId },
        ],
        deletedAt: null,
      },
      include: {
        user: {
          select: { id: true, fullName: true, email: true },
        },
        counterpartyUser: {
          select: { id: true, fullName: true, email: true },
        },
        transactions: {
          orderBy: { paymentDate: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const enrichedLoans = loans.map((loan) => {
      const totalPaid = loan.transactions.reduce((sum, t) => sum + Number(t.amount), 0);
      const principal = Number(loan.principalAmount);
      const outstanding = Math.max(0, principal - totalPaid);
      const isInitiator = loan.userId === userId;

      // Determine effective direction relative to current user
      // If user is initiator: 'lent' means user lent money out; 'borrowed' means user borrowed.
      // If user is counterparty: 'lent' (by initiator) means user borrowed; 'borrowed' (by initiator) means user lent out.
      const effectiveDirection = isInitiator
        ? loan.type
        : loan.type === 'lent'
        ? 'borrowed'
        : 'lent';

      return {
        ...loan,
        principalAmount: principal,
        totalPaid,
        outstanding,
        isInitiator,
        effectiveDirection,
      };
    });

    // Separate Ledgers
    const lendingLedger = enrichedLoans.filter(
      (l) => l.effectiveDirection === 'lent'
    );

    const borrowingLedger = enrichedLoans.filter(
      (l) => l.effectiveDirection === 'borrowed'
    );

    const pendingActionRequired = enrichedLoans.filter(
      (l) => l.status === 'pending_acceptance' && l.counterpartyId === userId
    );

    const pendingOutgoing = enrichedLoans.filter(
      (l) => l.status === 'pending_acceptance' && l.userId === userId
    );

    // Summary Totals: Only count active / partially_settled loans towards active outstanding totals
    const totalLent = lendingLedger
      .filter((l) => ['active', 'partially_settled'].includes(l.status))
      .reduce((sum, l) => sum + l.outstanding, 0);

    const totalBorrowed = borrowingLedger
      .filter((l) => ['active', 'partially_settled'].includes(l.status))
      .reduce((sum, l) => sum + l.outstanding, 0);

    sendSuccess(
      res,
      {
        loans: enrichedLoans,
        lendingLedger,
        borrowingLedger,
        pendingApprovals: {
          actionRequired: pendingActionRequired,
          outgoingPending: pendingOutgoing,
        },
        summary: {
          totalLent,
          totalBorrowed,
        },
      },
      'Lending records fetched successfully'
    );
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/lending - Create new peer loan proposal
router.post('/', authenticate, async (req, res, next) => {
  try {
    const currentUser = (req as any).user;
    const userId = currentUser.id;
    const { counterpartyName, counterpartyContact, type, principalAmount, interestRate, dueDate, notes } = req.body;

    if (!counterpartyName || !counterpartyName.trim()) {
      throw new BadRequestError('Counterparty name is required');
    }

    const principal = Number(principalAmount);
    if (isNaN(principal) || principal <= 0) {
      throw new BadRequestError('Principal amount must be greater than zero');
    }

    // Counterparty lookup if contact email or identifier is provided
    let counterpartyId: string | null = null;
    let matchedCounterpartyUser = null;

    if (counterpartyContact && counterpartyContact.trim()) {
      const contactClean = counterpartyContact.trim();
      matchedCounterpartyUser = await prisma.user.findFirst({
        where: {
          OR: [
            { email: { equals: contactClean, mode: 'insensitive' } },
            { id: contactClean },
          ],
          deletedAt: null,
        },
      });

      if (matchedCounterpartyUser) {
        if (matchedCounterpartyUser.id === userId) {
          throw new BadRequestError('You cannot create a peer loan agreement with yourself');
        }
        counterpartyId = matchedCounterpartyUser.id;
      }
    }

    // If targeted at a registered Moneto user, proposal starts as PENDING_ACCEPTANCE.
    // If targeted at an external contact without a registered Moneto account, set as ACTIVE.
    const initialStatus = counterpartyId ? 'pending_acceptance' : 'active';

    const loan = await prisma.lendRequest.create({
      data: {
        userId,
        counterpartyId,
        counterpartyName: counterpartyName.trim(),
        counterpartyContact: counterpartyContact ? counterpartyContact.trim() : null,
        type: type === 'borrowed' ? 'borrowed' : 'lent',
        principalAmount: principal,
        interestRate: interestRate ? Number(interestRate) : 0.00,
        dueDate: dueDate ? new Date(dueDate) : null,
        notes: notes ? notes.trim() : null,
        status: initialStatus,
      },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        counterpartyUser: { select: { id: true, fullName: true, email: true } },
        transactions: true,
      },
    });

    // In-app Notification for intended counterparty
    if (counterpartyId && matchedCounterpartyUser) {
      const directionLabel = type === 'lent' ? 'lending' : 'borrowing';
      await prisma.notification.create({
        data: {
          userId: counterpartyId,
          title: 'New Peer Loan Proposal',
          message: `${currentUser.fullName || 'A Moneto user'} created a ${directionLabel} proposal for ₹${principal.toFixed(2)}. Please accept or reject.`,
          type: 'info',
          link: '/loans',
        },
      });
    }

    sendSuccess(res, loan, 'Loan proposal created successfully', 201);
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/lending/:id/accept - Counterparty accepts pending proposal
router.post('/:id/accept', authenticate, async (req, res, next) => {
  try {
    const currentUser = (req as any).user;
    const userId = currentUser.id;
    const { id } = req.params;

    const loan = await prisma.lendRequest.findFirst({
      where: { id, deletedAt: null },
    });

    if (!loan) {
      throw new NotFoundError('Loan proposal not found');
    }

    // Security: Only the intended counterparty can accept.
    // If current user is the initiator, reject with Forbidden.
    if (loan.userId === userId) {
      throw new ForbiddenError('Initiator cannot accept their own proposal. Only the intended counterparty can accept.');
    }

    if (loan.counterpartyId && loan.counterpartyId !== userId) {
      throw new ForbiddenError('You are not authorized to accept this loan proposal');
    }

    if (loan.status !== 'pending_acceptance') {
      throw new BadRequestError(`Cannot accept loan proposal with status '${loan.status}'`);
    }

    const updatedLoan = await prisma.lendRequest.update({
      where: { id },
      data: {
        counterpartyId: userId,
        status: 'active',
        acceptedAt: new Date(),
        acceptedById: userId,
      },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        counterpartyUser: { select: { id: true, fullName: true, email: true } },
        transactions: true,
      },
    });

    // Notification for proposal initiator
    await prisma.notification.create({
      data: {
        userId: loan.userId,
        title: 'Loan Proposal Accepted',
        message: `${currentUser.fullName || 'Your counterparty'} accepted your loan proposal for ₹${Number(loan.principalAmount).toFixed(2)}.`,
        type: 'info',
        link: '/loans',
      },
    });

    sendSuccess(res, updatedLoan, 'Loan proposal accepted successfully');
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/lending/:id/reject - Counterparty rejects pending proposal
router.post('/:id/reject', authenticate, async (req, res, next) => {
  try {
    const currentUser = (req as any).user;
    const userId = currentUser.id;
    const { id } = req.params;
    const { rejectionReason } = req.body;

    const loan = await prisma.lendRequest.findFirst({
      where: { id, deletedAt: null },
    });

    if (!loan) {
      throw new NotFoundError('Loan proposal not found');
    }

    if (loan.userId === userId) {
      throw new ForbiddenError('Initiator cannot reject their own proposal. Use cancel instead.');
    }

    if (loan.counterpartyId && loan.counterpartyId !== userId) {
      throw new ForbiddenError('Only the intended counterparty can reject this loan proposal');
    }

    if (loan.status !== 'pending_acceptance') {
      throw new BadRequestError(`Cannot reject loan proposal with status '${loan.status}'`);
    }

    const updatedLoan = await prisma.lendRequest.update({
      where: { id },
      data: {
        counterpartyId: userId,
        status: 'rejected',
        rejectedAt: new Date(),
        rejectedById: userId,
        rejectionReason: rejectionReason ? String(rejectionReason).trim() : null,
      },
    });

    // Notification for proposal initiator
    await prisma.notification.create({
      data: {
        userId: loan.userId,
        title: 'Loan Proposal Rejected',
        message: `${currentUser.fullName || 'Your counterparty'} rejected your loan proposal.`,
        type: 'warning',
        link: '/loans',
      },
    });

    sendSuccess(res, updatedLoan, 'Loan proposal rejected');
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/lending/:id/cancel - Initiator cancels pending proposal
router.post('/:id/cancel', authenticate, async (req, res, next) => {
  try {
    const currentUser = (req as any).user;
    const userId = currentUser.id;
    const { id } = req.params;

    const loan = await prisma.lendRequest.findFirst({
      where: { id, deletedAt: null },
    });

    if (!loan) {
      throw new NotFoundError('Loan proposal not found');
    }

    if (loan.userId !== userId) {
      throw new ForbiddenError('Only the proposal initiator can cancel this proposal');
    }

    if (loan.status !== 'pending_acceptance') {
      throw new BadRequestError(`Cannot cancel loan proposal with status '${loan.status}'`);
    }

    const updatedLoan = await prisma.lendRequest.update({
      where: { id },
      data: {
        status: 'cancelled',
        cancelledAt: new Date(),
      },
    });

    if (loan.counterpartyId) {
      await prisma.notification.create({
        data: {
          userId: loan.counterpartyId,
          title: 'Loan Proposal Cancelled',
          message: `${currentUser.fullName || 'The creator'} cancelled the pending loan proposal.`,
          type: 'info',
          link: '/loans',
        },
      });
    }

    sendSuccess(res, updatedLoan, 'Loan proposal cancelled successfully');
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/lending/:id/repay - Record partial repayment
router.post('/:id/repay', authenticate, async (req, res, next) => {
  try {
    const currentUser = (req as any).user;
    const userId = currentUser.id;
    const { id } = req.params;
    const { amount, notes } = req.body;

    const repayAmount = Number(amount);
    if (isNaN(repayAmount) || repayAmount <= 0) {
      throw new BadRequestError('Repayment amount must be greater than zero');
    }

    const loan = await prisma.lendRequest.findFirst({
      where: { id, deletedAt: null },
      include: { transactions: true },
    });

    if (!loan) {
      throw new NotFoundError('Loan record not found');
    }

    // Scoped User Isolation: User must be initiator or counterparty
    if (loan.userId !== userId && loan.counterpartyId !== userId) {
      throw new ForbiddenError('Unauthorized to record repayment for this loan agreement');
    }

    // Validate agreement lifecycle status
    if (['settled', 'rejected', 'cancelled', 'pending_acceptance'].includes(loan.status)) {
      throw new BadRequestError(`Repayment not allowed on loan agreement with status '${loan.status}'`);
    }

    // Calculate current outstanding balance
    const totalPaid = loan.transactions.reduce((sum, t) => sum + Number(t.amount), 0);
    const principal = Number(loan.principalAmount);
    const currentOutstanding = Math.max(0, principal - totalPaid);

    if (repayAmount > currentOutstanding + 0.001) {
      throw new BadRequestError(
        `Repayment amount (₹${repayAmount.toFixed(2)}) cannot exceed current outstanding balance (₹${currentOutstanding.toFixed(2)})`
      );
    }

    const newOutstanding = Math.max(0, currentOutstanding - repayAmount);
    const isFullySettled = newOutstanding <= 0.001;
    const newStatus = isFullySettled ? 'settled' : 'partially_settled';

    // Atomic DB Transaction
    const result = await prisma.$transaction(async (tx) => {
      const repayTx = await tx.lendTransaction.create({
        data: {
          lendRequestId: loan.id,
          amount: repayAmount,
          type: 'repayment',
          notes: notes ? String(notes).trim() : null,
          recordedById: userId,
        },
      });

      const updatedAgreement = await tx.lendRequest.update({
        where: { id },
        data: {
          status: newStatus,
        },
        include: {
          transactions: { orderBy: { paymentDate: 'desc' } },
        },
      });

      return { repayTx, updatedAgreement, newOutstanding };
    });

    // Notify the other party
    const recipientId = loan.userId === userId ? loan.counterpartyId : loan.userId;
    if (recipientId) {
      await prisma.notification.create({
        data: {
          userId: recipientId,
          title: 'Repayment Recorded',
          message: `A repayment of ₹${repayAmount.toFixed(2)} was recorded. Remaining outstanding: ₹${result.newOutstanding.toFixed(2)}.`,
          type: 'info',
          link: '/loans',
        },
      });
    }

    sendSuccess(
      res,
      {
        transaction: result.repayTx,
        loan: result.updatedAgreement,
        outstanding: result.newOutstanding,
      },
      'Repayment recorded successfully'
    );
  } catch (err) {
    next(err);
  }
});

export default router;
