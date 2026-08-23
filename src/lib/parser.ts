import type { ParsedInput, TransactionType } from './types';
import { todayISO } from './format';

/**
 * Natural-language parser for financial transactions.
 *
 * This module provides a clean abstraction so the parsing engine can be
 * replaced later (e.g. with an AI/NLP API) without changing the rest of the app.
 *
 * The interface is: parseInput(text: string) => ParsedInput | null
 * Any future AI provider just needs to implement this same function.
 */

// --- Category keyword maps ---

const EXPENSE_KEYWORDS: Record<string, string[]> = {
  Food: ['lunch', 'dinner', 'breakfast', 'snack', 'food', 'restaurant', 'cafe', 'coffee', 'pizza', 'burger', 'meal', 'tiffin', 'swiggy', 'zomato', 'eat', 'chai', 'samosa'],
  Transport: ['petrol', 'diesel', 'fuel', 'bus', 'train', 'auto', 'rickshaw', 'cab', 'uber', 'ola', 'metro', 'parking', 'toll', 'bike', 'transport', 'travel'],
  Shopping: ['shopping', 'clothes', 'shirt', 'pants', 'shoes', 'amazon', 'flipkart', 'myntra', 'accessories', 'bag', 'watch', 'electronics', 'phone', 'laptop'],
  Bills: ['bill', 'electricity', 'water', 'gas', 'internet', 'wifi', 'broadband', 'mobile', 'recharge', 'dth', 'phone bill', 'utility'],
  Entertainment: ['movie', 'netflix', 'hotstar', 'prime', 'spotify', 'game', 'concert', 'party', 'entertainment', 'fun', 'drinks', 'pub', 'outing'],
  Health: ['medicine', 'doctor', 'hospital', 'pharmacy', 'medical', 'health', 'gym', 'fitness', 'clinic', 'dental', 'checkup'],
  Education: ['book', 'course', 'class', 'tuition', 'fees', 'exam', 'udemy', 'coursera', 'study', 'school', 'college', 'university'],
  Rent: ['rent', 'lease', 'accommodation', 'pg', 'hostel'],
  Utilities: ['wifi', 'electricity', 'water', 'gas', 'broadband', 'internet', 'utility', 'maintenance'],
  Other: [],
};

const INCOME_KEYWORDS: Record<string, string[]> = {
  Salary: ['salary', 'paycheck', 'pay', 'wages', 'stipend'],
  Freelance: ['freelance', 'project', 'client', 'gig', 'consulting', 'contract'],
  Interest: ['interest', 'dividend', 'fd interest', 'savings interest'],
  Refund: ['refund', 'cashback', 'reversal', 'returned money', 'back'],
  Other: [],
};

const INVESTMENT_KEYWORDS: Record<string, string[]> = {
  'Mutual Fund': ['mutual fund', 'mf', 'parag parikh', 'ppfas', 'hdfc', 'sbi', 'axis', 'mirae', 'kotak', 'nifty', 'index fund'],
  SIP: ['sip', 'systematic investment', 'auto invest'],
  Stock: ['stock', 'share', 'equity', 'nse', 'bse', 'reliance', 'tcs', 'infosys', 'hdfc bank'],
  FD: ['fd', 'fixed deposit', 'rd', 'recurring deposit'],
  Gold: ['gold', 'gold bond', 'sovereign gold', 'gold etf'],
  Other: ['nps', 'ppf', 'crypto', 'bond'],
};

const LENT_KEYWORDS = ['lent', 'owe me', 'borrowed', 'gave', 'loaned', 'lent to'];
const RETURNED_KEYWORDS = ['returned', 'paid me back', 'gave back', 'got back', 'received back', 'paid back', 'settled'];

// --- Amount extraction ---

function extractAmount(text: string): number | null {
  // Match patterns like "350 rupees", "₹350", "rs 350", "350 rs", "350 inr"
  const patterns = [
    /₹\s*([0-9]+(?:,[0-9]+)*(?:\.[0-9]+)?)/i,
    /rs\.?\s*([0-9]+(?:,[0-9]+)*(?:\.[0-9]+)?)/i,
    /([0-9]+(?:,[0-9]+)*(?:\.[0-9]+)?)\s*(?:rupees?|rs\.?|inr)/i,
    /([0-9]+(?:,[0-9]+)*(?:\.[0-9]+)?)\s*(?:k|thousand)/i,
    /([0-9]+(?:,[0-9]+)*(?:\.[0-9]+)?)/,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const numStr = match[1].replace(/,/g, '');
      let num = parseFloat(numStr);
      // Handle "k" / "thousand" suffix
      if (/k|thousand/i.test(text) && num < 1000) {
        num = num * 1000;
      }
      if (!isNaN(num) && num > 0) return num;
    }
  }
  return null;
}

// --- Type detection ---

function detectType(text: string): TransactionType {
  const lower = text.toLowerCase();

  // Check for money lent
  for (const kw of LENT_KEYWORDS) {
    if (lower.includes(kw)) return 'lent';
  }

  // Check for money returned
  for (const kw of RETURNED_KEYWORDS) {
    if (lower.includes(kw)) return 'returned';
  }

  // Check for investment
  for (const keywords of Object.values(INVESTMENT_KEYWORDS)) {
    if (keywords.some(kw => lower.includes(kw))) return 'investment';
  }
  if (/\b(invest|invested|investment)\b/.test(lower)) return 'investment';

  // Check for income
  for (const keywords of Object.values(INCOME_KEYWORDS)) {
    if (keywords.some(kw => lower.includes(kw))) return 'income';
  }
  if (/\b(got|received|earned|salary|paid)\b/.test(lower) && !lower.includes('paid for') && !lower.includes('paid rent')) {
    return 'income';
  }

  // Default to expense
  return 'expense';
}

// --- Category detection ---

function detectCategory(text: string, type: TransactionType): string {
  const lower = text.toLowerCase();

  if (type === 'lent' || type === 'returned') return 'Other';
  if (type === 'investment') {
    for (const [cat, keywords] of Object.entries(INVESTMENT_KEYWORDS)) {
      if (keywords.some(kw => lower.includes(kw))) return cat;
    }
    return 'Other';
  }
  if (type === 'income') {
    for (const [cat, keywords] of Object.entries(INCOME_KEYWORDS)) {
      if (keywords.some(kw => lower.includes(kw))) return cat;
    }
    return 'Other';
  }

  // Expense
  for (const [cat, keywords] of Object.entries(EXPENSE_KEYWORDS)) {
    if (keywords.some(kw => lower.includes(kw))) return cat;
  }
  return 'Other';
}

// --- Person extraction (for lent/returned) ---

function extractPerson(text: string): string | undefined {
  // "Rahul owes me 800" / "Rahul borrowed 1000" / "Rahul returned 500"
  const patterns = [
    /^([A-Z][a-z]+)\s+(?:owes|borrowed|lent|returned|gave|paid)\b/i,
    /(?:lent to|gave to|loaned to)\s+([A-Z][a-z]+)/i,
    /([A-Z][a-z]+)\s+(?:paid me back|gave back|returned)/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return m[1];
  }
  return undefined;
}

// --- Description extraction ---

function extractDescription(text: string, type: TransactionType, category: string, person?: string): string {
  // Remove amount mentions and type keywords, keep the meaningful part
  let cleaned = text
    .replace(/₹\s*[0-9]+(?:,[0-9]+)*(?:\.[0-9]+)?/gi, '')
    .replace(/rs\.?\s*[0-9]+(?:,[0-9]+)*(?:\.[0-9]+)?/gi, '')
    .replace(/[0-9]+(?:,[0-9]+)*(?:\.[0-9]+)?\s*(?:rupees?|rs\.?|inr|k|thousand)/gi, '')
    .replace(/\bspent\b/gi, '')
    .replace(/\bgot\b/gi, '')
    .replace(/\breceived\b/gi, '')
    .replace(/\bpaid\b/gi, '')
    .replace(/\binvested\b/gi, '')
    .replace(/\binvest\b/gi, '')
    .replace(/\binvestment\b/gi, '')
    .replace(/\blent\b/gi, '')
    .replace(/\bborrowed\b/gi, '')
    .replace(/\bowes me\b/gi, '')
    .replace(/\breturned\b/gi, '')
    .replace(/\bpaid me back\b/gi, '')
    .replace(/\bgave back\b/gi, '')
    .replace(/\bgot back\b/gi, '')
    .replace(/\bon\b/gi, '')
    .replace(/\bfor\b/gi, '')
    .replace(/\bin\b/gi, '')
    .replace(/\brupees?\b/gi, '')
    .replace(/\btoday\b/gi, '')
    .replace(/\byesterday\b/gi, '')
    .replace(person ? new RegExp(`\\b${person}\\b`, 'gi') : '', '')
    .replace(/\s+/g, ' ')
    .trim();

  // Remove leading/trailing prepositions and common words
  cleaned = cleaned.replace(/^(the|a|an|my|me|i)\s+/gi, '').trim();

  // Capitalize first letter
  if (cleaned.length > 0) {
    cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }

  // If nothing left, use category
  if (!cleaned) {
    if (person) return person;
    return category;
  }

  return cleaned;
}

// --- Date detection ---

function detectDate(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('yesterday')) {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().split('T')[0];
  }
  if (lower.includes('tomorrow')) {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  }
  if (lower.includes('today')) return todayISO();

  // "on 15th" / "on 15"
  const dayMatch = lower.match(/on\s+(\d{1,2})(?:st|nd|rd|th)?/);
  if (dayMatch) {
    const day = parseInt(dayMatch[1]);
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    let date = new Date(year, month, day);
    if (date < now) date = new Date(year, month + 1, day);
    return date.toISOString().split('T')[0];
  }

  return todayISO();
}

// --- Main parser ---

export function parseInput(text: string): ParsedInput | null {
  if (!text || !text.trim()) return null;

  const amount = extractAmount(text);
  if (!amount) return null;

  const type = detectType(text);
  const category = detectCategory(text, type);
  const person = extractPerson(text);
  const description = extractDescription(text, type, category, person);
  const date = detectDate(text);

  return {
    type,
    amount,
    category,
    description,
    date,
    person,
  };
}

// --- Parser interface for swappable providers ---

export interface TransactionParser {
  parse(text: string): ParsedInput | null;
}

export const localParser: TransactionParser = {
  parse: parseInput,
};

// Future: export const aiParser: TransactionParser = { parse: aiParseInput };
