import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Text, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import {
  ActionButton,
  BodyText,
  ChoiceField,
  DatePickerField,
  EmptyState,
  Field,
  Metric,
  Panel,
  RecordRow,
  Sheet,
  TextButton,
} from '../../src/components/NativeUI';
import { dayKey } from '../../src/core/date-utils';
import {
  budgetCycleLabel as cycleLabel,
  budgetCycleStart as cycleStart,
  budgetUsage,
  financeCycles,
  financeSummary,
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
import { useThemeTokens } from '../../src/theme/use-theme';

type EntryKind = 'transaction' | 'budget' | 'asset' | 'investment' | 'liability';
type EditableEntry = Transaction | Budget | Asset | Investment | Liability;
const CATEGORIES = ['Living', 'Study', 'Health', 'Personal', 'Income', 'Investment', 'Other'];
const ASSET_TYPES = ['Cash', 'Bank account', 'Savings', 'Property', 'Other'];
const INVESTMENT_TYPES = ['Mutual fund', 'SIP', 'Stock', 'ETF', 'Fixed deposit', 'Other'];
export default function FinanceScreen() {
  const params = useLocalSearchParams<{ quickAdd?: string }>();
  const router = useRouter();
  const workspace = useLifeOSStore((state) => state.workspace);
  const preferences = useLifeOSStore((state) => state.preferences);
  const theme = useThemeTokens();
  const resetDay = Math.min(28, Math.max(1, preferences.budgetResetDay || 1));
  const today = dayKey();
  const currentCycle = cycleStart(today, resetDay);
  const transactionCategories = [
    ...new Set([
      ...CATEGORIES,
      ...workspace.transactions.map((item) => item.category).filter(Boolean),
    ]),
  ];
  const budgetCategories = [
    ...new Set([...CATEGORIES, ...workspace.budgets.map((item) => item.name).filter(Boolean)]),
  ];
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
  const [txnType, setTxnType] = useState<'expense' | 'income'>('expense');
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
        setDate(row?.date ?? today);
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
      void workspaceSync.updateWorkspace((w) => {
        const data = {
          title: result.value.title,
          amount: result.value.amount,
          type: txnType,
          category,
          date: result.value.date,
        };
        const row = editing
          ? w.transactions.find((x) => x.id === (editing as Transaction).id)
          : null;
        if (row) Object.assign(row, data);
        else w.transactions.push({ id: createRecordId(), ...data });
      });
    } else if (kind === 'budget') {
      const result = validateBudgetInput(name, budgetLimit);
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
      const investedAmount = investedResult.value.amount,
        currentAmount = currentResult.value.amount;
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
    useLifeOSStore.getState().showToast(`Removed ${entryKind} entry.`, () => {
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

  return (
    <ScreenSurface
      title="Finance"
      subtitle="Transactions, budgets, assets, investments and liabilities."
      right={<ActionButton label="+ Add transaction" onPress={() => openForm('transaction')} />}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Metric label="Income · current cycle" value={formatRupees(income)} />
        <Metric label="Expenses · current cycle" value={formatRupees(expenses)} />
        <Metric label="Savings" value={formatRupees(income - expenses)} />
      </View>
      <Panel title="Transactions">
        <ChoiceField
          label="Budget cycle"
          value={activeCycle === 'undated' ? 'Undated' : cycleLabel(activeCycle, resetDay)}
          options={cycles.map((key) => (key === 'undated' ? 'Undated' : cycleLabel(key, resetDay)))}
          onChange={(value) => {
            const label = String(value);
            setSelectedCycle(
              label === 'Undated'
                ? 'undated'
                : (cycles.find((key) => key !== 'undated' && cycleLabel(key, resetDay) === label) ??
                    currentCycle),
            );
          }}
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
                  <View style={{ alignItems: 'flex-end', gap: 5 }}>
                    <Text
                      style={{
                        color: item.type === 'income' ? theme.mint : theme.danger,
                        fontSize: 13,
                        fontWeight: '700',
                      }}
                    >
                      {item.type === 'income' ? '+' : '−'}
                      {formatRupees(item.amount)}
                    </Text>
                    <TextButton
                      label="Delete"
                      danger
                      onPress={() => deleteEntry('transaction', item)}
                    />
                  </View>
                }
              />
            ))
        ) : (
          <EmptyState text="No transactions for this budget cycle." />
        )}
        {periodTransactions.length > 4 ? (
          <TextButton
            label={
              showAllTransactions
                ? 'Show less'
                : `Open full transaction list (${periodTransactions.length})`
            }
            onPress={() => setShowAllTransactions((value) => !value)}
          />
        ) : null}
      </Panel>
      <Panel
        title="Budgets"
        right={<ActionButton label="+ Add budget" onPress={() => openForm('budget')} />}
      >
        {workspace.budgets.length ? (
          workspace.budgets.map((budget) => {
            const used = budgetSpent(budget),
              percent = budget.total ? Math.min(100, (used / budget.total) * 100) : 0;
            return (
              <View key={budget.name} style={{ gap: 7, paddingVertical: 7 }}>
                <RecordRow
                  title={budget.name}
                  subtitle={`${formatRupees(used)} / ${formatRupees(budget.total)} · ${formatRupees(Math.max(0, budget.total - used))} remaining`}
                  onPress={() => openForm('budget', budget)}
                  right={
                    <TextButton
                      label="Delete"
                      danger
                      onPress={() => deleteEntry('budget', budget)}
                    />
                  }
                />
                <View
                  style={{
                    height: 7,
                    backgroundColor: theme.surfaceHighest,
                    borderRadius: 8,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      width: `${percent}%`,
                      height: 7,
                      backgroundColor: percent > 90 ? theme.danger : theme.mint,
                    }}
                  />
                </View>
              </View>
            );
          })
        ) : (
          <EmptyState text="No budgets yet. Add one to start tracking spending." />
        )}
      </Panel>
      <Panel title="Net worth">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Metric label="Total assets" value={formatRupees(assetsTotal)} />
          <Metric label="Liabilities" value={formatRupees(liabilitiesTotal)} />
          <Metric label="Net worth" value={formatRupees(assetsTotal - liabilitiesTotal)} />
        </View>
      </Panel>
      <Panel
        title="Assets"
        right={<ActionButton label="+ Add asset" onPress={() => openForm('asset')} />}
      >
        {workspace.assets.length ? (
          workspace.assets.map((item) => (
            <RecordRow
              key={item.id}
              title={item.name}
              subtitle={item.type || 'Asset'}
              onPress={() => openForm('asset', item)}
              right={
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <BodyText text={formatRupees(item.value)} strong />
                  <TextButton label="Delete" danger onPress={() => deleteEntry('asset', item)} />
                </View>
              }
            />
          ))
        ) : (
          <EmptyState text="Add cash, bank balances or other assets to calculate net worth." />
        )}
      </Panel>
      <Panel
        title="Investments"
        right={<ActionButton label="+ Add investment" onPress={() => openForm('investment')} />}
      >
        {workspace.investments.length ? (
          workspace.investments.slice(0, showAllInvestments ? undefined : 4).map((item) => {
            const difference = item.currentValue - item.invested,
              percent = item.invested ? (difference / item.invested) * 100 : 0;
            return (
              <RecordRow
                key={item.id}
                title={item.name}
                subtitle={`${item.type} · Invested ${formatRupees(item.invested)}${item.units ? ` · ${item.units} units` : ''} · ${item.date || 'No date'}`}
                onPress={() => openForm('investment', item)}
                right={
                  <View style={{ alignItems: 'flex-end', gap: 5 }}>
                    <BodyText text={formatRupees(item.currentValue)} strong />
                    <BodyText
                      text={`${formatRupees(difference)} (${percent.toFixed(1)}%)`}
                      muted
                      size={11}
                    />
                    <TextButton
                      label="Delete"
                      danger
                      onPress={() => deleteEntry('investment', item)}
                    />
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
        right={<ActionButton label="+ Add liability" onPress={() => openForm('liability')} />}
      >
        {workspace.liabilities.length ? (
          workspace.liabilities.map((item) => (
            <RecordRow
              key={item.id}
              title={item.name}
              subtitle={item.type || 'Liability'}
              onPress={() => openForm('liability', item)}
              right={
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <BodyText text={formatRupees(item.amount)} strong />
                  <TextButton
                    label="Delete"
                    danger
                    onPress={() => deleteEntry('liability', item)}
                  />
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
        title={`${editing ? 'Edit' : 'Add'} ${kind}`}
        onClose={() => setOpen(false)}
        onSave={saveEntry}
      >
        {kind === 'transaction' ? (
          <>
            <ChoiceField
              label="Type"
              value={txnType}
              options={['expense', 'income']}
              onChange={(v) => setTxnType(v as 'expense' | 'income')}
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
              keyboardType="decimal-pad"
            />
            <ChoiceField
              label="Category"
              value={category}
              options={transactionCategories}
              onChange={(v) => setCategory(String(v))}
            />
            <DatePickerField label="Date" value={date} onChange={setDate} />
          </>
        ) : null}
        {kind === 'budget' ? (
          <>
            <ChoiceField
              label="Expense category"
              value={name}
              options={budgetCategories}
              onChange={(v) => setName(String(v))}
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
            <ChoiceField
              label="Type"
              value={entryType}
              options={assetTypes}
              onChange={(v) => setEntryType(String(v))}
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
              placeholder="e.g. Index fund"
            />
            <ChoiceField
              label="Type"
              value={entryType}
              options={investmentTypes}
              onChange={(v) => setEntryType(String(v))}
            />
            <Field label="Units / quantity (optional)" value={units} onChangeText={setUnits} />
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
