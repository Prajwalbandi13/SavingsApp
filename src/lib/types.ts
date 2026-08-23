export type TransactionType = 'expense' | 'income' | 'investment' | 'lent' | 'returned';

export type SalaryFrequency = 'monthly' | 'twice_monthly' | 'weekly' | 'irregular' | 'student';

export type Frequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export type InvestmentType = 'mutual_fund' | 'sip' | 'stock' | 'fd' | 'gold' | 'nps' | 'other';

export type DebtDirection = 'lent' | 'borrowed';

export type DebtStatus = 'open' | 'settled';

export interface AppUser {
  id: string;
  name: string;
  currency: string;
  salary_frequency: SalaryFrequency;
  salary_day: number | null;
  monthly_income: number;
  current_balance: number;
  onboarded: boolean;
  created_at: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  date: string;
  recurring: boolean;
  notes: string | null;
  created_at: string;
}

export interface RecurringPayment {
  id: string;
  name: string;
  amount: number;
  frequency: Frequency;
  next_date: string;
  category: string;
  active: boolean;
  created_at: string;
}

export interface Investment {
  id: string;
  name: string;
  type: InvestmentType;
  amount_invested: number;
  current_value: number;
  sip_amount: number | null;
  sip_frequency: Frequency | null;
  next_sip_date: string | null;
  started_date: string | null;
  created_at: string;
}

export interface Goal {
  id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
  created_at: string;
}

export interface Debt {
  id: string;
  person: string;
  amount: number;
  direction: DebtDirection;
  status: DebtStatus;
  date: string;
  notes: string | null;
  created_at: string;
}

export interface ParsedInput {
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  date: string;
  person?: string;
}

export const EXPENSE_CATEGORIES = [
  'Food', 'Transport', 'Shopping', 'Bills', 'Entertainment',
  'Health', 'Education', 'Rent', 'Utilities', 'Other',
] as const;

export const INCOME_CATEGORIES = [
  'Salary', 'Freelance', 'Interest', 'Refund', 'Other',
] as const;

export const INVESTMENT_CATEGORIES = [
  'Mutual Fund', 'SIP', 'Stock', 'FD', 'Gold', 'Other',
] as const;

export const CATEGORY_ICONS: Record<string, string> = {
  Food: '🍔',
  Transport: '⛽',
  Shopping: '🛍️',
  Bills: '🧾',
  Entertainment: '🎬',
  Health: '💊',
  Education: '📚',
  Rent: '🏠',
  Utilities: '💡',
  Other: '📦',
  Salary: '💼',
  Freelance: '💻',
  Interest: '🏦',
  Refund: '↩️',
  'Mutual Fund': '📈',
  SIP: '📊',
  Stock: '💹',
  FD: '🔒',
  Gold: '🪙',
  NPS: '🏛️',
};

export const INVESTMENT_TYPE_LABELS: Record<InvestmentType, string> = {
  mutual_fund: 'Mutual Fund',
  sip: 'SIP',
  stock: 'Stock',
  fd: 'Fixed Deposit',
  gold: 'Gold',
  nps: 'NPS',
  other: 'Other',
};

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  weekly: 'Weekly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
};

export const SALARY_FREQUENCY_LABELS: Record<SalaryFrequency, string> = {
  monthly: 'Monthly',
  twice_monthly: 'Twice a month',
  weekly: 'Weekly',
  irregular: 'Irregular',
  student: 'Student / no fixed income',
};
