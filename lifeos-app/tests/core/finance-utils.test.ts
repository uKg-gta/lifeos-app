import { describe, expect, it } from 'vitest';
import {
  CUSTOM_CATEGORY_VALUE,
  budgetCycleStart,
  budgetUsage,
  collectBudgetCategories,
  collectTransactionCategories,
  financeCycles,
  financeSummary,
  resolveCategoryName,
  transactionDate,
  transactionsForCycle,
} from '../../src/core/finance-utils';
import { defaultWorkspace } from '../../src/core/workspace';
import type { Asset, Investment, Liability } from '../../src/core/types';

describe('finance cycles and net worth', () => {
  it('applies the configured reset day across month and year boundaries', () => {
    expect(budgetCycleStart('2026-12-05', 10)).toBe('2026-11-10');
    expect(budgetCycleStart('2026-12-10', 10)).toBe('2026-12-10');
    expect(budgetCycleStart('2026-01-02', 10)).toBe('2025-12-10');
  });

  it('normalizes legacy transaction dates using the supplied current year', () => {
    expect(transactionDate('5 Dec', new Date(2026, 11, 1))).toBe('2026-12-05');
    expect(transactionDate('2026-12-05', new Date(2027, 0, 1))).toBe('2026-12-05');
    expect(transactionDate('not a date', new Date(2026, 11, 1))).toBe('');
  });

  it('filters historical cycles and calculates budget usage and net worth', () => {
    const workspace = defaultWorkspace();
    workspace.transactions = [
      {
        id: 1,
        title: 'Salary',
        amount: 50000,
        type: 'income',
        category: 'Work',
        date: '2026-12-12',
      },
      {
        id: 2,
        title: 'Books',
        amount: 2000,
        type: 'expense',
        category: 'Education',
        date: '2026-12-13',
      },
      {
        id: 3,
        title: 'Old bill',
        amount: 1000,
        type: 'expense',
        category: 'Education',
        date: '2026-11-12',
      },
    ];
    workspace.assets = [{ id: 1, name: 'Cash', type: 'Cash', value: 10000 } satisfies Asset];
    workspace.investments = [
      {
        id: 2,
        name: 'Index',
        type: 'Mutual fund',
        units: '10',
        invested: 8000,
        currentValue: 12000,
        date: '2026-01-01',
      } satisfies Investment,
    ];
    workspace.liabilities = [
      { id: 3, name: 'Loan', type: 'Personal', amount: 5000 } satisfies Liability,
    ];
    const summary = financeSummary(workspace, '2026-12-15', 10);
    expect(summary).toMatchObject({
      income: 50000,
      expenses: 2000,
      savings: 48000,
      assets: 22000,
      liabilities: 5000,
      netWorth: 17000,
    });
    expect(
      budgetUsage(
        workspace.transactions,
        { name: 'Education', total: 5000, used: 0 },
        '2026-12-15',
        10,
      ),
    ).toBe(2000);
    expect(
      transactionsForCycle(workspace.transactions, '2026-11-10', 10).map((item) => item.id),
    ).toEqual([3]);
    expect(financeCycles(workspace.transactions, '2026-12-15', 10)).toContain('2026-12-10');
  });

  it('connects custom categories two-way between budgets and expense transactions', () => {
    const workspace = defaultWorkspace();
    workspace.budgets = [{ name: 'Gym', total: 2500, used: 0 }];
    workspace.transactions = [
      {
        id: 10,
        title: 'Coffee beans',
        amount: 450,
        type: 'expense',
        category: 'Coffee',
        date: '2026-12-15',
      },
      {
        id: 11,
        title: 'Dividend',
        amount: 1200,
        type: 'income',
        category: 'Dividends',
        date: '2026-12-15',
      },
    ];

    const expenseCategories = collectTransactionCategories(workspace, 'expense');
    const budgetCategories = collectBudgetCategories(workspace);
    const incomeCategories = collectTransactionCategories(workspace, 'income');

    expect(expenseCategories).toContain('Gym');
    expect(expenseCategories).toContain('Coffee');
    expect(expenseCategories).not.toContain('Dividends');

    expect(budgetCategories).toContain('Gym');
    expect(budgetCategories).toContain('Coffee');
    expect(budgetCategories).not.toContain('Dividends');

    expect(incomeCategories).toContain('Dividends');
    expect(incomeCategories).not.toContain('Gym');
  });

  it('resolves custom category input with trimming, 40-char limit, and case-insensitive matching', () => {
    const existing = ['Living', 'Gym', 'Coffee'];
    expect(resolveCategoryName(CUSTOM_CATEGORY_VALUE, '  gym  ', existing)).toBe('Gym');
    expect(resolveCategoryName(CUSTOM_CATEGORY_VALUE, '  Groceries  ', existing)).toBe('Groceries');
    expect(resolveCategoryName(CUSTOM_CATEGORY_VALUE, '   ', existing)).toBe('');
    expect(resolveCategoryName('Living', 'Ignored', existing)).toBe('Living');
    expect(resolveCategoryName(CUSTOM_CATEGORY_VALUE, 'A'.repeat(60), existing)).toHaveLength(40);
  });
});
