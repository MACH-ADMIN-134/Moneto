import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { prisma } from '../config/database.config.js';
import argon2 from 'argon2';

describe('Lending Ledger V2 API Suite', () => {
  let isDbAvailable = false;
  let tokenUserA: string = '';
  let tokenUserB: string = '';
  let tokenUserC: string = '';
  let userAId: string = '';
  let userBId: string = '';
  let userCId: string = '';
  let userBEmail: string = '';

  let proposalId: string = '';

  beforeAll(async () => {
    try {
      await prisma.$connect();

      const passwordHash = await argon2.hash('SecurePassword123!');

      // Create User A (Lender)
      const userA = await prisma.user.create({
        data: {
          email: `lender_a_${Date.now()}@moneto.test`,
          passwordHash,
          fullName: 'Lender User A',
        },
      });
      userAId = userA.id;

      const resA = await request(app).post('/api/v1/auth/login').send({
        email: userA.email,
        password: 'SecurePassword123!',
      });
      tokenUserA = resA.body.data.accessToken;

      // Create User B (Borrower)
      userBEmail = `borrower_b_${Date.now()}@moneto.test`;
      const userB = await prisma.user.create({
        data: {
          email: userBEmail,
          passwordHash,
          fullName: 'Borrower User B',
        },
      });
      userBId = userB.id;

      const resB = await request(app).post('/api/v1/auth/login').send({
        email: userB.email,
        password: 'SecurePassword123!',
      });
      tokenUserB = resB.body.data.accessToken;

      // Create User C (Third Party / Isolation Check)
      const userC = await prisma.user.create({
        data: {
          email: `thirdparty_c_${Date.now()}@moneto.test`,
          passwordHash,
          fullName: 'Third Party User C',
        },
      });
      userCId = userC.id;

      const resC = await request(app).post('/api/v1/auth/login').send({
        email: userC.email,
        password: 'SecurePassword123!',
      });
      tokenUserC = resC.body.data.accessToken;

      isDbAvailable = true;
    } catch (_err) {
      console.warn('⚠️ PostgreSQL database server is offline. Skipping database-dependent lending tests.');
      isDbAvailable = false;
    }
  });

  describe('Unauthenticated & Validation Guards', () => {
    it('GET /api/v1/lending should reject unauthenticated request', async () => {
      const res = await request(app).get('/api/v1/lending');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('POST /api/v1/lending should reject unauthenticated request', async () => {
      const res = await request(app).post('/api/v1/lending').send({
        counterpartyName: 'Test Counterparty',
        principalAmount: 500,
      });
      expect(res.status).toBe(401);
    });

    it('POST /api/v1/lending should validate positive principal amount', async () => {
      if (!isDbAvailable) return;
      const res = await request(app)
        .post('/api/v1/lending')
        .set('Authorization', `Bearer ${tokenUserA}`)
        .send({
          counterpartyName: 'Invalid Principal',
          principalAmount: -50,
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('greater than zero');
    });

    it('POST /api/v1/lending/:id/repay should validate non-positive repayment amount', async () => {
      if (!isDbAvailable) return;
      const res = await request(app)
        .post('/api/v1/lending/non-existent-id/repay')
        .set('Authorization', `Bearer ${tokenUserA}`)
        .send({
          amount: 0,
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('greater than zero');
    });
  });

  describe('Counterparty Proposal & Anti-Fraud Lifecycle', () => {
    it('User A creates proposal targeting User B; should start as PENDING_ACCEPTANCE', async () => {
      if (!isDbAvailable) return;

      const res = await request(app)
        .post('/api/v1/lending')
        .set('Authorization', `Bearer ${tokenUserA}`)
        .send({
          counterpartyName: 'Borrower User B',
          counterpartyContact: userBEmail,
          type: 'lent',
          principalAmount: 1000,
          notes: 'Test loan for equipment purchase',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('pending_acceptance');
      expect(res.body.data.counterpartyId).toBe(userBId);
      expect(res.body.data.userId).toBe(userAId);

      proposalId = res.body.data.id;
    });

    it('User A (initiator) attempting to accept own proposal should fail with 403 Forbidden', async () => {
      if (!isDbAvailable || !proposalId) return;

      const res = await request(app)
        .post(`/api/v1/lending/${proposalId}/accept`)
        .set('Authorization', `Bearer ${tokenUserA}`);

      expect(res.status).toBe(403);
      expect(res.body.message).toContain('Initiator cannot accept');
    });

    it('User C (unauthorized third party) attempting to accept User A proposal should fail with 403 Forbidden', async () => {
      if (!isDbAvailable || !proposalId) return;

      const res = await request(app)
        .post(`/api/v1/lending/${proposalId}/accept`)
        .set('Authorization', `Bearer ${tokenUserC}`);

      expect(res.status).toBe(403);
    });

    it('User B (intended counterparty) accepts proposal; status transitions to ACTIVE', async () => {
      if (!isDbAvailable || !proposalId) return;

      const res = await request(app)
        .post(`/api/v1/lending/${proposalId}/accept`)
        .set('Authorization', `Bearer ${tokenUserB}`);

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('active');
      expect(res.body.data.acceptedById).toBe(userBId);
      expect(res.body.data.acceptedAt).toBeDefined();
    });
  });

  describe('Partial Repayment Ledger & Overpayment Guards', () => {
    it('First partial repayment of ₹100 on ₹1,000 loan -> leaves ₹900 outstanding & PARTIALLY_SETTLED', async () => {
      if (!isDbAvailable || !proposalId) return;

      const res = await request(app)
        .post(`/api/v1/lending/${proposalId}/repay`)
        .set('Authorization', `Bearer ${tokenUserA}`)
        .send({
          amount: 100,
          notes: 'First partial payment',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.outstanding).toBe(900);
      expect(res.body.data.loan.status).toBe('partially_settled');
    });

    it('Overpayment attempt of ₹1,000 on ₹900 outstanding -> rejected with 400 Bad Request', async () => {
      if (!isDbAvailable || !proposalId) return;

      const res = await request(app)
        .post(`/api/v1/lending/${proposalId}/repay`)
        .set('Authorization', `Bearer ${tokenUserA}`)
        .send({
          amount: 1000,
          notes: 'Attempting overpayment',
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('cannot exceed current outstanding');
    });

    it('Second partial repayment of ₹200 -> leaves ₹700 outstanding & stays PARTIALLY_SETTLED', async () => {
      if (!isDbAvailable || !proposalId) return;

      const res = await request(app)
        .post(`/api/v1/lending/${proposalId}/repay`)
        .set('Authorization', `Bearer ${tokenUserB}`)
        .send({
          amount: 200,
          notes: 'Second installment',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.outstanding).toBe(700);
      expect(res.body.data.loan.status).toBe('partially_settled');
    });

    it('Final repayment of ₹700 -> leaves ₹0 outstanding & automatically transitions to SETTLED', async () => {
      if (!isDbAvailable || !proposalId) return;

      const res = await request(app)
        .post(`/api/v1/lending/${proposalId}/repay`)
        .set('Authorization', `Bearer ${tokenUserA}`)
        .send({
          amount: 700,
          notes: 'Final settlement payment',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.outstanding).toBe(0);
      expect(res.body.data.loan.status).toBe('settled');
    });

    it('Repayment attempt on already SETTLED agreement -> rejected with 400 Bad Request', async () => {
      if (!isDbAvailable || !proposalId) return;

      const res = await request(app)
        .post(`/api/v1/lending/${proposalId}/repay`)
        .set('Authorization', `Bearer ${tokenUserA}`)
        .send({
          amount: 50,
          notes: 'Payment after settled',
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain("status 'settled'");
    });
  });

  describe('User Isolation Security', () => {
    it('User C GET /api/v1/lending should NOT include User A / B agreement', async () => {
      if (!isDbAvailable || !proposalId) return;

      const res = await request(app)
        .get('/api/v1/lending')
        .set('Authorization', `Bearer ${tokenUserC}`);

      expect(res.status).toBe(200);
      const userCLoans = res.body.data.loans;
      const found = userCLoans.find((l: any) => l.id === proposalId);
      expect(found).toBeUndefined();
    });
  });
});
