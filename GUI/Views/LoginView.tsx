import { useState, type FormEvent } from 'react';
import { Lock, Moon, Plus, Sun } from 'lucide-react';
import { getAvatarUrl, getErrorMessage, radiumApi } from '../Common/api';
import { APP_VERSION } from '../Common/constants';
import { Logo } from '../Common/Logo';
import { Modal } from '../Common/Modal';
import type { Account } from '../Common/types';
import type { LoginViewProps } from '../Common/viewProps';
import { CreateAccountModal } from './AccountModals';
import './views.css';
import './login.css';

export function LoginView({
  accounts,
  defaultAvatars,
  theme,
  onToggleTheme,
  onLoggedIn,
  onAccountCreated,
}: LoginViewProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [lockedAccount, setLockedAccount] = useState<Account | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const handleSelect = (account: Account) => {
    if (account.hasPassword) {
      setLockedAccount(account);
      setPassword('');
      setError('');
      return;
    }
    onLoggedIn(account);
  };

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!lockedAccount) return;
    if (!password) {
      setError('Enter password');
      return;
    }
    setVerifying(true);
    setError('');
    try {
      const res = await radiumApi.verifyAccountPassword(lockedAccount.id, password);
      if (res.valid) {
        const chosen = lockedAccount;
        setLockedAccount(null);
        setPassword('');
        onLoggedIn(chosen);
      } else {
        setError('Incorrect password');
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="lg-shell view-enter">
      <button
        type="button"
        className="rd-icon-btn lg-theme-btn"
        aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        onClick={onToggleTheme}
      >
        {theme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
      </button>

      <div className="lg-inner">
        <div className="lg-brand">
          <Logo size={52} animated />
          <div className="lg-wordmark-row">
            <span className="lg-wordmark">Radium</span>
            <span className="lg-version mono">v{APP_VERSION}</span>
          </div>
          <h1 className="lg-title">Choose Account</h1>
        </div>

        <div className="lg-grid stagger-grid">
          {accounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              className="lg-card"
              style={{ ['--card-accent' as string]: acc.accent }}
              onClick={() => handleSelect(acc)}
            >
              {acc.hasPassword && (
                <span className="lg-lock-badge" aria-label="Password protected">
                  <Lock size={12} aria-hidden="true" />
                </span>
              )}
              <div className="lg-avatar-wrap">
                <img src={getAvatarUrl(acc.avatar)} alt={acc.name} />
              </div>
              <span className="lg-name vw-truncate">{acc.name}</span>
            </button>
          ))}

          <button
            type="button"
            className="lg-card lg-card-new"
            onClick={() => setCreateOpen(true)}
          >
            <div className="lg-new-icon">
              <Plus size={26} strokeWidth={1.7} aria-hidden="true" />
            </div>
            <span className="lg-name">New Account</span>
          </button>
        </div>
      </div>

      <Modal
        open={Boolean(lockedAccount)}
        onClose={() => setLockedAccount(null)}
        title="🔒 Unlock Account"
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="rd-btn rd-btn-ghost"
              onClick={() => setLockedAccount(null)}
              disabled={verifying}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="unlock-account-form"
              className="rd-btn rd-btn-primary"
              disabled={verifying || !password}
            >
              {verifying ? 'Checking...' : 'Unlock'}
            </button>
          </>
        }
      >
        {lockedAccount && (
          <form id="unlock-account-form" className="vw-form-stack" onSubmit={handleUnlock}>
            <div className="lg-unlock-head">
              <div className="lg-unlock-avatar">
                <img src={getAvatarUrl(lockedAccount.avatar)} alt="" />
              </div>
              <strong style={{ fontSize: 15 }}>{lockedAccount.name}</strong>
            </div>
            <label className="rd-field">
              <span className="rd-label">Password</span>
              <input
                type="password"
                className="rd-input"
                placeholder="Enter password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                autoFocus
              />
            </label>
            {error && <p className="lg-error">{error}</p>}
          </form>
        )}
      </Modal>

      <CreateAccountModal
        open={createOpen}
        defaultAvatars={defaultAvatars}
        onClose={() => setCreateOpen(false)}
        onCreated={onAccountCreated}
      />
    </div>
  );
}
