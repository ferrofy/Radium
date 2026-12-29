import { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorMessage, radiumApi } from './Common/api';
import { DEFAULT_AVATARS } from './Common/constants';
import { Logo } from './Common/Logo';
import { ToastProvider, useToast } from './Common/Toast';
import type {
  Account,
  LaunchersMap,
  NavView,
  OutputVideo,
  ReferenceItem,
  ScriptItem,
  Skill,
  StyleEntity,
  ThemeMode,
} from './Common/types';
import type { AccountViewProps } from './Common/viewProps';
import { Header } from './Header/Header';
import { Sidebar } from './Sidebar/Sidebar';
import { LoginView } from './Views/LoginView';
import { OutputView } from './Views/OutputView';
import { ReferencesView } from './Views/ReferencesView';
import { ScriptsView } from './Views/ScriptsView';
import { SettingsView } from './Views/SettingsView';
import { SkillsView } from './Views/SkillsView';
import { StyleView } from './Views/StyleView';

const EMPTY_LAUNCHERS: LaunchersMap = {
  antigravity: { available: false, path: null, label: 'Antigravity' },
  agy: { available: false, path: null, label: 'Antigravity CLI' },
  codex: { available: false, path: null, label: 'Codex' },
};

const NAV_KEYS: NavView[] = [
  'scripts',
  'skills',
  'references',
  'style',
  'output',
];

function applyThemeToDocument(theme: ThemeMode) {
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', theme);
  }
  try {
    localStorage.setItem('radium-theme', theme);
  } catch {
    return;
  }
}

function runWithViewTransition(update: () => void) {
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };
  if (typeof doc.startViewTransition === 'function') {
    doc.startViewTransition(update);
  } else {
    update();
  }
}

function RadiumShell() {
  const toast = useToast();
  const mainRef = useRef<HTMLElement>(null);

  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [defaultAvatars, setDefaultAvatars] = useState<string[]>([...DEFAULT_AVATARS]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [launchers, setLaunchers] = useState<LaunchersMap>(EMPTY_LAUNCHERS);

  const [activeAccount, setActiveAccount] = useState<Account | null>(null);
  const [activeView, setActiveView] = useState<NavView>('scripts');

  const [scripts, setScripts] = useState<ScriptItem[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [references, setReferences] = useState<ReferenceItem[]>([]);
  const [entities, setEntities] = useState<StyleEntity[]>([]);
  const [outputs, setOutputs] = useState<OutputVideo[]>([]);

  useEffect(() => {
    const accent = activeAccount?.accent ?? (theme === 'dark' ? '#4af6a8' : '#0f9d63');
    document.documentElement.style.setProperty('--account-accent', accent);
  }, [activeAccount?.accent, theme]);

  useEffect(() => {
    radiumApi.sendHeartbeat();
    const timer = window.setInterval(() => {
      radiumApi.sendHeartbeat();
    }, 5000);
    const onBeforeUnload = () => {
      radiumApi.sendBye();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setBootError(null);
    try {
      const state = await radiumApi.getBootstrap();
      setAccounts(state.accounts);
      setLaunchers(state.launchers);
      setDefaultAvatars(
        state.settings.defaultAvatars.length > 0
          ? state.settings.defaultAvatars
          : [...DEFAULT_AVATARS]
      );
      const nextTheme: ThemeMode =
        state.settings.theme === 'light' ? 'light' : 'dark';
      setTheme(nextTheme);
      applyThemeToDocument(nextTheme);
    } catch (err) {
      setBootError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const loadAccountData = useCallback(async (accountId: string) => {
    const [nextScripts, nextSkills, nextRefs, nextEntities, nextOutputs] =
      await Promise.all([
        radiumApi.listScripts(accountId),
        radiumApi.listSkills(accountId),
        radiumApi.listReferences(accountId),
        radiumApi.listEntities(accountId),
        radiumApi.scanOutputs(accountId),
      ]);
    setScripts(nextScripts);
    setSkills(nextSkills);
    setReferences(nextRefs);
    setEntities(nextEntities);
    setOutputs(nextOutputs);
  }, []);

  const refreshAccount = useCallback(async () => {
    const list = await radiumApi.listAccounts();
    setAccounts(list);
    setActiveAccount((prev) =>
      prev ? (list.find((a) => a.id === prev.id) ?? null) : null
    );
  }, []);

  const refreshScripts = useCallback(async () => {
    if (!activeAccount) return;
    const list = await radiumApi.listScripts(activeAccount.id);
    setScripts(list);
    void refreshAccount();
  }, [activeAccount, refreshAccount]);

  const refreshSkills = useCallback(async () => {
    if (!activeAccount) return;
    const list = await radiumApi.listSkills(activeAccount.id);
    setSkills(list);
    void refreshAccount();
  }, [activeAccount, refreshAccount]);

  const refreshReferences = useCallback(async () => {
    if (!activeAccount) return;
    const list = await radiumApi.listReferences(activeAccount.id);
    setReferences(list);
    void refreshAccount();
  }, [activeAccount, refreshAccount]);

  const refreshEntities = useCallback(async () => {
    if (!activeAccount) return;
    const list = await radiumApi.listEntities(activeAccount.id);
    setEntities(list);
    void refreshAccount();
  }, [activeAccount, refreshAccount]);

  const refreshOutputs = useCallback(async () => {
    if (!activeAccount) return;
    const list = await radiumApi.scanOutputs(activeAccount.id);
    setOutputs(list);
    void refreshAccount();
  }, [activeAccount, refreshAccount]);

  const navigate = useCallback((view: NavView) => {
    runWithViewTransition(() => {
      setActiveView(view);
      if (mainRef.current) {
        mainRef.current.scrollTop = 0;
      }
    });
  }, []);

  const handleLoggedIn = useCallback(
    async (account: Account) => {
      try {
        await loadAccountData(account.id);
        runWithViewTransition(() => {
          setActiveAccount(account);
          setActiveView('scripts');
        });
      } catch (err) {
        toast.error(getErrorMessage(err));
      }
    },
    [loadAccountData, toast]
  );

  const handleLogout = useCallback(() => {
    runWithViewTransition(() => {
      setActiveAccount(null);
      setScripts([]);
      setSkills([]);
      setReferences([]);
      setEntities([]);
      setOutputs([]);
      setActiveView('scripts');
    });
    void refreshAccount();
  }, [refreshAccount]);

  const handleAccountUpdated = useCallback((updated: Account) => {
    setAccounts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    setActiveAccount((prev) => (prev?.id === updated.id ? updated : prev));
  }, []);

  const handleAccountCreated = useCallback((created: Account) => {
    setAccounts((prev) => [...prev, created]);
  }, []);

  const handleAccountDeleted = useCallback((deletedId: string) => {
    setAccounts((prev) => prev.filter((a) => a.id !== deletedId));
    setActiveAccount((prev) => {
      if (prev?.id !== deletedId) return prev;
      setScripts([]);
      setSkills([]);
      setReferences([]);
      setEntities([]);
      setOutputs([]);
      setActiveView('scripts');
      return null;
    });
  }, []);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      applyThemeToDocument(next);
      void radiumApi.saveTheme(next).catch(() => {});
      return next;
    });
  }, []);

  const handleOpenAntigravity = useCallback(
    async (prompt?: string) => {
      try {
        const result = await radiumApi.openAntigravity(activeAccount?.id, prompt);
        toast.success(
          result.promptCopied
            ? 'Opened Antigravity — prompt copied'
            : 'Opened Antigravity'
        );
      } catch (err) {
        toast.error(getErrorMessage(err));
      }
    },
    [activeAccount?.id, toast]
  );

  const handleOpenCodex = useCallback(
    async (prompt?: string) => {
      try {
        const result = await radiumApi.openCodex(activeAccount?.id, prompt);
        toast.success(
          result.promptCopied ? 'Opened Codex — prompt copied' : 'Opened Codex'
        );
      } catch (err) {
        toast.error(getErrorMessage(err));
      }
    },
    [activeAccount?.id, toast]
  );

  useEffect(() => {
    if (!activeAccount) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && /^[1-5]$/.test(e.key)) {
        const target = e.target as HTMLElement | null;
        const editing =
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable);
        if (editing) return;
        e.preventDefault();
        const view = NAV_KEYS[Number(e.key) - 1];
        if (view) navigate(view);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeAccount, navigate]);

  if (loading) {
    return (
      <div className="rd-boot">
        <Logo size={42} />
        <p className="rd-boot-title">Radium</p>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="rd-boot">
        <div className="rd-boot-error">
          <Logo size={36} />
          <p className="rd-boot-title">Unable to connect to Radium</p>
          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted)' }}>
            {bootError}
          </p>
          <button
            type="button"
            className="rd-btn rd-btn-primary"
            onClick={() => void bootstrap()}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!activeAccount) {
    return (
      <LoginView
        accounts={accounts}
        defaultAvatars={defaultAvatars}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onLoggedIn={(account) => void handleLoggedIn(account)}
        onAccountCreated={handleAccountCreated}
      />
    );
  }

  const viewProps: AccountViewProps = {
    account: activeAccount,
    theme,
    launchers,
    scripts,
    skills,
    references,
    entities,
    outputs,
    onRefreshAccount: refreshAccount,
    onRefreshScripts: refreshScripts,
    onRefreshSkills: refreshSkills,
    onRefreshReferences: refreshReferences,
    onRefreshEntities: refreshEntities,
    onRefreshOutputs: refreshOutputs,
    onAccountUpdated: handleAccountUpdated,
    onAccountDeleted: handleAccountDeleted,
    onAccountCreated: handleAccountCreated,
    onToggleTheme: handleToggleTheme,
    onOpenAntigravity: handleOpenAntigravity,
    onOpenCodex: handleOpenCodex,
  };

  return (
    <div className="rd-app">
      <Sidebar
        activeView={activeView}
        account={activeAccount}
        scriptCount={scripts.length}
        outputCount={outputs.length}
        onNavigate={navigate}
        onLogout={handleLogout}
      />

      <div className="rd-content-col">
        <Header activeView={activeView} />

        <main ref={mainRef} className="rd-main">
          <div
            key={`${activeView}-${activeAccount.id}`}
            className="rd-main-inner view-enter"
          >
            {activeView === 'scripts' && <ScriptsView {...viewProps} />}
            {activeView === 'skills' && <SkillsView {...viewProps} />}
            {activeView === 'references' && <ReferencesView {...viewProps} />}
            {activeView === 'style' && <StyleView {...viewProps} />}
            {activeView === 'output' && <OutputView {...viewProps} />}
            {activeView === 'settings' && <SettingsView {...viewProps} />}
          </div>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <RadiumShell />
    </ToastProvider>
  );
}
