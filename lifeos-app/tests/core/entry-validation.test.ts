import { describe, expect, it } from 'vitest';
import type { Validation } from '../../src/core/entry-validation';
import {
  validateBudgetInput,
  validateGoalInput,
  validateHabitInput,
  validateNonNegativeValue,
  validateNoteInput,
  validateResourceInput,
  validateStudySessionInput,
  validateTaskInput,
  validateTransactionInput,
} from '../../src/core/entry-validation';

function validValue<T>(result: Validation<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

describe('entry validation', () => {
  it('validates task title, date and estimate while allowing an existing past task to be edited', () => {
    expect(
      validateTaskInput(' Read ', 'later', '2026-12-05', '30', '2026-12-06', '2026-12-07', false)
        .ok,
    ).toBe(false);
    expect(
      validateTaskInput(' Read ', 'later', '2026-12-05', '30', '2026-12-06', '2026-12-07', true),
    ).toEqual({
      ok: true,
      value: { title: 'Read', date: 'later', due: '2026-12-05', estimate: 30 },
    });
    expect(
      validateTaskInput('Read', 'today', '', '1500', '2026-12-06', '2026-12-07', false).ok,
    ).toBe(false);
  });
  it('validates note and goal/resource names', () => {
    expect(validateNoteInput('   ').ok).toBe(false);
    expect(validValue(validateNoteInput(' Note '))).toEqual({ title: 'Note' });
    expect(validValue(validateGoalInput(' Goal '))).toEqual({ title: 'Goal' });
    expect(validValue(validateResourceInput(' Book '))).toEqual({ title: 'Book' });
  });
  it('requires a positive transaction amount and a valid study session duration/date', () => {
    expect(validateTransactionInput('Books', '0', '2026-12-06').ok).toBe(false);
    expect(validateTransactionInput('Books', '125', '2026-12-06').ok).toBe(true);
    expect(validateStudySessionInput('0', '2026-12-06').ok).toBe(false);
    expect(validateStudySessionInput('45', '2026-12-06').ok).toBe(true);
  });
  it('requires selected habit days and positive budgets; permits zero-valued assets', () => {
    expect(validateHabitInput('Walk', 'selected', []).ok).toBe(false);
    const selected = validateHabitInput('Walk', 'selected', [1, 3, 1]);
    expect(selected.ok).toBe(true);
    if (selected.ok) expect(selected.value.days).toEqual([1, 3]);
    expect(validateBudgetInput('Food', '0').ok).toBe(false);
    expect(validateNonNegativeValue('Cash', '0', 'asset value').ok).toBe(true);
  });
});
