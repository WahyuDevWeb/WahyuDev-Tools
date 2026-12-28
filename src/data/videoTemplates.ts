import tplJedagJedug from '../assets/images/tpl_jedag_jedug_1798344269479.jpg';
import tplVelocityAm from '../assets/images/tpl_velocity_am_1798344271200.jpg';
import tplAestheticFilm from '../assets/images/tpl_aesthetic_film_1798344272144.jpg';
import tplPhonkDark from '../assets/images/tpl_phonk_dark_1798344272068.jpg';
import tplRetroVhs from '../assets/images/tpl_retro_vhs_1798344271843.jpg';
import tplCoupleStory from '../assets/images/tpl_couple_story_1798344272661.jpg';

export type TemplatePlatform = 'capcut' | 'alight-motion' | 'tiktok' | 'youtube';
export type TemplateCategory =
  | 'Semua'
  | 'Jedag-Jedug'
  | 'Velocity'
  | 'Aesthetic'
  | 'Sinematik'
  | 'Phonk'
  | 'Retro VHS'
  | 'Transisi';

export type MotionStyleId =
  | 'jedag-jedug'
  | 'velocity-drift'
  | 'aesthetic-film'
  | 'phonk-impact'
  | 'retro-vhs'
  | 'cinematic-story'
  | 'zoom-burst'
  | 'manga-flash';

export type VideoFilterId =
  | 'none'
  | 'manga-bw'
  | 'fuji-film'
  | 'warm-gold'
  | 'cool-night'
  | 'high-contrast'
  | 'vintage-vhs'
  | 'crimson-punch';

export type AspectRatioId = '9:16' | '1:1' | '16:9';

export type ClipMotionPreset =
  | 'zoom-burst'
  | 'whip-left'
  | 'whip-right'
  | 'swing-3d'
  | 'drop-slam'
  | 'beat-pulse'
  | 'pan-ken'
  | 'tiles-bounce';

export type ClipTransitionIn = 'flash' | 'shake' | 'whip' | 'zoom' | 'crossfade' | 'none';

export interface TemplateClipSpec {
  durationSec: number;
  motionPreset: ClipMotionPreset;
  transitionIn: ClipTransitionIn;
  hasMirrorTiles: boolean;
  hasMotionBlur: boolean;
  hasShake: boolean;
  hasFlash: boolean;
  hasRgbSplit: boolean;
  speedCurve: 'snap' | 'velocity' | 'linear' | 'bounce';
}

export interface VideoTemplate {
  id: string;
  title: string;
  platform: TemplatePlatform;
  category: Exclude<TemplateCategory, 'Semua'>;
  description: string;
  author: string;
  bpm: number;
  durationSec: number;
  slotCount: number;
  aspectRatio: AspectRatioId;
  motionStyle: MotionStyleId;
  defaultFilter: VideoFilterId;
  defaultOverlayTitle: string;
  defaultOverlaySubtitle: string;
  accentColor: string;
  usesLabel: string;
  previewImage: string;
  sourceUrl?: string;
  musicTitle?: string;
  previewAudioUrl?: string;
  referenceVideoUrl?: string;
  effectTags?: string[];
  engineBadge?: string;
  detectedReason?: string;
  defaultBeatIntensity?: number;
  autoPlayWithSound?: boolean;
  clipSpecs?: TemplateClipSpec[];
  creatorId?: string;
  creatorUsername?: string;
  isCustom?: boolean;
  trending?: boolean;
}

export interface TrackedCreator {
  id: string;
  username: string;
  displayName: string;
  platform: 'capcut' | 'alight-motion';
  profileUrl: string;
  addedAt: number;
  lastSyncedAt: number;
  itemCount: number;
  status: 'active';
}

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  'Semua',
  'Jedag-Jedug',
  'Velocity',
  'Aesthetic',
  'Sinematik',
  'Phonk',
  'Retro VHS',
  'Transisi',
];

export const PLATFORM_LABELS: Record<TemplatePlatform, string> = {
  capcut: 'CapCut',
  'alight-motion': 'Alight Motion',
  tiktok: 'TikTok',
  youtube: 'YouTube',
};

export const FILTER_PRESETS: Array<{ id: VideoFilterId; label: string; css: string }> = [
  { id: 'none', label: 'Asli', css: 'none' },
  { id: 'manga-bw', label: 'Manga Hitam Putih', css: 'grayscale(1) contrast(1.38) brightness(1.04)' },
  { id: 'fuji-film', label: 'Fuji Film', css: 'contrast(1.08) saturate(1.12) sepia(0.14) brightness(1.03)' },
  { id: 'warm-gold', label: 'Warm Gold', css: 'saturate(1.22) sepia(0.22) contrast(1.06) brightness(1.05)' },
  { id: 'cool-night', label: 'Cool Night', css: 'contrast(1.18) saturate(1.05) brightness(0.95) hue-rotate(190deg) saturate(0.8)' },
  { id: 'high-contrast', label: 'Kontras Tajam', css: 'contrast(1.32) saturate(1.2) brightness(0.98)' },
  { id: 'vintage-vhs', label: 'Vintage VHS', css: 'sepia(0.28) contrast(1.05) saturate(0.88) brightness(0.96)' },
  { id: 'crimson-punch', label: 'Crimson Punch', css: 'contrast(1.26) saturate(1.35) brightness(0.96)' },
];

export const MOTION_STYLE_OPTIONS: Array<{ id: MotionStyleId; label: string; desc: string }> = [
  { id: 'jedag-jedug', label: 'Jedag-Jedug Bass', desc: 'Zoom punch, flash tipis & shake sinkron beat' },
  { id: 'velocity-drift', label: 'Velocity Halus', desc: 'Slow-fast zoom tilt ala Alight Motion' },
  { id: 'aesthetic-film', label: 'Aesthetic Ken Burns', desc: 'Pan lembut, warm leak & grain tipis' },
  { id: 'phonk-impact', label: 'Phonk Impact', desc: 'Kontras tajam, RGB split & bass shake keras' },
  { id: 'retro-vhs', label: 'Retro VHS Tape', desc: 'Scanline analog, timestamp & warna pudar 90-an' },
  { id: 'cinematic-story', label: 'Sinematik Story', desc: 'Letterbox film, crossfade halus & judul rapi' },
  { id: 'zoom-burst', label: 'Zoom Burst Transisi', desc: 'Transisi zoom-out cepat antar foto' },
  { id: 'manga-flash', label: 'Manga Speedline', desc: 'Impact line komik Jepang saat ketukan drop' },
];

export type ExportQualityId = '540p' | '720p' | '1080p' | '1440p';

export const EXPORT_QUALITY_OPTIONS: Array<{
  id: ExportQualityId;
  label: string;
  tierLabel: string;
  vip: boolean;
}> = [
  { id: '540p', label: '540p', tierLabel: 'SD', vip: false },
  { id: '720p', label: '720p', tierLabel: 'HD', vip: true },
  { id: '1080p', label: '1080p', tierLabel: 'FHD', vip: true },
  { id: '1440p', label: '1440p', tierLabel: 'QHD', vip: true },
];

export const EXPORT_FPS_OPTIONS = [30, 45, 60, 90, 120] as const;

export const ASPECT_RATIO_RESOLUTIONS: Record<
  AspectRatioId,
  Record<ExportQualityId, [number, number]>
> = {
  '9:16': {
    '540p': [540, 960],
    '720p': [720, 1280],
    '1080p': [1080, 1920],
    '1440p': [1440, 2560],
  },
  '1:1': {
    '540p': [540, 540],
    '720p': [720, 720],
    '1080p': [1080, 1080],
    '1440p': [1440, 1440],
  },
  '16:9': {
    '540p': [960, 540],
    '720p': [1280, 720],
    '1080p': [1920, 1080],
    '1440p': [2560, 1440],
  },
};

export const ASPECT_RATIO_DIMENSIONS: Record<
  AspectRatioId,
  { label: string; sub: string; hd: [number, number]; fast: [number, number] }
> = {
  '9:16': { label: '9:16 Vertikal', sub: 'TikTok / Reels / Shorts', hd: [1080, 1920], fast: [720, 1280] },
  '1:1': { label: '1:1 Kotak', sub: 'Feed Instagram', hd: [1080, 1080], fast: [720, 720] },
  '16:9': { label: '16:9 Lanskap', sub: 'YouTube / Desktop', hd: [1920, 1080], fast: [1280, 720] },
};

// No built-in/default templates: katalog hanya menampilkan template & preset asli dari Creator / Editor / Admin
export const BUILTIN_TEMPLATES: VideoTemplate[] = [];

export const FALLBACK_PREVIEW_BY_STYLE: Record<MotionStyleId, string> = {
  'jedag-jedug': tplJedagJedug,
  'velocity-drift': tplVelocityAm,
  'aesthetic-film': tplAestheticFilm,
  'phonk-impact': tplPhonkDark,
  'retro-vhs': tplRetroVhs,
  'cinematic-story': tplCoupleStory,
  'zoom-burst': tplVelocityAm,
  'manga-flash': tplJedagJedug,
};
