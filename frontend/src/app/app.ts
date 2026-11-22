import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AccountsApi, apiMessage } from './core/accounts-api';
import {
  AccessPage, accessHash, FinanceRoute, NavigationMode, parseAccessHash, parseWorkspaceHash, WorkspacePage, WorkspaceRoute, workspaceHash,
} from './app-route';
import { ApiFailure, AuthSession, MfaSetup } from './core/accounts.models';
import { AccountDeletion } from './account/account-deletion';
import { AdminAccounts } from './admin/admin-accounts';
import { AdminDeletions } from './admin/admin-deletions';
import { Finance } from './finance/finance';
import { HomeArt } from './access/home-art';
import { NotificationDevice } from './notifications/notification-device';
import { NotificationDeviceControls } from './notifications/notification-device-controls';
import { clearSavedAssumptions } from './finance/projection-assumptions';
import { FinanceOverview } from './finance/overview/finance-overview';
import { PublicProjection } from './access/public-projection/public-projection';
import { ReminderPreferences } from './account/reminder-preferences';
import { normalizedUsername, OperationKey, passwordProblem, passwordValidator, validUsername } from './core/security-input';


@Component({
  selector: 'app-root',
  imports: [ReactiveFormsModule, AccountDeletion, AdminAccounts, AdminDeletions, Finance, FinanceOverview, HomeArt, PublicProjection, ReminderPreferences, NotificationDeviceControls],
  host: { '(window:hashchange)': 'hashChanged()' },
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App implements OnInit {
  private readonly api = inject(AccountsApi);
  private readonly notifications = inject(NotificationDevice);
  private readonly forms = inject(FormBuilder).nonNullable;
  private readonly registrationKey = new OperationKey();
  readonly isAndroidApp = /MinhaObraAndroid\//.test(navigator.userAgent);
  readonly session = signal<AuthSession | null>(null);
  readonly starting = signal(true);
  readonly apkAvailable = signal(false);
  readonly busy = signal(false);
  readonly workspaceBusy = signal(false);
  readonly message = signal('');
  readonly notice = signal('');
  readonly page = signal<WorkspacePage>('overview');
  readonly financeRoute = signal<FinanceRoute>({ view: 'summary' });
  /** Hashes of the history entries created in this tab, used to tell "back" from new navigation. */
  private readonly visited: string[] = [location.hash];
  readonly accessPage = signal<'login' | 'register' | 'requested' | 'projection'>('login');
  readonly changingPassword = signal(false);
  readonly showPassword = signal(false);
  readonly recoveryMode = signal(false);
  readonly mfaSetup = signal<MfaSetup | null>(null);
  readonly recoveryCodes = signal<string[]>([]);
  readonly recoverySaved = signal(false);
  readonly copied = signal('');
  readonly loginForm = this.forms.group({
    username: ['', [Validators.required, Validators.maxLength(40)]],
    password: ['', [Validators.required, Validators.maxLength(72)]],
  });
  readonly registrationForm = this.forms.group({
    displayName: ['', [Validators.required, Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    username: ['', [Validators.required, Validators.maxLength(40)]],
    password: ['', passwordValidator],
    confirmPassword: ['', passwordValidator],
  });
  readonly passwordForm = this.forms.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', passwordValidator],
    confirmPassword: ['', passwordValidator],
  });
  readonly mfaForm = this.forms.group({ code: ['', Validators.required] });

  ngOnInit(): void {
    void this.start();
    if (!this.isAndroidApp) void this.checkApk();
  }

  private async checkApk(): Promise<void> {
    try {
      const response = await fetch('/downloads/minha-obra.apk', {
        method: 'HEAD', credentials: 'omit', cache: 'no-store',
      });
      this.apkAvailable.set(response.ok
        && response.headers.get('Content-Type') === 'application/vnd.android.package-archive');
    } catch {
      this.apkAvailable.set(false);
    }
  }

  async start(): Promise<void> {
    this.starting.set(true);
    this.message.set('');
    try {
      await this.api.refreshCsrf();
      try {
        this.applySession(await this.api.me());
      } catch (error) {
        if (!(error instanceof HttpErrorResponse && error.status === 401)) throw error;
        this.setSession(null);
        const page = parseAccessHash(location.hash);
        if (page && !(this.isAndroidApp && page === 'projection')) this.accessPage.set(page);
      }
    } catch (error) {
      this.message.set(apiMessage(error, 'O servidor não respondeu. Tente novamente em instantes.'));
    } finally {
      this.starting.set(false);
    }
  }

  async login(): Promise<void> {
    if (this.busy()) return;
    this.loginForm.markAllAsTouched();
    const values = this.loginForm.getRawValue();
    const username = normalizedUsername(values.username);
    if (this.loginForm.invalid || !validUsername(username)) {
      this.message.set('Informe seu usuário e sua senha para continuar.');
      return;
    }
    this.begin();
    try {
      this.applySession(await this.api.login(username, values.password));
      this.showPassword.set(false);
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 403 &&
          (error.error as ApiFailure | null)?.code === 'ACCOUNT_PENDING_APPROVAL') {
        this.setAccessPage('requested');
      } else {
        await this.api.recoverCsrf(error);
        this.message.set(apiMessage(error, 'Não foi possível entrar. Confira seu usuário e sua senha.'));
      }
    } finally {
      this.loginForm.controls.password.reset('');
      this.busy.set(false);
    }
  }

  showAccessPage(page: 'login' | 'register' | 'projection'): void {
    if (this.busy() || (this.isAndroidApp && page === 'projection')) return;
    const hash = page === 'login' ? '' : accessHash(page);
    if (page === 'login' && this.visited.at(-2) === '') history.back();
    else if (location.hash !== hash) this.setHash(hash, 'push');
    else this.setAccessPage(page);
  }

  async requestAccount(): Promise<void> {
    if (this.busy()) return;
    this.registrationForm.markAllAsTouched();
    const values = this.registrationForm.getRawValue();
    const displayName = values.displayName.trim();
    const email = values.email.trim();
    const username = normalizedUsername(values.username);
    if (displayName.length < 2 || displayName.length > 120) {
      this.message.set('Informe um nome de 2 a 120 caracteres.');
      return;
    }
    const emailControl = this.registrationForm.controls.email;
    emailControl.setValue(email);
    if (emailControl.invalid) {
      this.message.set('Informe um e-mail válido de até 254 caracteres.');
      return;
    }
    if (!validUsername(username)) {
      this.message.set('Informe um usuário válido, com 3 a 40 caracteres.');
      return;
    }
    const problem = passwordProblem(values.password);
    if (problem || values.password !== values.confirmPassword) {
      this.message.set(problem ?? 'A confirmação precisa ser igual à senha.');
      return;
    }
    this.begin();
    try {
      const payload = { displayName, email, username, password: values.password };
      const key = await this.registrationKey.forPayload('request-account', payload);
      await this.api.register(payload, key);
      this.setAccessPage('requested');
    } catch (error) {
      await this.api.recoverCsrf(error);
      this.message.set(apiMessage(error, 'Não foi possível enviar a solicitação. Tente novamente.'));
    } finally {
      this.busy.set(false);
    }
  }

  async changePassword(): Promise<void> {
    if (this.busy()) return;
    this.passwordForm.markAllAsTouched();
    const values = this.passwordForm.getRawValue();
    const problem = passwordProblem(values.newPassword);
    if (!values.currentPassword || problem) {
      this.message.set(problem ?? 'Preencha as três senhas para continuar.');
      return;
    }
    if (values.newPassword !== values.confirmPassword) {
      this.message.set('A confirmação precisa ser igual à nova senha.');
      return;
    }
    if (values.currentPassword === values.newPassword) {
      this.message.set('Escolha uma senha diferente da senha atual.');
      return;
    }
    this.begin();
    try {
      this.applySession(await this.api.changePassword(values.currentPassword, values.newPassword));
      this.passwordForm.reset();
      this.changingPassword.set(false);
      this.notice.set('Sua senha foi atualizada.');
    } catch (error) {
      await this.handleAuthenticatedError(error);
    } finally {
      this.busy.set(false);
    }
  }

  async setupMfa(): Promise<void> {
    if (this.busy()) return;
    this.begin();
    try {
      this.mfaSetup.set(await this.api.setupMfa());
      this.mfaForm.reset();
      this.copied.set('');
    } catch (error) {
      await this.handleAuthenticatedError(error);
    } finally {
      this.busy.set(false);
    }
  }

  async confirmMfa(): Promise<void> {
    if (this.busy()) return;
    const code = this.mfaForm.controls.code.value.trim();
    if (!/^\d{6}$/.test(code)) {
      this.message.set('Digite os 6 números exibidos no seu autenticador.');
      return;
    }
    this.begin();
    try {
      const result = await this.api.confirmMfa(code);
      this.applySession(result.session);
      this.mfaSetup.set(null);
      this.mfaForm.reset();
      this.recoveryCodes.set(result.recoveryCodes);
      this.recoverySaved.set(false);
    } catch (error) {
      await this.handleAuthenticatedError(error);
    } finally {
      this.busy.set(false);
    }
  }

  async verifyMfa(): Promise<void> {
    if (this.busy()) return;
    const code = this.mfaForm.controls.code.value.trim();
    if (!code || (!this.recoveryMode() && !/^\d{6}$/.test(code)) || code.length > 64) {
      this.message.set(this.recoveryMode() ? 'Informe um código de recuperação.' : 'Digite os 6 números do autenticador.');
      return;
    }
    this.begin();
    try {
      this.applySession(await this.api.verifyMfa(code));
      this.mfaForm.reset();
      this.recoveryMode.set(false);
    } catch (error) {
      await this.handleAuthenticatedError(error);
    } finally {
      this.busy.set(false);
    }
  }

  async logout(): Promise<void> {
    if (this.busy() || this.workspaceBusy()) return;
    this.begin();
    try {
      await this.api.logout(await this.notifications.prepareLogout());
      await this.notifications.finishLogout(true);
      this.clearSession();
      this.notice.set('Você saiu da sua conta.');
    } catch (error) {
      await this.notifications.finishLogout(false);
      await this.handleAuthenticatedError(error);
    } finally {
      this.busy.set(false);
    }
  }

  sessionExpired(): void {
    this.clearSession();
    this.message.set('Sua sessão terminou. Entre novamente para continuar.');
  }

  showWorkspacePage(page: WorkspacePage, mode: NavigationMode = 'push'): void {
    this.navigate({ page }, mode);
  }

  navigate(route: WorkspaceRoute, mode: NavigationMode = 'push'): void {
    if (this.workspaceBusy()) return;
    const hash = workspaceHash(route);
    if (mode === 'back' && this.visited.at(-2) === hash) {
      history.back();
    } else if (mode === 'push' && location.hash !== hash) {
      this.setHash(hash, 'push');
    } else {
      this.setHash(hash, 'replace');
      this.applyRoute(route);
    }
  }

  hashChanged(): void {
    const hash = location.hash;
    if (this.visited.at(-2) === hash) this.visited.pop();
    else this.visited.push(hash);
    // In-page anchors such as the skip link (#conteudo) are not routes.
    if (hash && !hash.startsWith('#/')) return;
    const session = this.session();
    if (!session) {
      const page = parseAccessHash(hash);
      if (!this.busy() && !(this.isAndroidApp && page === 'projection')) this.setAccessPage(page ?? 'login');
      return;
    }
    if (session.stage !== 'AUTHENTICATED' || this.recoveryCodes().length) return;
    const route = this.allowedRoute(parseWorkspaceHash(hash));
    if (this.workspaceBusy() || !route) {
      // Keep the address in sync with what is still on screen.
      this.setHash(workspaceHash({ page: this.page(), finance: this.financeRoute() }), 'replace');
      return;
    }
    this.applyRoute(route);
  }

  openPasswordChange(): void {
    this.passwordForm.reset();
    this.message.set('');
    this.notice.set('');
    this.changingPassword.set(true);
    this.focusTitle();
  }

  cancelPasswordChange(): void {
    this.passwordForm.reset();
    this.message.set('');
    this.changingPassword.set(false);
    this.focusTitle();
  }

  private applyRoute(route: WorkspaceRoute): void {
    if (this.changingPassword()) this.cancelPasswordChange();
    this.page.set(route.page);
    this.financeRoute.set(route.page === 'finance' ? route.finance ?? { view: 'summary' } : { view: 'summary' });
    this.focusTitle();
  }

  private allowedRoute(route: WorkspaceRoute | null): WorkspaceRoute | null {
    const role = this.session()?.user.role;
    if (!route) return null;
    if ((route.page === 'accounts' || route.page === 'deletions') && role !== 'ADMIN') return null;
    if ((route.page === 'deletion' || route.page === 'reminders') && role !== 'USER') return null;
    return route;
  }

  private setHash(hash: string, mode: 'push' | 'replace'): void {
    if (mode === 'push') {
      location.hash = hash; // hashchange records the entry and applies the page
      return;
    }
    history.replaceState(history.state, '', hash || location.pathname + location.search);
    this.visited[this.visited.length - 1] = hash;
  }

  switchRecoveryMode(): void {
    this.recoveryMode.update((value) => !value);
    this.mfaForm.reset();
    this.message.set('');
  }

  finishRecovery(): void {
    if (!this.recoverySaved()) return;
    this.recoveryCodes.set([]);
    this.recoverySaved.set(false);
    this.copied.set('');
    this.notice.set('Autenticador configurado. Seu acesso está pronto.');
    this.focusTitle();
  }

  async copy(value: string, label: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.copied.set(label);
    } catch {
      this.message.set('Não foi possível copiar. Selecione o texto e copie manualmente.');
    }
  }

  downloadRecovery(): void {
    const username = this.session()?.user.username ?? '';
    const text = 'Minha Obra — códigos de recuperação\nUsuário: ' + username +
      '\n\nCada código pode ser usado uma única vez após sua senha.\nGuarde este arquivo em um local seguro.\n\n' +
      this.recoveryCodes().join('\n') + '\n';
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'minha-obra-codigos-de-recuperacao.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  groupedSecret(): string {
    return this.mfaSetup()?.secret.replace(/(.{4})/g, '$1 ').trim() ?? '';
  }

  private begin(): void {
    this.busy.set(true);
    this.message.set('');
    this.notice.set('');
    this.copied.set('');
  }

  private setSession(session: AuthSession | null): void {
    this.session.set(session);
    this.notifications.sessionChanged(session);
  }

  private applySession(session: AuthSession): void {
    this.accessPage.set('login');
    this.setSession(session);
    if (session.stage !== 'MFA_SETUP') this.mfaSetup.set(null);
    // A reload or deep link reopens the page in the address; other hashes start at the overview.
    const route = session.stage === 'AUTHENTICATED' ? this.allowedRoute(parseWorkspaceHash(location.hash)) : null;
    this.applyRoute(route ?? { page: 'overview' });
    if (session.stage === 'AUTHENTICATED') this.setHash(workspaceHash(route ?? { page: 'overview' }), 'replace');
  }

  private clearSession(): void {
    this.setSession(null);
    this.workspaceBusy.set(false);
    this.mfaSetup.set(null);
    this.recoveryCodes.set([]);
    this.recoverySaved.set(false);
    this.recoveryMode.set(false);
    this.changingPassword.set(false);
    this.showPassword.set(false);
    this.loginForm.reset();
    this.registrationForm.reset();
    this.registrationKey.clear();
    this.accessPage.set('login');
    this.passwordForm.reset();
    this.mfaForm.reset();
    this.page.set('overview');
    this.financeRoute.set({ view: 'summary' });
    clearSavedAssumptions();
    this.setHash('', 'replace');
    this.copied.set('');
    this.focusTitle();
  }

  private setAccessPage(page: AccessPage | 'requested'): void {
    this.loginForm.reset();
    this.registrationForm.reset();
    this.registrationKey.clear();
    this.showPassword.set(false);
    this.message.set('');
    this.notice.set('');
    this.accessPage.set(page);
    this.focusTitle();
  }

  private async handleAuthenticatedError(error: unknown): Promise<void> {
    await this.api.recoverCsrf(error);
    if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) {
      try {
        const session = await this.api.me();
        this.setSession(session);
      } catch (sessionError) {
        if (sessionError instanceof HttpErrorResponse && sessionError.status === 401) {
          this.sessionExpired();
          return;
        }
      }
    }
    this.message.set(apiMessage(error));
  }

  private focusTitle(): void {
    setTimeout(() => document.querySelector<HTMLElement>('main h1')?.focus(), 0);
  }
}
