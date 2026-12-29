export type ThemeMode = 'dark' | 'light';

export type NavView =
  | 'scripts'
  | 'instructions'
  | 'skills'
  | 'references'
  | 'output'
  | 'settings';

export type AgentProvider = 'antigravity' | 'chatgpt';

export type AgentJobKind = 'analyze' | 'create_video';

export type AgentJobStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface AgentJob {
  id: string;
  kind: AgentJobKind;
  accountId: string;
  status: AgentJobStatus;
  title: string;
  stage: string;
  progressLog: string[];
  targetId: string | null;
  startedAt: string;
  updatedAt: string;
  finishedAt: string | null;
  exitCode: number | null;
  error: string | null;
  summary: string | null;
  outputNames: string[];
  resultCount: number;
}

export type ScriptStatus = 'queued' | 'in_progress' | 'done';

export type ReferenceKind = 'video' | 'url' | 'image' | 'file';

export type ReferenceAnalysisStatus = 'pending' | 'analyzed';

export type SkillSource = 'builtin' | 'library' | 'account';

export type VoiceMode = 'ai' | 'custom';

export type UploadKind = 'script' | 'skill' | 'reference' | 'avatar' | 'attachment';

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

export interface InstructionItem {
  id: string;
  title: string;
  content: string;
  emoji: string;
  enabled: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateInstructionInput {
  title: string;
  content: string;
  emoji?: string;
  enabled?: boolean;
}

export interface UpdateInstructionInput {
  title?: string;
  content?: string;
  emoji?: string;
  enabled?: boolean;
  order?: number;
}

export interface LaunchAttachment {
  id: string;
  fileName: string;
  originalName: string;
  filePath: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface LaunchOptions {
  includeInstructions?: boolean;
  attachmentIds?: string[];
  focusScriptId?: string;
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
  accepted: boolean;
  sizeBytes?: number;
  createdAt: string;
  updatedAt: string;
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
  defaultLauncher: AgentProvider;
}

export interface LauncherStatus {
  available: boolean;
  path: string | null;
  label: string;
}

export interface LaunchersMap {
  antigravity: LauncherStatus;
  agy: LauncherStatus;
  chatgpt: LauncherStatus;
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
