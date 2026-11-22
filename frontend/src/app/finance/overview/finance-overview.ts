import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, output, signal } from '@angular/core';
import type { FinanceRoute } from '../../app-route';
import { FinanceApi, FinanceSnapshot, TrOrigin } from '../finance-api';
import { nextDue } from '../finance-summary';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const monthName = new Intl.DateTimeFormat('pt-BR', { year: 'numeric', month: 'long', timeZone: 'UTC' });

function today(): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'America/Fortaleza', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month', 'day'].map((part) => parts.find((value) => value.type === part)?.value).join('-');
}

@Component({
  selector: 'app-finance-overview',
  templateUrl: './finance-overview.html',
  styleUrl: './finance-overview.css',
})
export class FinanceOverview implements OnInit {
  private readonly api = inject(FinanceApi);

  readonly open = output<FinanceRoute>();
  readonly expired = output<void>();
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly snapshot = signal<FinanceSnapshot | null>(null);
  readonly today = today();
  readonly due = computed(() => nextDue(this.snapshot()?.months ?? [], this.today));
  readonly paidTotal = computed(() => this.snapshot()?.months.at(-1)?.accumulatedPaidCents ?? 0);
  readonly releasedShare = computed(() => {
    const financing = this.snapshot()?.financing;
    if (!financing || financing.financedCents <= 0) return 0;
    return Math.min(100, Math.round(financing.releasedCents * 1000 / financing.financedCents) / 10);
  });
  readonly latestTr = computed(() => {
    const row = this.snapshot()?.months.slice().reverse().find((month) => month.tr);
    return row?.tr ? { month: row.month, rate: row.tr.rate, origin: row.tr.origin } : null;
  });
  readonly origins: Record<TrOrigin, string> = { OFFICIAL: 'Oficial', ESTIMATED: 'Estimada', MANUAL: 'Manual' };

  async ngOnInit(): Promise<void> {
    try {
      this.snapshot.set(await this.api.get());
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) this.expired.emit();
      else this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  amount(cents: number | null): string { return cents === null ? '—' : currency.format(cents / 100); }

  monthLabel(month: string): string { return monthName.format(new Date(month + '-01T00:00:00Z')); }

  dateLabel(date: string): string { return date.split('-').reverse().join('/'); }

  percent(value: number | string): string { return String(value).replace('.', ',') + '%'; }
}
