import { useState } from 'react';
import {
  ExternalLink,
  FolderOpen,
  Play,
  RefreshCw,
} from 'lucide-react';
import {
  formatBytes,
  formatRelativeDate,
  getErrorMessage,
  getMediaUrl,
  radiumApi,
} from '../Common/api';
import { EmptyState } from '../Common/EmptyState';
import { Modal } from '../Common/Modal';
import { useToast } from '../Common/Toast';
import type { OutputVideo } from '../Common/types';
import type { AccountViewProps } from '../Common/viewProps';
import './views.css';
import './output.css';

export function OutputView({
  account,
  outputs,
  onRefreshOutputs,
}: AccountViewProps) {
  const toast = useToast();
  const [refreshing, setRefreshing] = useState(false);
  const [playing, setPlaying] = useState<OutputVideo | null>(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshOutputs();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setRefreshing(false);
    }
  };

  const openOutputFolder = async () => {
    try {
      await radiumApi.openFolder(account.outputPath);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <div className="vw-page view-enter">
      <div className="vw-toolbar">
        <div className="vw-pills">
          <span className="rd-chip tabular">
            🎥 {outputs.length} {outputs.length === 1 ? 'video' : 'videos'}
          </span>
        </div>
        <div className="vw-actions">
          <button
            type="button"
            className="rd-btn"
            onClick={() => void handleRefresh()}
          >
            <RefreshCw size={14} aria-hidden="true" className={refreshing ? 'spin' : undefined} />
            Refresh
          </button>
          <button
            type="button"
            className="rd-btn rd-btn-primary"
            onClick={() => void openOutputFolder()}
          >
            <FolderOpen size={14} aria-hidden="true" />
            Open Folder
          </button>
        </div>
      </div>

      {outputs.length === 0 ? (
        <EmptyState
          icon={<span className="out-empty-emoji" aria-hidden="true">🎥</span>}
          title="No videos yet"
          description={`Accounts/${account.folderName}/Output`}
          actions={
            <button
              type="button"
              className="rd-btn rd-btn-primary"
              onClick={() => void openOutputFolder()}
            >
              <FolderOpen size={14} aria-hidden="true" />
              Open Folder
            </button>
          }
        />
      ) : (
        <div className="out-grid stagger-grid">
          {outputs.map((video) => (
            <article
              key={video.filePath}
              className="out-card lift-card vw-card-interactive"
            >
              <button
                type="button"
                className="out-thumb"
                aria-label={`Play ${video.name}`}
                onClick={() => setPlaying(video)}
              >
                <video
                  src={getMediaUrl(video.filePath)}
                  preload="metadata"
                  muted
                  playsInline
                />
                <span className="out-ext-badge">
                  {video.ext.replace('.', '')}
                </span>
                <span className="out-play-pill">
                  <Play size={18} aria-hidden="true" style={{ marginLeft: 2 }} />
                </span>
              </button>

              <div className="out-body">
                <h3 className="out-name vw-truncate">{video.name}</h3>
                <div className="out-meta tabular">
                  {formatBytes(video.sizeBytes)} · {formatRelativeDate(video.modifiedAt)}
                </div>
                <div className="out-footer">
                  <button
                    type="button"
                    className="rd-btn rd-btn-sm"
                    onClick={() => setPlaying(video)}
                  >
                    <Play size={12} aria-hidden="true" />
                    Play
                  </button>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="rd-icon-btn rd-icon-btn-sm"
                      title="Open externally"
                      aria-label="Open externally"
                      onClick={() => void radiumApi.openExternal(video.filePath)}
                    >
                      <ExternalLink size={13} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="rd-icon-btn rd-icon-btn-sm"
                      title="Reveal in Explorer"
                      aria-label="Reveal in Explorer"
                      onClick={() => void radiumApi.revealFile(video.filePath)}
                    >
                      <FolderOpen size={13} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(playing)}
        onClose={() => setPlaying(null)}
        title={playing?.name ?? ''}
        size="xl"
        footer={
          playing && (
            <>
              <button
                type="button"
                className="rd-btn"
                onClick={() => void radiumApi.revealFile(playing.filePath)}
              >
                <FolderOpen size={14} aria-hidden="true" />
                Reveal
              </button>
              <button
                type="button"
                className="rd-btn rd-btn-primary"
                onClick={() => void radiumApi.openExternal(playing.filePath)}
              >
                <ExternalLink size={14} aria-hidden="true" />
                Open External
              </button>
            </>
          )
        }
      >
        {playing && (
          <div className="out-player-wrap">
            <video
              key={playing.filePath}
              className="out-player-video"
              src={getMediaUrl(playing.filePath)}
              controls
              autoPlay
              playsInline
            />
            <div className="out-player-meta">
              <span className="rd-chip tabular">
                {formatBytes(playing.sizeBytes)}
              </span>
              <span className="rd-chip">
                {formatRelativeDate(playing.modifiedAt)}
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
