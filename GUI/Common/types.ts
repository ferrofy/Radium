export type ThemeMode = 'dark' | 'light';

export type NavView =
  | 'scripts'
  | 'skills'
  | 'references'
  | 'style'
  | 'output'
  | 'settings';

export type ScriptStatus = 'queued' | 'in_progress' | 'done';

export type ReferenceKind = 'video' | 'url' | 'image' | 'file';

export type ReferenceAnalysisStatus = 'pending' | 'analyzed';

export type ReferenceProcessMode = 'extract' | 'simple';

export type SkillSource = 'builtin' | 'library' | 'account';

export type EntityType =
  | 'character'
  | 'sub_character'
  | 'creature'
  | 'object'
  | 'background'
  | 'visual_style';

export type VoiceMode = 'ai' | 'custom';

export type UploadKind = 'script' | 'skill' | 'reference' | 'avatar';

export interface Account {
  id: string;
  name: string;
  folderName: string;
  path: string;
  outputPath: string;
  avatar: string;
  accent: string;
  hasPassword: boolean;
  voiceMode: VoiceMode;
  voice: string;
  format: '9:16';
  durationMode: 'independent';
  assignedSkillIds: string[];
  outputCount: number;
  scriptCount: number;
  referenceCount: number;
  entityCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAccountInput {
  name: string;
  avatar?: string;
  accent?: string;
  password?: string;
}

export interface UpdateAccountInput {
  name?: string;
  avatar?: string;
  accent?: string;
  voiceMode?: VoiceMode;
  voice?: string;
}

export interface ScriptItem {
  id: string;
  title: string;
  fileName: string;
  ext: string;
  path: string;
  content?: string;
  linkGroupId: string | null;
  linkColor: string | null;
  order: number;
  status: ScriptStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateScriptInput {
  title: string;
  content: string;
  fileName?: string;
  ext?: string;
  status?: ScriptStatus;
}

export interface UpdateScriptInput {
  title?: string;
  content?: string;
  status?: ScriptStatus;
}

export interface Skill {
  id: string;
  name: string;
  description: string;
  summary: string;
  whatItDoes: string;
  metaCapabilities: string[];
  source: SkillSource;
  folderPath: string;
  skillMdPath: string;
  assigned: boolean;
  readonly: boolean;
}

export interface CreateSkillInput {
  name: string;
  description?: string;
  content: string;
}

export interface ReferenceItem {
  id: string;
  name: string;
  slug: string;
  kind: ReferenceKind;
  sourceUrl: string | null;
  mediaPath: string | null;
  refMdPath: string;
  analysisStatus: ReferenceAnalysisStatus;
  processMode: ReferenceProcessMode;
  accepted: boolean;
  sizeBytes?: number;
  createdAt: string;
  updatedAt: string;
}

export interface StyleEntity {
  id: string;
  type: EntityType;
  name: string;
  role?: string;
  colors: string[];
  height?: string;
  face?: string;
  outfit?: string;
  setting?: string;
  mood?: string;
  lighting?: string;
  details?: string;
  attributes: Record<string, string>;
  sourceRef?: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEntityInput {
  type: EntityType;
  name: string;
  role?: string;
  colors?: string[];
  height?: string;
  face?: string;
  outfit?: string;
  setting?: string;
  mood?: string;
  lighting?: string;
  details?: string;
  attributes?: Record<string, string>;
  sourceRef?: string;
  enabled?: boolean;
}

export interface UpdateEntityInput {
  type?: EntityType;
  name?: string;
  role?: string;
  colors?: string[];
  height?: string;
  face?: string;
  outfit?: string;
  setting?: string;
  mood?: string;
  lighting?: string;
  details?: string;
  attributes?: Record<string, string>;
  sourceRef?: string;
  enabled?: boolean;
}

export interface OutputVideo {
  name: string;
  filePath: string;
  sizeBytes: number;
  modifiedAt: string;
  ext: string;
}

export interface AppSettings {
  theme: ThemeMode;
  defaultAvatars: string[];
}

export interface LauncherStatus {
  available: boolean;
  path: string | null;
  label: string;
}

export interface LaunchersMap {
  antigravity: LauncherStatus;
  agy: LauncherStatus;
  codex: LauncherStatus;
}

export interface LaunchResult {
  launched: boolean;
  promptCopied: boolean;
  targetPath: string;
  prompt?: string;
  message?: string;
}

export interface BootstrapState {
  settings: AppSettings;
  accounts: Account[];
  launchers: LaunchersMap;
  workspaceRoot: string;
  guidePath: string;
}
