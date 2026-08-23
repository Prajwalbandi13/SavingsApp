import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { getNextSalaryDate, calculateSafeToSpend, getMonthlySummary, getInvestmentSummary, type SafeToSpendBreakdown } from '@/lib/finance';
import type { AppUser, Transaction, RecurringPayment, Investment, Goal, Debt } from '@/lib/types';

type TableName = 'transactions' | 'recurring_payments' | 'investments' | 'goals' | 'debts';

interface FinanceContextValue {
  user: AppUser | null;
  transactions: Transaction[];
  recurring: RecurringPayment[];
  investments: Investment[];
  goals: Goal[];
  debts: Debt[];
  loading: boolean;
  error: string | null;
  summary: ReturnType<typeof getMonthlySummary>;
  investmentSummary: ReturnType<typeof getInvestmentSummary>;
  safeToSpend: SafeToSpendBreakdown;
  refresh: () => Promise<void>;
  updateUser: (updates: Partial<AppUser>) => Promise<void>;
  addTransaction: (data: Omit<Transaction, 'id' | 'created_at'>) => Promise<void>;
  updateTransaction: (id: string, data: Partial<Transaction>) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  addRecurring: (data: Omit<RecurringPayment, 'id' | 'created_at'>) => Promise<void>;
  updateRecurring: (id: string, data: Partial<RecurringPayment>) => Promise<void>;
  deleteRecurring: (id: string) => Promise<void>;
  addInvestment: (data: Omit<Investment, 'id' | 'created_at'>) => Promise<void>;
  updateInvestment: (id: string, data: Partial<Investment>) => Promise<void>;
  deleteInvestment: (id: string) => Promise<void>;
  addGoal: (data: Omit<Goal, 'id' | 'created_at'>) => Promise<void>;
  updateGoal: (id: string, data: Partial<Goal>) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  addDebt: (data: Omit<Debt, 'id' | 'created_at'>) => Promise<void>;
  updateDebt: (id: string, data: Partial<Debt>) => Promise<void>;
  deleteDebt: (id: string) => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recurring, setRecurring] = useState<RecurringPayment[]>([]);
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    setError(null);
    const [userResult, txResult, recurringResult, investmentsResult, goalsResult, debtsResult] = await Promise.all([
      supabase.from('app_user').select('*').limit(1).maybeSingle(),
      supabase.from('transactions').select('*').order('date', { ascending: false }),
      supabase.from('recurring_payments').select('*').order('next_date'),
      supabase.from('investments').select('*').order('created_at', { ascending: false }),
      supabase.from('goals').select('*').order('created_at'),
      supabase.from('debts').select('*').order('date', { ascending: false }),
    ]);
    if (userResult.error) throw userResult.error;
    setUser(userResult.data as AppUser | null);
    setTransactions((txResult.data || []) as Transaction[]);
    setRecurring((recurringResult.data || []) as RecurringPayment[]);
    setInvestments((investmentsResult.data || []) as Investment[]);
    setGoals((goalsResult.data || []) as Goal[]);
    setDebts((debtsResult.data || []) as Debt[]);
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (mounted) await refresh();
      } catch (e) {
        if (mounted) setError(e instanceof Error ? e.message : 'Could not load your finances');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const updateUser = async (updates: Partial<AppUser>) => {
    if (!user) return;
    const { data, error: updateError } = await supabase.from('app_user').update(updates).eq('id', user.id).select().maybeSingle();
    if (updateError) throw updateError;
    if (data) setUser(data as AppUser);
  };

  const mutate = async <T extends { id: string }>(table: TableName, setter: React.Dispatch<React.SetStateAction<T[]>>, data: Omit<T, 'id' | 'created_at'>) => {
    const { data: inserted, error: insertError } = await supabase.from(table).insert(data).select().maybeSingle();
    if (insertError) throw insertError;
    if (inserted) setter(prev => [inserted as T, ...prev]);
  };

  const update = async <T extends { id: string }>(table: TableName, setter: React.Dispatch<React.SetStateAction<T[]>>, id: string, data: Partial<T>) => {
    const { data: updated, error: updateError } = await supabase.from(table).update(data).eq('id', id).select().maybeSingle();
    if (updateError) throw updateError;
    if (updated) setter(prev => prev.map(item => item.id === id ? updated as T : item));
  };

  const remove = async <T extends { id: string }>(table: TableName, setter: React.Dispatch<React.SetStateAction<T[]>>, id: string) => {
    const { error: deleteError } = await supabase.from(table).delete().eq('id', id);
    if (deleteError) throw deleteError;
    setter(prev => prev.filter(item => item.id !== id));
  };

  const nextSalary = user ? getNextSalaryDate(user.salary_frequency, user.salary_day) : null;
  const summary = useMemo(() => getMonthlySummary(transactions), [transactions]);
  const investmentSummary = useMemo(() => getInvestmentSummary(investments), [investments]);
  const safeToSpend = useMemo(() => user ? calculateSafeToSpend(user, recurring, investments, goals, nextSalary) : { currentBalance: 0, upcomingCommitments: 0, upcomingSIPs: 0, goalAllocation: 0, safeToSpend: 0, commitments: [] }, [user, recurring, investments, goals, nextSalary]);

  const value: FinanceContextValue = {
    user, transactions, recurring, investments, goals, debts, loading, error, summary, investmentSummary, safeToSpend, refresh, updateUser,
    addTransaction: data => mutate('transactions', setTransactions, data), updateTransaction: (id, data) => update('transactions', setTransactions, id, data), deleteTransaction: id => remove('transactions', setTransactions, id),
    addRecurring: data => mutate('recurring_payments', setRecurring, data), updateRecurring: (id, data) => update('recurring_payments', setRecurring, id, data), deleteRecurring: id => remove('recurring_payments', setRecurring, id),
    addInvestment: data => mutate('investments', setInvestments, data), updateInvestment: (id, data) => update('investments', setInvestments, id, data), deleteInvestment: id => remove('investments', setInvestments, id),
    addGoal: data => mutate('goals', setGoals, data), updateGoal: (id, data) => update('goals', setGoals, id, data), deleteGoal: id => remove('goals', setGoals, id),
    addDebt: data => mutate('debts', setDebts, data), updateDebt: (id, data) => update('debts', setDebts, id, data), deleteDebt: id => remove('debts', setDebts, id),
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance(): FinanceContextValue {
  const context = useContext(FinanceContext);
  if (!context) throw new Error('useFinance must be used inside FinanceProvider');
  return context;
}
