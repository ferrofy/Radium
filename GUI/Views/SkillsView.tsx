import { useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Eye,
  FileUp,
  FolderOpen,
  FolderPlus,
  Info,
  Plus,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { getErrorMessage, radiumApi } from '../Common/api';
import { ConfirmDialog } from '../Common/ConfirmDialog';
import { Drawer } from '../Common/Drawer';
import { DropZone } from '../Common/DropZone';
import { EmptyState } from '../Common/EmptyState';
import { MarkdownRenderer } from '../Common/MarkdownRenderer';
import { Modal } from '../Common/Modal';
import { useToast } from '../Common/Toast';
import type { Skill } from '../Common/types';
import type { AccountViewProps } from '../Common/viewProps';
import './views.css';
import './skills.css';

export function SkillsView({
  account,
  skills,
  onRefreshSkills,
  onRefreshAccount,
}: AccountViewProps) {
  const toast = useToast();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [content, setContent] = useState('# Skill Name\n\n## Rules\n- Crisp pacing\n');
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<{ skill: Skill; content: string } | null>(null);
  const [infoSkill, setInfoSkill] = useState<Skill | null>(null);
  const [deleting, setDeleting] = useState<Skill | null>(null);
  const [delBusy, setDelBusy] = useState(false);

  const refresh = async () => {
    await Promise.all([onRefreshSkills(), onRefreshAccount()]);
  };

  const handleDropFiles = async (files: File[]) => {
    let added = 0;
    for (const file of files) {
      try {
        await radiumApi.uploadSkill(account.id, file);
        added += 1;
      } catch (err) {
        toast.error(getErrorMessage(err));
      }
    }
    if (added > 0) {
      toast.success(`Imported ${added} skill${added > 1 ? 's' : ''}`);
      await refresh();
    }
  };

  const handlePick = async (mode: 'files' | 'folder') => {
    try {
      const added = await radiumApi.pickAndImportSkills(account.id, mode);
      if (added.length > 0) {
        toast.success(`Imported ${added.length} skill${added.length > 1 ? 's' : ''}`);
        await refresh();
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleToggleAssign = async (skill: Skill) => {
    try {
      await radiumApi.assignSkill(account.id, skill.id, !skill.assigned);
      await refresh();
      toast.success(!skill.assigned ? `Assigned ${skill.name}` : `Removed ${skill.name}`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Enter a skill name');
      return;
    }
    setCreating(true);
    try {
      await radiumApi.createSkill(account.id, {
        name: name.trim(),
        description: description.trim(),
        content,
      });
      toast.success(`Created ${name.trim()}`);
      setCreateOpen(false);
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleView = async (skill: Skill) => {
    try {
      const res = await radiumApi.readSkill(account.id, skill.id);
      setViewing(res);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDelBusy(true);
    try {
      await radiumApi.deleteSkill(account.id, deleting.id);
      toast.success(`Deleted ${deleting.name}`);
      setDeleting(null);
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDelBusy(false);
    }
  };

  const assignedCount = skills.filter((s) => s.assigned).length;

  return (
    <DropZone
      onDropFiles={(files) => void handleDropFiles(files)}
      label="Drop skill .md file"
    >
      <div className="vw-page view-enter">
        <div className="vw-toolbar">
          <div className="vw-pills">
            <span className="rd-chip rd-chip-accent tabular">
              ⚡ {assignedCount} / {skills.length} assigned
            </span>
          </div>
          <div className="vw-actions">
            <button
              type="button"
              className="rd-btn"
              onClick={() => void handlePick('files')}
            >
              <FileUp size={14} aria-hidden="true" />
              Pick File
            </button>
            <button
              type="button"
              className="rd-btn"
              onClick={() => void handlePick('folder')}
            >
              <FolderPlus size={14} aria-hidden="true" />
              Pick Folder
            </button>
            <button
              type="button"
              className="rd-btn rd-btn-primary"
              onClick={() => {
                setName('');
                setDescription('');
                setContent('# Skill Name\n\n## Rules\n- Crisp pacing\n');
                setCreateOpen(true);
              }}
            >
              <Plus size={15} aria-hidden="true" />
              New Skill
            </button>
          </div>
        </div>

        <div className="vw-drop-bar">
          <div className="vw-drop-bar-left">
            <UploadCloud size={15} aria-hidden="true" style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span>Drop any skill .md file here</span>
          </div>
        </div>

        {skills.length === 0 ? (
          <EmptyState
            icon={<span className="sk-empty-emoji" aria-hidden="true">⚡</span>}
            title="No skills available"
            actions={
              <button
                type="button"
                className="rd-btn rd-btn-primary"
                onClick={() => setCreateOpen(true)}
              >
                <Plus size={15} aria-hidden="true" />
                New Skill
              </button>
            }
          />
        ) : (
          <div className="vw-grid-3 stagger-grid">
            {skills.map((skill) => (
              <article
                key={skill.id}
                className={`sk-card lift-card ${skill.assigned ? 'is-assigned' : ''}`}
              >
                <div className="sk-card-top">
                  <span className={`sk-source sk-source-${skill.source}`}>
                    {skill.source === 'builtin' ? '✨ Built-in' : '📦 Custom'}
                  </span>
                </div>

                <h3 className="sk-card-title vw-truncate">{skill.name}</h3>
                <p className="sk-card-desc">
                  {skill.summary || skill.description}
                </p>

                <button
                  type="button"
                  className={`sk-assign-btn ${skill.assigned ? 'is-assigned' : ''}`}
                  aria-pressed={skill.assigned}
                  onClick={() => void handleToggleAssign(skill)}
                >
                  {skill.assigned ? <Check size={15} strokeWidth={2.5} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
                  {skill.assigned ? 'Assigned' : 'Assign'}
                </button>

                <div className="sk-actions-row">
                  <div className="sk-actions-left">
                    <button
                      type="button"
                      className="rd-btn rd-btn-sm"
                      onClick={() => void handleView(skill)}
                    >
                      <Eye size={13} aria-hidden="true" />
                      View
                    </button>
                    <button
                      type="button"
                      className="rd-icon-btn rd-icon-btn-sm"
                      title="Skill info"
                      aria-label={`Info for ${skill.name}`}
                      onClick={() => setInfoSkill(skill)}
                    >
                      <Info size={14} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="sk-actions-right">
                    <button
                      type="button"
                      className="rd-icon-btn rd-icon-btn-sm"
                      title="Reveal in Explorer"
                      aria-label="Reveal in Explorer"
                      onClick={() => void radiumApi.revealFile(skill.skillMdPath || skill.folderPath)}
                    >
                      <FolderOpen size={13} aria-hidden="true" />
                    </button>
                    {!skill.readonly && (
                      <button
                        type="button"
                        className="rd-icon-btn rd-icon-btn-sm"
                        title="Delete skill"
                        aria-label="Delete skill"
                        onClick={() => setDeleting(skill)}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        <Modal
          open={Boolean(infoSkill)}
          onClose={() => setInfoSkill(null)}
          title={infoSkill?.name ?? ''}
          size="md"
          footer={
            infoSkill && (
              <>
                <button
                  type="button"
                  className="rd-btn rd-btn-ghost"
                  onClick={() => setInfoSkill(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="rd-btn rd-btn-primary"
                  onClick={() => {
                    const target = infoSkill;
                    setInfoSkill(null);
                    void handleView(target);
                  }}
                >
                  <Eye size={14} aria-hidden="true" />
                  View SKILL.md
                </button>
              </>
            )
          }
        >
          {infoSkill && (
            <div className="sk-info-block">
              <p className="sk-info-summary">
                {infoSkill.summary || infoSkill.description}
              </p>
              {infoSkill.whatItDoes && (
                <p className="sk-info-detail">{infoSkill.whatItDoes}</p>
              )}
              {infoSkill.metaCapabilities.length > 0 && (
                <div className="sk-cap-grid">
                  {infoSkill.metaCapabilities.map((cap) => (
                    <span key={cap} className="rd-chip rd-chip-accent">
                      {cap}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </Modal>

        <Drawer
          open={Boolean(viewing)}
          onClose={() => setViewing(null)}
          title={viewing?.skill.name ?? ''}
          footer={
            viewing && (
              <>
                <button
                  type="button"
                  className="rd-btn"
                  onClick={() =>
                    void radiumApi.revealFile(viewing.skill.skillMdPath || viewing.skill.folderPath)
                  }
                >
                  <FolderOpen size={14} aria-hidden="true" />
                  Reveal
                </button>
                <button
                  type="button"
                  className="rd-btn rd-btn-primary"
                  onClick={() =>
                    void radiumApi
                      .copyText(viewing.content)
                      .then(() => toast.success('Copied markdown'))
                  }
                >
                  <Copy size={14} aria-hidden="true" />
                  Copy
                </button>
              </>
            )
          }
        >
          {viewing && <MarkdownRenderer content={viewing.content} />}
        </Drawer>

        <Modal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          title="New Skill"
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
                form="create-skill-form"
                className="rd-btn rd-btn-primary"
                disabled={creating || !name.trim()}
              >
                {creating ? 'Saving...' : 'Create Skill'}
              </button>
            </>
          }
        >
          <form id="create-skill-form" className="vw-form-stack" onSubmit={handleCreate}>
            <label className="rd-field">
              <span className="rd-label">Name</span>
              <input
                className="rd-input"
                placeholder="Pacing Director"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </label>
            <label className="rd-field">
              <span className="rd-label">Summary</span>
              <input
                className="rd-input"
                placeholder="One-line summary"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
            <label className="rd-field">
              <span className="rd-label">SKILL.md</span>
              <textarea
                className="rd-textarea mono"
                rows={10}
                style={{ minHeight: 220, fontSize: 12 }}
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            </label>
          </form>
        </Modal>

        <ConfirmDialog
          open={Boolean(deleting)}
          title={deleting ? `Delete "${deleting.name}"?` : 'Delete skill?'}
          description="Removes this custom skill from the library and account folder."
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
