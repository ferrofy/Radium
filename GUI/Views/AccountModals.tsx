import { useEffect, useState, type FormEvent } from 'react';
import { Lock, Upload } from 'lucide-react';
import { getAvatarUrl, getErrorMessage, radiumApi } from '../Common/api';
import { ACCOUNT_ACCENTS, DEFAULT_AVATARS } from '../Common/constants';
import { Modal } from '../Common/Modal';
import { useToast } from '../Common/Toast';
import type { Account } from '../Common/types';
import type { CreateAccountModalProps } from '../Common/viewProps';
import './views.css';

export function CreateAccountModal({
  open,
  defaultAvatars,
  onClose,
  onCreated,
}: CreateAccountModalProps) {
  const toast = useToast();
  const avatars = defaultAvatars.length > 0 ? defaultAvatars : [...DEFAULT_AVATARS];

  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<string>(avatars[0]);
  const [accent, setAccent] = useState<string>(ACCOUNT_ACCENTS[0]);
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState('');
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName('');
      setAvatar(avatars[Math.floor(Math.random() * avatars.length)]);
      setAccent(ACCOUNT_ACCENTS[Math.floor(Math.random() * ACCOUNT_ACCENTS.length)]);
      setUsePassword(false);
      setPassword('');
      setUploading(false);
      setBusy(false);
    }
  }, [open]);

  const handlePickAvatar = async () => {
    setUploading(true);
    try {
      const res = await radiumApi.pickAccountAvatar();
      if (res.avatar) {
        setAvatar(res.avatar);
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error('Enter an account name');
      return;
    }
    if (usePassword && !password) {
      toast.error('Enter a password or turn off lock');
      return;
    }
    setBusy(true);
    try {
      const created = await radiumApi.createAccount({
        name: trimmed,
        avatar,
        accent,
        password: usePassword ? password : undefined,
      });
      toast.success(`Created ${created.name}`);
      onCreated(created);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="✨ New Account"
      size="md"
      footer={
        <>
          <button
            type="button"
            className="rd-btn rd-btn-ghost"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="create-account-form"
            className="rd-btn rd-btn-primary"
            disabled={busy || uploading || !name.trim()}
          >
            {busy ? 'Creating...' : 'Create Account'}
          </button>
        </>
      }
    >
      <form id="create-account-form" className="vw-form-stack" onSubmit={handleSubmit}>
        <label className="rd-field">
          <span className="rd-label">Name</span>
          <input
            className="rd-input"
            placeholder="Tech Shorts"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </label>

        <div className="rd-field">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="rd-label">Avatar</span>
            <button
              type="button"
              className="rd-btn rd-btn-sm rd-btn-ghost"
              disabled={uploading}
              onClick={() => void handlePickAvatar()}
            >
              <Upload size={12} aria-hidden="true" />
              {uploading ? 'Uploading...' : 'Custom'}
            </button>
          </div>
          <div className="vw-avatar-grid">
            {avatars.slice(0, 8).map((item) => (
              <button
                key={item}
                type="button"
                className={`vw-avatar-opt ${avatar === item ? 'is-active' : ''}`}
                aria-label={`Select ${item}`}
                onClick={() => setAvatar(item)}
              >
                <img src={getAvatarUrl(item)} alt="" />
              </button>
            ))}
          </div>
        </div>

        <div className="rd-field">
          <span className="rd-label">Accent</span>
          <div className="vw-swatches">
            {ACCOUNT_ACCENTS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Accent ${color}`}
                className={`vw-swatch-btn ${accent === color ? 'is-active' : ''}`}
                style={{ backgroundColor: color }}
                onClick={() => setAccent(color)}
              />
            ))}
          </div>
        </div>

        <div className="rd-field">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="rd-label">Password Lock</span>
            <button
              type="button"
              className={`rd-chip rd-chip-toggle ${usePassword ? 'is-active' : ''}`}
              onClick={() => {
                setUsePassword((v) => !v);
                setPassword('');
              }}
            >
              <Lock size={11} aria-hidden="true" />
              {usePassword ? 'Enabled' : 'Optional'}
            </button>
          </div>
          {usePassword && (
            <input
              type="password"
              className="rd-input"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </div>
      </form>
    </Modal>
  );
}

export interface DuplicateAccountModalProps {
  open: boolean;
  account: Account | null;
  onClose: () => void;
  onDuplicated: (account: Account) => void;
}

export function DuplicateAccountModal({
  open,
  account,
  onClose,
  onDuplicated,
}: DuplicateAccountModalProps) {
  const toast = useToast();
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open && account) {
      setNewName(`${account.name} Copy`);
      setBusy(false);
    }
  }, [open, account]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!account || !newName.trim()) return;
    setBusy(true);
    try {
      const copy = await radiumApi.duplicateAccount(account.id, newName.trim());
      toast.success(`Duplicated as ${copy.name}`);
      onDuplicated(copy);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Duplicate Account"
      size="sm"
      footer={
        <>
          <button
            type="button"
            className="rd-btn rd-btn-ghost"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="duplicate-account-form"
            className="rd-btn rd-btn-primary"
            disabled={busy || !newName.trim()}
          >
            {busy ? 'Copying...' : 'Duplicate'}
          </button>
        </>
      }
    >
      <form id="duplicate-account-form" onSubmit={handleSubmit}>
        <label className="rd-field">
          <span className="rd-label">New Name</span>
          <input
            className="rd-input"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            autoFocus
          />
        </label>
      </form>
    </Modal>
  );
}
