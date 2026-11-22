import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AccountsApi } from '../core/accounts-api';

export type PaymentKind = 'CAIXA' | 'CONSTRUTORA';
export type BuilderPaymentCategory = 'MONTHLY' | 'INTERCALARY' | 'DOWN_PAYMENT' | 'UNCLASSIFIED';
export type PaymentStatus = 'OPEN' | 'PAID' | 'NO_PAYMENT';
export type TrOrigin = 'OFFICIAL' | 'ESTIMATED' | 'MANUAL';

export interface TrValue {
  rate: string;
  origin: TrOrigin;
}

export interface TrSettings {
  periodStart: string | null;
  periodEnd: string | null;
  manualRate: string | null;
}

export interface FinancingDraft {
  version: number | null;
  financedCents: number;
  releasedCents: number;
  annualNominalRate: string;
  expectedDeliveryDate: string;
  trackingStartMonth: string;
  subsidyCents: number | null;
}

export interface Financing extends FinancingDraft {
  id: string;
  version: number;
}

export interface Payment {
  kind: PaymentKind;
  builderCategory?: BuilderPaymentCategory | null;
  paidOn: string;
  paidCents: number;
  lateChargeCents: number | null;
}

export interface MonthDraft {
  version: number | null;
  caixaDueDate: string | null;
  builderDueDate: string | null;
  caixaStatus: PaymentStatus;
  builderStatus: PaymentStatus;
  releasedCents: number | null;
  insuranceCents: number | null;
  feesCents: number | null;
  payments: Payment[];
  trSettings?: TrSettings;
}

export interface LedgerMonth extends MonthDraft {
  version: number;
  month: string;
  closed: boolean;
  caixaPaidCents: number | null;
  builderPaidCents: number | null;
  monthlyTotalCents: number | null;
  caixaAccumulatedCents: number;
  builderAccumulatedCents: number;
  accumulatedPaidCents: number;
  monthlyVariationCents: number | null;
  trPeriodStart: string | null;
  trPeriodEnd: string | null;
  manualTr: string | null;
  tr: TrValue | null;
}

export interface FinanceSnapshot {
  financing: Financing | null;
  months: LedgerMonth[];
  missingMonths: string[];
}

export interface ProjectionAssumptions {
  monthlyTr: string | null;
  insuranceCents: number | null;
  feesCents: number | null;
}

export interface ProjectionRow {
  month: string;
  releasedCents: number;
  releaseCents: number;
  settled: boolean;
  paymentAllocationKnown: boolean;
  trCents: number | null;
  interestCents: number | null;
  insuranceCents: number | null;
  feesCents: number | null;
  caixaPaidCents: number | null;
  knownSubtotalCents: number;
  totalCents: number | null;
  baseBalanceCents: number;
  grossKnownSubtotalCents: number;
  grossCents: number | null;
}

export interface FinanceProjection {
  rows: ProjectionRow[];
  knownSubtotalCents: number;
  totalCents: number | null;
  grossKnownSubtotalCents: number;
  grossCents: number | null;
}

@Injectable({ providedIn: 'root' })
export class FinanceApi {
  private readonly http = inject(HttpClient);
  private readonly accounts = inject(AccountsApi);

  get(): Promise<FinanceSnapshot> {
    return firstValueFrom(this.http.get<FinanceSnapshot>('/api/finance', { withCredentials: true }));
  }

  saveFinancing(payload: FinancingDraft, key: string): Promise<{ version: number }> {
    return this.accounts.mutate('PUT', '/finance/financing', payload, key);
  }

  saveMonth(month: string, payload: MonthDraft, key: string): Promise<{ version: number }> {
    return this.accounts.mutate('PUT', '/finance/months/' + encodeURIComponent(month), payload, key);
  }

  deleteMonth(month: string, version: number, key: string): Promise<void> {
    return this.accounts.mutate('DELETE', '/finance/months/' + encodeURIComponent(month), { version }, key);
  }

  officialTr(startDate: string, endDate: string): Promise<{ rate: string | null }> {
    return this.accounts.mutate('POST', '/finance/tr/official', { startDate, endDate });
  }

  estimateTr(month: string, releasedCents: number, insuranceCents: number, feesCents: number): Promise<{ rate: string | null }> {
    return this.accounts.mutate('POST', '/finance/tr/estimate', { month, releasedCents, insuranceCents, feesCents });
  }

  project(assumptions: ProjectionAssumptions, startMonth: string, releasedCents: number): Promise<FinanceProjection> {
    return this.accounts.mutate('POST', '/finance/projection', { ...assumptions, startMonth, releasedCents });
  }
}
