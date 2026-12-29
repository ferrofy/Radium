import { useId, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { getErrorMessage, radiumApi } from '../Common/api';
import { ConfirmDialog } from '../Common/ConfirmDialog';
import { Drawer } from '../Common/Drawer';
import { EmptyState } from '../Common/EmptyState';
import { Modal } from '../Common/Modal';
import { useToast } from '../Common/Toast';
import type { InstructionItem } from '../Common/types';
import type { AccountViewProps } from '../Common/viewProps';
import './views.css';
import './instructions.css';

const EMOJI_OPTIONS = [
  '✨',
  '🎬',
  '🎯',
  '⚡',
  '🎨',
  '🗣️',
  '🎵',
  '📝',
  '🔥',
  '💡',
  '📐',
  '🚫',
] as const;

function EmojiPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (emoji: string) => void;
}) {
  return (
    <div className="ins-emoji-grid" role="group" aria-label="Emoji tag">
      {EMOJI_OPTIONS.map((item) => (
        <button
          key={item}
          type="button"
          className={`ins-emoji-btn ${value === item ? 'is-active' : ''}`}
          aria-pressed={value === item}
          aria-label={`Tag ${item}`}
          onClick={() => onChange(item)}
        >
          {item}
        </button>
      ))}
    </div>
  );
}

export function InstructionsView({
  account,
  instructions,
  onRefreshInstructions,
  onRefreshAccount,
}: AccountViewProps) {
  const toast = useToast();
  const createTitleId = useId();
  const createContentId = useId();
  const editTitleId = useId();
  const editContentId = useId();

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newEmoji, setNewEmoji] = useState<string>(EMOJI_OPTIONS[0]);
  const [newEnabled, setNewEnabled] = useState(true);
  const [creating, setCreating] = useState(false);

  const [editing, setEditing] = useState<InstructionItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editEmoji, setEditEmoji] = useState<string>(EMOJI_OPTIONS[0]);
  const [editEnabled, setEditEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState<InstructionItem | null>(null);
  const [delBusy, setDelBusy] = useState(false);

  const ordered = useMemo(
    () => [...instructions].sort((a, b) => a.order - b.order),
    [instructions]
  );

  const enabledCount = useMemo(
    () => ordered.filter((item) => item.enabled).length,
    [ordered]
  );

  const refresh = async () => {
    await Promise.all([onRefreshInstructions(), onRefreshAccount()]);
  };

  const openCreate = () => {
    setNewTitle('');
    setNewContent('');
    setNewEmoji(EMOJI_OPTIONS[0]);
    setNewEnabled(true);
    setCreateOpen(true);
  };

  const openEdit = (item: InstructionItem) => {
    setEditing(item);
    setEditTitle(item.title);
    setEditContent(item.content);
    setEditEmoji(item.emoji || EMOJI_OPTIONS[0]);
    setEditEnabled(item.enabled);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) {
      toast.error('Enter title and rule');
      return;
    }
    setCreating(true);
    try {
      await radiumApi.createInstruction(account.id, {
        title: newTitle.trim(),
        content: newContent.trim(),
        emoji: newEmoji,
        enabled: newEnabled,
      });
      toast.success('Instruction added');
      setCreateOpen(false);
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    if (!editTitle.trim() || !editContent.trim()) {
      toast.error('Enter title and rule');
      return;
    }
    setSaving(true);
    try {
      const updated = await radiumApi.updateInstruction(account.id, editing.id, {
        title: editTitle.trim(),
        content: editContent.trim(),
        emoji: editEmoji,
        enabled: editEnabled,
      });
      setEditing(updated);
      toast.success('Saved');
      setEditing(null);
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item: InstructionItem) => {
    try {
      await radiumApi.updateInstruction(account.id, item.id, {
        enabled: !item.enabled,
      });
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= ordered.length) return;
    const ids = ordered.map((item) => item.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved);
    try {
      await radiumApi.reorderInstructions(account.id, ids);
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDelBusy(true);
    try {
      await radiumApi.deleteInstruction(account.id, deleting.id);
      if (editing?.id === deleting.id) setEditing(null);
      setDeleting(null);
      toast.success('Instruction deleted');
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDelBusy(false);
    }
  };

  return (
    <div className="vw-page view-enter">
      <div className="vw-toolbar">
        <div className="vw-pills">
          <span className="rd-chip rd-chip-accent tabular">
            📝 {enabledCount} / {ordered.length} active
          </span>
        </div>
        <div className="vw-actions">
          <button
            type="button"
            className="rd-btn rd-btn-primary"
            onClick={openCreate}
          >
            <Plus size={15} aria-hidden="true" />
            New Instruction
          </button>
        </div>
      </div>

      <p className="ins-helper">
        Active rules are included automatically in Create Video prompts.
      </p>

      {ordered.length === 0 ? (
        <EmptyState
          icon={<span className="ins-empty-emoji" aria-hidden="true">📝</span>}
          title="No custom instructions"
          description="Add pacing, caption, or tone rules for every video."
          actions={
            <button
              type="button"
              className="rd-btn rd-btn-primary"
              onClick={openCreate}
            >
              <Plus size={15} aria-hidden="true" />
              Add Instruction
            </button>
          }
        />
      ) : (
        <div className="ins-list stagger-grid">
          {ordered.map((item, index) => (
            <article
              key={item.id}
              className={`ins-card lift-card ${item.enabled ? 'is-enabled' : 'is-disabled'}`}
            >
              <div className="ins-card-top">
                <button
                  type="button"
                  className="ins-main-btn"
                  onClick={() => openEdit(item)}
                >
                  <span className="ins-emoji-badge" aria-hidden="true">
                    {item.emoji || '✨'}
                  </span>
                  <div className="ins-copy">
                    <div className="ins-title-row">
                      <h3 className="ins-title vw-truncate">{item.title}</h3>
                      <span className="ins-order tabular">#{index + 1}</span>
                    </div>
                    <p className="ins-body">{item.content}</p>
                  </div>
                </button>

                <button
                  type="button"
                  className={`ins-switch ${item.enabled ? 'is-on' : ''}`}
                  role="switch"
                  aria-checked={item.enabled}
                  aria-label={`Toggle ${item.title}`}
                  onClick={() => void handleToggle(item)}
                >
                  <span className="ins-switch-thumb" />
                </button>
              </div>

              <div className="ins-card-footer">
                <span className={`ins-state-pill ${item.enabled ? 'is-on' : ''}`}>
                  {item.enabled ? '✅ Active' : 'Paused'}
                </span>

                <div className="ins-actions">
                  <button
                    type="button"
                    className="rd-icon-btn rd-icon-btn-sm"
                    aria-label="Edit instruction"
                    title="Edit"
                    onClick={() => openEdit(item)}
                  >
                    <Pencil size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="rd-icon-btn rd-icon-btn-sm"
                    aria-label="Move up"
                    title="Move up"
                    disabled={index === 0}
                    onClick={() => void handleMove(index, -1)}
                  >
                    <ArrowUp size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="rd-icon-btn rd-icon-btn-sm"
                    aria-label="Move down"
                    title="Move down"
                    disabled={index === ordered.length - 1}
                    onClick={() => void handleMove(index, 1)}
                  >
                    <ArrowDown size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="rd-icon-btn rd-icon-btn-sm"
                    aria-label="Delete instruction"
                    title="Delete"
                    onClick={() => setDeleting(item)}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Instruction"
        size="md"
        footer={
          <>
            <button
              type="button"
              className="rd-btn rd-btn-ghost"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-instruction-form"
              className="rd-btn rd-btn-primary"
              disabled={creating || !newTitle.trim() || !newContent.trim()}
            >
              {creating ? 'Adding...' : 'Add Instruction'}
            </button>
          </>
        }
      >
        <form id="create-instruction-form" className="vw-form-stack" onSubmit={handleCreate}>
          <div className="rd-field">
            <span className="rd-label">Tag</span>
            <EmojiPicker value={newEmoji} onChange={setNewEmoji} />
          </div>
          <div className="rd-field">
            <label htmlFor={createTitleId} className="rd-label">Title</label>
            <input
              id={createTitleId}
              className="rd-input"
              placeholder="Fast Hook"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              autoFocus
            />
          </div>
          <div className="rd-field">
            <label htmlFor={createContentId} className="rd-label">Rule</label>
            <textarea
              id={createContentId}
              className="rd-textarea ins-textarea"
              placeholder="Start with a bold claim in the first 2 seconds."
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
            />
          </div>
          <div className="ins-form-toggle-row">
            <span className="rd-label">Enabled</span>
            <button
              type="button"
              className={`ins-switch ${newEnabled ? 'is-on' : ''}`}
              role="switch"
              aria-checked={newEnabled}
              aria-label="Enable instruction"
              onClick={() => setNewEnabled((v) => !v)}
            >
              <span className="ins-switch-thumb" />
            </button>
          </div>
        </form>
      </Modal>

      <Drawer
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `${editEmoji} ${editing.title}` : ''}
        footer={
          editing && (
            <>
              <button
                type="button"
                className="rd-btn rd-btn-danger"
                onClick={() => setDeleting(editing)}
              >
                <Trash2 size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="rd-btn rd-btn-primary"
                disabled={saving || !editTitle.trim() || !editContent.trim()}
                onClick={() => void handleSaveEdit()}
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </>
          )
        }
      >
        {editing && (
          <div className="vw-form-stack">
            <div className="rd-field">
              <span className="rd-label">Tag</span>
              <EmojiPicker value={editEmoji} onChange={setEditEmoji} />
            </div>
            <div className="rd-field">
              <label htmlFor={editTitleId} className="rd-label">Title</label>
              <input
                id={editTitleId}
                className="rd-input"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
              />
            </div>
            <div className="rd-field">
              <label htmlFor={editContentId} className="rd-label">Rule</label>
              <textarea
                id={editContentId}
                className="rd-textarea ins-textarea"
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
              />
            </div>
            <div className="ins-form-toggle-row">
              <span className="rd-label">Enabled</span>
              <button
                type="button"
                className={`ins-switch ${editEnabled ? 'is-on' : ''}`}
                role="switch"
                aria-checked={editEnabled}
                aria-label="Enable instruction"
                onClick={() => setEditEnabled((v) => !v)}
              >
                <span className="ins-switch-thumb" />
              </button>
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleting)}
        title={deleting ? `Delete "${deleting.title}"?` : 'Delete instruction?'}
        description="Removes this rule from the account."
        confirmLabel="Delete"
        danger
        busy={delBusy}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
