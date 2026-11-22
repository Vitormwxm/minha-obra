// Last projection hypotheses typed by the person, kept only in this browser as a
// convenience. They are not financial records: the server remains the source of
// truth, and logging out removes them from the device.

const PREFIX = 'minha-obra:hipoteses:';
const MAX_LENGTH = 22;

export interface SavedAssumptions {
  monthlyTr: string;
  insurance: string;
  fees: string;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length <= MAX_LENGTH ? value : null;
}

export function loadAssumptions(owner: string, storage: Storage | null = safeStorage()): SavedAssumptions | null {
  try {
    const raw = storage?.getItem(PREFIX + owner);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const monthlyTr = text(parsed['monthlyTr']);
    const insurance = text(parsed['insurance']);
    const fees = text(parsed['fees']);
    return monthlyTr === null || insurance === null || fees === null ? null : { monthlyTr, insurance, fees };
  } catch {
    return null;
  }
}

export function saveAssumptions(owner: string, value: SavedAssumptions, storage: Storage | null = safeStorage()): void {
  try {
    storage?.setItem(PREFIX + owner, JSON.stringify({
      monthlyTr: value.monthlyTr.slice(0, MAX_LENGTH),
      insurance: value.insurance.slice(0, MAX_LENGTH),
      fees: value.fees.slice(0, MAX_LENGTH),
    }));
  } catch {
    // Storage can be full or blocked; the simulation still works without it.
  }
}

export function clearSavedAssumptions(storage: Storage | null = safeStorage()): void {
  try {
    if (!storage) return;
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key?.startsWith(PREFIX)) keys.push(key);
    }
    keys.forEach((key) => storage.removeItem(key));
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

function safeStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
