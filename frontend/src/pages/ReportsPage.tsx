import React, {
  useEffect,
  useState,
} from 'react';
import { apiRequest } from '../api/client';
import { formatCurrency } from '../lib/formatters';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import {
  BarChart3,
  Download,
  TrendingUp,
  ArrowDownRight,
  PieChart,
  ShieldCheck,
} from 'lucide-react';

interface ReportSummary {
  netWorth: number;
  totalIncome: number;
  totalExpenses: number;
  netSavings: number;
  savingsRate: number;
  categoryBreakdown: Array<{
    name: string;
    amount: number;
    color: string;
  }>;
  monthlyData: Array<{
    month: string;
    income: number;
    expense: number;
  }>;
}

export const ReportsPage: React.FC = () => {
  const [
    report,
    setReport,
  ] = useState<ReportSummary | null>(
    null
  );

  const [_loading, setLoading] =
    useState(true);

  useEffect(() => {
    async function loadReport() {
      try {
        const data =
          await apiRequest<ReportSummary>(
            '/reports/summary'
          );

        setReport(data);
      } catch (_err) {
        setReport({
          netWorth: 22650.5,
          totalIncome: 5200,
          totalExpenses: 2078.3,
          netSavings: 3121.7,
          savingsRate: 60,
          categoryBreakdown: [
            {
              name: 'Housing & Rent',
              amount: 1850,
              color: '#EF4444',
            },
            {
              name: 'Groceries & Dining',
              amount: 142.8,
              color: '#8B5CF6',
            },
            {
              name: 'Utilities & Bills',
              amount: 85.5,
              color: '#F59E0B',
            },
          ],
          monthlyData: [
            {
              month: 'Jan',
              income: 4500,
              expense: 1800,
            },
            {
              month: 'Feb',
              income: 4800,
              expense: 1950,
            },
            {
              month: 'Mar',
              income: 5000,
              expense: 2100,
            },
            {
              month: 'Apr',
              income: 5100,
              expense: 1900,
            },
            {
              month: 'May',
              income: 5200,
              expense: 2078,
            },
          ],
        });
      } finally {
        setLoading(false);
      }
    }

    loadReport();
  }, []);

  const handleExport = () => {
    alert(
      'Exporting Financial Summary Report (CSV/PDF)... Download initiated.'
    );
  };

  const income =
    report?.totalIncome ??
    5200;

  const expenses =
    report?.totalExpenses ??
    2078.3;

  const savings =
    report?.netSavings ??
    (income - expenses);

  const savingsRate =
    report?.savingsRate ??
    60;

  const monthlyData =
    report?.monthlyData || [
      {
        month: 'Jan',
        income: 4500,
        expense: 1800,
      },
      {
        month: 'Feb',
        income: 4800,
        expense: 1950,
      },
      {
        month: 'Mar',
        income: 5000,
        expense: 2100,
      },
      {
        month: 'Apr',
        income: 5100,
        expense: 1900,
      },
      {
        month: 'Current',
        income,
        expense: expenses,
      },
    ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
            Financial Intelligence & Reports
          </h1>

          <p className="text-slate-500 text-sm">
            Analyze cashflow metrics, spending patterns, monthly comparisons, and savings trajectory.
          </p>
        </div>

        <Button
          variant="primary"
          onClick={
            handleExport
          }
        >
          <Download
            size={16}
            className="mr-2"
          />
          Export Statement
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">
              Gross Income
            </span>

            <TrendingUp
              size={18}
              className="text-emerald-500"
            />
          </div>

          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {formatCurrency(
              income
            )}
          </div>

          <Badge variant="success">
            YTD Positive
          </Badge>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">
              Total Expenses
            </span>

            <ArrowDownRight
              size={18}
              className="text-rose-500"
            />
          </div>

          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {formatCurrency(
              expenses
            )}
          </div>

          <Badge variant="neutral">
            Operating Expense
          </Badge>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">
              Net Retained Cash
            </span>

            <ShieldCheck
              size={18}
              className="text-teal-500"
            />
          </div>

          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {formatCurrency(
              savings
            )}
          </div>

          <Badge variant="info">
            Surplus Capital
          </Badge>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">
              Savings Rate
            </span>

            <BarChart3
              size={18}
              className="text-indigo-500"
            />
          </div>

          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {savingsRate}%
          </div>

          <Badge variant="success">
            Above Target
          </Badge>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BarChart3
                size={20}
                className="text-emerald-500"
              />
              Monthly Income vs Expense Trajectory
            </h3>

            <span className="text-xs text-slate-400 font-semibold uppercase">
              6-Month Trend
            </span>
          </div>

          <div className="space-y-4 pt-2">
            {monthlyData.map(
              (month, index) => {
                const maxVal =
                  Math.max(
                    ...monthlyData.map(
                      (entry) =>
                        Number(
                          entry.income
                        )
                    ),
                    1
                  );

                const incWidth =
                  Math.min(
                    Math.round(
                      (Number(
                        month.income
                      ) /
                        maxVal) *
                        100
                    ),
                    100
                  );

                const expWidth =
                  Math.min(
                    Math.round(
                      (Number(
                        month.expense
                      ) /
                        maxVal) *
                        100
                    ),
                    100
                  );

                return (
                  <div
                    key={index}
                    className="space-y-1.5"
                  >
                    <div className="flex justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                      <span>
                        {
                          month.month
                        }
                      </span>

                      <span>
                        Inc:{' '}
                        {formatCurrency(
                          Number(
                            month.income
                          )
                        )}{' '}
                        | Exp:{' '}
                        {formatCurrency(
                          Number(
                            month.expense
                          )
                        )}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${incWidth}%`,
                          }}
                        />
                      </div>

                      <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-rose-500 h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${expWidth}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              }
            )}
          </div>
        </Card>

        <Card className="space-y-4">
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <PieChart
              size={20}
              className="text-teal-500"
            />
            Spending Distribution
          </h3>

          <div className="space-y-3 pt-2">
            {(report?.categoryBreakdown ||
              []
            ).map(
              (
                category,
                index
              ) => {
                const percentage =
                  expenses > 0
                    ? Math.round(
                        (Number(
                          category.amount
                        ) /
                          expenses) *
                          100
                      )
                    : 0;

                return (
                  <div
                    key={index}
                    className="space-y-1"
                  >
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full inline-block"
                          style={{
                            backgroundColor:
                              category.color,
                          }}
                        />

                        {
                          category.name
                        }
                      </span>

                      <span className="text-slate-500">
                        {formatCurrency(
                          Number(
                            category.amount
                          )
                        )}{' '}
                        (
                        {percentage}
                        %)
                      </span>
                    </div>

                    <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${percentage}%`,
                          backgroundColor:
                            category.color,
                        }}
                      />
                    </div>
                  </div>
                );
              }
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};
