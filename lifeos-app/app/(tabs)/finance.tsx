import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import {
  ActionButton,
  BodyText,
  DatePickerField,
  EmptyState,
  Field,
  Metric,
  Panel,
  RecordRow,
  SelectField,
  Sheet,
  TextButton,
} from '../../src/components/NativeUI';
import { dayKey } from '../../src/core/date-utils';
import {
  CUSTOM_CATEGORY_VALUE,
  budgetCycleLabel as cycleLabel,
  budgetCycleStart as cycleStart,
  budgetUsage,
  collectBudgetCategories,
  collectTransactionCategories,
  financeCycles,
  financeSummary,
  resolveCategoryName,
  transactionDate,
  transactionsForCycle,
} from '../../src/core/finance-utils';
import {
  validateBudgetInput,
  validateNonNegativeValue,
  validateTransactionInput,
} from '../../src/core/entry-validation';
import { formatRupees } from '../../src/core/format-utils';
import { createRecordId } from '../../src/core/sync-core';
import type { Asset, Budget, Investment, Liability, Transaction } from '../../src/core/types';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';
import { TYPOGRAPHY } from '../../src/theme/tokens';
import { useThemeTokens } from '../../src/theme/use-theme';

type EntryKind = 'transaction' | 'budget' | 'asset' | 'investment' | 'liability';
type EditableEntry = Transaction | Budget | Asset | Investment | Liability;

const ASSET_TYPES = ['Cash', 'Bank account', 'Savings', 'Property', 'Other'];
const INVESTMENT_TYPES = ['Mutual fund', 'SIP', 'Stock', 'ETF', 'Fixed deposit', 'Other'];

function sheetTitle(kind: EntryKind, editing: EditableEntry | null): string {
  const verb = editing ? 'Edit' : 'Add';
  if (kind === 'transaction') return `${verb} transaction`;
  if (kind === 'budget') return `${verb} monthly budget`;
  if (kind === 'asset') return `${verb} asset or account`;
  if (kind === 'investment') return `${verb} investment record`;
  return `${verb} liability`;
}

export default function FinanceScreen() {
  const params = useLocalSearchParams<{ quickAdd?: string }>();
  const router = useRouter();
  const workspace = useLifeOSStore((state) => state.workspace);
  const preferences = useLifeOSStore((state) => state.preferences);
  const t = useThemeTokens();
  const scale = t.font === 'large' ? 1.1 : t.font === 'small' ? 0.93 : 1;
  const resetDay = Math.min(28, Math.max(1, preferences.budgetResetDay || 1));
  const today = dayKey();
  const currentCycle = cycleStart(today, resetDay);

  const [txnType, setTxnType] = useState<'expense' | 'income'>('expense');
  const [customCategory, setCustomCategory] = useState('');

  const transactionCategories = useMemo(
    () => collectTransactionCategories(workspace, txnType),
    [workspace, txnType],
  );
  const budgetCategories = useMemo(() => collectBudgetCategories(workspace), [workspace]);
  const transactionCategoryOptions = useMemo(
    () => [
      ...transactionCategories.map((item) => ({ value: item, label: item })),
      { value: CUSTOM_CATEGORY_VALUE, label: '+ Create custom category…' },
    ],
    [transactionCategories],
  );
  const budgetCategoryOptions = useMemo(
    () => [
      ...budgetCategories.map((item) => ({ value: item, label: item })),
      { value: CUSTOM_CATEGORY_VALUE, label: '+ Create custom category…' },
    ],
    [budgetCategories],
  );
  const assetTypes = [
    ...new Set([...ASSET_TYPES, ...workspace.assets.map((item) => item.type).filter(Boolean)]),
  ];
  const investmentTypes = [
    ...new Set([
      ...INVESTMENT_TYPES,
      ...workspace.investments.map((item) => item.type).filter(Boolean),
    ]),
  ];
  const cycles = useMemo(
    () => financeCycles(workspace.transactions, today, resetDay),
    [workspace.transactions, today, resetDay],
  );

  const [selectedCycle, setSelectedCycle] = useState(currentCycle);
  const [showAllTransactions, setShowAllTransactions] = useState(false);
  const [showAllInvestments, setShowAllInvestments] = useState(false);
  const [kind, setKind] = useState<EntryKind>('transaction');
  const [editing, setEditing] = useState<EditableEntry | null>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Living');
  const [date, setDate] = useState(today);
  const [name, setName] = useState('');
  const [entryType, setEntryType] = useState('Cash');
  const [units, setUnits] = useState('');
  const [invested, setInvested] = useState('');
  const [currentValue, setCurrentValue] = useState('');
  const [budgetLimit, setBudgetLimit] = useState('');

  const activeCycle = cycles.includes(selectedCycle) ? selectedCycle : currentCycle;
  const periodTransactions = transactionsForCycle(workspace.transactions, activeCycle, resetDay);
  const summary = financeSummary(workspace, today, resetDay);
  const income = summary.income;
  const expenses = summary.expenses;
  const assetsTotal = summary.assets;
  const liabilitiesTotal = summary.liabilities;

  const openForm = useCallback(
    (entryKind: EntryKind, item?: EditableEntry) => {
      setKind(entryKind);
      setEditing(item ?? null);
      setCustomCategory('');
      if (entryKind === 'transaction') {
        const row = item as Transaction | undefined;
        setTitle(row?.title ?? '');
        setAmount(row ? String(row.amount) : '');
        setTxnType(row?.type ?? 'expense');
        setCategory(row?.category ?? 'Living');
        setDate(row ? transactionDate(row.date) || today : today);
      } else if (entryKind === 'budget') {
        const row = item as Budget | undefined;
        setName(row?.name ?? 'Living');
        setBudgetLimit(row ? String(row.total) : '');
      } else if (entryKind === 'asset') {
        const row = item as Asset | undefined;
        setName(row?.name ?? '');
        setEntryType(row?.type ?? 'Cash');
        setAmount(row ? String(row.value) : '');
      } else if (entryKind === 'investment') {
        const row = item as Investment | undefined;
        setName(row?.name ?? '');
        setEntryType(row?.type ?? 'Mutual fund');
        setUnits(row?.units ?? '');
        setInvested(row ? String(row.invested) : '');
        setCurrentValue(row ? String(row.currentValue) : '');
        setDate(row?.date ?? '');
      } else {
        const row = item as Liability | undefined;
        setName(row?.name ?? '');
        setEntryType(row?.type ?? '');
        setAmount(row ? String(row.amount) : '');
      }
      setOpen(true);
    },
    [
      today,
      setKind,
      setEditing,
      setTitle,
      setAmount,
      setTxnType,
      setCategory,
      setDate,
      setName,
      setBudgetLimit,
      setEntryType,
      setUnits,
      setInvested,
      setCurrentValue,
      setOpen,
    ],
  );

  useEffect(() => {
    if (params.quickAdd !== 'expense') return;
    const handle = setTimeout(() => {
      openForm('transaction');
      router.setParams({ quickAdd: undefined });
    }, 0);
    return () => clearTimeout(handle);
  }, [params.quickAdd, openForm, router]);

  const saveEntry = () => {
    if (kind === 'transaction') {
      const result = validateTransactionInput(title, amount, date);
      if (!result.ok) {
        Alert.alert('Invalid transaction', result.error);
        return;
      }
      const resolvedCategory = resolveCategoryName(category, customCategory, transactionCategories);
      if (!resolvedCategory) {
        Alert.alert('Invalid category', 'Enter a custom category name.');
        return;
      }
      void workspaceSync.updateWorkspace((w) => {
        const data = {
          title: result.value.title,
          amount: result.value.amount,
          type: txnType,
          category: resolvedCategory,
          date: result.value.date,
        };
        const row = editing
          ? w.transactions.find((x) => x.id === (editing as Transaction).id)
          : null;
        if (row) Object.assign(row, data);
        else w.transactions.push({ id: createRecordId(), ...data });
      });
    } else if (kind === 'budget') {
      const resolvedBudgetName = resolveCategoryName(name, customCategory, budgetCategories);
      const result = validateBudgetInput(resolvedBudgetName, budgetLimit);
      if (!result.ok) {
        Alert.alert('Invalid budget', result.error);
        return;
      }
      const { name: budgetName, limit } = result.value;
      void workspaceSync.updateWorkspace((w) => {
        const oldName = (editing as Budget | null)?.name;
        const row = oldName ? w.budgets.find((x) => x.name === oldName) : null;
        const duplicate = w.budgets.find(
          (x) => x !== row && x.name.toLowerCase() === budgetName.toLowerCase(),
        );
        if (duplicate) {
          duplicate.total = limit;
          return;
        }
        if (row) Object.assign(row, { name: budgetName, total: limit });
        else w.budgets.push({ name: budgetName, total: limit, used: 0 });
      });
    } else if (kind === 'asset') {
      const result = validateNonNegativeValue(name, amount, 'asset value');
      if (!result.ok) {
        Alert.alert('Invalid asset', result.error);
        return;
      }
      const { name: assetName, amount: assetValue } = result.value;
      void workspaceSync.updateWorkspace((w) => {
        const row = editing ? w.assets.find((x) => x.id === (editing as Asset).id) : null;
        const data = { name: assetName, type: entryType, value: assetValue };
        if (row) Object.assign(row, data);
        else w.assets.push({ id: createRecordId(), ...data });
      });
    } else if (kind === 'investment') {
      const investedResult = validateNonNegativeValue(name, invested, 'invested value');
      const currentResult = validateNonNegativeValue(name, currentValue, 'current value');
      if (!investedResult.ok || !currentResult.ok) {
        Alert.alert('Invalid investment', 'Enter a name and non-negative invested/current values.');
        return;
      }
      const investedAmount = investedResult.value.amount;
      const currentAmount = currentResult.value.amount;
      const investmentName = investedResult.value.name;
      void workspaceSync.updateWorkspace((w) => {
        const row = editing ? w.investments.find((x) => x.id === (editing as Investment).id) : null;
        const data = {
          name: investmentName,
          type: entryType,
          units: units.trim(),
          invested: investedAmount,
          currentValue: currentAmount,
          date,
        };
        if (row) Object.assign(row, data);
        else w.investments.push({ id: createRecordId(), ...data });
      });
    } else {
      const result = validateNonNegativeValue(name, amount, 'liability amount');
      if (!result.ok) {
        Alert.alert('Invalid liability', result.error);
        return;
      }
      const { name: liabilityName, amount: liabilityAmount } = result.value;
      void workspaceSync.updateWorkspace((w) => {
        const row = editing ? w.liabilities.find((x) => x.id === (editing as Liability).id) : null;
        const data = { name: liabilityName, type: entryType.trim(), amount: liabilityAmount };
        if (row) Object.assign(row, data);
        else w.liabilities.push({ id: createRecordId(), ...data });
      });
    }
    setOpen(false);
  };

  const deleteEntry = (entryKind: EntryKind, item: EditableEntry) => {
    const snapshot = JSON.parse(JSON.stringify(item)) as EditableEntry;
    void workspaceSync.updateWorkspace((w) => {
      if (entryKind === 'transaction')
        w.transactions = w.transactions.filter((x) => x.id !== (snapshot as Transaction).id);
      else if (entryKind === 'budget')
        w.budgets = w.budgets.filter((x) => x.name !== (snapshot as Budget).name);
      else if (entryKind === 'asset')
        w.assets = w.assets.filter((x) => x.id !== (snapshot as Asset).id);
      else if (entryKind === 'investment')
        w.investments = w.investments.filter((x) => x.id !== (snapshot as Investment).id);
      else w.liabilities = w.liabilities.filter((x) => x.id !== (snapshot as Liability).id);
    });
    const labelMap: Record<EntryKind, string> = {
      transaction: 'Transaction',
      budget: 'Budget',
      asset: 'Asset',
      investment: 'Investment',
      liability: 'Liability',
    };
    useLifeOSStore.getState().showToast(`${labelMap[entryKind]} deleted.`, () => {
      void workspaceSync.updateWorkspace((w) => {
        if (entryKind === 'transaction') {
          const rec = snapshot as Transaction;
          if (!w.transactions.some((x) => x.id === rec.id)) w.transactions.unshift(rec);
        } else if (entryKind === 'budget') {
          const rec = snapshot as Budget;
          if (!w.budgets.some((x) => x.name === rec.name)) w.budgets.push(rec);
        } else if (entryKind === 'asset') {
          const rec = snapshot as Asset;
          if (!w.assets.some((x) => x.id === rec.id)) w.assets.push(rec);
        } else if (entryKind === 'investment') {
          const rec = snapshot as Investment;
          if (!w.investments.some((x) => x.id === rec.id)) w.investments.push(rec);
        } else {
          const rec = snapshot as Liability;
          if (!w.liabilities.some((x) => x.id === rec.id)) w.liabilities.push(rec);
        }
      });
    });
  };

  const budgetSpent = (budget: Budget) =>
    budgetUsage(workspace.transactions, budget, today, resetDay);

  const cycleOptions = useMemo(
    () =>
      cycles.map((key) => ({
        value: key,
        label: key === 'undated' ? 'Undated' : cycleLabel(key, resetDay),
      })),
    [cycles, resetDay],
  );

  return (
    <ScreenSurface
      title="Know where it goes."
      titleSize={34}
      subtitle="Your financial overview, based only on records you enter."
      right={<ActionButton label="+ Add transaction" onPress={() => openForm('transaction')} />}
    >
      <View style={[styles.notice, { backgroundColor: t.surface, borderColor: t.border }]}>
        <Text
          allowFontScaling
          style={{
            color: t.muted,
            fontSize: 12 * scale,
            lineHeight: 18 * scale,
            fontFamily: TYPOGRAPHY.body,
          }}
        >
          Manual finance records synced to your private cloud workspace. No bank, broker or live
          market connection.
        </Text>
      </View>

      <View style={styles.metricsRow}>
        <Metric label="Income this month" value={formatRupees(income)} detail="Manual entries" />
        <Metric
          label="Expenses this month"
          value={formatRupees(expenses)}
          detail="Manual entries"
        />
        <Metric
          label="Savings"
          value={formatRupees(income - expenses)}
          detail="Income minus expenses"
        />
      </View>

      <View style={styles.metricsRow}>
        <Metric
          label="Total assets"
          value={formatRupees(assetsTotal)}
          detail="Cash, accounts and investments"
        />
        <Metric
          label="Total liabilities"
          value={formatRupees(liabilitiesTotal)}
          detail="Outstanding debts"
        />
        <Metric
          label="Net worth"
          value={formatRupees(assetsTotal - liabilitiesTotal)}
          detail="Assets minus liabilities"
        />
      </View>

      <Panel
        title="Transactions"
        right={<TextButton label="+ Add" onPress={() => openForm('transaction')} />}
      >
        <SelectField
          value={activeCycle}
          options={cycleOptions}
          onChange={(val) => setSelectedCycle(val)}
        />
        {periodTransactions.length ? (
          [...periodTransactions]
            .reverse()
            .slice(0, showAllTransactions ? undefined : 4)
            .map((item) => (
              <RecordRow
                key={item.id}
                title={item.title}
                subtitle={`${item.category} · ${item.date}`}
                onPress={() => openForm('transaction', item)}
                right={
                  <View style={styles.rowRight}>
                    <Text
                      allowFontScaling
                      style={{
                        color: item.type === 'income' ? t.mint : t.danger,
                        fontSize: 13 * scale,
                        fontFamily: TYPOGRAPHY.bodyBold,
                        fontWeight: '700',
                      }}
                    >
                      {item.type === 'income' ? '+' : '−'}
                      {formatRupees(item.amount)}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete transaction ${item.title}`}
                      onPress={() => deleteEntry('transaction', item)}
                      hitSlop={8}
                    >
                      <Text allowFontScaling style={[styles.delBtn, { color: t.muted }]}>
                        ×
                      </Text>
                    </Pressable>
                  </View>
                }
              />
            ))
        ) : (
          <EmptyState text="No transactions for this cycle." />
        )}
        {periodTransactions.length > 4 ? (
          <TextButton
            label={
              showAllTransactions
                ? 'Show less'
                : `Open full expense list (${periodTransactions.length})`
            }
            onPress={() => setShowAllTransactions((value) => !value)}
          />
        ) : null}
      </Panel>

      <Panel
        title="Monthly budget"
        right={<TextButton label="+ Budget" onPress={() => openForm('budget')} />}
      >
        {workspace.budgets.length ? (
          workspace.budgets.map((budget) => {
            const used = budgetSpent(budget);
            const percent = budget.total ? Math.min(100, (used / budget.total) * 100) : 0;
            const overThreshold = budget.total > 0 && used / budget.total > 0.9;
            return (
              <Pressable
                key={budget.name}
                accessibilityRole="button"
                accessibilityLabel={`Edit budget ${budget.name}`}
                onPress={() => openForm('budget', budget)}
                style={[styles.budgetRow, { borderBottomColor: t.border }]}
              >
                <View style={styles.budgetHead}>
                  <Text
                    allowFontScaling
                    style={{
                      color: t.text,
                      fontSize: 13 * scale,
                      fontFamily: TYPOGRAPHY.bodySemibold,
                    }}
                  >
                    {budget.name}
                  </Text>
                  <View style={styles.rowRight}>
                    <Text
                      allowFontScaling
                      style={{
                        color: t.muted,
                        fontSize: 12 * scale,
                        fontFamily: TYPOGRAPHY.body,
                      }}
                    >
                      {formatRupees(used)} / {formatRupees(budget.total || 0)}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete budget ${budget.name}`}
                      onPress={() => deleteEntry('budget', budget)}
                      hitSlop={8}
                    >
                      <Text allowFontScaling style={[styles.delBtn, { color: t.muted }]}>
                        ×
                      </Text>
                    </Pressable>
                  </View>
                </View>
                <View style={[styles.barTrack, { backgroundColor: t.surfaceHighest }]}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${percent}%`,
                        backgroundColor: overThreshold ? t.danger : t.mint,
                      },
                    ]}
                  />
                </View>
                <Text
                  allowFontScaling
                  style={{
                    color: t.muted,
                    fontSize: 11 * scale,
                    fontFamily: TYPOGRAPHY.body,
                  }}
                >
                  {formatRupees(Math.max(0, (budget.total || 0) - used))} remaining
                </Text>
              </Pressable>
            );
          })
        ) : (
          <EmptyState text="No budgets yet. Add one to start tracking spending." />
        )}
      </Panel>

      <Panel
        title="Assets & accounts"
        right={
          <ActionButton label="+ Add asset" variant="secondary" onPress={() => openForm('asset')} />
        }
      >
        {workspace.assets.length ? (
          workspace.assets.map((item) => (
            <RecordRow
              key={item.id}
              title={item.name}
              subtitle={item.type || 'Asset'}
              onPress={() => openForm('asset', item)}
              right={
                <View style={styles.rowRight}>
                  <BodyText text={formatRupees(item.value)} strong />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Delete asset ${item.name}`}
                    onPress={() => deleteEntry('asset', item)}
                    hitSlop={8}
                  >
                    <Text allowFontScaling style={[styles.delBtn, { color: t.muted }]}>
                      ×
                    </Text>
                  </Pressable>
                </View>
              }
            />
          ))
        ) : (
          <EmptyState text="Add cash, bank balances or other assets to calculate net worth." />
        )}
      </Panel>

      <Panel
        title="Investment records"
        right={
          <ActionButton
            label="+ Add investment"
            variant="secondary"
            onPress={() => openForm('investment')}
          />
        }
      >
        {workspace.investments.length ? (
          workspace.investments.slice(0, showAllInvestments ? undefined : 4).map((item) => {
            const difference = item.currentValue - item.invested;
            const percent = item.invested ? (difference / item.invested) * 100 : 0;
            const positive = item.currentValue >= item.invested;
            return (
              <RecordRow
                key={item.id}
                title={item.name}
                subtitle={`${item.type} · Invested ${formatRupees(item.invested)} · ${item.units ? `${item.units} units · ` : ''}${item.date || 'No date'}`}
                onPress={() => openForm('investment', item)}
                right={
                  <View style={styles.rowRight}>
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <BodyText text={formatRupees(item.currentValue)} strong />
                      <Text
                        allowFontScaling
                        style={{
                          color: positive ? t.mint : t.danger,
                          fontSize: 11 * scale,
                          fontFamily: TYPOGRAPHY.bodySemibold,
                        }}
                      >
                        {`${formatRupees(difference)} (${percent.toFixed(1)}%)`}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete investment ${item.name}`}
                      onPress={() => deleteEntry('investment', item)}
                      hitSlop={8}
                    >
                      <Text allowFontScaling style={[styles.delBtn, { color: t.muted }]}>
                        ×
                      </Text>
                    </Pressable>
                  </View>
                }
              />
            );
          })
        ) : (
          <EmptyState text="No investments recorded yet." />
        )}
        {workspace.investments.length > 4 ? (
          <TextButton
            label={
              showAllInvestments
                ? 'Show less'
                : `Open full investment list (${workspace.investments.length})`
            }
            onPress={() => setShowAllInvestments((value) => !value)}
          />
        ) : null}
      </Panel>

      <Panel
        title="Liabilities"
        right={
          <ActionButton
            label="+ Add liability"
            variant="secondary"
            onPress={() => openForm('liability')}
          />
        }
      >
        {workspace.liabilities.length ? (
          workspace.liabilities.map((item) => (
            <RecordRow
              key={item.id}
              title={item.name}
              subtitle={item.type || 'Liability'}
              onPress={() => openForm('liability', item)}
              right={
                <View style={styles.rowRight}>
                  <BodyText text={formatRupees(item.amount)} strong />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Delete liability ${item.name}`}
                    onPress={() => deleteEntry('liability', item)}
                    hitSlop={8}
                  >
                    <Text allowFontScaling style={[styles.delBtn, { color: t.muted }]}>
                      ×
                    </Text>
                  </Pressable>
                </View>
              }
            />
          ))
        ) : (
          <EmptyState text="No liabilities recorded." />
        )}
      </Panel>

      <Sheet
        visible={open}
        title={sheetTitle(kind, editing)}
        onClose={() => setOpen(false)}
        onSave={saveEntry}
      >
        {kind === 'transaction' ? (
          <>
            <SelectField
              label="Type"
              value={txnType}
              options={[
                { value: 'expense', label: 'Expense' },
                { value: 'income', label: 'Income' },
              ]}
              onChange={(v) => {
                const nextType = v as 'expense' | 'income';
                setTxnType(nextType);
                if (category !== CUSTOM_CATEGORY_VALUE) {
                  const nextCategories = collectTransactionCategories(workspace, nextType);
                  if (!nextCategories.includes(category)) {
                    setCategory(nextType === 'income' ? 'Income' : 'Living');
                  }
                }
              }}
            />
            <Field
              label="Description"
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Books, allowance"
            />
            <Field
              label="Amount (₹)"
              value={amount}
              onChangeText={setAmount}
              placeholder="0"
              keyboardType="decimal-pad"
            />
            <SelectField
              label="Category"
              value={category}
              options={transactionCategoryOptions}
              onChange={(val) => {
                setCategory(val);
                if (val !== CUSTOM_CATEGORY_VALUE) setCustomCategory('');
              }}
            />
            {category === CUSTOM_CATEGORY_VALUE ? (
              <Field
                label="Custom category name"
                value={customCategory}
                onChangeText={setCustomCategory}
                placeholder={
                  txnType === 'income' ? 'e.g. Bonus, Dividends' : 'e.g. Groceries, Rent, Gym'
                }
              />
            ) : null}
            <DatePickerField label="Date" value={date} onChange={setDate} />
          </>
        ) : null}
        {kind === 'budget' ? (
          <>
            <SelectField
              label="Expense category"
              value={name}
              options={budgetCategoryOptions}
              onChange={(val) => {
                setName(val);
                if (val !== CUSTOM_CATEGORY_VALUE) setCustomCategory('');
              }}
            />
            {name === CUSTOM_CATEGORY_VALUE ? (
              <Field
                label="Custom category name"
                value={customCategory}
                onChangeText={setCustomCategory}
                placeholder="e.g. Groceries, Rent, Gym"
              />
            ) : null}
            <BodyText
              text="Custom categories added here also appear when logging an expense."
              muted
              size={11}
            />
            <Field
              label="Monthly limit (₹)"
              value={budgetLimit}
              onChangeText={setBudgetLimit}
              keyboardType="decimal-pad"
            />
          </>
        ) : null}
        {kind === 'asset' ? (
          <>
            <Field
              label="Name"
              value={name}
              onChangeText={setName}
              placeholder="e.g. Savings account"
            />
            <SelectField
              label="Type"
              value={entryType}
              options={assetTypes}
              onChange={setEntryType}
            />
            <Field
              label="Current value (₹)"
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
            />
          </>
        ) : null}
        {kind === 'investment' ? (
          <>
            <Field
              label="Investment name"
              value={name}
              onChangeText={setName}
              placeholder="e.g. Nifty 50 index fund"
            />
            <SelectField
              label="Type"
              value={entryType}
              options={investmentTypes}
              onChange={setEntryType}
            />
            <Field
              label="Units / quantity (optional)"
              value={units}
              onChangeText={setUnits}
              placeholder="e.g. 12.5"
            />
            <Field
              label="Amount invested (₹)"
              value={invested}
              onChangeText={setInvested}
              keyboardType="decimal-pad"
            />
            <Field
              label="Current value (₹)"
              value={currentValue}
              onChangeText={setCurrentValue}
              keyboardType="decimal-pad"
            />
            <DatePickerField label="Date (optional)" value={date} onChange={setDate} optional />
          </>
        ) : null}
        {kind === 'liability' ? (
          <>
            <Field
              label="Name"
              value={name}
              onChangeText={setName}
              placeholder="e.g. Education loan"
            />
            <Field
              label="Type"
              value={entryType}
              onChangeText={setEntryType}
              placeholder="Loan, credit balance…"
            />
            <Field
              label="Outstanding amount (₹)"
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
            />
          </>
        ) : null}
      </Sheet>
    </ScreenSurface>
  );
}

const styles = StyleSheet.create({
  notice: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  delBtn: {
    fontSize: 18,
    fontWeight: '600',
    paddingHorizontal: 2,
  },
  budgetRow: {
    gap: 6,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  budgetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  barTrack: {
    height: 7,
    borderRadius: 8,
    overflow: 'hidden',
  },
  barFill: {
    height: 7,
  },
});
