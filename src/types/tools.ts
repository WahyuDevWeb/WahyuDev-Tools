export type ToolCategoryId =
  | 'generator'
  | 'downloader'
  | 'stalker'
  | 'ai'
  | 'islami'
  | 'komik'
  | 'hiburan'
  | 'info';

export type ToolResponseKind =
  | 'image'
  | 'video'
  | 'json'
  | 'ai'
  | 'news'
  | 'lahelu'
  | 'sfx'
  | 'quran'
  | 'sholat'
  | 'doa'
  | 'komik'
  | 'anime'
  | 'uploader';

export interface ToolFieldOption {
  label: string;
  value: string;
}

export interface ToolField {
  key: string;
  aliasKey?: string;
  label: string;
  type: 'text' | 'textarea' | 'url' | 'number' | 'select';
  placeholder?: string;
  defaultValue?: string;
  required?: boolean;
  helper?: string;
  options?: ToolFieldOption[];
  mediaType?: 'image' | 'video' | 'audio';
  accept?: string;
  uploadRequired?: boolean;
  normalizer?: 'username' | 'coc' | 'soundcloud';
}

export interface ToolCategoryMeta {
  id: ToolCategoryId;
  label: string;
  shortLabel: string;
  chapterCode: string;
  icon: string;
  description: string;
  accent: string;
}

export interface ToolDefinition {
  id: string;
  title: string;
  subtitle: string;
  category: ToolCategoryId;
  endpoint: string;
  kind: ToolResponseKind;
  icon: string;
  fields: ToolField[];
  requiresKey?: boolean;
  autoRun?: boolean;
  featured?: boolean;
  badge?: string;
  fixedParams?: Record<string, string>;
  note?: string;
  transparentChecker?: boolean;
}

export interface NexaHealth {
  ok: boolean;
  upstream: string;
  upstreamReachable: boolean;
  apiKeyConfigured: boolean;
  autoLoginConfigured?: boolean;
}
