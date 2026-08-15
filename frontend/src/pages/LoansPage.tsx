import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import { formatCurrency, getCurrencySymbol } from '../lib/formatters';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import {
  Plus,
  Coins,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  RefreshCw,
  History,
  DollarSign,
} from 'lucide-react';

interface LendTransaction {
  id: string;
  lendRequestId: string;
  amount: number;
  type: string;
  paymentDate: string;
  notes?: string;
  recordedById?: string;
}

interface Loan {
  id: string;
  userId: string;
  counterpartyId?: string;
  counterpartyName: string;
  counterpartyContact?: string;
  type: string;
  principalAmount: number;
  totalPaid: number;
  outstanding: number;
  interestRate: number;
  dueDate?: string;
  status: 'pending_acceptance' | 'active' | 'partially_settled' | 'settled' | 'rejected' | 'cancelled';
  notes?: string;
  createdAt: string;
  user?: { id: string; fullName: string; email: string };
  counterpartyUser?: { id: string; fullName: string; email: string };
  transactions?: LendTransaction[];
  isInitiator?: boolean;
  effectiveDirection?: 'lent' | 'borrowed';
}

interface LendingApiResponse {
  loans: Loan[];
  lendingLedger: Loan[];
  borrowingLedger: Loan[];
  pendingApprovals: {
    actionRequired: Loan[];
    outgoingPending: Loan[];
  };
  summary: {
    totalLent: number;
    totalBorrowed: number;
  };
}

export const LoansPage: React.FC = () => {
  const [lendingLedger, setLendingLedger] = useState<Loan[]>([]);
  const [borrowingLedger, setBorrowingLedger] = useState<Loan[]>([]);
  const [pendingActionRequired, setPendingActionRequired] = useState<Loan[]>([]);
  const [pendingOutgoing, setPendingOutgoing] = useState<Loan[]>([]);
  const [summary, setSummary] = useState({ totalLent: 0, totalBorrowed: 0 });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal States
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showRepayModal, setShowRepayModal] = useState(false);
  const [showAcceptRejectModal, setShowAcceptRejectModal] = useState(false);
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null);

  // Expanded History Cards Tracking
  const [expandedHistories, setExpandedHistories] = useState<Record<string, boolean>>({});

  // Form Fields - Create
  const [counterpartyName, setCounterpartyName] = useState('');
  const [counterpartyContact, setCounterpartyContact] = useState('');
  const [type, setType] = useState<'lent' | 'borrowed'>('lent');
  const [principalAmount, setPrincipalAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');

  // Form Fields - Repay
  const [repayAmount, setRepayAmount] = useState('');
  const [repayNotes, setRepayNotes] = useState('');
  const [repayError, setRepayError] = useState<string | null>(null);

  // Form Fields - Reject
  const [rejectionReason, setRejectionReason] = useState('');

  const currencySymbol = getCurrencySymbol();

  const loadLoans = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiRequest<LendingApiResponse>('/lending');
      setLendingLedger(result.lendingLedger || []);
      setBorrowingLedger(result.borrowingLedger || []);
      setPendingActionRequired(result.pendingApprovals?.actionRequired || []);
      setPendingOutgoing(result.pendingApprovals?.outgoingPending || []);
      setSummary(result.summary || { totalLent: 0, totalBorrowed: 0 });
    } catch (err: any) {
      // Explicit error state; no fabricated fallback financial data!
      setError(err.message || 'Failed to load lending records from server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLoans();
  }, []);

  const toggleHistory = (loanId: string) => {
    setExpandedHistories((prev) => ({
      ...prev,
      [loanId]: !prev[loanId],
    }));
  };

  const handleCreateLoan = async (e: React.FormEvent) => {
    e.preventDefault();

    const principal = parseFloat(principalAmount);
    if (isNaN(principal) || principal <= 0) {
      alert('Please enter a valid positive principal amount');
      return;
    }

    try {
      await apiRequest('/lending', {
        method: 'POST',
        body: JSON.stringify({
          counterpartyName,
          counterpartyContact,
          type,
          principalAmount: principal,
          dueDate: dueDate ? new Date(dueDate).toISOString() : null,
          notes,
        }),
      });

      setShowCreateModal(false);
      setCounterpartyName('');
      setCounterpartyContact('');
      setPrincipalAmount('');
      setDueDate('');
      setNotes('');

      await loadLoans();
    } catch (err: any) {
      alert(err.message || 'Failed to create loan proposal');
    }
  };

  const handleAcceptProposal = async (loanId: string) => {
    try {
      await apiRequest(`/lending/${loanId}/accept`, { method: 'POST' });
      setShowAcceptRejectModal(false);
      setSelectedLoan(null);
      await loadLoans();
    } catch (err: any) {
      alert(err.message || 'Failed to accept loan proposal');
    }
  };

  const handleRejectProposal = async (loanId: string) => {
    try {
      await apiRequest(`/lending/${loanId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejectionReason }),
      });
      setShowAcceptRejectModal(false);
      setSelectedLoan(null);
      setRejectionReason('');
      await loadLoans();
    } catch (err: any) {
      alert(err.message || 'Failed to reject loan proposal');
    }
  };

  const handleCancelProposal = async (loanId: string) => {
    if (!confirm('Are you sure you want to cancel this pending loan proposal?')) return;
    try {
      await apiRequest(`/lending/${loanId}/cancel`, { method: 'POST' });
      await loadLoans();
    } catch (err: any) {
      alert(err.message || 'Failed to cancel loan proposal');
    }
  };

  const handleRepay = async (e: React.FormEvent) => {
    e.preventDefault();
    setRepayError(null);

    if (!selectedLoan) return;

    const amount = parseFloat(repayAmount);
    if (isNaN(amount) || amount <= 0) {
      setRepayError('Repayment amount must be greater than zero');
      return;
    }

    if (amount > selectedLoan.outstanding + 0.001) {
      setRepayError(
        `Repayment cannot exceed remaining outstanding balance of ${formatCurrency(selectedLoan.outstanding)}`
      );
      return;
    }

    try {
      await apiRequest(`/lending/${selectedLoan.id}/repay`, {
        method: 'POST',
        body: JSON.stringify({
          amount,
          notes: repayNotes,
        }),
      });

      setShowRepayModal(false);
      setRepayAmount('');
      setRepayNotes('');
      setSelectedLoan(null);

      await loadLoans();
    } catch (err: any) {
      setRepayError(err.message || 'Failed to record repayment');
    }
  };

  const getStatusBadge = (status: Loan['status']) => {
    switch (status) {
      case 'pending_acceptance':
        return (
          <Badge variant="warning" className="flex items-center gap-1">
            <Clock size={12} /> Pending Acceptance
          </Badge>
        );
      case 'active':
        return (
          <Badge variant="info" className="flex items-center gap-1">
            <CheckCircle2 size={12} /> Active
          </Badge>
        );
      case 'partially_settled':
        return (
          <Badge variant="info" className="flex items-center gap-1">
            <Coins size={12} /> Partially Settled
          </Badge>
        );
      case 'settled':
        return (
          <Badge variant="success" className="flex items-center gap-1">
            <CheckCircle2 size={12} /> Fully Settled
          </Badge>
        );
      case 'rejected':
        return (
          <Badge variant="danger" className="flex items-center gap-1">
            <XCircle size={12} /> Rejected
          </Badge>
        );
      case 'cancelled':
        return (
          <Badge variant="neutral" className="flex items-center gap-1">
            <XCircle size={12} /> Cancelled
          </Badge>
        );
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  const renderLoanCard = (loan: Loan, ledgerType: 'lent' | 'borrowed') => {
    const isExpanded = !!expandedHistories[loan.id];
    const canRepay = ['active', 'partially_settled'].includes(loan.status);

    return (
      <Card
        key={loan.id}
        className="space-y-4 hover:border-emerald-500/40 transition-all border border-slate-200 dark:border-slate-800"
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`p-3 rounded-2xl font-bold text-white ${
                ledgerType === 'lent' ? 'bg-emerald-600' : 'bg-indigo-600'
              }`}
            >
              {ledgerType === 'lent' ? <ArrowUpRight size={20} /> : <ArrowDownLeft size={20} />}
            </div>

            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                {loan.counterpartyName}
              </h3>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                {loan.counterpartyContact || loan.counterpartyUser?.email || 'External Contact'}
              </p>
            </div>
          </div>

          <div>{getStatusBadge(loan.status)}</div>
        </div>

        {/* Amount Summary Row */}
        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-center">
          <div>
            <span className="text-[10px] text-slate-400 font-semibold uppercase block">Principal</span>
            <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {formatCurrency(Number(loan.principalAmount))}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-slate-400 font-semibold uppercase block">Total Paid</span>
            <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
              {formatCurrency(loan.totalPaid)}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-slate-400 font-semibold uppercase block">Outstanding</span>
            <span
              className={`text-sm font-extrabold ${
                loan.outstanding > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'
              }`}
            >
              {formatCurrency(loan.outstanding)}
            </span>
          </div>
        </div>

        {loan.notes && (
          <p className="text-xs text-slate-500 dark:text-slate-400 italic bg-slate-50 dark:bg-slate-950 p-2.5 rounded-xl">
            "{loan.notes}"
          </p>
        )}

        {/* Action & Expand History Bar */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => toggleHistory(loan.id)}
            className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-medium transition-colors"
          >
            <History size={14} />
            <span>History ({loan.transactions?.length || 0})</span>
            {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          {canRepay && (
            <Button
              variant="outline"
              className="text-xs py-1.5 px-3"
              onClick={() => {
                setSelectedLoan(loan);
                setShowRepayModal(true);
              }}
            >
              <CheckCircle2 size={14} className="mr-1.5 text-emerald-500" />
              Record Repayment
            </Button>
          )}
        </div>

        {/* Expandable Repayment History Timeline */}
        {isExpanded && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 animate-fade-in bg-slate-50/50 dark:bg-slate-950/50 p-3 rounded-2xl">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Repayment History Entries
            </h4>

            {loan.transactions && loan.transactions.length > 0 ? (
              <div className="space-y-2">
                {loan.transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex justify-between items-center bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {formatCurrency(Number(tx.amount))}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {new Date(tx.paymentDate).toLocaleDateString(undefined, {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </div>
                    </div>
                    {tx.notes && (
                      <span className="text-slate-500 italic max-w-[150px] truncate">{tx.notes}</span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic py-1">No repayment records yet.</p>
            )}
          </div>
        )}
      </Card>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Page Title & Add Button */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
            Peer Lending & Borrowing Ledger
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm">
            Trusted personal finance ledgers with verified counterparty acceptance & partial repayment history.
          </p>
        </div>

        <Button variant="primary" onClick={() => setShowCreateModal(true)}>
          <Plus size={16} className="mr-2" />
          New Loan / Borrow Proposal
        </Button>
      </div>

      {/* Summary Row Aligned with Desktop Columns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Left Column Summary Card */}
        <Card className="bg-gradient-to-r from-emerald-900 to-slate-900 text-white p-6 rounded-3xl shadow-lg">
          <div className="flex justify-between items-center">
            <div>
              <span className="text-xs uppercase font-extrabold text-emerald-400 tracking-wider">
                Total Money Lent Out
              </span>
              <div className="text-3xl font-extrabold mt-1">{formatCurrency(summary.totalLent)}</div>
              <p className="text-[11px] text-slate-400 mt-1">Active & partially settled receivables</p>
            </div>
            <div className="p-3.5 bg-emerald-500/20 text-emerald-400 rounded-2xl">
              <Coins size={28} />
            </div>
          </div>
        </Card>

        {/* Right Column Summary Card */}
        <Card className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white p-6 rounded-3xl shadow-lg">
          <div className="flex justify-between items-center">
            <div>
              <span className="text-xs uppercase font-extrabold text-indigo-400 tracking-wider">
                Total Borrowed Outstanding
              </span>
              <div className="text-3xl font-extrabold mt-1">{formatCurrency(summary.totalBorrowed)}</div>
              <p className="text-[11px] text-slate-400 mt-1">Active & partially settled payables</p>
            </div>
            <div className="p-3.5 bg-indigo-500/20 text-indigo-400 rounded-2xl">
              <DollarSign size={28} />
            </div>
          </div>
        </Card>
      </div>

      {/* Pending Counterparty Acceptance Section */}
      {(pendingActionRequired.length > 0 || pendingOutgoing.length > 0) && (
        <Card className="bg-amber-500/10 border-amber-500/30 p-5 rounded-3xl space-y-4">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-400 font-bold text-base">
            <Clock size={20} />
            <span>Pending Counterparty Proposals ({pendingActionRequired.length + pendingOutgoing.length})</span>
          </div>

          {/* Incoming Proposals Awaiting Action */}
          {pendingActionRequired.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                Action Required (Awaiting Your Acceptance)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingActionRequired.map((proposal) => (
                  <div
                    key={proposal.id}
                    className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-amber-500/40 shadow-sm flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex justify-between items-start">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {proposal.user?.fullName || proposal.counterpartyName}
                        </span>
                        <Badge variant="warning">Action Required</Badge>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Proposal type: <strong className="uppercase">{proposal.effectiveDirection}</strong>
                      </p>
                      <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100 mt-2">
                        {formatCurrency(Number(proposal.principalAmount))}
                      </div>
                      {proposal.notes && (
                        <p className="text-xs text-slate-500 italic mt-1 font-normal">"{proposal.notes}"</p>
                      )}
                    </div>

                    <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <Button
                        variant="primary"
                        className="flex-1 text-xs py-1.5"
                        onClick={() => handleAcceptProposal(proposal.id)}
                      >
                        <CheckCircle2 size={14} className="mr-1" /> Accept Proposal
                      </Button>
                      <Button
                        variant="outline"
                        className="flex-1 text-xs py-1.5 text-rose-600 hover:bg-rose-50"
                        onClick={() => {
                          setSelectedLoan(proposal);
                          setShowAcceptRejectModal(true);
                        }}
                      >
                        <XCircle size={14} className="mr-1" /> Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Outgoing Pending Proposals */}
          {pendingOutgoing.length > 0 && (
            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900/80 dark:text-amber-400/80">
                Outgoing Proposals (Waiting for Counterparty)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingOutgoing.map((proposal) => (
                  <div
                    key={proposal.id}
                    className="bg-white/80 dark:bg-slate-900/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex justify-between items-center"
                  >
                    <div>
                      <div className="font-bold text-slate-800 dark:text-slate-200">
                        {proposal.counterpartyName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {formatCurrency(Number(proposal.principalAmount))} • Pending Counterparty
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      className="text-xs py-1 px-3 text-slate-500"
                      onClick={() => handleCancelProposal(proposal.id)}
                    >
                      Cancel
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Loading & Error States */}
      {loading ? (
        <div className="py-16 text-center text-slate-400 flex flex-col items-center justify-center gap-3">
          <RefreshCw className="animate-spin text-emerald-500" size={28} />
          <span>Loading verified lending ledgers...</span>
        </div>
      ) : error ? (
        <Card className="bg-rose-500/10 border-rose-500/30 p-8 text-center space-y-4 rounded-3xl">
          <div className="text-rose-500 flex justify-center">
            <AlertTriangle size={36} />
          </div>
          <div>
            <h3 className="font-bold text-lg text-slate-900 dark:text-slate-100">Unable to Fetch Ledgers</h3>
            <p className="text-sm text-slate-500 mt-1">{error}</p>
          </div>
          <Button variant="outline" onClick={loadLoans} className="mx-auto">
            <RefreshCw size={16} className="mr-2" /> Retry Connection
          </Button>
        </Card>
      ) : (
        /* Strict 2-Column Desktop Grid for Separate Ledgers */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {/* LEFT COLUMN: Lending Ledger (Money Lent Out) */}
          <div className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Coins className="text-emerald-500" size={20} />
                Lending Ledger (Money Lent Out)
              </h2>
              <span className="text-xs text-slate-400 font-semibold">{lendingLedger.length} Records</span>
            </div>

            {lendingLedger.length === 0 ? (
              <Card className="p-8 text-center border-dashed border-2 border-slate-200 dark:border-slate-800 rounded-3xl">
                <p className="text-slate-400 text-sm">No lending records found.</p>
                <Button
                  variant="outline"
                  className="mt-3 text-xs"
                  onClick={() => {
                    setType('lent');
                    setShowCreateModal(true);
                  }}
                >
                  <Plus size={14} className="mr-1" /> Record Money Lent
                </Button>
              </Card>
            ) : (
              <div className="space-y-4">{lendingLedger.map((loan) => renderLoanCard(loan, 'lent'))}</div>
            )}
          </div>

          {/* RIGHT COLUMN: Borrowing Ledger (Money Borrowed Outstanding) */}
          <div className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <DollarSign className="text-indigo-500" size={20} />
                Borrowing Ledger (Money Borrowed)
              </h2>
              <span className="text-xs text-slate-400 font-semibold">{borrowingLedger.length} Records</span>
            </div>

            {borrowingLedger.length === 0 ? (
              <Card className="p-8 text-center border-dashed border-2 border-slate-200 dark:border-slate-800 rounded-3xl">
                <p className="text-slate-400 text-sm">No borrowing records found.</p>
                <Button
                  variant="outline"
                  className="mt-3 text-xs"
                  onClick={() => {
                    setType('borrowed');
                    setShowCreateModal(true);
                  }}
                >
                  <Plus size={14} className="mr-1" /> Record Borrowed Funds
                </Button>
              </Card>
            ) : (
              <div className="space-y-4">
                {borrowingLedger.map((loan) => renderLoanCard(loan, 'borrowed'))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal 1: Create Proposal Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md space-y-4 shadow-2xl animate-fade-in">
            <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                New Loan / Borrow Proposal
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateLoan} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Ledger Direction
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as 'lent' | 'borrowed')}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-emerald-500"
                >
                  <option value="lent">Money I Am Lending Out</option>
                  <option value="borrowed">Money I Am Borrowing</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Counterparty Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Marcus Wright"
                  value={counterpartyName}
                  onChange={(e) => setCounterpartyName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Counterparty Contact / Moneto Email (Optional for Verification)
                </label>
                <input
                  type="email"
                  placeholder="e.g. marcus@example.com"
                  value={counterpartyContact}
                  onChange={(e) => setCounterpartyContact(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-emerald-500"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  If email matches a Moneto user, proposal requires their explicit acceptance.
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Principal Amount ({currencySymbol}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="1000.00"
                  value={principalAmount}
                  onChange={(e) => setPrincipalAmount(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Due Date (Optional)
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Notes / Agreement Terms
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Equipment purchase agreement split in 3 installments"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Create Proposal
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Record Partial Repayment Modal */}
      {showRepayModal && selectedLoan && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md space-y-4 shadow-2xl animate-fade-in">
            <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Record Partial Repayment
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowRepayModal(false);
                  setSelectedLoan(null);
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl space-y-1">
              <div className="text-xs text-slate-500">Counterparty: {selectedLoan.counterpartyName}</div>
              <div className="text-xs text-slate-500">
                Current Outstanding:
                <strong className="text-amber-600 dark:text-amber-400 font-extrabold ml-1">
                  {formatCurrency(selectedLoan.outstanding)}
                </strong>
              </div>
            </div>

            {repayError && (
              <div className="bg-rose-500/10 border border-rose-500/30 p-3 rounded-xl text-xs text-rose-600 dark:text-rose-400 font-medium">
                {repayError}
              </div>
            )}

            <form onSubmit={handleRepay} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Repayment Amount ({currencySymbol}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={selectedLoan.outstanding}
                  required
                  placeholder={`Max ${selectedLoan.outstanding.toFixed(2)}`}
                  value={repayAmount}
                  onChange={(e) => setRepayAmount(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-emerald-500"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Constraint: 0 &lt; Amount ≤ {formatCurrency(selectedLoan.outstanding)}
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Payment Notes / Reference
                </label>
                <input
                  type="text"
                  placeholder="e.g. Partial bank transfer installment 1"
                  value={repayNotes}
                  onChange={(e) => setRepayNotes(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowRepayModal(false);
                    setSelectedLoan(null);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Save Repayment Entry
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Reject Proposal Reason Modal */}
      {showAcceptRejectModal && selectedLoan && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md space-y-4 shadow-2xl animate-fade-in">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Reject Loan Proposal
            </h3>

            <p className="text-xs text-slate-500">
              You are rejecting the loan proposal from{' '}
              <strong>{selectedLoan.user?.fullName || selectedLoan.counterpartyName}</strong> for{' '}
              {formatCurrency(Number(selectedLoan.principalAmount))}.
            </p>

            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Rejection Reason (Optional)
              </label>
              <textarea
                rows={2}
                placeholder="e.g. Terms not agreed upon"
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowAcceptRejectModal(false);
                  setSelectedLoan(null);
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                className="bg-rose-600 hover:bg-rose-700 text-white"
                onClick={() => handleRejectProposal(selectedLoan.id)}
              >
                Confirm Rejection
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
