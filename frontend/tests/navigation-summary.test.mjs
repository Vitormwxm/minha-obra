import assert from 'node:assert/strict';
import test from 'node:test';
import { accessHash, parseAccessHash, parseWorkspaceHash, workspaceHash } from '../src/app/app-route.ts';
import { formatBrlInput } from '../src/app/finance/finance-input.ts';
import { nextDue, previousWithPayments, shiftDate, trend } from '../src/app/finance/finance-summary.ts';
import { clearSavedAssumptions, loadAssumptions, saveAssumptions } from '../src/app/finance/projection-assumptions.ts';

test('workspace hashes round-trip, including finance screens and edited months', () => {
  const routes = [
    { page: 'overview' },
    { page: 'profile' },
    { page: 'reminders' },
    { page: 'deletion' },
    { page: 'accounts' },
    { page: 'deletions' },
    { page: 'finance', finance: { view: 'summary' } },
    { page: 'finance', finance: { view: 'financing' } },
    { page: 'finance', finance: { view: 'projection' } },
    { page: 'finance', finance: { view: 'builder-projection' } },
    { page: 'finance', finance: { view: 'month', month: null } },
    { page: 'finance', finance: { view: 'month', month: '2026-05' } },
  ];
  for (const route of routes) assert.deepEqual(parseWorkspaceHash(workspaceHash(route)), route, workspaceHash(route));
  assert.equal(workspaceHash({ page: 'finance', finance: { view: 'month', month: '2026-05' } }), '#/obra/lancamento/2026-05');
  assert.equal(workspaceHash({ page: 'finance' }), '#/obra');
});

test('unknown or malformed hashes do not open a page', () => {
  for (const hash of ['', '#', '#/', '#/nada', '#/obra/lancamento/2026-13', '#/obra/lancamento/26-05', '#/obra/x', '#/entrar']) {
    assert.equal(parseWorkspaceHash(hash), null, hash);
  }
  assert.deepEqual(parseWorkspaceHash('#/obra/'), { page: 'finance', finance: { view: 'summary' } });
});

test('access hashes cover the signed-out pages', () => {
  for (const page of ['login', 'register', 'projection']) assert.equal(parseAccessHash(accessHash(page)), page);
  assert.equal(parseAccessHash('#/obra'), null);
});

const month = (overrides) => ({
  month: '2026-01', caixaStatus: 'PAID', builderStatus: 'PAID', caixaDueDate: null, builderDueDate: null, payments: [],
  ...overrides,
});

test('next due picks the earliest open bill and flags it when overdue', () => {
  const months = [
    month({ month: '2026-10', caixaStatus: 'PAID', caixaDueDate: '2026-10-10' }),
    month({ month: '2026-11', caixaStatus: 'OPEN', caixaDueDate: '2026-11-10', builderStatus: 'OPEN', builderDueDate: '2026-11-05' }),
    month({ month: '2026-12', caixaStatus: 'OPEN', caixaDueDate: '2026-12-10' }),
  ];
  assert.deepEqual(nextDue(months, '2026-11-01'), { kind: 'CONSTRUTORA', date: '2026-11-05', month: '2026-11', overdue: false });
  assert.equal(nextDue(months, '2026-11-08').overdue, true);
  assert.equal(nextDue([month({ caixaStatus: 'OPEN' })], '2026-11-01'), null, 'open bill without a due date');
  assert.equal(nextDue([], '2026-11-01'), null);
});

test('trend keeps unknown variation apart from zero', () => {
  assert.equal(trend(null), null);
  assert.equal(trend(0), 'flat');
  assert.equal(trend(5100), 'up');
  assert.equal(trend(-1), 'down');
});

test('copied dates move to the target month, clamped to its last day and to today', () => {
  assert.equal(shiftDate('2026-10-10', '2026-11', '2026-11-22'), '2026-11-10');
  assert.equal(shiftDate('2026-01-31', '2026-02', '2026-12-31'), '2026-02-28');
  assert.equal(shiftDate('2024-01-31', '2024-02', '2024-12-31'), '2024-02-29');
  assert.equal(shiftDate('2026-10-25', '2026-11', '2026-11-22'), '2026-11-22');
});

test('previous month with payments ignores later and empty months', () => {
  const rows = [
    month({ month: '2026-08', payments: [{ kind: 'CAIXA' }] }),
    month({ month: '2026-09', payments: [] }),
    month({ month: '2026-11', payments: [{ kind: 'CAIXA' }] }),
  ];
  assert.equal(previousWithPayments(rows, '2026-10').month, '2026-08');
  assert.equal(previousWithPayments(rows, '2026-08'), null);
});

test('money fields are rewritten in the pt-BR form', () => {
  assert.equal(formatBrlInput(123456), '1.234,56');
  assert.equal(formatBrlInput(0), '0,00');
  assert.equal(formatBrlInput(10_000_000_000), '100.000.000,00');
});

class MemoryStorage {
  #items = new Map();
  get length() { return this.#items.size; }
  key(index) { return [...this.#items.keys()][index] ?? null; }
  getItem(key) { return this.#items.get(key) ?? null; }
  setItem(key, value) { this.#items.set(key, String(value)); }
  removeItem(key) { this.#items.delete(key); }
}

test('projection hypotheses are kept per account and removed on logout', () => {
  const storage = new MemoryStorage();
  storage.setItem('other-app', 'keep');
  saveAssumptions('a', { monthlyTr: '0,15', insurance: '45,00', fees: '25,00' }, storage);
  saveAssumptions('b', { monthlyTr: '0,1', insurance: '', fees: '' }, storage);
  assert.deepEqual(loadAssumptions('a', storage), { monthlyTr: '0,15', insurance: '45,00', fees: '25,00' });
  assert.equal(loadAssumptions('c', storage), null);
  storage.setItem('minha-obra:hipoteses:bad', '{"monthlyTr": 1}');
  assert.equal(loadAssumptions('bad', storage), null);
  clearSavedAssumptions(storage);
  assert.equal(loadAssumptions('a', storage), null);
  assert.equal(loadAssumptions('b', storage), null);
  assert.equal(storage.getItem('other-app'), 'keep');
  assert.equal(loadAssumptions('a', null), null, 'storage unavailable');
});
