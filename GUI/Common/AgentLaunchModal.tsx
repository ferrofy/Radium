import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from 'react';
import {
  ArrowUpRight,
  Bot,
  Check,
  ImagePlus,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { formatBytes, getErrorMessage, getMediaUrl, radiumApi } from './api';
import { Modal } from './Modal';
import type { AgentProvider, LaunchAttachment, LaunchOptions } from './types';
import './agent-launch-modal.css';

export type { AgentProvider };

const ALLOWED_IMAGE_EXT = /\.(png|jpe?g|webp|gif)$/i;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

export interface AgentLaunchModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  busy?: boolean;
  topSlot?: ReactNode;
  accountId?: string;
  showAttachments?: boolean;
  includeInstructions?: boolean;
  onToggleIncludeInstructions?: (next: boolean) => void;
  instructionsCount?: number;
  onJumpToInstructions?: () => void;
  defaultAgent?: AgentProvider;
  onSelect: (agent: AgentProvider, options?: LaunchOptions) => void | Promise<void>;
}

const PROVIDERS: {
  id: AgentProvider;
  label: string;
  emoji: string;
  hint: string;
}[] = [
  {
    id: 'antigravity',
    label: 'Antigravity',
    emoji: '✨',
    hint: 'Background',
  },
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    emoji: '🤖',
    hint: 'App or web',
  },
];

export function AgentLaunchModal({
  open,
  onClose,
  title,
  busy = false,
  topSlot,
  accountId,
  showAttachments = false,
  includeInstructions,
  onToggleIncludeInstructions,
  instructionsCount,
  onJumpToInstructions,
  defaultAgent = 'antigravity',
  onSelect,
}: AgentLaunchModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const toggleId = useId();

  const [selectedAgent, setSelectedAgent] = useState<AgentProvider>(defaultAgent);
  const [localIncludeInstructions, setLocalIncludeInstructions] = useState(true);
  const [attachments, setAttachments] = useState<LaunchAttachment[]>([]);
  const [loadingAttachments, setLoadingAttachments] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);

  const effectiveInclude =
    includeInstructions !== undefined ? includeInstructions : localIncludeInstructions;

  const canAttach = Boolean(showAttachments && accountId);
  const showInstructionsRow =
    includeInstructions !== undefined ||
    instructionsCount !== undefined ||
    Boolean(onJumpToInstructions);
  const isPickerMode = canAttach || showInstructionsRow;
  const working = busy || uploading;

  useEffect(() => {
    if (!open) return;
    setSelectedAgent(defaultAgent);
    setAttachError(null);
    setDragActive(false);
    dragDepthRef.current = 0;
  }, [open, defaultAgent]);

  useEffect(() => {
    if (!open || !canAttach || !accountId) return;
    let active = true;
    setLoadingAttachments(true);
    radiumApi
      .listLaunchAttachments(accountId)
      .then((list) => {
        if (active) setAttachments(list);
      })
      .catch((err) => {
        if (active) setAttachError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoadingAttachments(false);
      });
    return () => {
      active = false;
    };
  }, [open, canAttach, accountId]);

  const handleUploadFiles = useCallback(
    async (files: File[]) => {
      if (!accountId || files.length === 0) return;
      const valid: File[] = [];
      let rejected = '';
      for (const file of files) {
        const isImage =
          ALLOWED_IMAGE_TYPES.has(file.type) || ALLOWED_IMAGE_EXT.test(file.name);
        if (!isImage) {
          rejected = 'Only PNG, JPG, WebP, or GIF images are supported';
          continue;
        }
        if (file.size > MAX_IMAGE_BYTES) {
          rejected = `${file.name} exceeds 20 MB`;
          continue;
        }
        valid.push(file);
      }
      if (rejected) setAttachError(rejected);
      else setAttachError(null);
      if (valid.length === 0) return;

      setUploading(true);
      try {
        const added: LaunchAttachment[] = [];
        for (const file of valid) {
          const item = await radiumApi.uploadLaunchAttachment(accountId, file);
          added.push(item);
        }
        setAttachments((prev) => {
          const seen = new Set(prev.map((a) => a.id));
          return [...prev, ...added.filter((a) => !seen.has(a.id))];
        });
      } catch (err) {
        setAttachError(getErrorMessage(err));
      } finally {
        setUploading(false);
      }
    },
    [accountId]
  );

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    void handleUploadFiles(files);
  };

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setDragActive(true);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragActive(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files);
    void handleUploadFiles(files);
  };

  const handleRemoveAttachment = async (attachmentId: string) => {
    if (!accountId) return;
    setRemovingId(attachmentId);
    setAttachError(null);
    try {
      await radiumApi.deleteLaunchAttachment(accountId, attachmentId);
      setAttachments((prev) => prev.filter((item) => item.id !== attachmentId));
    } catch (err) {
      setAttachError(getErrorMessage(err));
    } finally {
      setRemovingId(null);
    }
  };

  const buildOptions = (): LaunchOptions => ({
    includeInstructions: effectiveInclude,
    attachmentIds: canAttach ? attachments.map((item) => item.id) : undefined,
  });

  const handleCardClick = (provider: AgentProvider) => {
    if (isPickerMode) {
      setSelectedAgent(provider);
      return;
    }
    void onSelect(provider);
  };

  const handleToggleInstructions = (next: boolean) => {
    if (onToggleIncludeInstructions) {
      onToggleIncludeInstructions(next);
    } else {
      setLocalIncludeInstructions(next);
    }
  };

  const activeProviderLabel =
    PROVIDERS.find((p) => p.id === selectedAgent)?.label ?? 'Antigravity';

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!working) onClose();
      }}
      title={title}
      size={canAttach ? 'md' : 'sm'}
      className="rd-agent-modal"
      footer={
        isPickerMode ? (
          <>
            <button
              type="button"
              className="rd-btn rd-btn-ghost"
              disabled={working}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="button"
              className="rd-btn rd-btn-primary"
              disabled={working}
              onClick={() => void onSelect(selectedAgent, buildOptions())}
            >
              {busy ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <ArrowUpRight size={14} strokeWidth={2.2} />
              )}
              <span>
                {busy
                  ? selectedAgent === 'antigravity'
                    ? 'Starting...'
                    : 'Opening...'
                  : selectedAgent === 'antigravity'
                    ? 'Run in Background'
                    : `Send to ${activeProviderLabel}`}
              </span>
            </button>
          </>
        ) : undefined
      }
    >
      <div className="rd-agent-modal-content">
        {topSlot}

        <div className="rd-agent-grid">
          {PROVIDERS.map((provider) => {
            const selected = isPickerMode && selectedAgent === provider.id;
            const Icon = provider.id === 'antigravity' ? Sparkles : Bot;
            return (
              <button
                key={provider.id}
                type="button"
                className={`rd-agent-btn ${selected ? 'is-selected' : ''}`}
                aria-pressed={isPickerMode ? selected : undefined}
                disabled={working}
                onClick={() => handleCardClick(provider.id)}
              >
                {selected && (
                  <span className="rd-agent-check" aria-hidden="true">
                    <Check size={12} strokeWidth={2.6} />
                  </span>
                )}
                <span className="rd-agent-btn-icon" aria-hidden="true">
                  <Icon size={20} strokeWidth={1.9} />
                </span>
                <span className="rd-agent-btn-title-row">
                  <span className="rd-agent-emoji" aria-hidden="true">
                    {provider.emoji}
                  </span>
                  <span className="rd-agent-btn-label">{provider.label}</span>
                </span>
                <span className="rd-agent-btn-hint">{provider.hint}</span>
              </button>
            );
          })}
        </div>

        {showInstructionsRow && (
          <div className="rd-launch-meta-row">
            <label htmlFor={toggleId} className="rd-launch-meta-label">
              <span className="rd-launch-meta-emoji" aria-hidden="true">
                📌
              </span>
              <span>Instructions</span>
              {typeof instructionsCount === 'number' && (
                <span className="rd-launch-count-chip">
                  {instructionsCount} active
                </span>
              )}
            </label>
            <div className="rd-launch-meta-actions">
              {onJumpToInstructions && (
                <button
                  type="button"
                  className="rd-btn rd-btn-ghost rd-btn-sm"
                  disabled={working}
                  onClick={() => {
                    onClose();
                    onJumpToInstructions();
                  }}
                >
                  Edit
                </button>
              )}
              <input
                id={toggleId}
                type="checkbox"
                className="rd-launch-switch"
                checked={effectiveInclude}
                disabled={working}
                onChange={(e) => handleToggleInstructions(e.target.checked)}
              />
            </div>
          </div>
        )}

        {canAttach && (
          <section className="rd-attach-section" aria-label="Image attachments">
            <div className="rd-attach-head">
              <div className="rd-attach-title">
                <span aria-hidden="true">🖼️</span>
                <span>Images</span>
                <span className="rd-launch-count-chip">
                  {attachments.length}
                </span>
              </div>
              <button
                type="button"
                className="rd-btn rd-btn-sm"
                disabled={working}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? (
                  <Loader2 size={13} className="spin" />
                ) : (
                  <ImagePlus size={13} strokeWidth={2} />
                )}
                <span>{uploading ? 'Uploading...' : 'Add'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                hidden
                onChange={handleInputChange}
              />
            </div>

            <div
              className={`rd-attach-drop ${dragActive ? 'is-dragover' : ''}`}
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              {loadingAttachments ? (
                <div className="rd-attach-placeholder">
                  <Loader2 size={16} className="spin" />
                  <span>Loading images...</span>
                </div>
              ) : attachments.length === 0 ? (
                <button
                  type="button"
                  className="rd-attach-empty-btn"
                  disabled={working}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus size={18} strokeWidth={1.7} />
                  <span>Drop images or click to attach</span>
                </button>
              ) : (
                <div className="rd-attach-grid">
                  {attachments.map((item) => (
                    <figure key={item.id} className="rd-attach-card">
                      <img
                        src={getMediaUrl(item.filePath)}
                        alt={item.originalName}
                        className="rd-attach-thumb"
                      />
                      <button
                        type="button"
                        className="rd-attach-remove"
                        aria-label={`Remove ${item.originalName}`}
                        disabled={removingId === item.id || working}
                        onClick={() => void handleRemoveAttachment(item.id)}
                      >
                        {removingId === item.id ? (
                          <Loader2 size={11} className="spin" />
                        ) : (
                          <X size={11} strokeWidth={2.6} />
                        )}
                      </button>
                      <figcaption
                        className="rd-attach-cap"
                        title={`${item.originalName} · ${formatBytes(item.sizeBytes)}`}
                      >
                        {item.originalName}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </div>

            {attachError && (
              <p className="rd-attach-error" role="alert">
                {attachError}
              </p>
            )}
          </section>
        )}

        {canAttach && (
          <p className="rd-launch-flow-hint">
            Runs in background → saves to Output/
          </p>
        )}
      </div>
    </Modal>
  );
}
