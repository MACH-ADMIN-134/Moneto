import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { formatCurrency } from '../lib/formatters';
import { apiRequest } from '../api/client';
import {
  CreditCard,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
  Trash2,
  DollarSign,
  Calendar,
  X,
} from 'lucide-react';

interface Payable {
  id: string;
  title: string;
  billerName: string;
  amount: string | number;
  currency: string;
  dueDate: string;
  frequency: string;
  status: 'pending' | 'paid' | 'overdue' | 'cancelled';
  createdAt: string;
}

interface Account {
  id: string;
  name: string;
  balance: string | number;
  currency: string;
}

interface PayablesResponse {
  payables: Payable[];
  pendingTotal: number;
}

interface AccountsResponse {
  accounts: Account[];
  netBalance: number;
}

export const PayablesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [filterStatus, setFilterStatus] = useState<string>('ALL');

  // Modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [selectedPayable, setSelectedPayable] = useState<Payable | null>(null);

  // Create payable form
  const [title, setTitle] = useState('');
  const [billerName, setBillerName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [frequency, setFrequency] = useState('monthly');

  // Payment form
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');

  /*
   * Fetch Payables
   *
   * IMPORTANT:
   * Authentication is handled by the centralized apiRequest()
   * client, which reads:
   *
   *   moneto_access_token
   *
   * Do not use "accessToken" here.
   *
   * Retry is disabled intentionally. A 401/429 should not cause
   * React Query to hammer the backend repeatedly.
   */
  const {
    data: payablesData,
    isLoading: isLoadingPayables,
    isError: isPayablesError,
    error: payablesError,
    refetch: refetchPayables,
  } = useQuery({
    queryKey: ['payables'],
    queryFn: async () => {
      return apiRequest<PayablesResponse>('/payables');
    },
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  /*
   * Accounts are only required when the user opens the
   * "Mark Bill as Paid" modal.
   *
   * This avoids making an unnecessary /accounts request on
   * every visit to the Payables page.
   */
  const {
    data: accountsData,
    isLoading: isLoadingAccounts,
    isError: isAccountsError,
  } = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => {
      return apiRequest<AccountsResponse>('/accounts');
    },
    enabled: isPayModalOpen,
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const payablesList: Payable[] = payablesData?.payables ?? [];
  const pendingTotal: number = Number(payablesData?.pendingTotal ?? 0);
  const accountsList: Account[] = accountsData?.accounts ?? [];

  /*
   * Create Payable
   */
  const createMutation = useMutation({
    mutationFn: async () => {
      const parsedAmount = Number.parseFloat(amount);

      if (!title.trim()) {
        throw new Error('Bill title is required');
      }

      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        throw new Error('Amount must be greater than zero');
      }

      if (!dueDate) {
        throw new Error('Due date is required');
      }

      return apiRequest<Payable>('/payables', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          billerName: billerName.trim() || title.trim(),
          amount: parsedAmount,
          currency: 'INR',
          dueDate,
          frequency,
        }),
      });
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['payables'],
      });

      await queryClient.invalidateQueries({
        queryKey: ['dashboard'],
      });

      setIsCreateModalOpen(false);
      resetCreateForm();
    },
  });

  /*
   * Mark Payable as Paid
   */
  const markPaidMutation = useMutation({
    mutationFn: async () => {
      if (!selectedPayable) {
        throw new Error('No payable selected');
      }

      return apiRequest<Payable>(
        `/payables/${selectedPayable.id}/pay`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            accountId: selectedAccountId || undefined,
            notes: paymentNotes.trim() || undefined,
          }),
        }
      );
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['payables'],
      });

      await queryClient.invalidateQueries({
        queryKey: ['accounts'],
      });

      await queryClient.invalidateQueries({
        queryKey: ['dashboard'],
      });

      closePayModal();
    },
  });

  /*
   * Cancel Payable
   */
  const cancelMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest<Payable>(`/payables/${id}/cancel`, {
        method: 'PATCH',
      });
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['payables'],
      });

      await queryClient.invalidateQueries({
        queryKey: ['dashboard'],
      });
    },
  });

  /*
   * Delete Payable
   */
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest<null>(`/payables/${id}`, {
        method: 'DELETE',
      });
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['payables'],
      });

      await queryClient.invalidateQueries({
        queryKey: ['dashboard'],
      });
    },
  });

  const resetCreateForm = () => {
    setTitle('');
    setBillerName('');
    setAmount('');
    setDueDate('');
    setFrequency('monthly');
  };

  const closePayModal = () => {
    setIsPayModalOpen(false);
    setSelectedPayable(null);
    setSelectedAccountId('');
    setPaymentNotes('');
  };

  const filteredPayables = payablesList.filter((payable) => {
    if (filterStatus === 'ALL') {
      return true;
    }

    return payable.status.toUpperCase() === filterStatus;
  });

  const paidCount = payablesList.filter(
    (payable) => payable.status === 'paid'
  ).length;

  const pendingCount = payablesList.filter(
    (payable) =>
      payable.status === 'pending' || payable.status === 'overdue'
  ).length;

  const overdueCount = payablesList.filter(
    (payable) => payable.status === 'overdue'
  ).length;

  const getErrorMessage = (error: unknown): string => {
    if (error instanceof Error) {
      return error.message;
    }

    return 'Unable to load payables. Please try again.';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100 tracking-tight flex items-center gap-2.5">
            <CreditCard className="text-emerald-500" size={28} />
            Bills & Payables
          </h1>

          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Track upcoming subscriptions, utility bills, and recurring payment schedules.
          </p>
        </div>

        <button
          onClick={() => setIsCreateModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-bold text-xs shadow-lg shadow-emerald-500/20 transition-all"
        >
          <Plus size={16} />
          Add Payable Bill
        </button>
      </div>

      {/* Summary Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Pending Total */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span>Pending Total</span>
            <DollarSign size={16} className="text-amber-500" />
          </div>

          <p className="text-2xl font-black text-slate-900 dark:text-slate-100">
            {formatCurrency(pendingTotal)}
          </p>

          <p className="text-[10px] text-slate-400 mt-1">
            {pendingCount} bill(s) awaiting payment
          </p>
        </div>

        {/* Pending Bills */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span>Pending Bills</span>
            <Clock size={16} className="text-amber-500" />
          </div>

          <p className="text-2xl font-black text-amber-500">
            {pendingCount}
          </p>

          <p className="text-[10px] text-slate-400 mt-1">
            Scheduled payables
          </p>
        </div>

        {/* Completed Payments */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span>Completed Payments</span>
            <CheckCircle2 size={16} className="text-emerald-500" />
          </div>

          <p className="text-2xl font-black text-emerald-500">
            {paidCount}
          </p>

          <p className="text-[10px] text-slate-400 mt-1">
            Settled bills
          </p>
        </div>

        {/* Overdue */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span>Overdue Bills</span>
            <AlertCircle size={16} className="text-rose-500" />
          </div>

          <p className="text-2xl font-black text-rose-500">
            {overdueCount}
          </p>

          <p className="text-[10px] text-slate-400 mt-1">
            Requires immediate attention
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1">
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/60 p-1.5 rounded-xl text-xs font-bold">
          {['ALL', 'PENDING', 'PAID', 'OVERDUE', 'CANCELLED'].map((status) => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                filterStatus === status
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Payables List */}
      {isLoadingPayables ? (
        <div className="p-12 text-center text-emerald-500 font-bold text-xs">
          Loading Payables Stack...
        </div>
      ) : isPayablesError ? (
        <div className="p-8 text-center border border-rose-500/20 bg-rose-500/5 rounded-2xl">
          <AlertCircle size={36} className="mx-auto text-rose-500 mb-3" />

          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
            Unable to Load Payables
          </h3>

          <p className="text-xs text-slate-500 mt-1">
            {getErrorMessage(payablesError)}
          </p>

          <button
            onClick={() => refetchPayables()}
            className="mt-4 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-bold text-xs"
          >
            Try Again
          </button>
        </div>
      ) : filteredPayables.length === 0 ? (
        <div className="p-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
          <CreditCard size={36} className="mx-auto text-slate-400 mb-3" />

          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
            No Payables Found
          </h3>

          <p className="text-xs text-slate-500 mt-1">
            No bill schedules match the selected filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPayables.map((payable) => {
            const isPaid = payable.status === 'paid';
            const isCancelled = payable.status === 'cancelled';
            const isOverdue = payable.status === 'overdue';

            return (
              <div
                key={payable.id}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl flex flex-col justify-between space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-slate-100">
                      {payable.title}
                    </h3>

                    <p className="text-xs text-slate-500">
                      {payable.billerName}
                    </p>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                      isPaid
                        ? 'bg-emerald-500/10 text-emerald-500'
                        : isCancelled
                        ? 'bg-slate-500/10 text-slate-500'
                        : isOverdue
                        ? 'bg-rose-500/10 text-rose-500'
                        : 'bg-amber-500/10 text-amber-500'
                    }`}
                  >
                    {payable.status}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800/60">
                  <div className="space-y-1">
                    <p className="text-slate-400 text-[10px] uppercase font-bold flex items-center gap-1">
                      <Calendar size={12} />
                      Due Date
                    </p>

                    <p className="font-semibold text-slate-700 dark:text-slate-300">
                      {new Date(payable.dueDate).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-slate-400 text-[10px] uppercase font-bold">
                      Amount Due
                    </p>

                    <p className="text-lg font-black text-slate-900 dark:text-slate-100">
                      {formatCurrency(
                        payable.amount,
                        payable.currency
                      )}
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/60">
                  {!isPaid && !isCancelled && (
                    <>
                      <button
                        onClick={() => {
                          setSelectedPayable(payable);
                          setIsPayModalOpen(true);
                        }}
                        className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg font-bold text-xs transition-colors flex items-center gap-1"
                      >
                        <CheckCircle2 size={14} />
                        Pay Bill
                      </button>

                      <button
                        onClick={() => cancelMutation.mutate(payable.id)}
                        disabled={cancelMutation.isPending}
                        className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 disabled:opacity-50 text-slate-700 dark:text-slate-300 rounded-lg font-bold text-xs transition-colors"
                      >
                        Cancel
                      </button>
                    </>
                  )}

                  <button
                    onClick={() => deleteMutation.mutate(payable.id)}
                    disabled={deleteMutation.isPending}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50 rounded-lg transition-colors"
                    title="Delete Payable"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Payable Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-100">
                Add New Payable Bill
              </h3>

              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Bill Title *
                </label>

                <input
                  type="text"
                  placeholder="e.g. Electric & Gas Utility"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Biller / Provider Name
                </label>

                <input
                  type="text"
                  placeholder="e.g. ConEdison"
                  value={billerName}
                  onChange={(event) => setBillerName(event.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Amount (₹) *
                  </label>

                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Due Date *
                  </label>

                  <input
                    type="date"
                    value={dueDate}
                    onChange={(event) => setDueDate(event.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Frequency
                </label>

                <select
                  value={frequency}
                  onChange={(event) => setFrequency(event.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="monthly">Monthly</option>
                  <option value="one_time">One-Time</option>
                  <option value="weekly">Weekly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
            </div>

            {createMutation.isError && (
              <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-xs text-rose-500">
                {createMutation.error instanceof Error
                  ? createMutation.error.message
                  : 'Failed to create payable bill.'}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs"
              >
                Cancel
              </button>

              <button
                onClick={() => createMutation.mutate()}
                disabled={
                  !title ||
                  !amount ||
                  !dueDate ||
                  createMutation.isPending
                }
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white rounded-xl font-bold text-xs shadow-md shadow-emerald-500/20"
              >
                {createMutation.isPending ? 'Saving...' : 'Save Bill'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mark as Paid Modal */}
      {isPayModalOpen && selectedPayable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-100">
                Mark Bill as Paid
              </h3>

              <button
                onClick={closePayModal}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={20} />
              </button>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl space-y-1">
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {selectedPayable.title}
              </p>

              <p className="text-[11px] text-slate-500">
                Amount Due:{' '}
                <span className="font-bold text-emerald-500">
                  {formatCurrency(
                    selectedPayable.amount,
                    selectedPayable.currency
                  )}
                </span>
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Pay from Account (Optional Auto-Deduct)
                </label>

                {isLoadingAccounts ? (
                  <div className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-500">
                    Loading accounts...
                  </div>
                ) : isAccountsError ? (
                  <div className="w-full px-3 py-2 rounded-xl border border-rose-500/20 bg-rose-500/5 text-rose-500">
                    Unable to load accounts.
                  </div>
                ) : (
                  <select
                    value={selectedAccountId}
                    onChange={(event) =>
                      setSelectedAccountId(event.target.value)
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">
                      Do not deduct from account balance
                    </option>

                    {accountsList.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name} (
                        {formatCurrency(
                          account.balance,
                          account.currency
                        )}
                        )
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Payment Notes
                </label>

                <input
                  type="text"
                  placeholder="e.g. Paid via online portal"
                  value={paymentNotes}
                  onChange={(event) =>
                    setPaymentNotes(event.target.value)
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {markPaidMutation.isError && (
              <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-xs text-rose-500">
                {markPaidMutation.error instanceof Error
                  ? markPaidMutation.error.message
                  : 'Failed to mark payable as paid.'}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={closePayModal}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs"
              >
                Cancel
              </button>

              <button
                onClick={() => markPaidMutation.mutate()}
                disabled={
                  markPaidMutation.isPending ||
                  isLoadingAccounts ||
                  isAccountsError
                }
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white rounded-xl font-bold text-xs shadow-md shadow-emerald-500/20"
              >
                {markPaidMutation.isPending
                  ? 'Processing...'
                  : 'Confirm Payment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
