import { useId, useState, type FormEvent } from 'react';
import {
  ExternalLink,
  FileText,
  Film,
  FolderOpen,
  Link2,
  Play,
  Sparkles,
  Trash2,
  UploadCloud,
  Video,
} from 'lucide-react';
import {
  AgentLaunchModal,
  type AgentProvider,
} from '../Common/AgentLaunchModal';
import {
  formatBytes,
  getErrorMessage,
  getMediaUrl,
  radiumApi,
} from '../Common/api';
import { ConfirmDialog } from '../Common/ConfirmDialog';
import { Drawer } from '../Common/Drawer';
import { DropZone } from '../Common/DropZone';
import { EmptyState } from '../Common/EmptyState';
import { MarkdownRenderer } from '../Common/MarkdownRenderer';
import { Modal } from '../Common/Modal';
import { useToast } from '../Common/Toast';
import type { ReferenceItem, ReferenceProcessMode } from '../Common/types';
import type { AccountViewProps } from '../Common/viewProps';
import './views.css';
import './references.css';

const PROCESS_MODE_OPTIONS: ReadonlyArray<{
  value: ReferenceProcessMode;
  label: string;
}> = [
  { value: 'extract', label: 'Extract Elements' },
  { value: 'simple', label: 'Simple Reference' },
];

function getDomain(url?: string | null): string {
  if (!url) return 'Link';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function getBaseName(filePath?: string): string {
  if (!filePath) return '';
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] || filePath;
}

function getProcessMode(item?: ReferenceItem | null): ReferenceProcessMode {
  return item?.processMode === 'simple' ? 'simple' : 'extract';
}

function ReferenceModeToggle({
  value,
  onChange,
  disabled = false,
  fullWidth = false,
  labelledBy,
  ariaLabel,
}: {
  value: ReferenceProcessMode;
  onChange: (mode: ReferenceProcessMode) => void;
  disabled?: boolean;
  fullWidth?: boolean;
  labelledBy?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      className={`vw-segmented rf-mode-toggle ${fullWidth ? 'is-full' : ''}`.trim()}
      role="group"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : (ariaLabel ?? 'Processing mode')}
    >
      {PROCESS_MODE_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`vw-seg-btn ${value === option.value ? 'is-active' : ''}`}
          aria-pressed={value === option.value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function ReferencesView({
  account,
  references,
  onRefreshReferences,
  onRefreshAccount,
  onOpenAntigravity,
  onOpenCodex,
}: AccountViewProps) {
  const toast = useToast();
  const linkNameId = useId();
  const linkUrlId = useId();
  const linkModeLabelId = useId();

  const [linkOpen, setLinkOpen] = useState(false);
  const [linkName, setLinkName] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkMode, setLinkMode] = useState<ReferenceProcessMode>('extract');
  const [addingLink, setAddingLink] = useState(false);

  const [viewingRef, setViewingRef] = useState<{
    reference: ReferenceItem;
    content: string;
  } | null>(null);
  const [refMode, setRefMode] = useState<'preview' | 'edit'>('preview');
  const [refDraft, setRefDraft] = useState('');
  const [savingRef, setSavingRef] = useState(false);

  const [processingTarget, setProcessingTarget] = useState<ReferenceItem | null>(null);
  const [processMode, setProcessMode] = useState<ReferenceProcessMode>('extract');
  const [processing, setProcessing] = useState(false);

  const [preview, setPreview] = useState<ReferenceItem | null>(null);
  const [deleting, setDeleting] = useState<ReferenceItem | null>(null);
  const [delBusy, setDelBusy] = useState(false);

  const activeViewingRef = viewingRef
    ? (references.find((ref) => ref.id === viewingRef.reference.id) ?? viewingRef.reference)
    : null;

  const refresh = async () => {
    await Promise.all([onRefreshReferences(), onRefreshAccount()]);
  };

  const openAddLink = () => {
    setLinkName('');
    setLinkUrl('');
    setLinkMode('extract');
    setLinkOpen(true);
  };

  const openProcessModal = (item: ReferenceItem) => {
    setProcessingTarget(item);
    setProcessMode(getProcessMode(item));
  };

  const handleDropFiles = async (files: File[]) => {
    let added = 0;
    for (const file of files) {
      try {
        await radiumApi.uploadReference(account.id, file);
        added += 1;
      } catch (err) {
        toast.error(getErrorMessage(err));
      }
    }
    if (added > 0) {
      toast.success(`Added ${added} reference${added > 1 ? 's' : ''}`);
      await refresh();
    }
  };

  const handlePickVideos = async () => {
    try {
      const added = await radiumApi.pickAndAddReferenceVideos(account.id);
      if (added.length > 0) {
        toast.success(`Added ${added.length} video${added.length > 1 ? 's' : ''}`);
        await refresh();
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleAddLink = async (e: FormEvent) => {
    e.preventDefault();
    if (!linkName.trim() || !linkUrl.trim()) {
      toast.error('Enter name and URL');
      return;
    }
    setAddingLink(true);
    try {
      await radiumApi.addReferenceUrl(
        account.id,
        linkName.trim(),
        linkUrl.trim(),
        linkMode
      );
      toast.success(`Added ${linkName.trim()}`);
      setLinkOpen(false);
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setAddingLink(false);
    }
  };

  const handleViewRefMd = async (item: ReferenceItem) => {
    try {
      const res = await radiumApi.readReferenceMd(account.id, item.id);
      setViewingRef(res);
      setRefDraft(res.content);
      setRefMode('preview');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleSaveRefMd = async () => {
    if (!viewingRef) return;
    setSavingRef(true);
    try {
      const res = await radiumApi.saveReferenceMd(
        account.id,
        viewingRef.reference.id,
        refDraft
      );
      setViewingRef(res);
      setRefMode('preview');
      toast.success('Saved');
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingRef(false);
    }
  };

  const handlePreview = async (item: ReferenceItem) => {
    if (item.mediaPath && (item.kind === 'video' || item.kind === 'image')) {
      setPreview(item);
      return;
    }
    if (item.sourceUrl) {
      await radiumApi.openExternal(item.sourceUrl);
      return;
    }
    if (item.mediaPath) {
      await radiumApi.revealFile(item.mediaPath);
    }
  };

  const handleProcessReference = async (agent: AgentProvider) => {
    if (!processingTarget) return;
    const target = processingTarget;
    const selectedMode = processMode;
    const currentMode = getProcessMode(target);
    setProcessing(true);
    try {
      if (selectedMode !== currentMode) {
        const updated = await radiumApi.updateReferenceMode(
          account.id,
          target.id,
          selectedMode
        );
        setProcessingTarget(updated);
      }
      const { prompt } = await radiumApi.buildReferenceAnalysisPrompt(
        account.id,
        target.id,
        selectedMode
      );
      setProcessingTarget(null);
      if (agent === 'codex') {
        await onOpenCodex(prompt);
      } else {
        await onOpenAntigravity(prompt);
      }
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setProcessing(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDelBusy(true);
    try {
      await radiumApi.deleteReference(account.id, deleting.id);
      if (viewingRef?.reference.id === deleting.id) setViewingRef(null);
      if (preview?.id === deleting.id) setPreview(null);
      if (processingTarget?.id === deleting.id) setProcessingTarget(null);
      setDeleting(null);
      toast.success('Reference deleted');
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDelBusy(false);
    }
  };

  return (
    <DropZone
      onDropFiles={(files) => void handleDropFiles(files)}
      label="Drop reference videos or files"
    >
      <div className="vw-page view-enter">
        <div className="vw-toolbar">
          <div className="vw-pills">
            <span className="rd-chip tabular">
              {references.length} {references.length === 1 ? 'reference' : 'references'}
            </span>
          </div>
          <div className="vw-actions">
            <button
              type="button"
              className="rd-btn"
              onClick={openAddLink}
            >
              <Link2 size={14} aria-hidden="true" />
              Add Link
            </button>
            <button
              type="button"
              className="rd-btn rd-btn-primary"
              onClick={() => void handlePickVideos()}
            >
              <Video size={14} aria-hidden="true" />
              Pick Videos
            </button>
          </div>
        </div>

        <div className="vw-drop-bar">
          <div className="vw-drop-bar-left">
            <UploadCloud size={15} aria-hidden="true" style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span>Drop videos or add a link</span>
          </div>
        </div>

        {references.length === 0 ? (
          <EmptyState
            icon={<Film size={20} />}
            title="No references yet"
            description="Drop a video or add a YouTube / Instagram link."
            actions={
              <button
                type="button"
                className="rd-btn rd-btn-primary"
                onClick={openAddLink}
              >
                <Link2 size={14} aria-hidden="true" />
                Add Link
              </button>
            }
          />
        ) : (
          <div className="rf-grid stagger-grid">
            {references.map((item) => {
              const itemMode = getProcessMode(item);
              return (
                <article key={item.id} className="rf-card lift-card">
                  <button
                    type="button"
                    className="rf-media-btn"
                    aria-label={`Preview ${item.name}`}
                    onClick={() => void handlePreview(item)}
                  >
                    {item.kind === 'video' && item.mediaPath ? (
                      <>
                        <video
                          src={getMediaUrl(item.mediaPath)}
                          preload="metadata"
                          muted
                          playsInline
                        />
                        <span className="rf-play-orb" aria-hidden="true">
                          <Play size={16} style={{ marginLeft: 2 }} />
                        </span>
                      </>
                    ) : item.kind === 'image' && item.mediaPath ? (
                      <img src={getMediaUrl(item.mediaPath)} alt={item.name} loading="lazy" />
                    ) : item.kind === 'url' ? (
                      <div className="rf-link-tile">
                        <Link2 size={24} aria-hidden="true" />
                        <span className="rf-link-domain vw-truncate">
                          {getDomain(item.sourceUrl)}
                        </span>
                      </div>
                    ) : (
                      <div className="rf-file-tile">
                        <FileText size={24} aria-hidden="true" />
                        {item.sizeBytes ? (
                          <span className="rd-chip tabular">
                            {formatBytes(item.sizeBytes)}
                          </span>
                        ) : null}
                      </div>
                    )}

                    <span
                      className={`rf-status-badge ${item.analysisStatus === 'analyzed' ? 'is-analyzed' : ''}`}
                    >
                      {item.analysisStatus === 'analyzed' ? 'Analyzed' : 'Pending Analysis'}
                    </span>
                  </button>

                  <div className="rf-body">
                    <div className="rf-head">
                      <h3 className="rf-name vw-truncate">{item.name}</h3>
                      <span className="rf-active-dot">
                        <span className="rd-dot" style={{ backgroundColor: 'var(--accent)', width: 6, height: 6 }} />
                        Active
                      </span>
                    </div>

                    <div className="rf-meta-row">
                      <span className="rf-md-pill vw-truncate">
                        <FileText size={11} aria-hidden="true" />
                        {getBaseName(item.refMdPath)}
                      </span>
                      <span
                        className={`rf-mode-pill ${itemMode === 'simple' ? 'is-simple' : 'is-extract'}`}
                      >
                        {itemMode === 'simple' ? 'Simple' : 'Elements'}
                      </span>
                    </div>

                    <div className="rf-actions">
                      <div className="rf-actions-left">
                        <button
                          type="button"
                          className="rd-btn rd-btn-sm"
                          onClick={() => void handleViewRefMd(item)}
                        >
                          <FileText size={12} aria-hidden="true" />
                          View Ref
                        </button>
                        <button
                          type="button"
                          className="rd-btn rd-btn-sm rd-btn-primary"
                          onClick={() => openProcessModal(item)}
                        >
                          <Sparkles size={12} aria-hidden="true" />
                          Process
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: 2 }}>
                        <button
                          type="button"
                          className="rd-icon-btn rd-icon-btn-sm"
                          title={item.sourceUrl ? 'Open link' : 'Preview'}
                          aria-label={item.sourceUrl ? 'Open link' : 'Preview'}
                          onClick={() => void handlePreview(item)}
                        >
                          {item.sourceUrl ? (
                            <ExternalLink size={13} aria-hidden="true" />
                          ) : (
                            <Play size={13} aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          className="rd-icon-btn rd-icon-btn-sm"
                          title="Delete reference"
                          aria-label="Delete reference"
                          onClick={() => setDeleting(item)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <Modal
          open={linkOpen}
          onClose={() => setLinkOpen(false)}
          title="Add Reference Link"
          size="md"
          footer={
            <>
              <button
                type="button"
                className="rd-btn rd-btn-ghost"
                onClick={() => setLinkOpen(false)}
                disabled={addingLink}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="add-ref-link-form"
                className="rd-btn rd-btn-primary"
                disabled={addingLink || !linkName.trim() || !linkUrl.trim()}
              >
                {addingLink ? 'Adding...' : 'Add Link'}
              </button>
            </>
          }
        >
          <form id="add-ref-link-form" className="vw-form-stack" onSubmit={handleAddLink}>
            <div className="rd-field">
              <label htmlFor={linkNameId} className="rd-label">Name</label>
              <input
                id={linkNameId}
                name="name"
                className="rd-input"
                placeholder="Vid_1"
                value={linkName}
                onChange={(e) => setLinkName(e.target.value)}
                autoFocus
              />
            </div>
            <div className="rd-field">
              <label htmlFor={linkUrlId} className="rd-label">URL</label>
              <input
                id={linkUrlId}
                name="url"
                type="url"
                className="rd-input"
                placeholder="https://youtube.com/shorts/..."
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
              />
            </div>
            <div className="rd-field">
              <span id={linkModeLabelId} className="rd-label">Mode</span>
              <ReferenceModeToggle
                value={linkMode}
                onChange={setLinkMode}
                disabled={addingLink}
                fullWidth
                labelledBy={linkModeLabelId}
              />
            </div>
          </form>
        </Modal>

        <Drawer
          open={Boolean(viewingRef)}
          onClose={() => setViewingRef(null)}
          title={activeViewingRef ? getBaseName(activeViewingRef.refMdPath) : ''}
          footer={
            activeViewingRef && (
              <>
                <button
                  type="button"
                  className="rd-btn"
                  onClick={() =>
                    void radiumApi.revealFile(activeViewingRef.refMdPath)
                  }
                >
                  <FolderOpen size={13} aria-hidden="true" />
                  Reveal
                </button>
                {refMode === 'edit' ? (
                  <button
                    type="button"
                    className="rd-btn rd-btn-primary"
                    disabled={savingRef}
                    onClick={() => void handleSaveRefMd()}
                  >
                    {savingRef ? 'Saving...' : 'Save'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="rd-btn rd-btn-primary"
                    onClick={() => openProcessModal(activeViewingRef)}
                  >
                    <Sparkles size={13} aria-hidden="true" />
                    Process
                  </button>
                )}
              </>
            )
          }
        >
          {viewingRef && (
            <div className="vw-form-stack">
              <div
                className="vw-segmented"
                role="group"
                aria-label="Reference view mode"
                style={{ width: 'fit-content' }}
              >
                <button
                  type="button"
                  className={`vw-seg-btn ${refMode === 'preview' ? 'is-active' : ''}`}
                  aria-pressed={refMode === 'preview'}
                  onClick={() => setRefMode('preview')}
                >
                  Preview
                </button>
                <button
                  type="button"
                  className={`vw-seg-btn ${refMode === 'edit' ? 'is-active' : ''}`}
                  aria-pressed={refMode === 'edit'}
                  onClick={() => setRefMode('edit')}
                >
                  Edit
                </button>
              </div>
              {refMode === 'edit' ? (
                <textarea
                  className="rd-textarea mono rf-ref-editor"
                  aria-label="Reference markdown content"
                  value={refDraft}
                  onChange={(e) => setRefDraft(e.target.value)}
                />
              ) : (
                <MarkdownRenderer content={refDraft} />
              )}
            </div>
          )}
        </Drawer>

        <Modal
          open={Boolean(preview)}
          onClose={() => setPreview(null)}
          title={preview?.name ?? ''}
          size="xl"
          footer={
            preview && (
              <>
                {preview.mediaPath && (
                  <button
                    type="button"
                    className="rd-btn"
                    onClick={() => void radiumApi.revealFile(preview.mediaPath!)}
                  >
                    <FolderOpen size={14} aria-hidden="true" />
                    Reveal
                  </button>
                )}
                <button
                  type="button"
                  className="rd-btn rd-btn-primary"
                  onClick={() => {
                    const target = preview;
                    setPreview(null);
                    openProcessModal(target);
                  }}
                >
                  <Sparkles size={14} aria-hidden="true" />
                  Process
                </button>
              </>
            )
          }
        >
          {preview && (
            <div className="rf-lightbox-stage">
              {preview.kind === 'video' && preview.mediaPath ? (
                <video
                  src={getMediaUrl(preview.mediaPath)}
                  controls
                  autoPlay
                  playsInline
                />
              ) : preview.kind === 'image' && preview.mediaPath ? (
                <img src={getMediaUrl(preview.mediaPath)} alt={preview.name} />
              ) : null}
            </div>
          )}
        </Modal>

        <AgentLaunchModal
          open={Boolean(processingTarget)}
          onClose={() => {
            if (!processing) setProcessingTarget(null);
          }}
          title="Process Reference"
          busy={processing}
          topSlot={
            <ReferenceModeToggle
              value={processMode}
              onChange={setProcessMode}
              disabled={processing}
              fullWidth
              ariaLabel="Reference processing mode"
            />
          }
          onSelect={(agent) => void handleProcessReference(agent)}
        />

        <ConfirmDialog
          open={Boolean(deleting)}
          title={deleting ? `Delete "${deleting.name}"?` : 'Delete reference?'}
          description="Removes this reference, its _Ref.md file, and any copied media."
          confirmLabel="Delete"
          danger
          busy={delBusy}
          onConfirm={() => void handleDelete()}
          onClose={() => setDeleting(null)}
        />
      </div>
    </DropZone>
  );
}
