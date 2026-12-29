import type { EntityType, NavView, ScriptStatus } from './types';

export const ACCOUNT_ACCENTS = [
  '#4AF6A8',
  '#22D3EE',
  '#FBBF24',
  '#A78BFA',
  '#FB7185',
  '#818CF8',
  '#34D399',
  '#F472B6',
] as const;

export const DEFAULT_AVATARS = [
  'avatar-01.png',
  'avatar-02.png',
  'avatar-03.png',
  'avatar-04.png',
  'avatar-05.png',
  'avatar-06.png',
  'avatar-07.png',
  'avatar-08.png',
] as const;

export const NAV_ITEMS: { id: NavView; label: string }[] = [
  { id: 'scripts', label: 'Scripts' },
  { id: 'skills', label: 'Skills' },
  { id: 'references', label: 'References' },
  { id: 'style', label: 'Style' },
  { id: 'output', label: 'Output' },
];

export const VIEW_TITLES: Record<NavView, string> = {
  scripts: 'Scripts',
  skills: 'Skills',
  references: 'References',
  style: 'Style',
  output: 'Output',
  settings: 'Settings',
};

export const SCRIPT_STATUSES: { value: ScriptStatus; label: string }[] = [
  { value: 'queued', label: 'Queued' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'done', label: 'Done' },
];

export const ENTITY_TYPES: { value: EntityType; label: string }[] = [
  { value: 'character', label: 'Character' },
  { value: 'sub_character', label: 'Sub-character' },
  { value: 'creature', label: 'Creature' },
  { value: 'object', label: 'Object' },
  { value: 'background', label: 'Background' },
  { value: 'visual_style', label: 'Visual Style' },
];

export const LINK_GROUP_COLORS = [
  '#4AF6A8',
  '#22D3EE',
  '#A78BFA',
  '#FBBF24',
  '#FB7185',
  '#818CF8',
] as const;
