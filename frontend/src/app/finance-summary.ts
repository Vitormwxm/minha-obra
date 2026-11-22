// Pure helpers shared by the overview and the ledger. Kept free of Angular so
// they can be tested with node:test.
import type { LedgerMonth, PaymentKind } from './finance-api';

export interface DueItem {
  kind: PaymentKind;
  date: string;
  month: string;
  overdue: boolean;
}

/** Earliest open bill with a known due date. Overdue bills come first because they are earlier. */
export function nextDue(months: readonly LedgerMonth[], today: string): DueItem | null {
  const items: DueItem[] = [];
  for (const month of months) {
    if (month.caixaStatus === 'OPEN' && month.caixaDueDate) {
      items.push({ kind: 'CAIXA', date: month.caixaDueDate, month: month.month, overdue: month.caixaDueDate < today });
    }
    if (month.builderStatus === 'OPEN' && month.builderDueDate) {
      items.push({ kind: 'CONSTRUTORA', date: month.builderDueDate, month: month.month, overdue: month.builderDueDate < today });
    }
  }
  items.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind));
  return items[0] ?? null;
}

export type Trend = 'up' | 'down' | 'flat' | null;

export function trend(cents: number | null): Trend {
  if (cents === null) return null;
  return cents > 0 ? 'up' : cents < 0 ? 'down' : 'flat';
}

/**
 * Moves a payment date to the same day of another month, clamped to that
 * month's last day and to today, so a copied payment never lands in the future.
 */
export function shiftDate(date: string, month: string, today: string): string {
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();
  const day = Math.min(Number(date.slice(8, 10)), lastDay);
  const shifted = month + '-' + String(day).padStart(2, '0');
  return shifted > today ? today : shifted;
}

/** Most recent month before `month` that has at least one registered payment. */
export function previousWithPayments(months: readonly LedgerMonth[], month: string): LedgerMonth | null {
  return months.filter((row) => row.month < month && row.payments.length)
    .sort((a, b) => b.month.localeCompare(a.month))[0] ?? null;
}
