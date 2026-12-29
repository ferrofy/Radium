import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  FolderOpen,
  Lock,
  MessageSquare,
  Moon,
  Sparkles,
  Sun,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { getAvatarUrl, getErrorMessage, radiumApi } from '../Common/api';
import { ConfirmDialog } from '../Common/ConfirmDialog';
import {
  ACCOUNT_ACCENTS,
  APP_VERSION,
  DEFAULT_AVATARS,
} from '../Common/constants';
import { useToast } from '../Common/Toast';
import type { AgentProvider, VoiceMode } from '../Common/types';
import type { AccountViewProps } from '../Common/viewProps';
import { DuplicateAccountModal } from './AccountModals';
import './views.css';
import './settings.css';

export function SettingsView({
  account,
  theme,
  launchers,
  defaultLauncher,
  onChangeDefaultLauncher,
  onToggleTheme,
  onAccountUpdated,
  onAccountDeleted,
  onAccountCreated,
}: AccountViewProps) {
  const toast = useToast();

  const [name, setName] = useState(account.name);
  const [savingName, setSavingName] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [customAccent, setCustomAccent] = useState(account.accent);
  const [voice, setVoice] = useState(account.voice);
  const [savingVoice, setSavingVoice] = useState(false);
  const [savingLauncher, setSavingLauncher] = useState(false);

  const [pwdOpen, setPwdOpen] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);

  const [dupOpen, setDupOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [delBusy, setDelBusy] = useState(false);

  useEffect(() => {
    setName(account.name);
    setCustomAccent(account.accent);
    setVoice(account.voice);
    setPwdOpen(false);
    setCurrentPwd('');
    setNewPwd('');
  }, [account.id, account.name, account.accent, account.voice]);

  const handleRename = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || trimmed === account.name) return;
    setSavingName(true);
    try {
      const updated = await radiumApi.updateAccount(account.id, { name: trimmed });
      onAccountUpdated(updated);
      toast.success(`Renamed to ${updated.name}`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingName(false);
    }
  };

  const handleAvatarSelect = async (avatar: string) => {
    try {
      const updated = await radiumApi.updateAccount(account.id, { avatar });
      onAccountUpdated(updated);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handlePickAvatar = async () => {
    setUploadingAvatar(true);
    try {
      const res = await radiumApi.pickAccountAvatar(account.id);
      if (res.avatar) {
        const updated = await radiumApi.updateAccount(account.id, { avatar: res.avatar });
        onAccountUpdated(updated);
        toast.success('Avatar updated');
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleUploadAvatar = async (file: File) => {
    setUploadingAvatar(true);
    try {
      const res = await radiumApi.uploadAccountAvatar(file, account.id);
      const updated = await radiumApi.updateAccount(account.id, { avatar: res.avatar });
      onAccountUpdated(updated);
      toast.success('Avatar updated');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleAccent = async (color: string) => {
    setCustomAccent(color);
    try {
      const updated = await radiumApi.updateAccount(account.id, { accent: color });
      onAccountUpdated(updated);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleLauncherChange = async (launcher: AgentProvider) => {
    if (launcher === defaultLauncher || savingLauncher) return;
    setSavingLauncher(true);
    try {
      await onChangeDefaultLauncher(launcher);
      toast.success(launcher === 'chatgpt' ? 'Default: ChatGPT' : 'Default: Antigravity');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingLauncher(false);
    }
  };

  const handleVoiceMode = async (mode: VoiceMode) => {
    try {
      const updated = await radiumApi.updateAccount(account.id, {
        voiceMode: mode,
        voice: mode === 'custom' ? voice : account.voice,
      });
      onAccountUpdated(updated);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleSaveVoice = async (e: FormEvent) => {
    e.preventDefault();
    setSavingVoice(true);
    try {
      const updated = await radiumApi.updateAccount(account.id, {
        voiceMode: 'custom',
        voice: voice.trim(),
      });
      onAccountUpdated(updated);
      toast.success('Voice saved');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingVoice(false);
    }
  };

  const handleSetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!newPwd) {
      toast.error('Enter a new password');
      return;
    }
    setPwdBusy(true);
    try {
      const updated = await radiumApi.setAccountPassword(
        account.id,
        account.hasPassword ? currentPwd : undefined,
        newPwd
      );
      onAccountUpdated(updated);
      setPwdOpen(false);
      setCurrentPwd('');
      setNewPwd('');
      toast.success('Password updated');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPwdBusy(false);
    }
  };

  const handleRemovePassword = async () => {
    setPwdBusy(true);
    try {
      const updated = await radiumApi.setAccountPassword(
        account.id,
        account.hasPassword ? currentPwd : undefined,
        null
      );
      onAccountUpdated(updated);
      setPwdOpen(false);
      setCurrentPwd('');
      setNewPwd('');
      toast.success('Password removed');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPwdBusy(false);
    }
  };

  const handleDelete = async () => {
    setDelBusy(true);
    try {
      const res = await radiumApi.deleteAccount(account.id);
      toast.success(`Deleted ${account.name}`);
      setDelOpen(false);
      onAccountDeleted(res.deletedId);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDelBusy(false);
    }
  };

  return (
    <div className="vw-page set-page view-enter">
      <section className="set-card">
        <h2 className="set-card-title">👤 Account</h2>

        <div className="set-avatar-top">
          <div
            className="set-avatar-preview"
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              const file = e.dataTransfer.files[0];
              if (file) void handleUploadAvatar(file);
            }}
          >
            <img src={getAvatarUrl(account.avatar)} alt={account.name} />
          </div>
          <button
            type="button"
            className="rd-btn rd-btn-sm"
            disabled={uploadingAvatar}
            onClick={() => void handlePickAvatar()}
          >
            <Upload size={13} aria-hidden="true" />
            {uploadingAvatar ? 'Uploading...' : 'Upload Image'}
          </button>
        </div>

        <div className="vw-avatar-grid">
          {DEFAULT_AVATARS.map((item) => (
            <button
              key={item}
              type="button"
              className={`vw-avatar-opt ${account.avatar === item ? 'is-active' : ''}`}
              aria-label={`Select ${item}`}
              onClick={() => void handleAvatarSelect(item)}
            >
              <img src={getAvatarUrl(item)} alt="" />
            </button>
          ))}
        </div>

        <div className="set-divider" />

        <form className="rd-field" onSubmit={handleRename}>
          <span className="rd-label">Name</span>
          <div className="set-name-form">
            <input
              className="rd-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button
              type="submit"
              className="rd-btn rd-btn-primary"
              disabled={savingName || !name.trim() || name.trim() === account.name}
            >
              <Check size={14} aria-hidden="true" />
              {savingName ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>

        <div className="rd-field">
          <span className="rd-label">Accent</span>
          <div className="vw-swatches">
            {ACCOUNT_ACCENTS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Set accent ${color}`}
                className={`vw-swatch-btn ${account.accent.toLowerCase() === color.toLowerCase() ? 'is-active' : ''}`}
                style={{ backgroundColor: color }}
                onClick={() => void handleAccent(color)}
              />
            ))}
            <label className="set-color-custom">
              <input
                type="color"
                className="vw-color-input"
                style={{ width: 18, height: 18 }}
                value={/^#[0-9a-fA-F]{6}$/.test(customAccent) ? customAccent : '#4AF6A8'}
                onChange={(e) => void handleAccent(e.target.value.toUpperCase())}
              />
              <span className="mono" style={{ fontSize: 11 }}>
                {customAccent.toUpperCase()}
              </span>
            </label>
          </div>
        </div>
      </section>

      <section className="set-card">
        <div className="set-row">
          <h2 className="set-card-title">🚀 Default Launcher</h2>
          <span className="rd-chip mono">v{APP_VERSION}</span>
        </div>

        <div className="set-launcher-grid" role="group" aria-label="Default AI launcher">
          <button
            type="button"
            className={`set-launcher-card ${defaultLauncher === 'antigravity' ? 'is-active' : ''}`}
            aria-pressed={defaultLauncher === 'antigravity'}
            disabled={savingLauncher}
            onClick={() => void handleLauncherChange('antigravity')}
          >
            <span className="set-launcher-icon" aria-hidden="true">
              <Sparkles size={17} />
            </span>
            <span className="set-launcher-meta">
              <span className="set-launcher-name">Antigravity</span>
              <span className="set-launcher-sub">
                {launchers.antigravity?.available ? 'Ready' : 'Prompt copy'}
              </span>
            </span>
          </button>

          <button
            type="button"
            className={`set-launcher-card ${defaultLauncher === 'chatgpt' ? 'is-active' : ''}`}
            aria-pressed={defaultLauncher === 'chatgpt'}
            disabled={savingLauncher}
            onClick={() => void handleLauncherChange('chatgpt')}
          >
            <span className="set-launcher-icon" aria-hidden="true">
              <MessageSquare size={17} />
            </span>
            <span className="set-launcher-meta">
              <span className="set-launcher-name">ChatGPT</span>
              <span className="set-launcher-sub">
                {launchers.chatgpt?.available ? 'Ready' : 'Web fallback'}
              </span>
            </span>
          </button>
        </div>
      </section>

      <section className="set-card">
        <div className="set-row">
          <h2 className="set-card-title">🎨 Appearance</h2>
          <div className="vw-segmented">
            <button
              type="button"
              className={`vw-seg-btn ${theme === 'dark' ? 'is-active' : ''}`}
              onClick={() => {
                if (theme !== 'dark') onToggleTheme();
              }}
            >
              <Moon size={13} aria-hidden="true" />
              Dark
            </button>
            <button
              type="button"
              className={`vw-seg-btn ${theme === 'light' ? 'is-active' : ''}`}
              onClick={() => {
                if (theme !== 'light') onToggleTheme();
              }}
            >
              <Sun size={13} aria-hidden="true" />
              Light
            </button>
          </div>
        </div>
      </section>

      <section className="set-card">
        <div className="set-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h2 className="set-card-title">🔒 Password</h2>
            <span className={`rd-chip ${account.hasPassword ? 'rd-chip-accent' : ''}`}>
              {account.hasPassword ? <Lock size={11} aria-hidden="true" /> : <Unlock size={11} aria-hidden="true" />}
              {account.hasPassword ? 'Protected' : 'Off'}
            </span>
          </div>
          <button
            type="button"
            className="rd-btn rd-btn-sm"
            onClick={() => {
              setPwdOpen((v) => !v);
              setCurrentPwd('');
              setNewPwd('');
            }}
          >
            {pwdOpen ? 'Cancel' : account.hasPassword ? 'Manage' : 'Set Password'}
          </button>
        </div>

        {pwdOpen && (
          <form className="vw-form-stack" onSubmit={handleSetPassword}>
            {account.hasPassword && (
              <label className="rd-field">
                <span className="rd-label">Current Password</span>
                <input
                  type="password"
                  className="rd-input"
                  value={currentPwd}
                  onChange={(e) => setCurrentPwd(e.target.value)}
                />
              </label>
            )}
            <label className="rd-field">
              <span className="rd-label">New Password</span>
              <input
                type="password"
                className="rd-input"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
              />
            </label>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              {account.hasPassword && (
                <button
                  type="button"
                  className="rd-btn rd-btn-danger"
                  disabled={pwdBusy || !currentPwd}
                  onClick={() => void handleRemovePassword()}
                >
                  Remove
                </button>
              )}
              <button
                type="submit"
                className="rd-btn rd-btn-primary"
                disabled={pwdBusy || !newPwd}
              >
                {pwdBusy ? 'Saving...' : 'Save Password'}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="set-card">
        <h2 className="set-card-title">🎬 Video Defaults</h2>

        <div className="set-row">
          <span className="set-row-label">Format</span>
          <span className="set-locked-pill">
            <Lock size={12} aria-hidden="true" />
            9:16 Locked
          </span>
        </div>

        <div className="set-row">
          <span className="set-row-label">Duration</span>
          <span className="set-locked-pill">Independent</span>
        </div>

        <div className="set-row">
          <span className="set-row-label">Look &amp; Style</span>
          <span className="set-locked-pill">From References</span>
        </div>

        <div className="set-row">
          <span className="set-row-label">Voice</span>
          <div className="vw-segmented">
            <button
              type="button"
              className={`vw-seg-btn ${account.voiceMode === 'ai' ? 'is-active' : ''}`}
              onClick={() => void handleVoiceMode('ai')}
            >
              Let AI Choose
            </button>
            <button
              type="button"
              className={`vw-seg-btn ${account.voiceMode === 'custom' ? 'is-active' : ''}`}
              onClick={() => void handleVoiceMode('custom')}
            >
              Custom
            </button>
          </div>
        </div>

        {account.voiceMode === 'custom' && (
          <form className="set-name-form" onSubmit={handleSaveVoice}>
            <input
              className="rd-input"
              placeholder="Voice name or direction"
              value={voice}
              onChange={(e) => setVoice(e.target.value)}
            />
            <button type="submit" className="rd-btn" disabled={savingVoice}>
              Save
            </button>
          </form>
        )}
      </section>

      <section className="set-card">
        <div className="set-row">
          <h2 className="set-card-title">🗂️ Manage</h2>
          <span className="set-version-note mono">Radium {APP_VERSION}</span>
        </div>
        <div className="set-manage-row">
          <button
            type="button"
            className="rd-btn"
            onClick={() => void radiumApi.openFolder(account.path)}
          >
            <FolderOpen size={14} aria-hidden="true" />
            Open Folder
          </button>
          <button
            type="button"
            className="rd-btn"
            onClick={() => setDupOpen(true)}
          >
            <Copy size={14} aria-hidden="true" />
            Duplicate
          </button>
          <button
            type="button"
            className="rd-btn rd-btn-danger"
            onClick={() => setDelOpen(true)}
          >
            <Trash2 size={14} aria-hidden="true" />
            Delete Account
          </button>
        </div>
      </section>

      <DuplicateAccountModal
        open={dupOpen}
        account={account}
        onClose={() => setDupOpen(false)}
        onDuplicated={onAccountCreated}
      />

      <ConfirmDialog
        open={delOpen}
        title={`Delete ${account.name}?`}
        description={`Removes Accounts/${account.folderName} and all its files.`}
        confirmLabel="Delete"
        danger
        busy={delBusy}
        onConfirm={() => void handleDelete()}
        onClose={() => setDelOpen(false)}
      />
    </div>
  );
}
