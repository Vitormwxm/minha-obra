// Hash routes keep the static bundle working both on the site and inside the
// Android WebView (index.html served from local assets) without server rewrites.

/** push: new history entry; replace: overwrite the current one; back: return to the previous entry when it matches. */
export type NavigationMode = 'push' | 'replace' | 'back';

export type WorkspacePage = 'overview' | 'accounts' | 'finance' | 'profile' | 'deletion' | 'deletions' | 'reminders';
export type AccessPage = 'login' | 'register' | 'projection';
export type FinanceView = 'summary' | 'financing' | 'month' | 'projection' | 'builder-projection';

export interface FinanceRoute {
  view: FinanceView;
  /** Month being edited (AAAA-MM); null opens a new entry. Only used by the month view. */
  month?: string | null;
}

export interface WorkspaceRoute {
  page: WorkspacePage;
  finance?: FinanceRoute;
}

const workspacePaths: Record<string, WorkspacePage> = {
  inicio: 'overview',
  obra: 'finance',
  conta: 'profile',
  'conta/lembretes': 'reminders',
  'conta/exclusao': 'deletion',
  pessoas: 'accounts',
  'pessoas/exclusoes': 'deletions',
};

const financePaths: Record<string, FinanceView> = {
  financiamento: 'financing',
  projecao: 'projection',
  construtora: 'builder-projection',
};

const accessPaths: Record<string, AccessPage> = { entrar: 'login', solicitar: 'register', simular: 'projection' };

function path(hash: string): string {
  return hash.replace(/^#\/?/, '').replace(/\/+$/, '');
}

/** Returns null for hashes that do not name a workspace page. */
export function parseWorkspaceHash(hash: string): WorkspaceRoute | null {
  const value = path(hash);
  const page = workspacePaths[value];
  if (page) return page === 'finance' ? { page, finance: { view: 'summary' } } : { page };
  const finance = /^obra\/(.+)$/.exec(value);
  if (!finance) return null;
  const view = financePaths[finance[1]];
  if (view) return { page: 'finance', finance: { view } };
  if (finance[1] === 'lancamento/novo') return { page: 'finance', finance: { view: 'month', month: null } };
  const month = /^lancamento\/((?:19\d{2}|20\d{2}|2100)-(?:0[1-9]|1[0-2]))$/.exec(finance[1]);
  return month ? { page: 'finance', finance: { view: 'month', month: month[1] } } : null;
}

export function workspaceHash(route: WorkspaceRoute): string {
  if (route.page === 'finance') {
    const finance = route.finance ?? { view: 'summary' };
    if (finance.view === 'summary') return '#/obra';
    if (finance.view === 'month') return '#/obra/lancamento/' + (finance.month ?? 'novo');
    const name = Object.keys(financePaths).find((key) => financePaths[key] === finance.view);
    return '#/obra/' + name;
  }
  return '#/' + Object.keys(workspacePaths).find((key) => workspacePaths[key] === route.page);
}

export function parseAccessHash(hash: string): AccessPage | null {
  return accessPaths[path(hash)] ?? null;
}

export function accessHash(page: AccessPage): string {
  return '#/' + Object.keys(accessPaths).find((key) => accessPaths[key] === page);
}
