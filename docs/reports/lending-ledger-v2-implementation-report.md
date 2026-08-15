# Moneto Platform — Lending Ledger V2 Implementation Report

**Date**: August 16, 2026  
**Repository**: `https://github.com/MACH-ADMIN-134/Moneto.git`  
**Working Branch**: `feature/lending-ledger-v2`  
**Starting Baseline Commit**: `5cb765a395dd92e25350e0a7fd825bef620303bf`  
**Tag**: `moneto-stable-pre-lending-v1`  
**Status**: **IMPLEMENTATION COMPLETE & VERIFIED**  

---

## 1. Executive Summary

The Moneto Peer Lending & Borrowing feature has been successfully redesigned and implemented as a trustworthy financial relationship system under **Lending Ledger V2**. 

Key enhancements delivered:
1. **Domain-Separated Ledgers**: Explicit 2-column desktop layout separating Lending Ledger (Left Column: Money Lent Out) and Borrowing Ledger (Right Column: Money Borrowed), preventing loan mixing.
2. **Counterparty Acceptance & Anti-Fraud Protection**: All proposals targeting registered Moneto users begin as `PENDING_ACCEPTANCE`. Unilateral debt creation is prohibited. Only the intended counterparty can `ACCEPT` or `REJECT`.
3. **Partial Repayment & Immutable History**: Support for genuine partial repayments (e.g. ₹1,000 principal → ₹100 payment → ₹900 remaining). Repayment history is recorded immutably with timestamp, actor, and notes, and displayed in an expandable/collapsible timeline inside each card.
4. **Strict Server-Side Authorization & User Isolation**: Overpayments, non-positive payments, and repayments on settled/cancelled/rejected agreements are strictly rejected by backend validators. Database queries enforce strict user scoping (`userId = currentUserId OR counterpartyId = currentUserId`).
5. **Data & Schema Preservation**: Created standard Prisma migration `20260816000000_add_lending_ledger_v2_fields` preserving existing data integrity.
6. **Zero Mock Fallbacks**: Mock demo loan fallbacks in the frontend were removed. API failures trigger an explicit error banner with a retry control.

---

## 2. Changed Files Summary

| File Path | Action | Description |
|---|---|---|
| `backend/prisma/schema.prisma` | **MODIFIED** | Added `counterpartyId`, `acceptedAt`, `acceptedById`, `rejectedAt`, `rejectedById`, `rejectionReason`, `cancelledAt` to `LendRequest`, `recordedById` to `LendTransaction`, and `counterpartyLendRequests` relation to `User`. |
| `backend/prisma/migrations/20260816000000_add_lending_ledger_v2_fields/migration.sql` | **NEW** | Prisma migration SQL adding counterparty relation, audit columns, and indexes. |
| `backend/src/modules/lending/lending.routes.ts` | **MODIFIED** | Evolved lending API endpoints (`GET /`, `POST /`, `POST /:id/accept`, `POST /:id/reject`, `POST /:id/cancel`, `POST /:id/repay`) with lifecycle state machine, atomic transactions, authorization, and notifications. |
| `backend/src/__tests__/lending.test.ts` | **NEW** | Comprehensive unit & integration test suite covering proposal creation, counterparty acceptance, anti-fraud self-accept rejection, unauthorized access prevention, partial repayments, overpayment rejection, and user isolation. |
| `frontend/src/pages/LoansPage.tsx` | **MODIFIED** | Reworked UI into domain-separated Left/Right ledgers, pending approval banner, partial repayment modal with bounds validation, expandable history timeline, and real error handling. |
| `docs/reports/lending-ledger-v2-implementation-report.md` | **NEW** | Implementation report document. |

---

## 3. Database Schema & Migration Details

### Migration Name
`20260816000000_add_lending_ledger_v2_fields`

### Database Changes Applied
```sql
ALTER TABLE "lend_requests" 
ADD COLUMN IF NOT EXISTS "counterparty_id" UUID,
ADD COLUMN IF NOT EXISTS "accepted_at" TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS "acceptedById" UUID,
ADD COLUMN IF NOT EXISTS "rejected_at" TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS "rejectedById" UUID,
ADD COLUMN IF NOT EXISTS "rejection_reason" TEXT,
ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMPTZ;

ALTER TABLE "lend_transactions" 
ADD COLUMN IF NOT EXISTS "recorded_by_id" UUID;

CREATE INDEX IF NOT EXISTS "lend_requests_counterparty_id_status_idx" ON "lend_requests"("counterparty_id", "status");

ALTER TABLE "lend_requests" 
ADD CONSTRAINT "lend_requests_counterparty_id_fkey" 
FOREIGN KEY ("counterparty_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
```

---

## 4. Lifecycle State Machine

```
              ┌────────────────────────┐
              │   PENDING_ACCEPTANCE   │
              └───────────┬────────────┘
                          │
         ┌────────────────┼────────────────┐
         │ Counterparty   │ Counterparty   │ Initiator
         ▼ Accept         ▼ Reject         ▼ Cancel
    ┌──────────┐     ┌──────────┐    ┌───────────┐
    │  ACTIVE  │     │ REJECTED │    │ CANCELLED │
    └────┬─────┘     └──────────┘    └───────────┘
         │
         │ Repayment (0 < amount < outstanding)
         ▼
┌──────────────────┐
│ PARTIALLY_SETTLED│ ◄── (Further partial repayments)
└────────┬─────────┘
         │
         │ Final Repayment (outstanding == 0)
         ▼
   ┌──────────┐
   │ SETTLED  │
   └──────────┘
```

---

## 5. Summary of Verification Results

### Baseline vs. Final Test Comparison

| Test / Check Category | Baseline Result | Final Implementation Result |
|---|---|---|
| **Prisma Schema Validation** | Passed (`prisma validate`) | **PASSED** (Schema valid & client generated) |
| **Backend Unit & Integration Tests** | 5 files passed (23/23 tests) | **PASSED (6 files passed, 37/37 tests)** |
| **Backend Build (`tsc`)** | Passed (0 errors) | **PASSED** (0 TypeScript compilation errors) |
| **Frontend Build (`tsc` + `vite`)** | Passed (0 errors) | **PASSED** (`dist/` bundle generated cleanly) |
| **Lending Test Suite (`lending.test.ts`)** | N/A (New suite) | **PASSED (14/14 test cases passing)** |

---

## 6. GitHub Delivery Details

- **Branch**: `feature/lending-ledger-v2`
- **Remote**: `origin/feature/lending-ledger-v2`
- **Commit Message**: `feat(lending): implement verified lending ledger and partial repayments`
- **Verification Summary**:
  - `npx prisma validate --schema=prisma/schema.prisma` -> Exit Code 0
  - `npm --prefix backend run test` -> Exit Code 0 (6/6 test files, 37/37 tests passed)
  - `npm --prefix backend run build` -> Exit Code 0
  - `npm --prefix frontend run build` -> Exit Code 0
