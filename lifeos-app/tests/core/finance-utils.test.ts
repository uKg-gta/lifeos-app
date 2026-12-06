import { describe, expect, it } from 'vitest';
import {
  budgetCycleStart,
  budgetUsage,
  financeCycles,
  financeSummary,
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
});
