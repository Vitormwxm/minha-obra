import { Directive, inject } from '@angular/core';
import { NgControl } from '@angular/forms';
import { formatBrlInput, parseBrl } from './finance-input';

/**
 * Rewrites a valid amount in the canonical "1.234,56" form when the field loses
 * focus. Formatting on blur keeps the caret stable while typing; invalid text is
 * left untouched so validation can point at it.
 */
@Directive({
  selector: 'input[appMoney]',
  host: { '(blur)': 'format()', autocomplete: 'off' },
})
export class MoneyInput {
  private readonly control = inject(NgControl, { self: true });

  format(): void {
    const value = this.control.value;
    if (typeof value !== 'string' || !value.trim()) return;
    const cents = parseBrl(value);
    if (cents === null) return;
    const formatted = formatBrlInput(cents);
    if (formatted !== value) this.control.control?.setValue(formatted);
  }
}
