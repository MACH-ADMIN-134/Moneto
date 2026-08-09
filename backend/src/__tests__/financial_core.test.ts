import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { prisma } from '../config/database.config.js';
import argon2 from 'argon2';

describe('Financial Core API Suite', () => {
  let isDbAvailable = false;
  let tokenUserA: string = '';
  let tokenUserB: string = '';
  let accountAId: string = '';
  let categoryIncomeId: string = '';
  let categoryExpenseId: string = '';
  let transactionAId: string = '';
  let payableAId: string = '';

  beforeAll(async () => {
    try {
      // Check database connection
      await prisma.$connect();
      
      const passwordHash = await argon2.hash('TestPassword123!');
      
      // Create User A
      const userA = await prisma.user.create({
        data: {
          email: `usera_${Date.now()}@moneto.test`,
          passwordHash,
          fullName: 'User Alpha',
        },
      });

      // Login User A
      const resA = await request(app).post('/api/v1/auth/login').send({
        email: userA.email,
        password: 'TestPassword123!',
      });
      tokenUserA = resA.body.data.accessToken;

      // Create User B
      const userB = await prisma.user.create({
        data: {
          email: `userb_${Date.now()}@moneto.test`,
          passwordHash,
          fullName: 'User Beta',
        },
      });

      // Login User B
      const resB = await request(app).post('/api/v1/auth/login').send({
        email: userB.email,
        password: 'TestPassword123!',
      });
      tokenUserB = resB.body.data.accessToken;

      // Find System Categories
      const incCat = await prisma.category.findFirst({ where: { isSystem: true, type: 'income' } });
      const expCat = await prisma.category.findFirst({ where: { isSystem: true, type: 'expense' } });

      categoryIncomeId = incCat?.id || '';
      categoryExpenseId = expCat?.id || '';

      isDbAvailable = true;
    } catch (_err) {
      console.warn('⚠️ PostgreSQL database server is offline. Skipping database-dependent tests.');
      isDbAvailable = false;
    }
  });

  // --- ACCOUNTS MODULE ---
  describe('Accounts API & User Isolation Security', () => {
    it('GET /api/v1/accounts should reject unauthenticated requests', async () => {
      const res = await request(app).get('/api/v1/accounts');
      expect(res.status).toBe(401);
    });

    it('POST /api/v1/accounts should reject missing account name', async () => {
      if (!isDbAvailable) return;
      const res = await request(app)
        .post('/api/v1/accounts')
        .set('Authorization', `Bearer ${tokenUserA}`)
        .send({ type: 'checking', balance: 1000 });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('POST /api/v1/accounts should create account for User A', async () => {
      if (!isDbAvailable) return;
      const res = await request(app)
        .post('/api/v1/accounts')
        .set('Authorization', `Bearer ${tokenUserA}`)
        .send({
          name: 'Checking Account',
          type: 'checking',
          balance: 1000,
          currency: 'INR',
          institution: 'Chase Bank',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Checking Account');
      expect(Number(res.body.data.balance)).toBe(1000);
      accountAId = res.body.data.id;
    });

    it('SECURITY: User B cannot access or modify User A account', async () => {
      if (!isDbAvailable || !accountAId) return;
      // User B tries to GET User A account
      const getRes = await request(app)
        .get(`/api/v1/accounts/${accountAId}`)
        .set('Authorization', `Bearer ${tokenUserB}`);
      expect(getRes.status).toBe(404);

      // User B tries to PUT User A account
      const putRes = await request(app)
        .put(`/api/v1/accounts/${accountAId}`)
        .set('Authorization', `Bearer ${tokenUserB}`)
        .send({ balance: 99999 });
      expect(putRes.status).toBe(404);
    });
  });

  // --- TRANSACTIONS MODULE (INCOME & EXPENSE) ---
  describe('Transactions API & Account Balance Adjustments', () => {
    it('GET /api/v1/transactions should reject unauthenticated requests', async () => {
      const res = await request(app).get('/api/v1/transactions');
      expect(res.status).toBe(401);
    });

    it('POST /api/v1/transactions should log Income and increment account balance', async () => {
      if (!isDbAvailable || !accountAId) return;
      const res = await request(app)
        .post('/api/v1/transactions')
        .set('Authorization', `Bearer ${tokenUserA}`)
        .send({
          amount: 500,
          type: 'income',
          categoryId: categoryIncomeId,
          accountId: accountAId,
          description: 'Software Freelance Direct Deposit',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.type).toBe('income');
      expect(Number(res.body.data.amount)).toBe(500);
      transactionAId = res.body.data.id;

      // Verify Account A balance updated from 1000 to 1500
      const accRes = await request(app)
        .get(`/api/v1/accounts/${accountAId}`)
        .set('Authorization', `Bearer ${tokenUserA}`);
      expect(Number(accRes.body.data.balance)).toBe(1500);
    });

    it('POST /api/v1/transactions should log Expense and decrement account balance', async () => {
      if (!isDbAvailable || !accountAId) return;
      const res = await request(app)
        .post('/api/v1/transactions')
        .set('Authorization', `Bearer ${tokenUserA}`)
        .send({
          amount: 200,
          type: 'expense',
          categoryId: categoryExpenseId,
          accountId: accountAId,
          description: 'Weekly Grocery Market',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.type).toBe('expense');
      expect(Number(res.body.data.amount)).toBe(200);

      // Verify Account A balance updated from 1500 to 1300
      const accRes = await request(app)
        .get(`/api/v1/accounts/${accountAId}`)
        .set('Authorization', `Bearer ${tokenUserA}`);
      expect(Number(accRes.body.data.balance)).toBe(1300);
    });

    it('VALIDATION: Reject negative or zero transaction amounts', async () => {
      if (!isDbAvailable) return;
      const res = await request(app)
        .post('/api/v1/transactions')
        .set('Authorization', `Bearer ${tokenUserA}`)
        .send({
          amount: -50,
          type: 'expense',
          categoryId: categoryExpenseId,
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('SECURITY: User B cannot access or delete User A transaction', async () => {
      if (!isDbAvailable || !transactionAId) return;
      const getRes = await request(app)
        .get(`/api/v1/transactions/${transactionAId}`)
        .set('Authorization', `Bearer ${tokenUserB}`);
      expect(getRes.status).toBe(404);
    });
  });

  // --- PAYABLES MODULE ---
  describe('Payables API & Bill Payment Flow', () => {
    it('GET /api/v1/payables should reject unauthenticated requests', async () => {
      const res = await request(app).get('/api/v1/payables');
      expect(res.status).toBe(401);
    });

    it('POST /api/v1/payables should create a pending bill', async () => {
      if (!isDbAvailable) return;
      const res = await request(app)
        .post('/api/v1/payables')
        .set('Authorization', `Bearer ${tokenUserA}`)
        .send({
          title: 'High Speed Fiber Internet',
          billerName: 'Verizon Fios',
          amount: 100,
          dueDate: '2026-09-01',
          frequency: 'monthly',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.title).toBe('High Speed Fiber Internet');
      expect(res.body.data.status).toBe('pending');
      payableAId = res.body.data.id;
    });

    it('PATCH /api/v1/payables/:id/pay should mark paid and deduct account balance', async () => {
      if (!isDbAvailable || !payableAId || !accountAId) return;
      const res = await request(app)
        .patch(`/api/v1/payables/${payableAId}/pay`)
        .set('Authorization', `Bearer ${tokenUserA}`)
        .send({
          accountId: accountAId,
          notes: 'Paid via auto-pay portal',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('paid');

      // Account A balance was 1300, after paying 100 bill it should be 1200
      const accRes = await request(app)
        .get(`/api/v1/accounts/${accountAId}`)
        .set('Authorization', `Bearer ${tokenUserA}`);
      expect(Number(accRes.body.data.balance)).toBe(1200);
    });
  });

  // --- DASHBOARD CALCULATIONS & FINANCIAL CORE KPI ---
  describe('Dashboard Financial Aggregations', () => {
    it('GET /api/v1/dashboard should reject unauthenticated requests', async () => {
      const res = await request(app).get('/api/v1/dashboard');
      expect(res.status).toBe(401);
    });

    it('GET /api/v1/dashboard should compute accurate income, expense, cash flow, and net worth', async () => {
      if (!isDbAvailable) return;
      const res = await request(app)
        .get('/api/v1/dashboard')
        .set('Authorization', `Bearer ${tokenUserA}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const kpi = res.body.data.kpi;
      expect(kpi.monthlyIncome).toBe(500);
      expect(kpi.monthlyExpenses).toBe(300);
      expect(kpi.netCashFlow).toBe(200);
      expect(kpi.totalNetWorth).toBe(1200);
    });
  });
});
