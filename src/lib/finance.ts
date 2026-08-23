import type {
  Transaction, RecurringPayment, Investment, Goal, Debt,
  AppUser, SalaryFrequency,
} from './types';
import { daysUntil } from './format';

/**
 * Finance engine — all business calculations live here.
 * No UI code touches these directly; they go through the data context.
 */

// --- Paycheck cycle ---

export interface PaycheckCycle {
  start: Date;
  end: Date;
  label: string;
}

export function getCurrentPaycheckCycle(
  salaryFrequency: SalaryFrequency,
  salaryDay: number | null,
  refDate: Date = new Date(),
): PaycheckCycle {
  const now = new Date(refDate);
  now.setHours(0, 0, 0, 0);

  if (salaryFrequency === 'monthly' && salaryDay) {
    const day = salaryDay;
    let start = new Date(now.getFullYear(), now.getMonth(), day);
    if (start > now) {
      start = new Date(now.getFullYear(), now.getMonth() - 1, day);
    }
    const end = new Date(start.getFullYear(), start.getMonth() + 1, day);
    return {
      start,
      end,
      label: `${start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`,
    };
  }

  if (salaryFrequency === 'twice_monthly' && salaryDay) {
    const day = salaryDay;
    const midDay = day <= 15 ? day + 15 : day - 15;
    let start = new Date(now.getFullYear(), now.getMonth(), day);
    if (start > now) start = new Date(now.getFullYear(), now.getMonth(), midDay > day ? midDay - 15 : midDay);
    if (start > now) start = new Date(now.getFullYear(), now.getMonth() - 1, day);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 15);
    return {
      start,
      end,
      label: `${start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`,
    };
  }

  if (salaryFrequency === 'weekly') {
    const day = salaryDay || 1; // day of week (1=Mon)
    const dow = now.getDay() || 7;
    const diff = dow - day;
    const start = new Date(now);
    start.setDate(now.getDate() - diff);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    return {
      start,
      end,
      label: `${start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`,
    };
  }

  // Irregular / student: use 1st to end of month
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return {
    start,
    end,
    label: `${start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`,
  };
}

export function getNextSalaryDate(
  salaryFrequency: SalaryFrequency,
  salaryDay: number | null,
  refDate: Date = new Date(),
): Date | null {
  if (salaryFrequency === 'student' || salaryFrequency === 'irregular') return null;
  const now = new Date(refDate);
  now.setHours(0, 0, 0, 0);

  if (salaryFrequency === 'monthly' && salaryDay) {
    let next = new Date(now.getFullYear(), now.getMonth(), salaryDay);
    if (next <= now) next = new Date(now.getFullYear(), now.getMonth() + 1, salaryDay);
    return next;
  }

  if (salaryFrequency === 'twice_monthly' && salaryDay) {
    const midDay = salaryDay <= 15 ? salaryDay + 15 : salaryDay - 15;
    const d1 = new Date(now.getFullYear(), now.getMonth(), salaryDay);
    const d2 = new Date(now.getFullYear(), now.getMonth(), midDay);
    if (d1 > now) return d1;
    if (d2 > now) return d2;
    return new Date(now.getFullYear(), now.getMonth() + 1, salaryDay);
  }

  if (salaryFrequency === 'weekly') {
    const day = salaryDay || 1;
    const dow = now.getDay() || 7;
    const diff = (day - dow + 7) % 7;
    const next = new Date(now);
    next.setDate(now.getDate() + (diff === 0 ? 7 : diff));
    return next;
  }

  return null;
}

// --- Monthly summary ---

export interface MonthlySummary {
  income: number;
  expenses: number;
  investments: number;
  lent: number;
  returned: number;
  net: number;
}

export function getMonthlySummary(
  transactions: Transaction[],
  refDate: Date = new Date(),
): MonthlySummary {
  const now = new Date(refDate);
  const year = now.getFullYear();
  const month = now.getMonth();

  const summary: MonthlySummary = {
    income: 0, expenses: 0, investments: 0, lent: 0, returned: 0, net: 0,
  };

  for (const tx of transactions) {
    const d = new Date(tx.date);
    if (d.getFullYear() === year && d.getMonth() === month) {
      switch (tx.type) {
        case 'income': summary.income += tx.amount; break;
        case 'expense': summary.expenses += tx.amount; break;
        case 'investment': summary.investments += tx.amount; break;
        case 'lent': summary.lent += tx.amount; break;
        case 'returned': summary.returned += tx.amount; break;
      }
    }
  }

  summary.net = summary.income - summary.expenses - summary.investments - summary.lent + summary.returned;
  return summary;
}

export function getCycleSummary(
  transactions: Transaction[],
  cycle: PaycheckCycle,
): MonthlySummary {
  const summary: MonthlySummary = {
    income: 0, expenses: 0, investments: 0, lent: 0, returned: 0, net: 0,
  };
  for (const tx of transactions) {
    const d = new Date(tx.date);
    if (d >= cycle.start && d < cycle.end) {
      switch (tx.type) {
        case 'income': summary.income += tx.amount; break;
        case 'expense': summary.expenses += tx.amount; break;
        case 'investment': summary.investments += tx.amount; break;
        case 'lent': summary.lent += tx.amount; break;
        case 'returned': summary.returned += tx.amount; break;
      }
    }
  }
  summary.net = summary.income - summary.expenses - summary.investments - summary.lent + summary.returned;
  return summary;
}

// --- Upcoming commitments ---

export interface UpcomingItem {
  name: string;
  amount: number;
  date: string;
  category: string;
  kind: 'recurring' | 'sip';
}

export function getUpcomingCommitments(
  recurring: RecurringPayment[],
  investments: Investment[],
  untilDate: Date,
): UpcomingItem[] {
  const items: UpcomingItem[] = [];
  const until = new Date(untilDate);
  until.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (const r of recurring) {
    if (!r.active) continue;
    const next = new Date(r.next_date);
    next.setHours(0, 0, 0, 0);
    if (next >= today && next <= until) {
      items.push({
        name: r.name,
        amount: r.amount,
        date: r.next_date,
        category: r.category,
        kind: 'recurring',
      });
    }
  }

  for (const inv of investments) {
    if (inv.sip_amount && inv.next_sip_date) {
      const next = new Date(inv.next_sip_date);
      next.setHours(0, 0, 0, 0);
      if (next >= today && next <= until) {
        items.push({
          name: inv.name,
          amount: inv.sip_amount,
          date: inv.next_sip_date,
          category: 'SIP',
          kind: 'sip',
        });
      }
    }
  }

  items.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  return items;
}

// --- Goal monthly contribution ---

export function getGoalMonthlyContribution(goal: Goal, refDate: Date = new Date()): number {
  if (!goal.target_date) return 0;
  const now = new Date(refDate);
  const target = new Date(goal.target_date);
  const remaining = goal.target_amount - goal.current_amount;
  if (remaining <= 0) return 0;

  const months = (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth());
  if (months <= 0) return remaining;
  return remaining / months;
}

export function getTotalGoalMonthlyContribution(goals: Goal[], refDate: Date = new Date()): number {
  return goals.reduce((sum, g) => sum + getGoalMonthlyContribution(g, refDate), 0);
}

// --- Safe to Spend ---

export interface SafeToSpendBreakdown {
  currentBalance: number;
  upcomingCommitments: number;
  upcomingSIPs: number;
  goalAllocation: number;
  safeToSpend: number;
  commitments: UpcomingItem[];
}

export function calculateSafeToSpend(
  user: AppUser,
  recurring: RecurringPayment[],
  investments: Investment[],
  goals: Goal[],
  nextSalaryDate: Date | null,
): SafeToSpendBreakdown {
  const currentBalance = user.current_balance;
  const endDate = nextSalaryDate || new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0);

  const commitments = getUpcomingCommitments(recurring, investments, endDate);
  const upcomingCommitments = commitments
    .filter(c => c.kind === 'recurring')
    .reduce((sum, c) => sum + c.amount, 0);
  const upcomingSIPs = commitments
    .filter(c => c.kind === 'sip')
    .reduce((sum, c) => sum + c.amount, 0);
  const goalAllocation = getTotalGoalMonthlyContribution(goals);

  const safeToSpend = currentBalance - upcomingCommitments - upcomingSIPs - goalAllocation;

  return {
    currentBalance,
    upcomingCommitments,
    upcomingSIPs,
    goalAllocation,
    safeToSpend: Math.max(0, safeToSpend),
    commitments,
  };
}

// --- Investment summary ---

export interface InvestmentSummary {
  totalInvested: number;
  currentValue: number;
  totalGain: number;
  gainPercent: number;
  monthlySIP: number;
}

export function getInvestmentSummary(investments: Investment[]): InvestmentSummary {
  let totalInvested = 0;
  let currentValue = 0;
  let monthlySIP = 0;

  for (const inv of investments) {
    totalInvested += inv.amount_invested;
    currentValue += inv.current_value;
    if (inv.sip_amount && inv.sip_frequency === 'monthly') {
      monthlySIP += inv.sip_amount;
    }
  }

  const totalGain = currentValue - totalInvested;
  const gainPercent = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0;

  return { totalInvested, currentValue, totalGain, gainPercent, monthlySIP };
}

// --- Debt summary ---

export interface DebtSummary {
  totalLent: number;
  totalBorrowed: number;
  netOwed: number;
  openLent: number;
  openBorrowed: number;
}

export function getDebtSummary(debts: Debt[]): DebtSummary {
  let totalLent = 0, totalBorrowed = 0, openLent = 0, openBorrowed = 0;
  for (const d of debts) {
    if (d.direction === 'lent') {
      totalLent += d.amount;
      if (d.status === 'open') openLent += d.amount;
    } else {
      totalBorrowed += d.amount;
      if (d.status === 'open') openBorrowed += d.amount;
    }
  }
  return {
    totalLent, totalBorrowed,
    netOwed: totalLent - totalBorrowed,
    openLent, openBorrowed,
  };
}

// --- Insights ---

export interface Insight {
  icon: string;
  text: string;
  tone: 'positive' | 'neutral' | 'warning';
}

export function generateInsights(
  transactions: Transaction[],
  recurring: RecurringPayment[],
  investments: Investment[],
  goals: Goal[],
  safeToSpend: number,
): Insight[] {
  const insights: Insight[] = [];
  const now = new Date();
  const thisMonth = getMonthlySummary(transactions, now);
  const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  // Food spending comparison
  const foodThisMonth = getCategorySpending(transactions, 'Food', now);
  const foodLastMonth = getCategorySpending(transactions, 'Food', lastMonthDate);
  if (foodLastMonth > 0 && foodThisMonth > 0) {
    const pct = ((foodThisMonth - foodLastMonth) / foodLastMonth) * 100;
    if (Math.abs(pct) > 5) {
      insights.push({
        icon: '💡',
        text: `Food spending ${pct > 0 ? 'increased' : 'decreased'} ${Math.abs(pct).toFixed(0)}% compared with last month.`,
        tone: pct > 0 ? 'warning' : 'positive',
      });
    }
  }

  // Investment rate
  if (thisMonth.income > 0 && thisMonth.investments > 0) {
    const pct = (thisMonth.investments / thisMonth.income) * 100;
    insights.push({
      icon: '💡',
      text: `You invested ${pct.toFixed(0)}% of your income this month.`,
      tone: 'positive',
    });
  }

  // Recurring commitments
  const monthlyRecurring = recurring
    .filter(r => r.active && r.frequency === 'monthly')
    .reduce((sum, r) => sum + r.amount, 0);
  if (monthlyRecurring > 0) {
    insights.push({
      icon: '💡',
      text: `Your recurring commitments are ${formatINRInline(monthlyRecurring)}/month.`,
      tone: 'neutral',
    });
  }

  // Safe to spend
  if (safeToSpend > 0) {
    insights.push({
      icon: '💡',
      text: `You have ${formatINRInline(safeToSpend)} available to spend before your next salary.`,
      tone: 'positive',
    });
  }

  // Biggest expense category
  const biggestCat = getBiggestExpenseCategory(transactions, now);
  if (biggestCat) {
    insights.push({
      icon: '💡',
      text: `Your biggest expense this month is ${biggestCat.category} at ${formatINRInline(biggestCat.amount)}.`,
      tone: 'neutral',
    });
  }

  // Goals progress
  if (goals.length > 0) {
    const topGoal = goals[0];
    const pct = (topGoal.current_amount / topGoal.target_amount) * 100;
    insights.push({
      icon: '🎯',
      text: `Your goal "${topGoal.name}" is ${pct.toFixed(0)}% funded.`,
      tone: 'positive',
    });
  }

  return insights.slice(0, 5);
}

function getCategorySpending(transactions: Transaction[], category: string, refDate: Date): number {
  const year = refDate.getFullYear();
  const month = refDate.getMonth();
  return transactions
    .filter(t => t.type === 'expense' && t.category === category)
    .filter(t => {
      const d = new Date(t.date);
      return d.getFullYear() === year && d.getMonth() === month;
    })
    .reduce((sum, t) => sum + t.amount, 0);
}

function getBiggestExpenseCategory(transactions: Transaction[], refDate: Date): { category: string; amount: number } | null {
  const year = refDate.getFullYear();
  const month = refDate.getMonth();
  const cats: Record<string, number> = {};
  for (const t of transactions) {
    if (t.type !== 'expense') continue;
    const d = new Date(t.date);
    if (d.getFullYear() === year && d.getMonth() === month) {
      cats[t.category] = (cats[t.category] || 0) + t.amount;
    }
  }
  const entries = Object.entries(cats);
  if (entries.length === 0) return null;
  entries.sort((a, b) => b[1] - a[1]);
  return { category: entries[0][0], amount: entries[0][1] };
}

function formatINRInline(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

// --- Ask Your Money ---

export function answerQuestion(
  question: string,
  transactions: Transaction[],
  investments: Investment[],
  recurring: RecurringPayment[],
  goals: Goal[],
  debts: Debt[],
  safeToSpend: number,
  user: AppUser,
): string {
  const q = question.toLowerCase();
  const now = new Date();

  // "how much did I spend on X"
  const spendMatch = q.match(/how much.*spend.*on\s+(\w+)/);
  if (spendMatch) {
    const cat = capitalize(spendMatch[1]);
    const amount = getCategorySpending(transactions, cat, now);
    return `You spent ${formatINRInline(amount)} on ${cat} this month.`;
  }

  // "how much have I invested"
  if (q.includes('invest') && (q.includes('how much') || q.includes('year'))) {
    const invSummary = getInvestmentSummary(investments);
    return `You've invested a total of ${formatINRInline(invSummary.totalInvested)}. Current value is ${formatINRInline(invSummary.currentValue)} (${invSummary.gainPercent >= 0 ? '+' : ''}${invSummary.gainPercent.toFixed(1)}%).`;
  }

  // "biggest expenses"
  if (q.includes('biggest') && q.includes('expense')) {
    const biggest = getBiggestExpenseCategory(transactions, now);
    if (biggest) return `Your biggest expense this month is ${biggest.category} at ${formatINRInline(biggest.amount)}.`;
    return `You haven't recorded any expenses this month yet.`;
  }

  // "how much do people owe me" / "who owes me"
  if (q.includes('owe') || q.includes('lent') || q.includes('borrowed')) {
    const debtSummary = getDebtSummary(debts);
    if (debtSummary.openLent > 0) {
      return `People owe you ${formatINRInline(debtSummary.openLent)} in total.`;
    }
    return `No one owes you money right now.`;
  }

  // "next sip"
  if (q.includes('next sip') || q.includes('sip date')) {
    const sips = investments.filter(i => i.sip_amount && i.next_sip_date);
    if (sips.length === 0) return `You don't have any active SIPs set up.`;
    sips.sort((a, b) => new Date(a.next_sip_date!).getTime() - new Date(b.next_sip_date!).getTime());
    const next = sips[0];
    const days = daysUntil(next.next_sip_date!);
    return `Your next SIP is ${next.name} for ${formatINRInline(next.sip_amount!)} in ${days} day${days !== 1 ? 's' : ''}.`;
  }

  // "can I afford"
  const affordMatch = q.match(/can i afford.*₹?\s*([0-9,]+)/) || q.match(/can i afford.*([0-9,]+)\s*(?:rupees|rs)/);
  if (affordMatch || q.includes('afford')) {
    let amount = 0;
    if (affordMatch) {
      amount = parseFloat(affordMatch[1].replace(/,/g, ''));
    }
    if (amount > 0) {
      if (amount <= safeToSpend) {
        return `Yes, you can afford this. You have ${formatINRInline(safeToSpend)} safe to spend. After this purchase you'd have ${formatINRInline(safeToSpend - amount)} left.`;
      }
      return `This would exceed your safe-to-spend budget of ${formatINRInline(safeToSpend)}. You'd be short by ${formatINRInline(amount - safeToSpend)}.`;
    }
    return `You have ${formatINRInline(safeToSpend)} available to spend safely right now.`;
  }

  // "committed" / "before next salary"
  if (q.includes('commit') || q.includes('before') || q.includes('next salary') || q.includes('upcoming')) {
    const monthlyRecurring = recurring
      .filter(r => r.active)
      .reduce((sum, r) => sum + r.amount, 0);
    const sipTotal = investments
      .filter(i => i.sip_amount)
      .reduce((sum, i) => sum + (i.sip_amount || 0), 0);
    return `You have ${formatINRInline(monthlyRecurring + sipTotal)} in commitments before your next salary (${formatINRInline(monthlyRecurring)} recurring + ${formatINRInline(sipTotal)} SIPs).`;
  }

  // "how much money do I have"
  if (q.includes('how much') && (q.includes('money') || q.includes('have') || q.includes('balance'))) {
    return `Your current balance is ${formatINRInline(user.current_balance)}. Your safe-to-spend amount is ${formatINRInline(safeToSpend)}.`;
  }

  // "goals"
  if (q.includes('goal') || q.includes('saving')) {
    if (goals.length === 0) return `You don't have any savings goals yet.`;
    const g = goals[0];
    const remaining = g.target_amount - g.current_amount;
    return `Your goal "${g.name}" has ${formatINRInline(g.current_amount)} saved out of ${formatINRInline(g.target_amount)}. ${formatINRInline(remaining)} remaining.`;
  }

  return `I can answer questions about your spending, investments, SIPs, debts, goals, and what you can safely spend. Try asking "How much did I spend on food this month?" or "Can I afford ₹5,000?"`;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
