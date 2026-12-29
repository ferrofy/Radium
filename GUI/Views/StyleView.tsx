import { useMemo, useState, type FormEvent } from 'react';
import {
  Palette,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { getErrorMessage, radiumApi } from '../Common/api';
import { ConfirmDialog } from '../Common/ConfirmDialog';
import { ENTITY_TYPES } from '../Common/constants';
import { EmptyState } from '../Common/EmptyState';
import { Modal } from '../Common/Modal';
import { useToast } from '../Common/Toast';
import type { EntityType, StyleEntity } from '../Common/types';
import type { AccountViewProps } from '../Common/viewProps';
import './views.css';
import './style.css';

const FILTER_OPTIONS: { value: 'all' | EntityType; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'character', label: 'Characters' },
  { value: 'sub_character', label: 'Sub-chars' },
  { value: 'creature', label: 'Creatures' },
  { value: 'object', label: 'Objects' },
  { value: 'background', label: 'Backgrounds' },
  { value: 'visual_style', label: 'Style' },
];

const TYPE_LABEL: Record<EntityType, string> = {
  character: 'Character',
  sub_character: 'Sub-char',
  creature: 'Creature',
  object: 'Object',
  background: 'Background',
  visual_style: 'Style',
};

function hasHeightField(type: EntityType): boolean {
  return type !== 'background' && type !== 'visual_style';
}

function getHeightLabel(type: EntityType): string {
  if (type === 'creature') return 'Height / Size';
  if (type === 'object') return 'Height / Scale';
  return 'Height / Build';
}

interface EntityDraft {
  id: string | null;
  type: EntityType;
  name: string;
  role: string;
  height: string;
  face: string;
  outfit: string;
  setting: string;
  mood: string;
  lighting: string;
  details: string;
  colors: string[];
  kv: { key: string; value: string }[];
  enabled: boolean;
}

export function StyleView({
  account,
  entities,
  onRefreshEntities,
  onRefreshAccount,
}: AccountViewProps) {
  const toast = useToast();
  const [filter, setFilter] = useState<'all' | EntityType>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<EntityDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<StyleEntity | null>(null);
  const [delBusy, setDelBusy] = useState(false);

  const filtered = useMemo(
    () =>
      filter === 'all'
        ? entities
        : entities.filter((e) => e.type === filter),
    [entities, filter]
  );

  const refresh = async () => {
    await Promise.all([onRefreshEntities(), onRefreshAccount()]);
  };

  const openNew = () => {
    setDraft({
      id: null,
      type: filter === 'all' ? 'character' : filter,
      name: '',
      role: '',
      height: '',
      face: '',
      outfit: '',
      setting: '',
      mood: '',
      lighting: '',
      details: '',
      colors: ['#4AF6A8'],
      kv: [],
      enabled: true,
    });
    setModalOpen(true);
  };

  const openEdit = (entity: StyleEntity) => {
    setDraft({
      id: entity.id,
      type: entity.type,
      name: entity.name,
      role: entity.role ?? '',
      height: hasHeightField(entity.type) ? entity.height ?? '' : '',
      face: entity.face ?? '',
      outfit: entity.outfit ?? '',
      setting: entity.setting ?? '',
      mood: entity.mood ?? '',
      lighting: entity.lighting ?? '',
      details: entity.details ?? '',
      colors: entity.colors.length > 0 ? [...entity.colors] : [],
      kv: Object.entries(entity.attributes ?? {}).map(([key, value]) => ({
        key,
        value,
      })),
      enabled: entity.enabled,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    if (!draft.name.trim()) {
      toast.error('Enter a name');
      return;
    }
    setSaving(true);
    try {
      const attrs: Record<string, string> = {};
      for (const pair of draft.kv) {
        const k = pair.key.trim();
        if (k) attrs[k] = pair.value.trim();
      }

      const payload = {
        type: draft.type,
        name: draft.name.trim(),
        role:
          draft.type === 'character' ||
          draft.type === 'sub_character' ||
          draft.type === 'object'
            ? draft.role.trim() || undefined
            : undefined,
        height: hasHeightField(draft.type)
          ? draft.height.trim() || undefined
          : undefined,
        face:
          draft.type === 'character' || draft.type === 'sub_character'
            ? draft.face.trim() || undefined
            : undefined,
        outfit:
          draft.type === 'character' || draft.type === 'sub_character'
            ? draft.outfit.trim() || undefined
            : undefined,
        setting:
          draft.type === 'background'
            ? draft.setting.trim() || undefined
            : undefined,
        mood:
          draft.type === 'background' || draft.type === 'visual_style'
            ? draft.mood.trim() || undefined
            : undefined,
        lighting:
          draft.type === 'background'
            ? draft.lighting.trim() || undefined
            : undefined,
        details: draft.details.trim() || undefined,
        colors: draft.colors.map((c) => c.trim()).filter(Boolean),
        attributes: attrs,
        enabled: draft.enabled,
      };

      if (draft.id) {
        await radiumApi.updateEntity(account.id, draft.id, payload);
        toast.success('Updated');
      } else {
        await radiumApi.createEntity(account.id, payload);
        toast.success('Added');
      }
      setModalOpen(false);
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (entity: StyleEntity) => {
    try {
      await radiumApi.updateEntity(account.id, entity.id, {
        enabled: !entity.enabled,
      });
      await onRefreshEntities();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDelBusy(true);
    try {
      await radiumApi.deleteEntity(account.id, deleting.id);
      setDeleting(null);
      toast.success('Deleted');
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDelBusy(false);
    }
  };

  const renderEntityMeta = (entity: StyleEntity) => {
    const rows: [string, string][] = [];
    if (entity.role) rows.push(['Role', entity.role]);
    if (hasHeightField(entity.type) && entity.height) {
      rows.push([
        entity.type === 'creature' ? 'Size' : entity.type === 'object' ? 'Scale' : 'Height',
        entity.height,
      ]);
    }
    if (entity.face) rows.push(['Face', entity.face]);
    if (entity.outfit) rows.push(['Outfit', entity.outfit]);
    if (entity.setting) rows.push(['Setting', entity.setting]);
    if (entity.mood) rows.push(['Mood', entity.mood]);
    if (entity.lighting) rows.push(['Lighting', entity.lighting]);
    for (const [k, v] of Object.entries(entity.attributes ?? {}).slice(0, 2)) {
      if (v) rows.push([k, v]);
    }
    if (rows.length === 0) return null;
    return (
      <div className="sty-attrs">
        {rows.slice(0, 4).map(([k, v]) => (
          <div key={k} className="sty-attr-row">
            <span className="sty-attr-key">{k}</span>
            <span className="sty-attr-val vw-truncate">{v}</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="vw-page view-enter">
      {entities.length === 0 ? (
        <EmptyState
          icon={<Palette size={20} />}
          title="No style extracted yet"
          actions={
            <button type="button" className="rd-btn" onClick={openNew}>
              <Plus size={14} />
              Add Entity
            </button>
          }
        />
      ) : (
        <>
          <div className="vw-toolbar">
            <div className="vw-pills">
              {FILTER_OPTIONS.map((opt) => {
                const count =
                  opt.value === 'all'
                    ? entities.length
                    : entities.filter((e) => e.type === opt.value).length;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    className={`vw-pill ${filter === opt.value ? 'is-active' : ''}`}
                    onClick={() => setFilter(opt.value)}
                  >
                    {opt.label} <span className="vw-pill-count">{count}</span>
                  </button>
                );
              })}
            </div>

            <div className="vw-actions">
              <button type="button" className="rd-btn rd-btn-primary" onClick={openNew}>
                <Plus size={15} />
                Add Entity
              </button>
            </div>
          </div>

          <div className="vw-grid-3 stagger-grid">
            {filtered.map((entity) => (
              <article
                key={entity.id}
                className={`sty-card lift-card ${!entity.enabled ? 'is-disabled' : ''}`}
              >
                {entity.colors.length > 0 && (
                  <div className="sty-swatch-strip">
                    {entity.colors.map((hex, idx) => (
                      <span
                        key={`${hex}-${idx}`}
                        className="sty-swatch-seg"
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                )}

                <div className="sty-body">
                  <div className="sty-top">
                    <span className="sty-type-pill">{TYPE_LABEL[entity.type]}</span>
                    <button
                      type="button"
                      className={`rd-chip rd-chip-toggle ${entity.enabled ? 'is-active' : ''}`}
                      style={{ height: 22, padding: '0 8px', fontSize: 11 }}
                      onClick={() => void handleToggleEnabled(entity)}
                    >
                      {entity.enabled ? 'On' : 'Off'}
                    </button>
                  </div>

                  <h3 className="sty-name vw-truncate">{entity.name}</h3>

                  {renderEntityMeta(entity)}

                  <div className="sty-footer">
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {entity.colors.length > 0 ? `${entity.colors.length} colors` : ''}
                    </span>
                    <div style={{ display: 'flex', gap: 3 }}>
                      <button
                        type="button"
                        className="rd-icon-btn rd-icon-btn-sm"
                        aria-label={`Edit ${entity.name}`}
                        onClick={() => openEdit(entity)}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        className="rd-icon-btn rd-icon-btn-sm"
                        aria-label={`Delete ${entity.name}`}
                        onClick={() => setDeleting(entity)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={draft?.id ? 'Edit Entity' : 'Add Entity'}
        size="lg"
        footer={
          <>
            <button
              type="button"
              className="rd-btn rd-btn-ghost"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="entity-form"
              className="rd-btn rd-btn-primary"
              disabled={saving || !draft?.name.trim()}
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </>
        }
      >
        {draft && (
          <form id="entity-form" className="vw-form-stack" onSubmit={handleSave}>
            <div className="rd-field">
              <span className="rd-label">Type</span>
              <div className="vw-pills">
                {ENTITY_TYPES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    className={`rd-chip rd-chip-toggle ${draft.type === t.value ? 'is-active' : ''}`}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        type: t.value,
                        height: hasHeightField(t.value) ? draft.height : '',
                      })
                    }
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="vw-form-row">
              <label className="rd-field">
                <span className="rd-label">
                  {draft.type === 'creature' ? 'Name / Species' : 'Name'}
                </span>
                <input
                  className="rd-input"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  autoFocus
                />
              </label>

              {(draft.type === 'character' ||
                draft.type === 'sub_character' ||
                draft.type === 'object') && (
                <label className="rd-field">
                  <span className="rd-label">
                    {draft.type === 'object' ? 'Role / Type' : 'Role'}
                  </span>
                  <input
                    className="rd-input"
                    value={draft.role}
                    onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                  />
                </label>
              )}

              {draft.type === 'background' && (
                <label className="rd-field">
                  <span className="rd-label">Setting</span>
                  <input
                    className="rd-input"
                    value={draft.setting}
                    onChange={(e) => setDraft({ ...draft, setting: e.target.value })}
                  />
                </label>
              )}

              {draft.type === 'visual_style' && (
                <label className="rd-field">
                  <span className="rd-label">Mood</span>
                  <input
                    className="rd-input"
                    value={draft.mood}
                    onChange={(e) => setDraft({ ...draft, mood: e.target.value })}
                  />
                </label>
              )}

              {draft.type === 'creature' && (
                <label className="rd-field">
                  <span className="rd-label">{getHeightLabel(draft.type)}</span>
                  <input
                    className="rd-input"
                    value={draft.height}
                    onChange={(e) => setDraft({ ...draft, height: e.target.value })}
                  />
                </label>
              )}
            </div>

            {(draft.type === 'character' || draft.type === 'sub_character') && (
              <div className="vw-form-row">
                <label className="rd-field">
                  <span className="rd-label">Face / Expression</span>
                  <input
                    className="rd-input"
                    value={draft.face}
                    onChange={(e) => setDraft({ ...draft, face: e.target.value })}
                  />
                </label>
                <label className="rd-field">
                  <span className="rd-label">Outfit</span>
                  <input
                    className="rd-input"
                    value={draft.outfit}
                    onChange={(e) => setDraft({ ...draft, outfit: e.target.value })}
                  />
                </label>
              </div>
            )}

            {hasHeightField(draft.type) && draft.type !== 'creature' && (
              <label className="rd-field">
                <span className="rd-label">{getHeightLabel(draft.type)}</span>
                <input
                  className="rd-input"
                  value={draft.height}
                  onChange={(e) => setDraft({ ...draft, height: e.target.value })}
                />
              </label>
            )}

            {draft.type === 'background' && (
              <div className="vw-form-row">
                <label className="rd-field">
                  <span className="rd-label">Mood</span>
                  <input
                    className="rd-input"
                    value={draft.mood}
                    onChange={(e) => setDraft({ ...draft, mood: e.target.value })}
                  />
                </label>
                <label className="rd-field">
                  <span className="rd-label">Lighting</span>
                  <input
                    className="rd-input"
                    value={draft.lighting}
                    onChange={(e) => setDraft({ ...draft, lighting: e.target.value })}
                  />
                </label>
              </div>
            )}

            <div className="rd-field">
              <span className="rd-label">Colors</span>
              <div className="vw-color-row">
                {draft.colors.map((color, idx) => (
                  <div key={idx} className="vw-color-chip">
                    <input
                      type="color"
                      className="vw-color-input"
                      value={/^#[0-9a-fA-F]{6}$/.test(color) ? color : '#4AF6A8'}
                      onChange={(e) => {
                        const next = [...draft.colors];
                        next[idx] = e.target.value.toUpperCase();
                        setDraft({ ...draft, colors: next });
                      }}
                    />
                    <input
                      className="vw-color-hex"
                      value={color}
                      onChange={(e) => {
                        const next = [...draft.colors];
                        next[idx] = e.target.value;
                        setDraft({ ...draft, colors: next });
                      }}
                    />
                    <button
                      type="button"
                      className="rd-icon-btn rd-icon-btn-sm"
                      style={{ width: 20, height: 20 }}
                      aria-label="Remove color"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          colors: draft.colors.filter((_, j) => j !== idx),
                        })
                      }
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
                {draft.colors.length < 8 && (
                  <button
                    type="button"
                    className="rd-btn rd-btn-sm"
                    onClick={() =>
                      setDraft({ ...draft, colors: [...draft.colors, '#22D3EE'] })
                    }
                  >
                    <Plus size={12} />
                    Color
                  </button>
                )}
              </div>
            </div>

            <label className="rd-field">
              <span className="rd-label">Details</span>
              <textarea
                className="rd-textarea"
                rows={2}
                style={{ minHeight: 68 }}
                value={draft.details}
                onChange={(e) => setDraft({ ...draft, details: e.target.value })}
              />
            </label>

            <div className="rd-field">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="rd-label">Custom Attributes</span>
                <button
                  type="button"
                  className="rd-btn rd-btn-sm rd-btn-ghost"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      kv: [...draft.kv, { key: '', value: '' }],
                    })
                  }
                >
                  <Plus size={12} />
                  Add Field
                </button>
              </div>
              {draft.kv.length > 0 && (
                <div className="sty-kv-list">
                  {draft.kv.map((pair, idx) => (
                    <div key={idx} className="sty-kv-row">
                      <input
                        className="rd-input"
                        placeholder="Key"
                        value={pair.key}
                        onChange={(e) => {
                          const next = [...draft.kv];
                          next[idx] = { ...pair, key: e.target.value };
                          setDraft({ ...draft, kv: next });
                        }}
                      />
                      <input
                        className="rd-input"
                        placeholder="Value"
                        value={pair.value}
                        onChange={(e) => {
                          const next = [...draft.kv];
                          next[idx] = { ...pair, value: e.target.value };
                          setDraft({ ...draft, kv: next });
                        }}
                      />
                      <button
                        type="button"
                        className="rd-icon-btn rd-icon-btn-sm"
                        aria-label="Remove attribute"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            kv: draft.kv.filter((_, j) => j !== idx),
                          })
                        }
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title={deleting ? `Delete "${deleting.name}"?` : 'Delete entity?'}
        description="Removes this entity from Style/entities.json."
        confirmLabel="Delete"
        danger
        busy={delBusy}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
