import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Film,
  Loader2,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { AgentJob } from './types';
import './agent-job-overlay.css';

export interface AgentJobOverlayProps {
  jobs: AgentJob[];
  overlayJobId: string | null;
  cancellingJobId: string | null;
  onHideOverlay: () => void;
  onCloseOverlay: (jobId: string) => void;
  onOpenOverlay: (jobId: string) => void;
  onCancelJob: (jobId: string) => Promise<void>;
  onViewResult: (job: AgentJob) => void;
}

function isActiveStatus(status: AgentJob['status']): boolean {
  return status === 'queued' || status === 'running';
}

function formatElapsed(startedAt: string, finishedAt: string | null, now: number): string {
  const startMs = Date.parse(startedAt);
  if (Number.isNaN(startMs)) return '0:00';
  const endMs = finishedAt ? Date.parse(finishedAt) : now;
  const totalSec = Math.max(0, Math.floor(((Number.isNaN(endMs) ? now : endMs) - startMs) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function getJobTitle(job: AgentJob): string {
  if (job.status === 'cancelled') return 'Cancelled';
  if (job.status === 'completed') {
    return job.kind === 'analyze' ? 'Analysis Complete' : 'Video Ready';
  }
  if (job.status === 'failed') {
    return job.kind === 'analyze' ? 'Analysis Failed' : 'Video Failed';
  }
  return job.kind === 'analyze' ? 'Analyzing Reference' : 'Creating Video';
}

function getFallbackStage(status: AgentJob['status']): string {
  switch (status) {
    case 'queued':
      return 'Queued';
    case 'running':
      return 'Running';
    case 'completed':
      return 'Done';
    case 'failed':
      return 'Failed';
    case 'cancelled':
      return 'Cancelled';
  }
}

export function AgentJobOverlay({
  jobs,
  overlayJobId,
  cancellingJobId,
  onHideOverlay,
  onCloseOverlay,
  onOpenOverlay,
  onCancelJob,
  onViewResult,
}: AgentJobOverlayProps) {
  const titleId = useId();
  const logId = useId();
  const primaryActionRef = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const logEndRef = useRef<HTMLLIElement>(null);

  const [now, setNow] = useState(() => Date.now());
  const [activityOpen, setActivityOpen] = useState(false);

  const activeJobs = useMemo(
    () => jobs.filter((job) => isActiveStatus(job.status)),
    [jobs]
  );

  const openJob = useMemo(
    () => (overlayJobId ? (jobs.find((job) => job.id === overlayJobId) ?? null) : null),
    [jobs, overlayJobId]
  );

  useEffect(() => {
    if (activeJobs.length === 0) return;
    setNow(Date.now());
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeJobs.length]);

  useEffect(() => {
    setActivityOpen(false);
  }, [overlayJobId]);

  const active = openJob ? isActiveStatus(openJob.status) : false;
  const openId = openJob?.id ?? null;
  const openStatusRef = useRef(openJob?.status ?? null);
  openStatusRef.current = openJob?.status ?? null;

  useEffect(() => {
    if (!openId) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    primaryActionRef.current?.focus({ preventScroll: true });
    return () => {
      prevFocusRef.current?.focus?.({ preventScroll: true });
      prevFocusRef.current = null;
    };
  }, [openId]);

  useEffect(() => {
    if (!openId || active) return;
    primaryActionRef.current?.focus({ preventScroll: true });
  }, [openId, active]);

  useEffect(() => {
    if (!openId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      const status = openStatusRef.current;
      if (status && isActiveStatus(status)) {
        onHideOverlay();
      } else {
        onCloseOverlay(openId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openId, onHideOverlay, onCloseOverlay]);

  useEffect(() => {
    if (!activityOpen || !openJob) return;
    logEndRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activityOpen, openJob?.progressLog.length]);

  if (openJob) {
    const active = isActiveStatus(openJob.status);
    const cancelling = cancellingJobId === openJob.id;
    const stateClass = active ? 'is-active' : `is-${openJob.status}`;
    const stageText = openJob.stage || getFallbackStage(openJob.status);
    const elapsed = formatElapsed(openJob.startedAt, openJob.finishedAt, now);
    const recentLog = openJob.progressLog.slice(-40);
    const Icon =
      openJob.status === 'completed'
        ? Check
        : openJob.status === 'failed'
          ? AlertCircle
          : openJob.status === 'cancelled'
            ? XCircle
            : openJob.kind === 'analyze'
              ? Sparkles
              : Film;

    return (
      <div
        className="rd-job-overlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className={`rd-job-panel ${stateClass}`}>
          <div className="rd-job-orb" aria-hidden="true">
            <span className="rd-job-halo" />
            <span className="rd-job-ring" />
            {active && <span className="rd-job-ring-inner" />}
            <span className="rd-job-core">
              <Icon size={28} strokeWidth={1.85} className="rd-job-core-icon" />
            </span>
          </div>

          <h1 id={titleId} className="rd-job-title">
            {getJobTitle(openJob)}
          </h1>

          {openJob.title && (
            <p className="rd-job-target" title={openJob.title}>
              {openJob.title}
            </p>
          )}

          <div className="rd-job-status-row">
            <span className="rd-job-status-dot" aria-hidden="true" />
            <span className="rd-job-stage" aria-live="polite">
              {stageText}
            </span>
            <span className="rd-job-sep" aria-hidden="true">
              ·
            </span>
            <span className="rd-job-timer tabular">{elapsed}</span>
          </div>

          {openJob.status === 'completed' &&
            openJob.kind === 'create_video' &&
            openJob.resultCount > 0 && (
              <p className="rd-job-summary tabular">
                {openJob.resultCount}{' '}
                {openJob.resultCount === 1 ? 'video saved' : 'videos saved'}
              </p>
            )}

          {(openJob.status === 'failed' || openJob.status === 'cancelled') &&
            openJob.error && (
              <p className="rd-job-error" role="alert">
                {openJob.error}
              </p>
            )}

          {recentLog.length > 0 && (
            <div className="rd-job-activity">
              <button
                type="button"
                className="rd-job-activity-toggle"
                aria-expanded={activityOpen}
                aria-controls={logId}
                onClick={() => setActivityOpen((prev) => !prev)}
              >
                <span>Activity</span>
                {activityOpen ? (
                  <ChevronUp size={13} strokeWidth={2.2} />
                ) : (
                  <ChevronDown size={13} strokeWidth={2.2} />
                )}
              </button>

              {activityOpen && (
                <ul id={logId} className="rd-job-log">
                  {recentLog.map((line, index) => (
                    <li
                      key={`${index}-${line}`}
                      ref={index === recentLog.length - 1 ? logEndRef : undefined}
                      className="rd-job-log-line"
                    >
                      {line}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="rd-job-actions">
            {active ? (
              <>
                <button
                  ref={primaryActionRef}
                  type="button"
                  className="rd-btn"
                  onClick={onHideOverlay}
                >
                  Hide
                </button>
                <button
                  type="button"
                  className="rd-btn rd-btn-danger"
                  disabled={cancelling}
                  onClick={() => void onCancelJob(openJob.id)}
                >
                  {cancelling && <Loader2 size={14} className="spin" />}
                  <span>{cancelling ? 'Cancelling…' : 'Cancel'}</span>
                </button>
              </>
            ) : openJob.status === 'completed' ? (
              <>
                <button
                  ref={primaryActionRef}
                  type="button"
                  className="rd-btn rd-btn-primary"
                  onClick={() => onViewResult(openJob)}
                >
                  {openJob.kind === 'analyze' ? 'View Ref' : 'View Output'}
                </button>
                <button
                  type="button"
                  className="rd-btn"
                  onClick={() => onCloseOverlay(openJob.id)}
                >
                  Close
                </button>
              </>
            ) : (
              <button
                ref={primaryActionRef}
                type="button"
                className="rd-btn"
                onClick={() => onCloseOverlay(openJob.id)}
              >
                Close
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (activeJobs.length === 0) {
    return null;
  }

  const pillJob = activeJobs[0];
  const pillElapsed = formatElapsed(pillJob.startedAt, pillJob.finishedAt, now);

  return (
    <button
      type="button"
      className="rd-job-pill"
      onClick={() => onOpenOverlay(pillJob.id)}
    >
      <span className="rd-job-pill-icon" aria-hidden="true">
        <Loader2 size={15} className="spin" />
      </span>
      <span className="rd-job-pill-title">
        {pillJob.title || getJobTitle(pillJob)}
      </span>
      {activeJobs.length > 1 && (
        <span className="rd-job-pill-count tabular">+{activeJobs.length - 1}</span>
      )}
      <span className="rd-job-pill-timer tabular">{pillElapsed}</span>
    </button>
  );
}
