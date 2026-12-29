import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  FilePlus2,
  Film,
  FolderOpen,
  Link2,
  Loader2,
  Plus,
  Trash2,
  Unlink,
  UploadCloud,
} from 'lucide-react';
import { AgentLaunchModal, type AgentProvider } from '../Common/AgentLaunchModal';
import { getErrorMessage, radiumApi } from '../Common/api';
import { ConfirmDialog } from '../Common/ConfirmDialog';
import { SCRIPT_STATUSES } from '../Common/constants';
import { Drawer } from '../Common/Drawer';
import { DropZone } from '../Common/DropZone';
import { EmptyState } from '../Common/EmptyState';
import { MarkdownRenderer } from '../Common/MarkdownRenderer';
import { Modal } from '../Common/Modal';
import { useToast } from '../Common/Toast';
import type { LaunchOptions, ScriptItem, ScriptStatus } from '../Common/types';
import type { AccountViewProps } from '../Common/viewProps';
import './views.css';
import './scripts.css';

type RenderBlock =
  | { kind: 'single'; script: ScriptItem; index: number }
  | {
      kind: 'group';
      groupId: string;
      color: string;
      entries: { script: ScriptItem; index: number }[];
    };

const NEXT_STATUS: Record<ScriptStatus, ScriptStatus> = {
  queued: 'in_progress',
  in_progress: 'done',
  done: 'queued',
};

const STATUS_LABEL: Record<ScriptStatus, string> = {
  queued: '⏳ Queued',
  in_progress: '⚡ In Progress',
  done: '✅ Done',
};

const SCRIPT_EXTS = ['.md', '.txt', '.srt', '.vtt', '.json', '.csv'];

export function ScriptsView({
  account,
  defaultLauncher,
  scripts,
  instructions,
  activeJobs,
  onRefreshScripts,
  onRefreshAccount,
  onStartCreateVideoJob,
  onOpenJobOverlay,
  onOpenChatGPT,
  onNavigate,
}: AccountViewProps) {
  const toast = useToast();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newExt, setNewExt] = useState('.md');
  const [newContent, setNewContent] = useState('');
  const [creating, setCreating] = useState(false);

  const [activeScript, setActiveScript] = useState<ScriptItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editStatus, setEditStatus] = useState<ScriptStatus>('queued');
  const [drawerMode, setDrawerMode] = useState<'edit' | 'preview'>('edit');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleting, setDeleting] = useState<ScriptItem | null>(null);
  const [delBusy, setDelBusy] = useState(false);

  const [createVideoOpen, setCreateVideoOpen] = useState(false);
  const [includeInstructions, setIncludeInstructions] = useState(true);
  const [launchingAgent, setLaunchingAgent] = useState(false);

  const activeVideoJob = useMemo(
    () =>
      activeJobs.find(
        (j) =>
          j.kind === 'create_video' &&
          (j.status === 'queued' || j.status === 'running')
      ),
    [activeJobs]
  );

  const ordered = useMemo(
    () => [...scripts].sort((a, b) => a.order - b.order),
    [scripts]
  );

  const enabledInstructionsCount = useMemo(
    () => instructions.filter((item) => item.enabled).length,
    [instructions]
  );

  const blocks = useMemo<RenderBlock[]>(() => {
    const out: RenderBlock[] = [];
    const seenGroups = new Map<string, RenderBlock & { kind: 'group' }>();

    ordered.forEach((script, index) => {
      if (!script.linkGroupId) {
        out.push({ kind: 'single', script, index });
        return;
      }
      const existing = seenGroups.get(script.linkGroupId);
      if (existing) {
        existing.entries.push({ script, index });
      } else {
        const block: RenderBlock & { kind: 'group' } = {
          kind: 'group',
          groupId: script.linkGroupId,
          color: script.linkColor || '#4AF6A8',
          entries: [{ script, index }],
        };
        seenGroups.set(script.linkGroupId, block);
        out.push(block);
      }
    });

    return out;
  }, [ordered]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const anySelectedLinked = useMemo(
    () =>
      selectedIds.some(
        (id) => ordered.find((s) => s.id === id)?.linkGroupId !== null
      ),
    [selectedIds, ordered]
  );

  const refresh = async () => {
    await Promise.all([onRefreshScripts(), onRefreshAccount()]);
  };

  const handleDropFiles = async (files: File[]) => {
    let added = 0;
    for (const file of files) {
      try {
        await radiumApi.uploadScript(account.id, file);
        added += 1;
      } catch (err) {
        toast.error(getErrorMessage(err));
      }
    }
    if (added > 0) {
      toast.success(`Added ${added} script${added > 1 ? 's' : ''}`);
      await refresh();
    }
  };

  const handlePickFiles = async () => {
    try {
      const added = await radiumApi.pickAndAddScripts(account.id);
      if (added.length > 0) {
        toast.success(`Added ${added.length} script${added.length > 1 ? 's' : ''}`);
        await refresh();
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      toast.error('Enter a title');
      return;
    }
    setCreating(true);
    try {
      await radiumApi.createScript(account.id, {
        title: newTitle.trim(),
        ext: newExt,
        content: newContent,
      });
      toast.success('Script added');
      setCreateOpen(false);
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const openEditor = async (script: ScriptItem) => {
    try {
      const full = await radiumApi.readScript(account.id, script.id);
      setActiveScript(full);
      setEditTitle(full.title);
      setEditContent(full.content ?? '');
      setEditStatus(full.status);
      setDrawerMode('edit');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleSaveEdit = async () => {
    if (!activeScript) return;
    setSavingEdit(true);
    try {
      const updated = await radiumApi.updateScript(account.id, activeScript.id, {
        title: editTitle.trim() || activeScript.title,
        content: editContent,
        status: editStatus,
      });
      setActiveScript(updated);
      toast.success('Saved');
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCycleStatus = async (script: ScriptItem) => {
    try {
      await radiumApi.updateScript(account.id, script.id, {
        status: NEXT_STATUS[script.status],
      });
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= ordered.length) return;
    const ids = ordered.map((s) => s.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved);
    try {
      await radiumApi.reorderScripts(account.id, ids);
      await onRefreshScripts();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleLinkSelected = async () => {
    if (selectedIds.length < 2) return;
    try {
      await radiumApi.linkScripts(account.id, selectedIds);
      setSelectedIds([]);
      toast.success('Scripts linked');
      await onRefreshScripts();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleUnlink = async (ids: string[]) => {
    if (ids.length === 0) return;
    try {
      await radiumApi.unlinkScripts(account.id, ids);
      setSelectedIds([]);
      toast.success('Scripts unlinked');
      await onRefreshScripts();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDelBusy(true);
    try {
      await radiumApi.deleteScript(account.id, deleting.id);
      setSelectedIds((prev) => prev.filter((id) => id !== deleting.id));
      if (activeScript?.id === deleting.id) setActiveScript(null);
      setDeleting(null);
      toast.success('Script deleted');
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDelBusy(false);
    }
  };

  const handleCreateVideo = async (agent: AgentProvider, options?: LaunchOptions) => {
    if (launchingAgent) return;
    setLaunchingAgent(true);
    const mergedOptions: LaunchOptions = {
      includeInstructions: options?.includeInstructions ?? includeInstructions,
      attachmentIds: options?.attachmentIds,
    };
    try {
      if (agent === 'chatgpt') {
        const { prompt } = await radiumApi.buildAccountPrompt(
          account.id,
          undefined,
          mergedOptions
        );
        setCreateVideoOpen(false);
        await onOpenChatGPT(prompt, mergedOptions);
      } else {
        setCreateVideoOpen(false);
        await onStartCreateVideoJob(mergedOptions);
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLaunchingAgent(false);
    }
  };

  const renderRow = (script: ScriptItem, index: number) => {
    const checked = selectedIds.includes(script.id);
    return (
      <div
        key={script.id}
        className={`sc-row vw-card-interactive ${checked ? 'is-selected' : ''}`}
      >
        <button
          type="button"
          className={`sc-check ${checked ? 'is-checked' : ''}`}
          aria-label={`Select ${script.title}`}
          aria-pressed={checked}
          onClick={() => toggleSelect(script.id)}
        >
          {checked && <Check size={12} strokeWidth={2.8} />}
        </button>

        <span className="sc-order">#{index + 1}</span>

        <button
          type="button"
          className="sc-main-btn"
          onClick={() => void openEditor(script)}
        >
          <span className="sc-title vw-truncate">{script.title}</span>
          <span className="sc-sub vw-truncate">{script.fileName}</span>
        </button>

        <button
          type="button"
          className={`sc-status-pill sc-status-${script.status}`}
          title="Cycle status"
          onClick={() => void handleCycleStatus(script)}
        >
          {STATUS_LABEL[script.status]}
        </button>

        <div className="sc-controls">
          <button
            type="button"
            className="rd-icon-btn rd-icon-btn-sm"
            aria-label="Move up"
            disabled={index === 0}
            onClick={() => void handleMove(index, -1)}
          >
            <ArrowUp size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="rd-icon-btn rd-icon-btn-sm"
            aria-label="Move down"
            disabled={index === ordered.length - 1}
            onClick={() => void handleMove(index, 1)}
          >
            <ArrowDown size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="rd-icon-btn rd-icon-btn-sm"
            aria-label="Delete script"
            onClick={() => setDeleting(script)}
          >
            <Trash2 size={13} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <DropZone
      onDropFiles={(files) => void handleDropFiles(files)}
      label="Drop script files (.md, .txt, .srt, .json)"
    >
      <div className="vw-page view-enter">
        <div className="vw-toolbar">
          <div className="vw-pills">
            <span className="rd-chip tabular">
              📄 {ordered.length} {ordered.length === 1 ? 'script' : 'scripts'}
            </span>
          </div>
          <div className="vw-actions">
            <button
              type="button"
              className="rd-btn"
              onClick={() => void handlePickFiles()}
            >
              <FilePlus2 size={14} aria-hidden="true" />
              Pick Files
            </button>
            <button
              type="button"
              className="rd-btn"
              onClick={() => {
                setNewTitle('');
                setNewExt('.md');
                setNewContent('');
                setCreateOpen(true);
              }}
            >
              <Plus size={15} aria-hidden="true" />
              New Script
            </button>
            <button
              type="button"
              className="rd-btn rd-btn-primary"
              disabled={!activeVideoJob && (ordered.length === 0 || launchingAgent)}
              onClick={() => {
                if (activeVideoJob) {
                  onOpenJobOverlay(activeVideoJob.id);
                  return;
                }
                setCreateVideoOpen(true);
              }}
            >
              {activeVideoJob ? (
                <>
                  <Loader2 size={14} className="spin" aria-hidden="true" />
                  Creating…
                </>
              ) : (
                <>
                  <Film size={14} aria-hidden="true" />
                  Create Video
                </>
              )}
            </button>
          </div>
        </div>

        <div className="vw-drop-bar">
          <div className="vw-drop-bar-left">
            <UploadCloud size={15} aria-hidden="true" style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span>Drop any script file to queue a video</span>
          </div>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            1 file = 1 video
          </span>
        </div>

        {selectedIds.length > 0 && (
          <div className="sc-link-bar">
            <span>{selectedIds.length} selected</span>
            <div className="sc-link-bar-actions">
              <button
                type="button"
                className="rd-btn rd-btn-sm rd-btn-primary"
                disabled={selectedIds.length < 2}
                onClick={() => void handleLinkSelected()}
              >
                <Link2 size={13} aria-hidden="true" />
                Link Selected
              </button>
              {anySelectedLinked && (
                <button
                  type="button"
                  className="rd-btn rd-btn-sm"
                  onClick={() => void handleUnlink(selectedIds)}
                >
                  <Unlink size={13} aria-hidden="true" />
                  Unlink
                </button>
              )}
              <button
                type="button"
                className="rd-btn rd-btn-sm rd-btn-ghost"
                onClick={() => setSelectedIds([])}
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {ordered.length === 0 ? (
          <EmptyState
            icon={<span className="sc-empty-emoji" aria-hidden="true">📝</span>}
            title="No scripts queued"
            description="Drop script files or create one."
            actions={
              <button
                type="button"
                className="rd-btn rd-btn-primary"
                onClick={() => {
                  setNewTitle('');
                  setNewExt('.md');
                  setNewContent('');
                  setCreateOpen(true);
                }}
              >
                <Plus size={15} aria-hidden="true" />
                New Script
              </button>
            }
          />
        ) : (
          <div className="sc-list stagger-grid">
            {blocks.map((block) => {
              if (block.kind === 'single') {
                return renderRow(block.script, block.index);
              }
              return (
                <div
                  key={block.groupId}
                  className="sc-group-wrap"
                  style={{ ['--group-color' as string]: block.color }}
                >
                  <div className="sc-group-head">
                    <div className="sc-group-label">
                      <span
                        className="rd-dot"
                        style={{ backgroundColor: block.color }}
                      />
                      <span>🔗 Linked</span>
                      <span className="sc-group-meta">
                        {block.entries.length} scripts
                      </span>
                    </div>
                    <button
                      type="button"
                      className="rd-btn rd-btn-sm rd-btn-ghost"
                      onClick={() =>
                        void handleUnlink(block.entries.map((e) => e.script.id))
                      }
                    >
                      <Unlink size={12} aria-hidden="true" />
                      Unlink Group
                    </button>
                  </div>
                  {block.entries.map((entry) => renderRow(entry.script, entry.index))}
                </div>
              );
            })}
          </div>
        )}

        <Modal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          title="New Script"
          size="lg"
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
                form="create-script-form"
                className="rd-btn rd-btn-primary"
                disabled={creating || !newTitle.trim()}
              >
                {creating ? 'Adding...' : 'Add Script'}
              </button>
            </>
          }
        >
          <form id="create-script-form" className="vw-form-stack" onSubmit={handleCreate}>
            <div className="vw-form-row">
              <label className="rd-field">
                <span className="rd-label">Title</span>
                <input
                  className="rd-input"
                  placeholder="Episode 01 — Hook"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  autoFocus
                />
              </label>
              <label className="rd-field">
                <span className="rd-label">Format</span>
                <select
                  className="rd-select"
                  value={newExt}
                  onChange={(e) => setNewExt(e.target.value)}
                >
                  {SCRIPT_EXTS.map((ext) => (
                    <option key={ext} value={ext}>
                      {ext}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="rd-field">
              <span className="rd-label">Content</span>
              <textarea
                className="rd-textarea mono sc-editor-area"
                placeholder="Write narration, scenes, or notes..."
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
              />
            </label>
          </form>
        </Modal>

        <Drawer
          open={Boolean(activeScript)}
          onClose={() => setActiveScript(null)}
          title={activeScript?.title ?? ''}
          footer={
            activeScript && (
              <>
                <button
                  type="button"
                  className="rd-btn rd-btn-ghost"
                  onClick={() =>
                    void radiumApi
                      .copyText(activeScript.path)
                      .then(() => toast.success('Path copied'))
                  }
                >
                  <Copy size={13} aria-hidden="true" />
                  Path
                </button>
                <button
                  type="button"
                  className="rd-btn"
                  onClick={() => void radiumApi.revealFile(activeScript.path)}
                >
                  <FolderOpen size={13} aria-hidden="true" />
                  Reveal
                </button>
                <button
                  type="button"
                  className="rd-btn rd-btn-danger"
                  onClick={() => setDeleting(activeScript)}
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="rd-btn rd-btn-primary"
                  disabled={savingEdit}
                  onClick={() => void handleSaveEdit()}
                >
                  {savingEdit ? 'Saving...' : 'Save'}
                </button>
              </>
            )
          }
        >
          {activeScript && (
            <div className="vw-form-stack">
              <div className="sc-drawer-bar">
                <div className="vw-segmented">
                  <button
                    type="button"
                    className={`vw-seg-btn ${drawerMode === 'edit' ? 'is-active' : ''}`}
                    onClick={() => setDrawerMode('edit')}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className={`vw-seg-btn ${drawerMode === 'preview' ? 'is-active' : ''}`}
                    onClick={() => setDrawerMode('preview')}
                  >
                    Preview
                  </button>
                </div>

                <div className="vw-pills">
                  {SCRIPT_STATUSES.map((st) => (
                    <button
                      key={st.value}
                      type="button"
                      className={`rd-chip rd-chip-toggle ${editStatus === st.value ? 'is-active' : ''}`}
                      onClick={() => setEditStatus(st.value)}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="rd-field">
                <span className="rd-label">Title</span>
                <input
                  className="rd-input"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                />
              </label>

              {drawerMode === 'edit' ? (
                <textarea
                  className="rd-textarea mono sc-editor-area"
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                />
              ) : (
                <div className="sc-preview-box">
                  <MarkdownRenderer content={editContent || '_Empty script_'} />
                </div>
              )}
            </div>
          )}
        </Drawer>

        <ConfirmDialog
          open={Boolean(deleting)}
          title={deleting ? `Delete "${deleting.title}"?` : 'Delete script?'}
          description="Removes this script file from the queue."
          confirmLabel="Delete"
          danger
          busy={delBusy}
          onConfirm={() => void handleDelete()}
          onClose={() => setDeleting(null)}
        />

        <AgentLaunchModal
          open={createVideoOpen}
          onClose={() => {
            if (!launchingAgent) setCreateVideoOpen(false);
          }}
          title="Create Video"
          busy={launchingAgent}
          accountId={account.id}
          defaultAgent={defaultLauncher}
          showAttachments
          includeInstructions={includeInstructions}
          onToggleIncludeInstructions={setIncludeInstructions}
          instructionsCount={enabledInstructionsCount}
          onJumpToInstructions={() => {
            setCreateVideoOpen(false);
            onNavigate('instructions');
          }}
          onSelect={(agent, options) => void handleCreateVideo(agent, options)}
        />
      </div>
    </DropZone>
  );
}
