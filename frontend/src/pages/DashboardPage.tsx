import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatCurrency } from '../lib/formatters';
import { apiRequest } from '../api/client';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import {
  TrendingUp,
  Shield,
  CreditCard,
  Users,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  PlusCircle,
  Activity,
  Calendar,
  Landmark,
  Coins,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * Backend Decimal values may arrive as strings.
 * Accept both strings and numbers on the frontend.
 */
type NumericValue = number | string;

interface DashboardData {
  kpi: {
    totalNetWorth: NumericValue;
    monthlyIncome: NumericValue;
    monthlyExpenses: NumericValue;
    netCashFlow: NumericValue;
    pendingPayablesCount: number;
    activeLoansCount: number;
  };

  accountSummary: {
    count: number;
    totalBalance: NumericValue;
    topAccounts: Array<{
      id: string;
      name: string;
      type: string;
      balance: NumericValue;
      institution?: string;
      currency?: string;
    }>;
  };

  lendingSummary: {
    activeCount: number;
    totalLent: NumericValue;
    totalBorrowed: NumericValue;
  };

  payablesSummary: {
    pendingCount: number;
    totalPendingAmount: NumericValue;
    upcoming: Array<{
      id: string;
      title: string;
      amount: NumericValue;
      dueDate: string;
      currency?: string;
    }>;
  };

  investmentsCount: number;

  recentTransactions: Array<{
    id: string;
    amount: NumericValue;
    type: string;
    description: string;
    transactionDate: string;
    currency?: string;
    category?: {
      name: string;
      color: string;
      icon: string;
    };
  }>;
}

/**
 * Convert backend numeric values safely.
 */
const toNumber = (
  value: NumericValue | null | undefined
): number => {
  if (value === null || value === undefined) {
    return 0;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : 0;
};

export const DashboardPage: React.FC = () => {
  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery<DashboardData>({
    queryKey: ['dashboard'],

    queryFn: async () => {
      return await apiRequest<DashboardData>('/dashboard');
    },

    // Keep dashboard reasonably fresh.
    staleTime: 30 * 1000,
    refetchOnWindowFocus: true,
  });

  /*
   * Normalize backend values before using them.
   */
  const netWorth = toNumber(data?.kpi.totalNetWorth);
  const income = toNumber(data?.kpi.monthlyIncome);
  const expenses = toNumber(data?.kpi.monthlyExpenses);
  const cashFlow = toNumber(data?.kpi.netCashFlow);

  /*
   * Initial loading state.
   */
  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="text-center space-y-3">
          <RefreshCw
            size={28}
            className="animate-spin mx-auto text-emerald-500"
          />

          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Loading your financial dashboard...
          </p>
        </div>
      </div>
    );
  }

  /*
   * Real API error state.
   *
   * IMPORTANT:
   * We intentionally do NOT use demo/fallback data here.
   * If the backend fails, we want to know about it.
   */
  if (isError || !data) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Card className="max-w-md w-full text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-full bg-rose-100 dark:bg-rose-950/40 flex items-center justify-center">
            <Shield
              size={24}
              className="text-rose-500"
            />
          </div>

          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Unable to load dashboard
            </h2>

            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Moneto could not retrieve your financial data from the server.
            </p>
          </div>

          {error instanceof Error && (
            <p className="text-xs text-rose-500 bg-rose-50 dark:bg-rose-950/30 rounded-lg p-3 break-words">
              {error.message}
            </p>
          )}

          <Button
            variant="outline"
            onClick={() => refetch()}
          >
            <RefreshCw size={16} className="mr-2" />
            Retry
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">

      {/* ============================================================
          Welcome Banner
      ============================================================ */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-600 via-teal-700 to-slate-900 p-6 md:p-8 text-white shadow-xl">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">

          <div className="space-y-2">

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-semibold">
              <Shield
                size={14}
                className="text-emerald-300"
              />

              Moneto Executive Financial Engine
            </div>

            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Executive Dashboard
            </h1>

            <p className="text-emerald-100 text-sm max-w-xl">
              Live balances, multi-account ledger, lending trackers, and
              automated cash flow intelligence.
            </p>

          </div>

          <div className="flex gap-3">

            <Link to="/transactions">
              <Button
                variant="secondary"
                className="bg-white/20 hover:bg-white/30 text-white border-0"
              >
                <PlusCircle size={16} className="mr-2" />
                Log Transaction
              </Button>
            </Link>

          </div>
        </div>
      </div>

      {/* ============================================================
          Dashboard Refresh Indicator
      ============================================================ */}
      {isFetching && (
        <div className="flex items-center justify-end gap-2 text-xs text-slate-400">
          <RefreshCw
            size={12}
            className="animate-spin"
          />
          Updating dashboard...
        </div>
      )}

      {/* ============================================================
          KPI Cards
      ============================================================ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

        {/* Net Worth */}
        <Card className="space-y-2 border-emerald-500/20">

          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">
              Live Net Worth
            </span>

            <div className="p-2 bg-emerald-50 dark:bg-emerald-950/50 rounded-xl text-emerald-600 dark:text-emerald-400">
              <Wallet size={18} />
            </div>
          </div>

          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {formatCurrency(netWorth)}
          </div>

          <div className="flex items-center gap-1 text-xs font-semibold text-emerald-600">
            <ArrowUpRight size={14} />
            Live calculation
          </div>

        </Card>

        {/* Monthly Income */}
        <Card className="space-y-2 border-teal-500/20">

          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">
              Monthly Income
            </span>

            <div className="p-2 bg-teal-50 dark:bg-teal-950/50 rounded-xl text-teal-600 dark:text-teal-400">
              <TrendingUp size={18} />
            </div>
          </div>

          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {formatCurrency(income)}
          </div>

          <Badge variant="success">
            Income Verified
          </Badge>

        </Card>

        {/* Monthly Expenses */}
        <Card className="space-y-2 border-rose-500/20">

          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">
              Monthly Expenses
            </span>

            <div className="p-2 bg-rose-50 dark:bg-rose-950/50 rounded-xl text-rose-600 dark:text-rose-400">
              <ArrowDownRight size={18} />
            </div>
          </div>

          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {formatCurrency(expenses)}
          </div>

          <div className="text-xs text-slate-500 font-medium">
            Net Surplus:{' '}
            <span
              className={
                cashFlow >= 0
                  ? 'text-emerald-600'
                  : 'text-rose-500'
              }
            >
              {formatCurrency(cashFlow)}
            </span>
          </div>

        </Card>

        {/* Pending Payables */}
        <Card className="space-y-2 border-amber-500/20">

          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">
              Pending Payables
            </span>

            <div className="p-2 bg-amber-50 dark:bg-amber-950/50 rounded-xl text-amber-600 dark:text-amber-400">
              <CreditCard size={18} />
            </div>
          </div>

          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {formatCurrency(
              toNumber(
                data.payablesSummary.totalPendingAmount
              )
            )}
          </div>

          <Badge variant="warning">
            {data.payablesSummary.pendingCount} Bills Pending
          </Badge>

        </Card>

      </div>

      {/* ============================================================
          Main Content

          IMPORTANT:
          Upcoming Payables is intentionally NOT inside the right
          sidebar. The sidebar contains only Account Summary and
          Peer Lending Summary.
      ============================================================ */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* ==========================================================
            Recent Transactions
        ========================================================== */}
        <Card className="lg:col-span-2 space-y-4">

          <div className="flex items-center justify-between">

            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Activity
                size={20}
                className="text-emerald-500"
              />

              Recent Transactions
            </h3>

            <Link
              to="/transactions"
              className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              View Ledger →
            </Link>

          </div>

          {data.recentTransactions.length === 0 ? (

            <div className="py-10 text-center text-slate-400">

              <Activity
                size={24}
                className="mx-auto mb-2 opacity-50"
              />

              <p className="text-sm">
                No transactions yet.
              </p>

              <Link
                to="/transactions"
                className="inline-block mt-2 text-xs font-semibold text-emerald-500 hover:underline"
              >
                Add your first transaction
              </Link>

            </div>

          ) : (

            <div className="divide-y divide-slate-100 dark:divide-slate-800">

              {data.recentTransactions.map((tx) => {

                const amount = toNumber(tx.amount);
                const isIncome = tx.type === 'income';
                const isExpense = tx.type === 'expense';

                return (
                  <div
                    key={tx.id}
                    className="py-3 flex items-center justify-between"
                  >

                    <div className="flex items-center gap-3">

                      <div
                        className={`p-2.5 rounded-xl text-white font-bold text-xs ${
                          isIncome
                            ? 'bg-emerald-500'
                            : isExpense
                              ? 'bg-rose-500'
                              : 'bg-slate-600'
                        }`}
                      >
                        {isIncome
                          ? '+'
                          : isExpense
                            ? '-'
                            : '⇄'}
                      </div>

                      <div>

                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {tx.description}
                        </p>

                        <p className="text-xs text-slate-400">
                          {tx.category?.name || 'General'}
                        </p>

                      </div>

                    </div>

                    <div className="text-right">

                      <div
                        className={`text-sm font-bold ${
                          isIncome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isExpense
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {isIncome ? '+' : isExpense ? '-' : ''}
                        {formatCurrency(amount)}
                      </div>

                      <span className="text-[10px] text-slate-400">
                        {new Date(
                          tx.transactionDate
                        ).toLocaleDateString(
                          'en-US',
                          {
                            month: 'short',
                            day: 'numeric',
                          }
                        )}
                      </span>

                    </div>

                  </div>
                );
              })}

            </div>
          )}

        </Card>

        {/* ==========================================================
            Right Column
            Account Summary + Peer Lending only
        ========================================================== */}
        <div className="space-y-6">

          {/* ========================================================
              Account Summary
          ======================================================== */}
          <Card className="space-y-3">

            <div className="flex items-center justify-between">

              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Landmark
                  size={18}
                  className="text-emerald-500"
                />

                Account Summary
              </h4>

              <Link
                to="/accounts"
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Manage ({data.accountSummary.count})
              </Link>

            </div>

            <div className="space-y-2 pt-1">

              {data.accountSummary.topAccounts.length === 0 ? (

                <p className="text-xs text-slate-400 text-center py-4">
                  No accounts added yet.
                </p>

              ) : (

                data.accountSummary.topAccounts.map((acc) => {

                  const balance = toNumber(acc.balance);

                  return (
                    <div
                      key={acc.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs"
                    >

                      <div>

                        <span className="font-bold text-slate-900 dark:text-slate-100 block">
                          {acc.name}
                        </span>

                        <span className="text-slate-400 capitalize">
                          {acc.type.replace('_', ' ')}
                        </span>

                      </div>

                      <span
                        className={`font-bold ${
                          balance < 0
                            ? 'text-rose-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {balance < 0 ? '-' : ''}
                        {formatCurrency(Math.abs(balance))}
                      </span>

                    </div>
                  );
                })

              )}

            </div>

          </Card>

          {/* ========================================================
              Peer Lending
          ======================================================== */}
          <Card className="space-y-3">

            <div className="flex items-center justify-between">

              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Users
                  size={18}
                  className="text-indigo-500"
                />

                Peer Lending Summary
              </h4>

              <Link
                to="/loans"
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400"
              >
                View Loans
              </Link>

            </div>

            <div className="grid grid-cols-2 gap-3 text-center pt-1">

              <div className="p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40">

                <span className="text-[10px] uppercase font-bold text-indigo-500 block">
                  Lent Out
                </span>

                <span className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  {formatCurrency(
                    toNumber(
                      data.lendingSummary.totalLent
                    )
                  )}
                </span>

              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">

                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  Borrowed
                </span>

                <span className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  {formatCurrency(
                    toNumber(
                      data.lendingSummary.totalBorrowed
                    )
                  )}
                </span>

              </div>

            </div>

          </Card>

        </div>
      </div>

      {/* ============================================================
          Upcoming Payables

          PERMANENT LAYOUT FIX:
          This section is completely outside the 3-column dashboard
          grid. It is therefore no longer constrained by the height
          of the right sidebar.
      ============================================================ */}
      <Card className="space-y-3">

        <div className="flex items-center justify-between">

          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Coins
              size={18}
              className="text-amber-500"
            />

            Upcoming Payables
          </h4>

          <span className="text-xs text-amber-600 font-bold bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded-full">
            {data.payablesSummary.pendingCount} Pending
          </span>

        </div>

        <div className="space-y-2 pt-1">

          {data.payablesSummary.upcoming.length === 0 ? (

            <p className="text-xs text-slate-400 text-center py-4">
              No pending bills.
            </p>

          ) : (

            data.payablesSummary.upcoming.map((p) => (

              <div
                key={p.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs"
              >

                <div>

                  <span className="font-bold text-slate-900 dark:text-slate-100 block">
                    {p.title}
                  </span>

                  <span className="text-slate-400 flex items-center gap-1">
                    <Calendar size={10} />

                    Due:{' '}

                    {new Date(
                      p.dueDate
                    ).toLocaleDateString(
                      'en-US',
                      {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      }
                    )}
                  </span>

                </div>

                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {formatCurrency(
                    toNumber(p.amount)
                  )}
                </span>

              </div>

            ))

          )}

        </div>

      </Card>

    </div>
  );
};
