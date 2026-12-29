import type { NavView, ScriptStatus } from './types';

export const APP_VERSION = '1.0.0';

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

export const NAV_ITEMS: { id: NavView; label: string; emoji: string }[] = [
  { id: 'scripts', label: 'Scripts', emoji: '📝' },
  { id: 'instructions', label: 'Instructions', emoji: '📌' },
  { id: 'skills', label: 'Skills', emoji: '🧩' },
  { id: 'references', label: 'References', emoji: '🎞️' },
  { id: 'output', label: 'Output', emoji: '🎬' },
];

export const VIEW_TITLES: Record<NavView, string> = {
  scripts: 'Scripts',
  instructions: 'Instructions',
  skills: 'Skills',
  references: 'References',
  output: 'Output',
  settings: 'Settings',
};

export const VIEW_EMOJIS: Record<NavView, string> = {
  scripts: '📝',
  instructions: '📌',
  skills: '🧩',
  references: '🎞️',
  output: '🎬',
  settings: '⚙️',
};

export const SCRIPT_STATUSES: { value: ScriptStatus; label: string }[] = [
  { value: 'queued', label: 'Queued' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'done', label: 'Done' },
];

export const LINK_GROUP_COLORS = [
  '#4AF6A8',
  '#22D3EE',
  '#A78BFA',
  '#FBBF24',
  '#FB7185',
  '#818CF8',
] as const;
