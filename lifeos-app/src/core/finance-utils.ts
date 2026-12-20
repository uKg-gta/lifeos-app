import type { Budget, Transaction, Workspace } from './types';
import { dayKey } from './date-utils';

export const DEFAULT_BUDGET_CATEGORIES = [
  'Living',
  'Study',
  'Health',
  'Personal',
  'Food',
  'Transport',
  'Bills',
  'Shopping',
  'Other',
] as const;

export const DEFAULT_INCOME_CATEGORIES = [
  'Income',
  'Salary',
  'Freelance',
  'Investment',
  'Other',
] as const;

export const CUSTOM_CATEGORY_VALUE = '__custom__';

function dedupeCategories(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const clean = String(raw || '')
      .trim()
      .slice(0, 40);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }
  return result;
}

export function collectBudgetCategories(
  workspace: Pick<Workspace, 'budgets' | 'transactions'>,
): string[] {
  return dedupeCategories([
    ...DEFAULT_BUDGET_CATEGORIES,
    ...workspace.budgets.map((item) => item.name),
    ...workspace.transactions
      .filter((item) => item.type === 'expense')
      .map((item) => item.category),
  ]);
}

export function collectTransactionCategories(
  workspace: Pick<Workspace, 'budgets' | 'transactions'>,
  type: 'expense' | 'income' = 'expense',
): string[] {
  if (type === 'income') {
    return dedupeCategories([
      ...DEFAULT_INCOME_CATEGORIES,
      ...workspace.transactions
        .filter((item) => item.type === 'income')
        .map((item) => item.category),
    ]);
  }
  return dedupeCategories([
    ...DEFAULT_BUDGET_CATEGORIES,
    ...workspace.budgets.map((item) => item.name),
    ...workspace.transactions
      .filter((item) => item.type === 'expense')
      .map((item) => item.category),
  ]);
}

export function resolveCategoryName(
  selected: string,
  customInput: string,
  existingCategories: readonly string[] = [],
): string {
  const raw = (selected === CUSTOM_CATEGORY_VALUE ? customInput : selected)
    .trim()
    .slice(0, 40);
  if (!raw) return '';
  const lower = raw.toLowerCase();
  const match = existingCategories.find((item) => item.trim().toLowerCase() === lower);
  return match ?? raw;
}

export function transactionDate(raw: string, now = new Date()): string {
  const value = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const dayMonth = value.match(/^(\d{1,2})\s+([A-Za-z]{3,})$/);
  const parsed = new Date(
    dayMonth ? `${dayMonth[2]} ${dayMonth[1]}, ${now.getFullYear()} 12:00:00` : value,
  );
  if (Number.isNaN(parsed.getTime())) return '';
  if (!/\b\d{4}\b/.test(value)) parsed.setFullYear(now.getFullYear());
  return dayKey(parsed);
}

export function budgetCycleStart(dateKey: string, resetDay = 1): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return '';
  const date = new Date(dateKey + 'T12:00:00');
  if (Number.isNaN(date.getTime())) return '';
  const safeResetDay = Math.min(28, Math.max(1, Math.floor(Number(resetDay) || 1)));
  if (date.getDate() < safeResetDay) date.setMonth(date.getMonth() - 1);
  date.setDate(safeResetDay);
  return dayKey(date);
}

export function budgetCycleLabel(key: string, resetDay: number): string {
  const start = new Date(key + 'T12:00:00');
  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);
  end.setDate(resetDay - 1);
  return `${start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

export function transactionCycle(transaction: Transaction, resetDay = 1, now = new Date()): string {
  return budgetCycleStart(transactionDate(transaction.date, now), resetDay);
}

export function financeCycles(transactions: Transaction[], today: string, resetDay = 1): string[] {
  const current = budgetCycleStart(today, resetDay);
  const values = [
    ...new Set([
      current,
      ...transactions.map((item) => transactionCycle(item, resetDay) || 'undated'),
    ]),
  ];
  return values.sort(
    (left, right) =>
      (left === 'undated' ? 1 : 0) - (right === 'undated' ? 1 : 0) || right.localeCompare(left),
  );
}

export function transactionsForCycle(
  transactions: Transaction[],
  cycle: string,
  resetDay = 1,
): Transaction[] {
  return transactions.filter((item) => {
    const key = transactionCycle(item, resetDay);
    return cycle === 'undated' ? !key : key === cycle;
  });
}

export function budgetCycleTransactions(
  transactions: Transaction[],
  today: string,
  resetDay = 1,
): Transaction[] {
  return transactionsForCycle(transactions, budgetCycleStart(today, resetDay), resetDay);
}

export interface FinanceSummary {
  cycle: string;
  income: number;
  expenses: number;
  savings: number;
  assets: number;
  liabilities: number;
  netWorth: number;
}

export function financeSummary(workspace: Workspace, today: string, resetDay = 1): FinanceSummary {
  const current = budgetCycleTransactions(workspace.transactions, today, resetDay);
  const income = current
    .filter((item) => item.type === 'income')
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const expenses = current
    .filter((item) => item.type === 'expense')
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const assets =
    workspace.investments.reduce((sum, item) => sum + (Number(item.currentValue) || 0), 0) +
    workspace.assets.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  const liabilities = workspace.liabilities.reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0,
  );
  return {
    cycle: budgetCycleStart(today, resetDay),
    income,
    expenses,
    savings: income - expenses,
    assets,
    liabilities,
    netWorth: assets - liabilities,
  };
}

export function budgetUsage(
  transactions: Transaction[],
  budget: Budget,
  today: string,
  resetDay = 1,
): number {
  const name = String(budget.name || '')
    .trim()
    .toLowerCase();
  return budgetCycleTransactions(transactions, today, resetDay)
    .filter(
      (item) =>
        item.type === 'expense' &&
        String(item.category || '')
          .trim()
          .toLowerCase() === name,
    )
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
}
