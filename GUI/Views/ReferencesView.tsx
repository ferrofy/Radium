import { useId, useState, type FormEvent } from 'react';
import {
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  Loader2,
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
import type { ReferenceItem } from '../Common/types';
import type { AccountViewProps } from '../Common/viewProps';
import './views.css';
import './references.css';

function getDomain(url?: string | null): string {
  if (!url) return 'Link';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function getLinkVisual(url?: string | null): { emoji: string; label: string; tone: string } {
  const lower = (url || '').toLowerCase();
  if (lower.includes('youtube.com/shorts')) return { emoji: '⚡', label: 'Shorts', tone: 'yt' };
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return { emoji: '▶️', label: 'YouTube', tone: 'yt' };
  if (lower.includes('instagram.com')) return { emoji: '📸', label: 'Instagram', tone: 'ig' };
  if (lower.includes('tiktok.com')) return { emoji: '🎵', label: 'TikTok', tone: 'tt' };
  if (lower.includes('vimeo.com')) return { emoji: '🎞️', label: 'Vimeo', tone: 'vm' };
  if (lower.includes('x.com') || lower.includes('twitter.com')) return { emoji: '𝕏', label: 'X', tone: 'x' };
  return { emoji: '🔗', label: 'Link', tone: 'web' };
}

function getBaseName(filePath?: string): string {
  if (!filePath) return '';
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] || filePath;
}

function getKindBadge(item: ReferenceItem): string {
  if (item.kind === 'video') return '🎬 Video';
  if (item.kind === 'image') return '🖼️ Image';
  if (item.kind === 'url') return `${getLinkVisual(item.sourceUrl).emoji} ${getLinkVisual(item.sourceUrl).label}`;
  return '📄 File';
}

export function ReferencesView({
  account,
  defaultLauncher,
  references,
  activeJobs,
  onRefreshReferences,
  onRefreshAccount,
  onStartAnalyzeJob,
  onOpenJobOverlay,
  onOpenChatGPT,
}: AccountViewProps) {
  const toast = useToast();
  const linkNameId = useId();
  const linkUrlId = useId();

  const [linkOpen, setLinkOpen] = useState(false);
  const [linkName, setLinkName] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [addingLink, setAddingLink] = useState(false);

  const [viewingRef, setViewingRef] = useState<{
    reference: ReferenceItem;
    content: string;
  } | null>(null);
  const [refMode, setRefMode] = useState<'preview' | 'edit'>('preview');
  const [refDraft, setRefDraft] = useState('');
  const [savingRef, setSavingRef] = useState(false);

  const [analyzingTarget, setAnalyzingTarget] = useState<ReferenceItem | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const [preview, setPreview] = useState<ReferenceItem | null>(null);
  const [deleting, setDeleting] = useState<ReferenceItem | null>(null);
  const [delBusy, setDelBusy] = useState(false);

  const getActiveAnalyzeJob = (refId: string) =>
    activeJobs.find(
      (j) =>
        j.kind === 'analyze' &&
        j.targetId === refId &&
        (j.status === 'queued' || j.status === 'running')
    );

  const activeViewingRef = viewingRef
    ? (references.find((ref) => ref.id === viewingRef.reference.id) ?? viewingRef.reference)
    : null;
  const activeViewingJob = activeViewingRef
    ? getActiveAnalyzeJob(activeViewingRef.id)
    : undefined;
  const activePreviewJob = preview ? getActiveAnalyzeJob(preview.id) : undefined;

  const refresh = async () => {
    await Promise.all([onRefreshReferences(), onRefreshAccount()]);
  };

  const openAddLink = () => {
    setLinkName('');
    setLinkUrl('');
    setLinkOpen(true);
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
    const url = linkUrl.trim();
    if (!url) {
      toast.error('Enter a URL');
      return;
    }
    const finalName = linkName.trim() || getDomain(url);
    setAddingLink(true);
    try {
      await radiumApi.addReferenceUrl(account.id, finalName, url);
      toast.success(`Added ${finalName}`);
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

  const startAnalyzeJob = async (refId: string) => {
    try {
      await onStartAnalyzeJob(refId);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleAnalyzeClick = (item: ReferenceItem) => {
    const existingJob = getActiveAnalyzeJob(item.id);
    if (existingJob) {
      onOpenJobOverlay(existingJob.id);
      return;
    }
    if (defaultLauncher === 'antigravity') {
      void startAnalyzeJob(item.id);
      return;
    }
    setAnalyzingTarget(item);
  };

  const handleAnalyzeReference = async (agent: AgentProvider) => {
    if (!analyzingTarget) return;
    const target = analyzingTarget;
    setAnalyzing(true);
    try {
      if (agent === 'chatgpt') {
        const { prompt } = await radiumApi.buildReferenceAnalysisPrompt(
          account.id,
          target.id
        );
        setAnalyzingTarget(null);
        await onOpenChatGPT(prompt);
        await refresh();
      } else {
        setAnalyzingTarget(null);
        await onStartAnalyzeJob(target.id);
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDelBusy(true);
    try {
      await radiumApi.deleteReference(account.id, deleting.id);
      if (viewingRef?.reference.id === deleting.id) setViewingRef(null);
      if (preview?.id === deleting.id) setPreview(null);
      if (analyzingTarget?.id === deleting.id) setAnalyzingTarget(null);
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
              🎬 {references.length} {references.length === 1 ? 'reference' : 'references'}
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
            <span>Drop a video or add a link to create its *_Ref.md breakdown.</span>
          </div>
        </div>

        {references.length === 0 ? (
          <EmptyState
            icon={<span className="rf-empty-emoji" aria-hidden="true">🎞️</span>}
            title="No references yet"
            description="Add a video or link for full editing, pacing, audio, and style notes."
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
              const linkVisual = item.kind === 'url' ? getLinkVisual(item.sourceUrl) : null;
              const activeJob = getActiveAnalyzeJob(item.id);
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
                    ) : item.kind === 'url' && linkVisual ? (
                      <div className={`rf-link-tile tone-${linkVisual.tone}`}>
                        <span className="rf-link-emoji" aria-hidden="true">
                          {linkVisual.emoji}
                        </span>
                        <span className="rf-link-domain vw-truncate">
                          {getDomain(item.sourceUrl)}
                        </span>
                      </div>
                    ) : (
                      <div className="rf-file-tile">
                        <span className="rf-file-emoji" aria-hidden="true">📄</span>
                        {item.sizeBytes ? (
                          <span className="rd-chip tabular">
                            {formatBytes(item.sizeBytes)}
                          </span>
                        ) : null}
                      </div>
                    )}

                    <span
                      className={`rf-status-badge ${activeJob ? 'is-analyzing' : item.analysisStatus === 'analyzed' ? 'is-analyzed' : ''}`}
                      style={
                        activeJob
                          ? { color: 'var(--info)', borderColor: 'rgba(34, 211, 238, 0.4)' }
                          : undefined
                      }
                    >
                      {activeJob ? (
                        <>
                          <Loader2 size={11} className="spin" aria-hidden="true" />
                          Analyzing…
                        </>
                      ) : item.analysisStatus === 'analyzed' ? (
                        '✅ Analyzed'
                      ) : (
                        '⏳ Pending'
                      )}
                    </span>

                    <span className="rf-kind-badge">
                      {getKindBadge(item)}
                    </span>
                  </button>

                  <div className="rf-body">
                    <div className="rf-head">
                      <h3 className="rf-name vw-truncate">{item.name}</h3>
                    </div>

                    <button
                      type="button"
                      className="rf-md-pill vw-truncate"
                      onClick={() => void handleViewRefMd(item)}
                    >
                      <FileText size={11} aria-hidden="true" />
                      <span className="vw-truncate">{getBaseName(item.refMdPath)}</span>
                    </button>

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
                          onClick={() => handleAnalyzeClick(item)}
                        >
                          {activeJob ? (
                            <>
                              <Loader2 size={12} className="spin" aria-hidden="true" />
                              Analyzing…
                            </>
                          ) : (
                            <>
                              <Sparkles size={12} aria-hidden="true" />
                              Analyze
                            </>
                          )}
                        </button>
                      </div>
                      <div className="rf-actions-right">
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
                disabled={addingLink || !linkUrl.trim()}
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
                placeholder="Optional label"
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
                    onClick={() => handleAnalyzeClick(activeViewingRef)}
                  >
                    {activeViewingJob ? (
                      <>
                        <Loader2 size={13} className="spin" aria-hidden="true" />
                        Analyzing…
                      </>
                    ) : (
                      <>
                        <Sparkles size={13} aria-hidden="true" />
                        Analyze
                      </>
                    )}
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
                    handleAnalyzeClick(target);
                  }}
                >
                  {activePreviewJob ? (
                    <>
                      <Loader2 size={14} className="spin" aria-hidden="true" />
                      Analyzing…
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} aria-hidden="true" />
                      Analyze
                    </>
                  )}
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
          open={Boolean(analyzingTarget)}
          onClose={() => {
            if (!analyzing) setAnalyzingTarget(null);
          }}
          title="Analyze Reference"
          busy={analyzing}
          accountId={account.id}
          defaultAgent={defaultLauncher}
          showAttachments={false}
          onSelect={(agent) => void handleAnalyzeReference(agent)}
        />

        <ConfirmDialog
          open={Boolean(deleting)}
          title={deleting ? `Delete "${deleting.name}"?` : 'Delete reference?'}
          description="Removes this reference, its _Ref.md breakdown, and copied media."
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
