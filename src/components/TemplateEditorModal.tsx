import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  Crown,
  Download,
  Film,
  ImagePlus,
  Loader2,
  Lock,
  Music,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Share2,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ASPECT_RATIO_RESOLUTIONS,
  EXPORT_FPS_OPTIONS,
  EXPORT_QUALITY_OPTIONS,
  FALLBACK_PREVIEW_BY_STYLE,
  FILTER_PRESETS,
  MOTION_STYLE_OPTIONS,
  PLATFORM_LABELS,
  type AspectRatioId,
  type ClipMotionPreset,
  type ClipTransitionIn,
  type ExportQualityId,
  type MotionStyleId,
  type TemplateClipSpec,
  type VideoFilterId,
  type VideoTemplate,
} from '../data/videoTemplates';
import {
  analyzeAudioBeatMap,
  BeatSynth,
  decodeAudioForAnalysis,
  detectLetterboxBounds,
  exportTemplateVideo,
  getClipTimelineBounds,
  loadImageElement,
  parseAlightMotionXml,
  renderTemplateFrame,
  type AmXmlPresetData,
  type AudioBeatMap,
  type ExportVideoResult,
  type LoadedSlotImage,
  type SlotTransform,
} from '../utils/videoEngine';
import { compressImageFileToDataUrl } from '../utils/imageUpload';

interface PhotoSlot {
  id: string;
  src: string;
  isUserPhoto: boolean;
  label: string;
  transform: SlotTransform;
  clipSpec: TemplateClipSpec;
}

interface TemplateEditorModalProps {
  template: VideoTemplate;
  isFavorite: boolean;
  isAdmin?: boolean;
  isVip?: boolean;
  vipAlightMotion?: boolean;
  vipCapcut?: boolean;
  onOpenUpgradeVip?: () => void;
  onToggleFavorite: (tplId: string) => void;
  onClose: () => void;
}

type EditorPanel = 'klip' | 'edit' | 'audio' | 'teks' | 'simpan';

const CLIP_MOTION_OPTIONS: { id: ClipMotionPreset; label: string }[] = [
  { id: 'zoom-burst', label: 'Zoom Burst' },
  { id: 'tiles-bounce', label: 'Tiles Bounce' },
  { id: 'whip-left', label: 'Whip Kiri' },
  { id: 'whip-right', label: 'Whip Kanan' },
  { id: 'swing-3d', label: 'Swing 3D' },
  { id: 'drop-slam', label: 'Drop Slam' },
  { id: 'beat-pulse', label: 'Beat Pulse' },
  { id: 'pan-ken', label: 'Ken Burns' },
];

const CLIP_TRANSITION_OPTIONS: { id: ClipTransitionIn; label: string }[] = [
  { id: 'flash', label: 'Flash' },
  { id: 'shake', label: 'Shake' },
  { id: 'whip', label: 'Whip' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'crossfade', label: 'Fade' },
  { id: 'none', label: 'Tanpa' },
];

function buildDefaultClipSpec(
  template: VideoTemplate,
  idx: number,
  count: number
): TemplateClipSpec {
  const existing = template.clipSpecs?.[idx];
  if (existing) return { ...existing };

  const isAm = template.platform === 'alight-motion';
  const isCalm = template.motionStyle === 'aesthetic-film' || template.motionStyle === 'cinematic-story';
  const isPhonk = template.motionStyle === 'phonk-impact' || template.motionStyle === 'jedag-jedug';
  const presets: ClipMotionPreset[] = isAm
    ? ['tiles-bounce', 'whip-left', 'swing-3d', 'drop-slam', 'whip-right', 'zoom-burst', 'beat-pulse', 'tiles-bounce']
    : isCalm
      ? ['pan-ken', 'beat-pulse', 'pan-ken', 'swing-3d', 'pan-ken', 'beat-pulse', 'pan-ken', 'swing-3d']
      : ['zoom-burst', 'beat-pulse', 'whip-left', 'drop-slam', 'whip-right', 'tiles-bounce', 'swing-3d', 'zoom-burst'];
  const transitions: ClipTransitionIn[] = isCalm
    ? ['crossfade', 'crossfade', 'crossfade', 'crossfade']
    : isAm
      ? ['flash', 'whip', 'shake', 'zoom']
      : ['flash', 'zoom', 'whip', 'shake'];

  const motionPreset = presets[idx % presets.length];
  const transitionIn = transitions[idx % transitions.length];
  const baseDur = (template.durationSec || 12) / Math.max(1, count);
  const weight = idx === 0 && !isCalm ? 0.78 : idx === count - 1 ? 1.2 : idx % 2 === 1 ? 0.9 : 1.05;

  return {
    durationSec: Math.max(0.5, Math.round(baseDur * weight * 10) / 10),
    motionPreset,
    transitionIn,
    hasMirrorTiles: isCalm ? false : isAm || motionPreset === 'tiles-bounce' || motionPreset === 'whip-left' || motionPreset === 'whip-right',
    hasMotionBlur: !isCalm && (isAm || motionPreset === 'whip-left' || motionPreset === 'whip-right' || motionPreset === 'zoom-burst'),
    hasShake: !isCalm && (isPhonk || transitionIn === 'shake' || motionPreset === 'drop-slam'),
    hasFlash: !isCalm && (transitionIn === 'flash' || idx === 0 || isPhonk),
    hasRgbSplit: !isCalm && (template.motionStyle === 'phonk-impact' || template.motionStyle === 'retro-vhs' || (isPhonk && idx % 2 === 0)),
    speedCurve: isCalm ? 'linear' : isAm ? 'velocity' : idx % 2 === 0 ? 'snap' : 'bounce',
  };
}

function createInitialSlots(template: VideoTemplate): PhotoSlot[] {
  const count = Math.max(2, Math.min(8, template.slotCount || 4));
  const fallback = FALLBACK_PREVIEW_BY_STYLE[template.motionStyle];
  const baseSrc = template.previewImage || fallback;
  return Array.from({ length: count }, (_, idx) => ({
    id: `slot_${idx}_${Date.now()}`,
    src: baseSrc,
    isUserPhoto: false,
    label: `Foto ${idx + 1}`,
    transform: {
      zoom: 1 + (idx % 2) * 0.08,
      offsetX: idx % 2 === 0 ? -0.05 : 0.05,
      offsetY: 0,
    },
    clipSpec: buildDefaultClipSpec(template, idx, count),
  }));
}

function formatMMSS(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatAMClock(totalSec: number): string {
  const clamped = Math.max(0, totalSec);
  const m = Math.floor(clamped / 60);
  const s = Math.floor(clamped % 60);
  const cs = Math.floor((clamped - Math.floor(clamped)) * 60);
  return `00:${String(m * 60 + s).padStart(2, '0')}:${String(cs).padStart(2, '0')}`;
}

function getSlotDurationSec(
  idx: number,
  slots: PhotoSlot[],
  totalSec: number,
  beatMap?: AudioBeatMap | null
): number {
  const bounds = getClipTimelineBounds(
    totalSec,
    slots.length,
    slots.map((s) => s.clipSpec),
    beatMap
  );
  const start = bounds[idx] ?? 0;
  const end = bounds[idx + 1] ?? totalSec;
  return Math.max(0.4, Math.round((end - start) * 10) / 10);
}

export function TemplateEditorModal({
  template,
  isFavorite,
  isAdmin = false,
  isVip = false,
  vipAlightMotion = false,
  vipCapcut = false,
  onOpenUpgradeVip,
  onToggleFavorite,
  onClose,
}: TemplateEditorModalProps) {
  const isAM = template.platform === 'alight-motion';
  const hasPlatformVip = Boolean(
    isAdmin ||
      (template.platform === 'capcut'
        ? vipCapcut
        : template.platform === 'alight-motion'
          ? vipAlightMotion
          : vipCapcut || vipAlightMotion || isVip)
  );
  const requiredVipPackageLabel =
    template.platform === 'alight-motion'
      ? 'Paket VIP Alight Motion (Rp 10.850) atau Paket VIP Combo (Rp 20.850)'
      : template.platform === 'capcut'
        ? 'Paket VIP Template CapCut (Rp 15.850) atau Paket VIP Combo (Rp 20.850)'
        : 'Paket VIP Alight Motion, Paket VIP Template CapCut, atau Paket VIP Combo';
  const hasOppositePlatformOnly = Boolean(
    !hasPlatformVip &&
      ((template.platform === 'capcut' && vipAlightMotion) ||
        (template.platform === 'alight-motion' && vipCapcut))
  );

  const [activePanel, setActivePanel] = useState<EditorPanel>('klip');
  const [slots, setSlots] = useState<PhotoSlot[]>(() => createInitialSlots(template));
  const [selectedSlotIdx, setSelectedSlotIdx] = useState(0);

  const [xmlPreset, setXmlPreset] = useState<AmXmlPresetData | null>(null);
  const [beatMap, setBeatMap] = useState<AudioBeatMap | null>(null);
  const [decodedAudioBuffer, setDecodedAudioBuffer] = useState<AudioBuffer | null>(null);

  // Playback & Motion Settings
  const [playing, setPlaying] = useState(true);
  const [soundOn, setSoundOn] = useState(Boolean(template.autoPlayWithSound));
  const [currentTime, setCurrentTime] = useState(0);
  const [motionStyle, setMotionStyle] = useState<MotionStyleId>(template.motionStyle);
  const [filter, setFilter] = useState<VideoFilterId>(template.defaultFilter);
  const [bpm, setBpm] = useState(template.bpm);
  const [beatIntensity, setBeatIntensity] = useState(template.defaultBeatIntensity ?? 1.0);
  const [durationSec, setDurationSec] = useState(template.durationSec);
  const aspectRatio: AspectRatioId = xmlPreset?.aspectRatio || template.aspectRatio;
  const [overlayTitle, setOverlayTitle] = useState(template.defaultOverlayTitle);
  const [overlaySubtitle, setOverlaySubtitle] = useState(template.defaultOverlaySubtitle);
  const [showTextOverlay, setShowTextOverlay] = useState(() => !template.sourceUrl);
  const [showWatermark, setShowWatermark] = useState(false);

  // Custom Audio or Auto-Detected Original Audio Preview
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [useDetectedAudio, setUseDetectedAudio] = useState(Boolean(template.previewAudioUrl));
  const activeAudioUrl = audioUrl || (useDetectedAudio && template.previewAudioUrl ? template.previewAudioUrl : '');
  const [cachedAudioBlobUrl, setCachedAudioBlobUrl] = useState('');
  const [audioLoadError, setAudioLoadError] = useState(false);
  const resolvedPreviewAudioUrl = activeAudioUrl
    ? activeAudioUrl.startsWith('blob:')
      ? activeAudioUrl
      : cachedAudioBlobUrl
    : '';
  const streamAudioUrl = cachedAudioBlobUrl || activeAudioUrl || '';
  const audioTrackKey = audioFile
    ? `file:${audioFile.name}:${audioFile.size}`
    : activeAudioUrl
      ? `url:${activeAudioUrl}`
      : '';
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioAllowedRef = useRef(false);
  const autoBpmAppliedKeyRef = useRef<string>('');
  const loadedAudioKeyRef = useRef('');
  const loadedAudioSrcRef = useRef('');
  const audioUrlRef = useRef(audioUrl);
  audioUrlRef.current = audioUrl;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const decodedAudioBufferRef = useRef(decodedAudioBuffer);
  decodedAudioBufferRef.current = decodedAudioBuffer;
  const activeAudioUrlRef = useRef(activeAudioUrl);
  activeAudioUrlRef.current = activeAudioUrl;
  const audioLoadErrorRef = useRef(audioLoadError);
  audioLoadErrorRef.current = audioLoadError;
  const pickingFileRef = useRef(false);
  const wasPlayingBeforePickerRef = useRef(false);

  // Render / Export State
  const [quality, setQuality] = useState<ExportQualityId>(() => (hasPlatformVip ? '1080p' : '540p'));
  const [fps, setFps] = useState<number>(30);
  const [vipPromptQuality, setVipPromptQuality] = useState<ExportQualityId | null>(null);
  const [rendering, setRendering] = useState(false);
  const [renderPct, setRenderPct] = useState(0);
  const [renderLabel, setRenderLabel] = useState('');
  const [renderError, setRenderError] = useState('');
  const [exportResult, setExportResult] = useState<{
    result: ExportVideoResult;
    url: string;
    fileName: string;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImagesRef = useRef<LoadedSlotImage[]>([]);
  const rafRef = useRef<number>(0);
  const lastFrameMsRef = useRef<number>(0);
  const timeRef = useRef<number>(0);
  const synthRef = useRef<BeatSynth | null>(null);
  const abortRenderRef = useRef<AbortController | null>(null);
  const batchFileRef = useRef<HTMLInputElement | null>(null);
  const singleFileRef = useRef<HTMLInputElement | null>(null);
  const audioFileRef = useRef<HTMLInputElement | null>(null);
  const xmlFileRef = useRef<HTMLInputElement | null>(null);
  const replacingIdxRef = useRef<number>(0);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  const userPhotoCount = slots.filter((s) => s.isUserPhoto).length;

  const renderOptionsRef = useRef({
    motionStyle,
    filter,
    bpm,
    beatIntensity,
    durationSec,
    aspectRatio,
    overlayTitle,
    overlaySubtitle,
    showTextOverlay,
    showWatermark,
    platformEngine: template.platform,
    beatMap,
    xmlPreset,
    clipSpecs: slots.map((s) => s.clipSpec),
    showEmptySlotTags: userPhotoCount === 0,
  });
  renderOptionsRef.current = {
    motionStyle,
    filter,
    bpm,
    beatIntensity,
    durationSec,
    aspectRatio,
    overlayTitle,
    overlaySubtitle,
    showTextOverlay,
    showWatermark,
    platformEngine: template.platform,
    beatMap,
    xmlPreset,
    clipSpecs: slots.map((s) => s.clipSpec),
    showEmptySlotTags: userPhotoCount === 0,
  };

  const renderingRef = useRef(rendering);
  renderingRef.current = rendering;
  const pushedHistoryRef = useRef(false);
  const closedByPopRef = useRef(false);

  const stopAllAudio = useCallback((detach = false) => {
    audioAllowedRef.current = false;
    synthRef.current?.stop();
    const el = audioElRef.current;
    if (el) {
      try {
        el.pause();
        if (detach) {
          el.currentTime = 0;
          el.muted = true;
          el.removeAttribute('src');
          loadedAudioKeyRef.current = '';
          loadedAudioSrcRef.current = '';
          el.load();
        }
      } catch {
        // ignore audio teardown errors
      }
    }
  }, []);

  const unlockAudioOnGesture = useCallback(() => {
    if (!synthRef.current) synthRef.current = new BeatSynth();
    const unlocked = synthRef.current.unlock();
    if (
      unlocked &&
      playingRef.current &&
      soundOnRef.current &&
      !renderingRef.current &&
      !document.hidden
    ) {
      audioAllowedRef.current = true;
      const buf = decodedAudioBufferRef.current;
      if (buf) {
        audioElRef.current?.pause();
        synthRef.current.startBuffer(buf, timeRef.current);
      } else if (activeAudioUrlRef.current && !audioLoadErrorRef.current) {
        const el = audioElRef.current;
        if (el && el.getAttribute('src') && el.paused) {
          void el.play().catch(() => {});
        }
      }
    }
  }, []);

  const handleClose = useCallback(() => {
    if (renderingRef.current) return;
    wasPlayingBeforePickerRef.current = false;
    pickingFileRef.current = false;
    stopAllAudio(true);
    setPlaying(false);
    setSoundOn(false);
    if (pushedHistoryRef.current && !closedByPopRef.current) {
      try {
        if ((window.history.state as { ghmEditor?: boolean } | null)?.ghmEditor) {
          window.history.replaceState(null, '');
        }
      } catch {
        // ignore history error
      }
      pushedHistoryRef.current = false;
    }
    onClose();
  }, [onClose, stopAllAudio]);

  // Lock page scroll & stop audio immediately on Back, Escape, Tab Hide, or Page Exit
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    try {
      if (!(window.history.state as { ghmEditor?: boolean } | null)?.ghmEditor) {
        window.history.pushState({ ghmEditor: true }, '');
        pushedHistoryRef.current = true;
      }
    } catch {
      // ignore history error
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !renderingRef.current) {
        handleClose();
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        if (pickingFileRef.current && playingRef.current) {
          wasPlayingBeforePickerRef.current = true;
        }
        stopAllAudio(false);
        setPlaying(false);
      } else if (wasPlayingBeforePickerRef.current) {
        wasPlayingBeforePickerRef.current = false;
        pickingFileRef.current = false;
        setPlaying(true);
      }
    };
    const onWindowFocus = () => {
      if (pickingFileRef.current) {
        window.setTimeout(() => {
          pickingFileRef.current = false;
          if (wasPlayingBeforePickerRef.current && !document.hidden) {
            wasPlayingBeforePickerRef.current = false;
            setPlaying(true);
          }
        }, 350);
      }
    };
    const onPageExit = () => {
      wasPlayingBeforePickerRef.current = false;
      pickingFileRef.current = false;
      stopAllAudio(true);
      setPlaying(false);
      setSoundOn(false);
    };
    const onPopState = () => {
      closedByPopRef.current = true;
      pushedHistoryRef.current = false;
      wasPlayingBeforePickerRef.current = false;
      pickingFileRef.current = false;
      stopAllAudio(true);
      setPlaying(false);
      setSoundOn(false);
      if (!renderingRef.current) {
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onWindowFocus);
    window.addEventListener('pagehide', onPageExit);
    window.addEventListener('beforeunload', onPageExit);
    window.addEventListener('popstate', onPopState);
    window.addEventListener('hashchange', onPopState);

    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener('pagehide', onPageExit);
      window.removeEventListener('beforeunload', onPageExit);
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', onPopState);
      if (pushedHistoryRef.current && !closedByPopRef.current) {
        try {
          if ((window.history.state as { ghmEditor?: boolean } | null)?.ghmEditor) {
            window.history.replaceState(null, '');
          }
        } catch {
          // ignore
        }
      }
      stopAllAudio(true);
    };
  }, [handleClose, onClose, stopAllAudio]);

  // Preload HTMLImageElement for each slot + strip any baked black letterbox borders
  useEffect(() => {
    let cancelled = false;
    const fallbackSrc = FALLBACK_PREVIEW_BY_STYLE[template.motionStyle];

    Promise.all(
      slots.map(async (slot) => {
        try {
          const img = await loadImageElement(slot.src);
          return {
            img,
            transform: slot.transform,
            cropRect: detectLetterboxBounds(img),
            isUserPhoto: slot.isUserPhoto,
          };
        } catch {
          const img = await loadImageElement(fallbackSrc);
          return {
            img,
            transform: slot.transform,
            cropRect: detectLetterboxBounds(img),
            isUserPhoto: slot.isUserPhoto,
          };
        }
      })
    ).then((loaded) => {
      if (!cancelled) {
        loadedImagesRef.current = loaded;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (canvas && ctx) {
          renderTemplateFrame(ctx, canvas.width, canvas.height, timeRef.current, loaded, renderOptionsRef.current, template);
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [slots, template]);

  // Preview animation loop (smooth 60fps canvas)
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const previewW = aspectRatio === '16:9' ? 640 : aspectRatio === '1:1' ? 540 : 405;
    const previewH = aspectRatio === '16:9' ? 360 : aspectRatio === '1:1' ? 540 : 720;
    canvas.width = previewW;
    canvas.height = previewH;

    lastFrameMsRef.current = performance.now();
    let uiTick = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameMsRef.current) / 1000);
      lastFrameMsRef.current = now;

      if (playing && !rendering) {
        timeRef.current = (timeRef.current + dt) % Math.max(2, renderOptionsRef.current.durationSec);
        if (now - uiTick > 80) {
          uiTick = now;
          setCurrentTime(timeRef.current);
        }
      }

      if (loadedImagesRef.current.length > 0) {
        renderTemplateFrame(
          ctx,
          canvas.width,
          canvas.height,
          timeRef.current,
          loadedImagesRef.current,
          renderOptionsRef.current,
          template
        );
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafRef.current);
    };
  }, [aspectRatio, playing, rendering, template]);

  // Pre-buffer remote proxied audio into a local Blob URL so mobile playback never stutters
  useEffect(() => {
    if (!activeAudioUrl || activeAudioUrl.startsWith('blob:')) {
      setCachedAudioBlobUrl('');
      setAudioLoadError(false);
      return;
    }
    const controller = new AbortController();
    let createdBlobUrl = '';
    setAudioLoadError(false);
    setCachedAudioBlobUrl('');

    fetch(activeAudioUrl, { signal: controller.signal, credentials: 'same-origin' })
      .then(async (resp) => {
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const blob = await resp.blob();
        if (!blob || blob.size < 256) throw new Error('Audio kosong');
        createdBlobUrl = URL.createObjectURL(blob);
        if (!controller.signal.aborted) {
          setCachedAudioBlobUrl(createdBlobUrl);
        } else {
          URL.revokeObjectURL(createdBlobUrl);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted && err?.name !== 'AbortError') {
          setAudioLoadError(true);
        }
      });

    return () => {
      controller.abort();
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [activeAudioUrl]);

  // Decode actual audio waveform once per track to detect real BPM, bass drops & beat-aligned cuts
  useEffect(() => {
    if (!audioFile && !resolvedPreviewAudioUrl) {
      setDecodedAudioBuffer(null);
      return;
    }
    const controller = new AbortController();
    const audioSourceKey = audioFile
      ? `file:${audioFile.name}:${audioFile.size}`
      : `url:${resolvedPreviewAudioUrl}`;

    void decodeAudioForAnalysis(audioFile, resolvedPreviewAudioUrl, controller.signal).then((buf) => {
      if (controller.signal.aborted) return;
      setDecodedAudioBuffer(buf);
      if (buf && autoBpmAppliedKeyRef.current !== audioSourceKey) {
        const probeDur = Math.max(8, Math.min(24, Math.round(buf.duration || 12)));
        const probeMap = analyzeAudioBeatMap(buf, probeDur, 4, 124);
        if (probeMap?.estimatedBpm) {
          autoBpmAppliedKeyRef.current = audioSourceKey;
          setBpm(probeMap.estimatedBpm);
        }
      }
    });

    return () => {
      controller.abort();
    };
  }, [audioFile, resolvedPreviewAudioUrl]);

  // Compute beat-synced cut points whenever audio buffer, duration, slot count, or BPM updates
  useEffect(() => {
    setBeatMap(analyzeAudioBeatMap(decodedAudioBuffer, durationSec, slots.length, bpm));
  }, [decodedAudioBuffer, durationSec, slots.length, bpm]);

  // Unified audio playback controller: uses gapless Web Audio AudioBuffer once decoded & unlocked,
  // streams <audio> immediately without interrupting active playback, and falls back to BeatSynth.
  useEffect(() => {
    if (!synthRef.current) synthRef.current = new BeatSynth();
    const synth = synthRef.current;
    const el = audioElRef.current;

    if (!playing || !soundOn || rendering || document.hidden) {
      audioAllowedRef.current = false;
      el?.pause();
      synth.stop();
      return;
    }

    audioAllowedRef.current = true;
    void synth.unlock();

    // Priority 1: Gapless Web Audio PCM loop (eliminates MP4 streaming/looping cutouts completely)
    if (decodedAudioBuffer && synth.isUnlocked()) {
      el?.pause();
      if (synth.startBuffer(decodedAudioBuffer, timeRef.current)) {
        return;
      }
    }

    // Priority 2: HTMLAudioElement streaming (or local blob) while decoding or waiting for Web Audio unlock
    if (streamAudioUrl && !audioLoadError && el) {
      if (synth.getMode() === 'buffer') {
        synth.stop();
      }
      el.muted = false;
      el.loop = true;

      const sameTrack = loadedAudioKeyRef.current === audioTrackKey;
      const needSrcAssign =
        !sameTrack ||
        !el.getAttribute('src') ||
        (el.paused && Boolean(cachedAudioBlobUrl) && loadedAudioSrcRef.current !== cachedAudioBlobUrl);

      if (needSrcAssign) {
        loadedAudioKeyRef.current = audioTrackKey;
        loadedAudioSrcRef.current = streamAudioUrl;
        el.src = streamAudioUrl;
        el.load();
      }

      if (el.paused) {
        if (el.readyState >= 1) {
          const dur =
            el.duration && Number.isFinite(el.duration) && el.duration > 0
              ? el.duration
              : renderOptionsRef.current.durationSec;
          const targetTime = timeRef.current % Math.max(1, dur);
          if (Math.abs(el.currentTime - targetTime) > 0.5) {
            try {
              el.currentTime = targetTime;
            } catch {
              // ignore seek before metadata
            }
          }
        }
        void el
          .play()
          .then(() => {
            if (!audioAllowedRef.current) {
              el.pause();
            } else if (synth.getMode() === 'synth') {
              synth.stop();
            }
          })
          .catch(() => {
            // Autoplay blocked prior to first user gesture or stream still buffering
          });
      }
      return;
    }

    // Priority 3: Built-in BeatSynth when no external audio exists or remote track failed to load
    el?.pause();
    synth.start(bpm, motionStyle);
  }, [
    playing,
    soundOn,
    rendering,
    audioTrackKey,
    streamAudioUrl,
    cachedAudioBlobUrl,
    decodedAudioBuffer,
    audioLoadError,
    bpm,
    motionStyle,
  ]);

  // Strict unmount-only cleanup so changing custom audio files never kills playback
  useEffect(() => {
    return () => {
      stopAllAudio(true);
      synthRef.current?.dispose();
      synthRef.current = null;
      abortRenderRef.current?.abort();
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
    };
  }, [stopAllAudio]);

  useEffect(() => {
    return () => {
      if (exportResult?.url) URL.revokeObjectURL(exportResult.url);
    };
  }, [exportResult]);

  const handleBatchUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingPhotos(true);
    setRenderError('');
    try {
      const urls = await Promise.all(
        files.slice(0, 8).map((file) =>
          compressImageFileToDataUrl(file, { maxDim: 1280, quality: 0.85, maxBytes: 900 * 1024 })
        )
      );
      setSlots((prev) => {
        const next = [...prev];
        urls.forEach((src, i) => {
          if (i < next.length) {
            next[i] = {
              ...next[i],
              src,
              isUserPhoto: true,
              label: files[i]?.name?.slice(0, 18) || `Foto ${i + 1}`,
            };
          } else {
            next.push({
              id: `slot_${Date.now()}_${i}`,
              src,
              isUserPhoto: true,
              label: files[i]?.name?.slice(0, 18) || `Foto ${i + 1}`,
              transform: { zoom: 1, offsetX: 0, offsetY: 0 },
              clipSpec: buildDefaultClipSpec(template, i, Math.max(next.length + 1, urls.length)),
            });
          }
        });
        return next;
      });
      setSelectedSlotIdx(0);
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : 'Gagal membaca foto yang dipilih.');
    } finally {
      pickingFileRef.current = false;
      wasPlayingBeforePickerRef.current = false;
      setUploadingPhotos(false);
      if (batchFileRef.current) batchFileRef.current.value = '';
    }
  };

  const handleSingleSlotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      pickingFileRef.current = false;
      return;
    }
    setUploadingPhotos(true);
    setRenderError('');
    try {
      const src = await compressImageFileToDataUrl(file, {
        maxDim: 1280,
        quality: 0.85,
        maxBytes: 900 * 1024,
      });
      const idx = replacingIdxRef.current;
      setSlots((prev) =>
        prev.map((s, i) =>
          i === idx
            ? { ...s, src, isUserPhoto: true, label: file.name.slice(0, 18) || `Foto ${i + 1}` }
            : s
        )
      );
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : 'Gagal mengganti foto.');
    } finally {
      pickingFileRef.current = false;
      wasPlayingBeforePickerRef.current = false;
      setUploadingPhotos(false);
      if (singleFileRef.current) singleFileRef.current.value = '';
    }
  };

  const handleMoveSlot = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    setSlots((prev) => {
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
    setSelectedSlotIdx(target);
  };

  const handleAddSlot = () => {
    if (slots.length >= 8) return;
    const fallback = template.previewImage || FALLBACK_PREVIEW_BY_STYLE[template.motionStyle];
    setSlots((prev) => [
      ...prev,
      {
        id: `slot_add_${Date.now()}`,
        src: fallback,
        isUserPhoto: false,
        label: `Foto ${prev.length + 1}`,
        transform: { zoom: 1, offsetX: 0, offsetY: 0 },
        clipSpec: buildDefaultClipSpec(template, prev.length, prev.length + 1),
      },
    ]);
  };

  const handleRemoveSlot = (idx: number) => {
    if (slots.length <= 2) return;
    setSlots((prev) => prev.filter((_, i) => i !== idx));
    setSelectedSlotIdx((cur) => Math.max(0, Math.min(cur, slots.length - 2)));
  };

  const handleUpdateTransform = (patch: Partial<SlotTransform>) => {
    setSlots((prev) =>
      prev.map((s, i) => (i === selectedSlotIdx ? { ...s, transform: { ...s.transform, ...patch } } : s))
    );
  };

  const handleUpdateClipSpec = (patch: Partial<TemplateClipSpec>) => {
    setSlots((prev) =>
      prev.map((s, i) => (i === selectedSlotIdx ? { ...s, clipSpec: { ...s.clipSpec, ...patch } } : s))
    );
  };

  const handleAudioPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    pickingFileRef.current = false;
    wasPlayingBeforePickerRef.current = false;
    const file = e.target.files?.[0];
    if (!file) return;
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    const nextUrl = URL.createObjectURL(file);
    loadedAudioKeyRef.current = '';
    loadedAudioSrcRef.current = '';
    setAudioLoadError(false);
    setAudioFile(file);
    setAudioUrl(nextUrl);
    setPlaying(true);
    setSoundOn(true);
    if (audioFileRef.current) audioFileRef.current.value = '';
  };

  const handleXmlPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    pickingFileRef.current = false;
    wasPlayingBeforePickerRef.current = false;
    const file = e.target.files?.[0];
    if (!file) return;
    setRenderError('');
    try {
      const xmlText = await file.text();
      const parsed = parseAlightMotionXml(xmlText);
      if (!parsed) {
        setRenderError('File XML tidak valid atau bukan preset Alight Motion.');
        return;
      }
      setXmlPreset(parsed);
      setDurationSec(parsed.durationSec);
      const targetCount = Math.max(2, Math.min(8, parsed.clips.length || slots.length));
      const fallback = template.previewImage || FALLBACK_PREVIEW_BY_STYLE[template.motionStyle];
      setSlots((prev) => {
        if (prev.length === targetCount) return prev;
        if (prev.length > targetCount && prev.every((s) => !s.isUserPhoto)) {
          return prev.slice(0, targetCount);
        }
        if (prev.length < targetCount) {
          return [
            ...prev,
            ...Array.from({ length: targetCount - prev.length }, (_, k) => ({
              id: `slot_xml_${Date.now()}_${k}`,
              src: fallback,
              isUserPhoto: false,
              label: `Foto ${prev.length + k + 1}`,
              transform: { zoom: 1, offsetX: 0, offsetY: 0 },
              clipSpec: buildDefaultClipSpec(template, prev.length + k, targetCount),
            })),
          ];
        }
        return prev;
      });
      setSelectedSlotIdx(0);
      timeRef.current = 0;
      setCurrentTime(0);
      setPlaying(true);
    } catch {
      setRenderError('Gagal membaca file preset .XML Alight Motion.');
    } finally {
      if (xmlFileRef.current) xmlFileRef.current.value = '';
    }
  };

  const handleScrub = (nextSec: number) => {
    timeRef.current = nextSec;
    setCurrentTime(nextSec);
    if (decodedAudioBuffer && synthRef.current?.getMode() === 'buffer') {
      synthRef.current.seekBuffer(decodedAudioBuffer, nextSec);
    }
    if (audioElRef.current && audioElRef.current.getAttribute('src')) {
      const dur =
        audioElRef.current.duration && Number.isFinite(audioElRef.current.duration)
          ? audioElRef.current.duration
          : durationSec;
      try {
        audioElRef.current.currentTime = nextSec % Math.max(1, dur);
      } catch {
        // ignore seek before metadata
      }
    }
  };

  const handleRestartPreviewFromStart = () => {
    unlockAudioOnGesture();
    handleScrub(0);
    setPlaying(true);
    setSoundOn(true);
  };

  const handleExportVideo = useCallback(async () => {
    setRenderError('');
    setExportResult((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
    setRendering(true);
    setRenderPct(1);
    setRenderLabel('Menyiapkan foto...');
    setPlaying(false);
    synthRef.current?.stop();

    const controller = new AbortController();
    abortRenderRef.current = controller;

    try {
      const effectiveQuality: ExportQualityId = !hasPlatformVip && quality !== '540p' ? '540p' : quality;
      const dims = ASPECT_RATIO_RESOLUTIONS[aspectRatio][effectiveQuality];
      const loaded = await Promise.all(
        slots.map(async (s) => {
          const img = await loadImageElement(s.src).catch(() =>
            loadImageElement(FALLBACK_PREVIEW_BY_STYLE[template.motionStyle])
          );
          return {
            img,
            transform: s.transform,
            cropRect: detectLetterboxBounds(img),
            isUserPhoto: s.isUserPhoto,
          };
        })
      );

      const res = await exportTemplateVideo({
        width: dims[0],
        height: dims[1],
        fps,
        images: loaded,
        options: {
          motionStyle,
          filter,
          bpm,
          beatIntensity,
          durationSec,
          aspectRatio,
          overlayTitle,
          overlaySubtitle,
          showTextOverlay,
          showWatermark,
          platformEngine: template.platform,
          beatMap,
          xmlPreset,
          clipSpecs: slots.map((s) => s.clipSpec),
          showEmptySlotTags: false,
        },
        customAudioFile: audioFile,
        previewAudioUrl: !audioFile && useDetectedAudio && template.previewAudioUrl ? template.previewAudioUrl : undefined,
        onProgress: (pct, label) => {
          setRenderPct(pct);
          setRenderLabel(label);
        },
        signal: controller.signal,
      });

      const url = URL.createObjectURL(res.blob);
      const slug = template.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32);
      const fileName = `vortex-motion-${slug || 'video'}-${Date.now().toString().slice(-4)}.${res.extension}`;
      setExportResult({ result: res, url, fileName });

      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setRenderError('Proses render dibatalkan.');
      } else {
        setRenderError(err instanceof Error ? err.message : 'Gagal membuat video MP4.');
      }
    } finally {
      setRendering(false);
      abortRenderRef.current = null;
    }
  }, [
    aspectRatio,
    audioFile,
    beatIntensity,
    beatMap,
    bpm,
    durationSec,
    filter,
    fps,
    hasPlatformVip,
    motionStyle,
    overlaySubtitle,
    overlayTitle,
    quality,
    showTextOverlay,
    showWatermark,
    slots,
    template,
    useDetectedAudio,
    xmlPreset,
  ]);

  const handleShareVideo = async () => {
    if (!exportResult) return;
    try {
      const file = new File([exportResult.result.blob], exportResult.fileName, {
        type: exportResult.result.mimeType,
      });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: template.title,
          text: 'Dibuat dengan Vortex Motion',
        });
      }
    } catch {
      // User canceled share dialog
    }
  };

  const activeSlot = slots[selectedSlotIdx];
  const audioDisplayLabel = audioFile
    ? audioFile.name
    : useDetectedAudio && template.previewAudioUrl
      ? template.musicTitle || 'Asli'
      : 'Beat Studio';

  const progressPct = durationSec > 0 ? Math.min(100, Math.max(0, (currentTime / durationSec) * 100)) : 0;

  // Reusable sub-panels styled consistently with CapCut (dark) or Alight Motion (light)
  const renderSlotEditPanel = () => (
    <div className="space-y-3">
      {activeSlot && (
        <div
          className={`rounded-xl p-3 space-y-3 ${
            isAM
              ? 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#0A0A0A]'
              : 'bg-[#18181D] border border-white/10 text-white'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold truncate">
              Klip {selectedSlotIdx + 1} · {activeSlot.label}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  replacingIdxRef.current = selectedSlotIdx;
                  singleFileRef.current?.click();
                }}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                  isAM
                    ? 'bg-[#F5B82E] text-[#0A0A0A] hover:bg-[#e5a820]'
                    : 'bg-[#00D1D8] text-[#0A0A0A] hover:bg-[#00bcc2]'
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{activeSlot.isUserPhoto ? 'Ganti Foto' : 'Pasang Foto'}</span>
              </button>
              <button
                type="button"
                disabled={selectedSlotIdx === 0}
                onClick={() => handleMoveSlot(selectedSlotIdx, -1)}
                className={`p-1.5 rounded-lg border cursor-pointer disabled:opacity-35 ${
                  isAM ? 'border-[#CBD5E1] bg-white text-[#0A0A0A]' : 'border-white/15 bg-white/5 text-white'
                }`}
                title="Geser kiri"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={selectedSlotIdx === slots.length - 1}
                onClick={() => handleMoveSlot(selectedSlotIdx, 1)}
                className={`p-1.5 rounded-lg border cursor-pointer disabled:opacity-35 ${
                  isAM ? 'border-[#CBD5E1] bg-white text-[#0A0A0A]' : 'border-white/15 bg-white/5 text-white'
                }`}
                title="Geser kanan"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              {slots.length > 2 && (
                <button
                  type="button"
                  onClick={() => handleRemoveSlot(selectedSlotIdx)}
                  className="p-1.5 rounded-lg bg-[#D61F26]/15 text-[#EF4444] border border-[#EF4444]/30 cursor-pointer"
                  title="Hapus klip"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-[11px] font-mono">
            <label className="space-y-1">
              <span className="flex justify-between opacity-80">
                <span>Zoom</span>
                <span className="tabular-nums">{activeSlot.transform.zoom.toFixed(2)}x</span>
              </span>
              <input
                type="range"
                min={1}
                max={2}
                step={0.05}
                value={activeSlot.transform.zoom}
                onChange={(e) => handleUpdateTransform({ zoom: Number(e.target.value) })}
                className={`w-full ${isAM ? 'accent-[#F5B82E]' : 'accent-[#00D1D8]'}`}
              />
            </label>
            <label className="space-y-1">
              <span className="flex justify-between opacity-80">
                <span>Geser X</span>
                <span className="tabular-nums">{Math.round(activeSlot.transform.offsetX * 100)}%</span>
              </span>
              <input
                type="range"
                min={-0.5}
                max={0.5}
                step={0.05}
                value={activeSlot.transform.offsetX}
                onChange={(e) => handleUpdateTransform({ offsetX: Number(e.target.value) })}
                className={`w-full ${isAM ? 'accent-[#F5B82E]' : 'accent-[#00D1D8]'}`}
              />
            </label>
            <label className="space-y-1">
              <span className="flex justify-between opacity-80">
                <span>Geser Y</span>
                <span className="tabular-nums">{Math.round(activeSlot.transform.offsetY * 100)}%</span>
              </span>
              <input
                type="range"
                min={-0.5}
                max={0.5}
                step={0.05}
                value={activeSlot.transform.offsetY}
                onChange={(e) => handleUpdateTransform({ offsetY: Number(e.target.value) })}
                className={`w-full ${isAM ? 'accent-[#F5B82E]' : 'accent-[#00D1D8]'}`}
              />
            </label>
          </div>

          {/* Per-Clip CapCut / Alight Motion Motion, Transition, Layers & Duration Controls */}
          <div className={`pt-2.5 border-t space-y-2.5 ${isAM ? 'border-[#E2E8F0]' : 'border-white/10'}`}>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <label className="space-y-1">
                <span className="block font-bold opacity-80">Gerak Klip {selectedSlotIdx + 1}</span>
                <select
                  value={activeSlot.clipSpec.motionPreset}
                  onChange={(e) => handleUpdateClipSpec({ motionPreset: e.target.value as ClipMotionPreset })}
                  className={`w-full px-2 py-1.5 rounded-lg border font-semibold outline-none cursor-pointer ${
                    isAM ? 'bg-white border-[#CBD5E1] text-[#0A0A0A]' : 'bg-[#0D0D0F] border-white/15 text-white'
                  }`}
                >
                  {CLIP_MOTION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block font-bold opacity-80">Transisi Masuk</span>
                <select
                  value={activeSlot.clipSpec.transitionIn}
                  onChange={(e) => handleUpdateClipSpec({ transitionIn: e.target.value as ClipTransitionIn })}
                  className={`w-full px-2 py-1.5 rounded-lg border font-semibold outline-none cursor-pointer ${
                    isAM ? 'bg-white border-[#CBD5E1] text-[#0A0A0A]' : 'bg-[#0D0D0F] border-white/15 text-white'
                  }`}
                >
                  {CLIP_TRANSITION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { key: 'hasMirrorTiles', label: 'Tiles Mirror' },
                  { key: 'hasMotionBlur', label: 'Motion Blur' },
                  { key: 'hasShake', label: 'Shake' },
                  { key: 'hasFlash', label: 'Flash' },
                  { key: 'hasRgbSplit', label: 'RGB Split' },
                ] as const
              ).map((fx) => {
                const enabled = activeSlot.clipSpec[fx.key];
                return (
                  <button
                    key={fx.key}
                    type="button"
                    onClick={() => handleUpdateClipSpec({ [fx.key]: !enabled })}
                    className={`px-2 py-1 rounded-md text-[10px] font-bold border cursor-pointer transition-colors ${
                      enabled
                        ? isAM
                          ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                          : 'bg-[#00D1D8] text-[#0A0A0A] border-[#00D1D8]'
                        : isAM
                          ? 'bg-white text-[#64748B] border-[#CBD5E1]'
                          : 'bg-white/5 text-white/60 border-white/15'
                    }`}
                  >
                    {fx.label}
                  </button>
                );
              })}
            </div>

            <label className="space-y-1 block font-mono text-[11px]">
              <span className="flex justify-between opacity-80">
                <span>Durasi Relatif Klip</span>
                <span className="tabular-nums">{activeSlot.clipSpec.durationSec.toFixed(1)}s</span>
              </span>
              <input
                type="range"
                min={0.5}
                max={6.0}
                step={0.1}
                value={activeSlot.clipSpec.durationSec}
                onChange={(e) => handleUpdateClipSpec({ durationSec: Number(e.target.value) })}
                className={`w-full ${isAM ? 'accent-[#F5B82E]' : 'accent-[#00D1D8]'}`}
              />
            </label>
          </div>
        </div>
      )}

      {(template.effectTags?.length || template.musicTitle) && (
        <div
          className={`rounded-xl px-3 py-2.5 text-[11px] flex flex-wrap items-center justify-between gap-2 ${
            isAM
              ? 'bg-[#FFFBEB] border border-[#FDE68A] text-[#0A0A0A]'
              : 'bg-white/5 border border-white/10 text-[#DCDAD2]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Sparkles className={`w-3.5 h-3.5 ${isAM ? 'text-[#D97706]' : 'text-[#00D1D8]'}`} />
            <span>
              Efek {PLATFORM_LABELS[template.platform]} · {aspectRatio} · {bpm} BPM
              {template.effectTags && template.effectTags.length > 0
                ? ` · ${template.effectTags.slice(0, 3).join(', ')}`
                : ''}
            </span>
          </span>
        </div>
      )}
    </div>
  );

  const renderAudioPanel = () => (
    <div
      className={`rounded-xl p-3.5 space-y-3 ${
        isAM ? 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#0A0A0A]' : 'bg-[#18181D] border border-white/10 text-white'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Music className={`w-4 h-4 shrink-0 ${isAM ? 'text-[#D97706]' : 'text-[#00D1D8]'}`} />
          <div className="text-xs font-semibold truncate">
            {audioFile
              ? `MP3: ${audioFile.name}`
              : useDetectedAudio && template.previewAudioUrl
                ? `Musik Asli: ${template.musicTitle || 'Audio Terdeteksi'}`
                : 'Audio Beat Studio Otomatis'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            unlockAudioOnGesture();
            setSoundOn((s) => !s);
          }}
          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer shrink-0 ${
            soundOn
              ? 'bg-[#0F7B53] text-white'
              : isAM
                ? 'bg-[#E2E8F0] text-[#0A0A0A]'
                : 'bg-white/10 text-white'
          }`}
        >
          {soundOn ? 'Suara ON' : 'Suara OFF'}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!audioFile && template.previewAudioUrl && (
          <button
            type="button"
            onClick={() => {
              unlockAudioOnGesture();
              setAudioLoadError(false);
              setUseDetectedAudio((u) => !u);
            }}
            className={`px-3 py-2 rounded-lg text-xs font-bold cursor-pointer border ${
              useDetectedAudio
                ? isAM
                  ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                  : 'bg-[#00D1D8] text-[#0A0A0A] border-[#00D1D8]'
                : isAM
                  ? 'bg-white text-[#0A0A0A] border-[#CBD5E1]'
                  : 'bg-white/5 text-white border-white/15'
            }`}
          >
            {useDetectedAudio ? 'Pakai Suara Asli' : 'Aktifkan Suara Asli'}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            pickingFileRef.current = true;
            audioFileRef.current?.click();
          }}
          className={`px-3 py-2 rounded-lg text-xs font-bold cursor-pointer border ${
            isAM ? 'bg-white text-[#0A0A0A] border-[#CBD5E1] hover:bg-[#F1F5F9]' : 'bg-white/10 text-white border-white/15 hover:bg-white/15'
          }`}
        >
          {audioFile ? 'Ganti File MP3' : 'Pilih Musik MP3 Sendiri'}
        </button>
        {audioFile && (
          <button
            type="button"
            onClick={() => {
              unlockAudioOnGesture();
              if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
              loadedAudioKeyRef.current = '';
              loadedAudioSrcRef.current = '';
              setAudioLoadError(false);
              setAudioUrl('');
              setAudioFile(null);
            }}
            className="px-2.5 py-2 rounded-lg text-xs font-bold bg-[#D61F26]/15 text-[#EF4444] border border-[#EF4444]/30 cursor-pointer"
          >
            Reset Musik
          </button>
        )}
      </div>
    </div>
  );

  const renderTeksEfekPanel = () => (
    <div className="space-y-3">
      {/* Alight Motion XML Preset Importer */}
      {isAM && (
        <div className="rounded-xl p-3 space-y-2 bg-[#FFFBEB] border border-[#FDE68A] text-[#0A0A0A]">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#92400E]">
                Preset XML Alight Motion
              </div>
              <div className="text-xs font-semibold truncate">
                {xmlPreset
                  ? `${xmlPreset.title} (${xmlPreset.clips.length} klip · ${xmlPreset.durationSec}d)`
                  : 'Pakai file .xml Alight Motion asli (Tiles, Curve, Swing)'}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => xmlFileRef.current?.click()}
                className="px-2.5 py-1.5 rounded-lg bg-[#0A0A0A] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3 h-3 text-[#F5B82E]" />
                <span>{xmlPreset ? 'Ganti .XML' : 'Import .XML'}</span>
              </button>
              {xmlPreset && (
                <button
                  type="button"
                  onClick={() => setXmlPreset(null)}
                  aria-label="Hapus preset XML"
                  className="p-1.5 rounded-lg bg-white border border-[#FDE68A] text-[#92400E] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Motion Style */}
      <div
        className={`rounded-xl p-3 space-y-2 ${
          isAM ? 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#0A0A0A]' : 'bg-[#18181D] border border-white/10 text-white'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-[11px] font-bold uppercase tracking-wide opacity-75">Gaya Gerak &amp; Transisi</div>
          {beatMap && beatMap.beatTimes.length > 0 && (
            <span
              className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded ${
                isAM ? 'bg-[#FEF3C7] text-[#92400E]' : 'bg-[#00D1D8]/15 text-[#00D1D8]'
              }`}
            >
              Sinkron Beat · {beatMap.estimatedBpm} BPM
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {MOTION_STYLE_OPTIONS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMotionStyle(m.id)}
              className={`p-2 rounded-lg text-left border cursor-pointer transition-colors ${
                motionStyle === m.id
                  ? isAM
                    ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                    : 'bg-[#00D1D8] text-[#0A0A0A] border-[#00D1D8]'
                  : isAM
                    ? 'bg-white text-[#0A0A0A] border-[#E2E8F0]'
                    : 'bg-white/5 text-white border-white/10 hover:bg-white/10'
              }`}
            >
              <div className="font-bold text-xs">{m.label}</div>
              <div className="text-[10px] opacity-75 line-clamp-1">{m.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Filter & Beat */}
      <div
        className={`rounded-xl p-3 space-y-2.5 ${
          isAM ? 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#0A0A0A]' : 'bg-[#18181D] border border-white/10 text-white'
        }`}
      >
        <div className="text-[11px] font-bold uppercase tracking-wide opacity-75">Filter Warna</div>
        <div className="flex flex-wrap gap-1.5">
          {FILTER_PRESETS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                filter === f.id
                  ? isAM
                    ? 'bg-[#F5B82E] text-[#0A0A0A] border-[#F5B82E]'
                    : 'bg-[#00D1D8] text-[#0A0A0A] border-[#00D1D8]'
                  : isAM
                    ? 'bg-white text-[#0A0A0A] border-[#E2E8F0]'
                    : 'bg-white/5 text-white border-white/10'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1 font-mono text-[11px]">
          <label className="space-y-1">
            <span className="flex justify-between font-bold">
              <span>BPM Beat</span>
              <span className="tabular-nums">{bpm}</span>
            </span>
            <input
              type="range"
              min={70}
              max={160}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              className={`w-full ${isAM ? 'accent-[#F5B82E]' : 'accent-[#00D1D8]'}`}
            />
          </label>
          <label className="space-y-1">
            <span className="flex justify-between font-bold">
              <span>Guncangan</span>
              <span className="tabular-nums">{Math.round(beatIntensity * 100)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.1}
              value={beatIntensity}
              onChange={(e) => setBeatIntensity(Number(e.target.value))}
              className={`w-full ${isAM ? 'accent-[#F5B82E]' : 'accent-[#00D1D8]'}`}
            />
          </label>
        </div>
      </div>

      {/* Overlay Text */}
      <div
        className={`rounded-xl p-3 space-y-2 ${
          isAM ? 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#0A0A0A]' : 'bg-[#18181D] border border-white/10 text-white'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wide opacity-75">Teks Judul di Video</span>
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={showTextOverlay}
              onChange={(e) => setShowTextOverlay(e.target.checked)}
              className={isAM ? 'accent-[#F5B82E]' : 'accent-[#00D1D8]'}
            />
            <span>Tampilkan</span>
          </label>
        </div>
        {showTextOverlay && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={overlayTitle}
              maxLength={28}
              onChange={(e) => setOverlayTitle(e.target.value)}
              placeholder="Judul utama..."
              className={`px-3 py-2 rounded-lg text-xs font-bold border outline-none ${
                isAM ? 'bg-white border-[#CBD5E1] text-[#0A0A0A]' : 'bg-[#0D0D0F] border-white/15 text-white'
              }`}
            />
            <input
              type="text"
              value={overlaySubtitle}
              maxLength={36}
              onChange={(e) => setOverlaySubtitle(e.target.value)}
              placeholder="Subjudul..."
              className={`px-3 py-2 rounded-lg text-xs font-mono border outline-none ${
                isAM ? 'bg-white border-[#CBD5E1] text-[#0A0A0A]' : 'bg-[#0D0D0F] border-white/15 text-white'
              }`}
            />
          </div>
        )}
        <label className="inline-flex items-center gap-2 text-[11px] opacity-80 cursor-pointer pt-0.5">
          <input
            type="checkbox"
            checked={showWatermark}
            onChange={(e) => setShowWatermark(e.target.checked)}
            className={isAM ? 'accent-[#F5B82E]' : 'accent-[#00D1D8]'}
          />
          <span>Tambahkan label kecil Vortex Motion di sudut</span>
        </label>
      </div>
    </div>
  );

  const renderExportPanel = () => (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs font-bold ${isAM ? 'text-[#0A0A0A]' : 'text-white'}`}>
          Resolusi Ekspor ({aspectRatio} Otomatis)
        </span>
        <span
          className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded inline-flex items-center gap-1 ${
            hasPlatformVip
              ? 'bg-[#0F7B53] text-white'
              : isAM
                ? 'bg-[#FEF3C7] text-[#92400E]'
                : 'bg-white/10 text-[#FACC15]'
          }`}
        >
          <Crown className="w-3 h-3" />
          <span>
            {hasPlatformVip ? `VIP ${PLATFORM_LABELS[template.platform].toUpperCase()} AKTIF` : 'GRATIS (540p)'}
          </span>
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {EXPORT_QUALITY_OPTIONS.map((opt) => {
          const locked = opt.vip && !hasPlatformVip;
          const selected = quality === opt.id && !locked;
          const dims = ASPECT_RATIO_RESOLUTIONS[aspectRatio][opt.id];
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                if (locked) {
                  setVipPromptQuality(opt.id);
                  return;
                }
                setVipPromptQuality(null);
                setQuality(opt.id);
              }}
              className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                selected
                  ? isAM
                    ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                    : 'bg-[#00D1D8] text-[#0A0A0A] border-[#00D1D8]'
                  : isAM
                    ? 'bg-[#F8FAFC] text-[#0A0A0A] border-[#E2E8F0] hover:bg-[#F1F5F9]'
                    : 'bg-[#18181D] text-white border-white/10 hover:bg-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-bold text-xs sm:text-sm">
                  {opt.label} ({opt.tierLabel})
                </span>
                {opt.vip && (
                  <span
                    className={`font-mono text-[9px] font-bold px-1.5 py-0.5 rounded inline-flex items-center gap-0.5 ${
                      locked
                        ? 'bg-[#D61F26] text-white'
                        : selected && !isAM
                          ? 'bg-[#0A0A0A] text-white'
                          : 'bg-[#F5B82E] text-[#0A0A0A]'
                    }`}
                  >
                    {locked && <Lock className="w-2.5 h-2.5" />}
                    <span>VIP</span>
                  </span>
                )}
              </div>
              <div className="text-[11px] font-mono opacity-75 mt-0.5 tabular-nums">
                {dims.join(' × ')} · {opt.vip ? (locked ? 'Khusus VIP' : 'Tajam') : 'Gratis'}
              </div>
            </button>
          );
        })}
      </div>

      {vipPromptQuality && !hasPlatformVip && (
        <div className="rounded-xl border border-[#D61F26] bg-[#FEE2E2] text-[#7F1D1D] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-xs leading-snug">
            {hasOppositePlatformOnly ? (
              <>
                Akun Anda saat ini hanya aktif <strong>{template.platform === 'capcut' ? 'VIP Alight Motion' : 'VIP Template CapCut'}</strong>. Untuk ekspor <strong>{PLATFORM_LABELS[template.platform]}</strong> {vipPromptQuality}, diperlukan <strong>{requiredVipPackageLabel}</strong>.
              </>
            ) : (
              <>
                <strong>Resolusi {vipPromptQuality}</strong> memerlukan <strong>{requiredVipPackageLabel}</strong>.
              </>
            )}
          </div>
          {onOpenUpgradeVip && (
            <button
              type="button"
              onClick={onOpenUpgradeVip}
              className="px-3 py-2 rounded-lg bg-[#D61F26] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Upgrade VIP</span>
            </button>
          )}
        </div>
      )}

      <div
        className={`rounded-xl p-3 space-y-2.5 font-mono text-xs ${
          isAM ? 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#0A0A0A]' : 'bg-[#18181D] border border-white/10 text-white'
        }`}
      >
        <div className="space-y-1.5">
          <span className="font-bold block text-[11px]">Frame Rate (30 – 120 FPS)</span>
          <div className="grid grid-cols-5 gap-1.5">
            {EXPORT_FPS_OPTIONS.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setFps(val)}
                className={`py-1.5 rounded-lg border font-bold cursor-pointer text-[11px] tabular-nums ${
                  fps === val
                    ? isAM
                      ? 'bg-[#F5B82E] text-[#0A0A0A] border-[#F5B82E]'
                      : 'bg-[#00D1D8] text-[#0A0A0A] border-[#00D1D8]'
                    : isAM
                      ? 'bg-white text-[#0A0A0A] border-[#E2E8F0]'
                      : 'bg-white/5 text-white border-white/10'
                }`}
              >
                {val}
              </button>
            ))}
          </div>
        </div>
        <label className="space-y-1 block pt-1">
          <span className="flex justify-between font-bold text-[11px]">
            <span>Durasi Video</span>
            <span className="tabular-nums">{durationSec} detik</span>
          </span>
          <input
            type="range"
            min={6}
            max={24}
            step={1}
            value={durationSec}
            onChange={(e) => setDurationSec(Number(e.target.value))}
            className={`w-full ${isAM ? 'accent-[#F5B82E]' : 'accent-[#00D1D8]'}`}
          />
        </label>
      </div>

      {rendering ? (
        <div
          className={`rounded-xl p-3.5 space-y-2.5 border ${
            isAM ? 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0A0A0A]' : 'bg-[#18181D] border-white/15 text-white'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-mono font-bold">
            <span>{renderLabel}</span>
            <span className={`tabular-nums ${isAM ? 'text-[#D97706]' : 'text-[#00D1D8]'}`}>{renderPct}%</span>
          </div>
          <div className={`w-full h-2.5 rounded-full overflow-hidden ${isAM ? 'bg-[#E2E8F0]' : 'bg-white/10'}`}>
            <div
              className={`h-full transition-[width] duration-150 ${isAM ? 'bg-[#F5B82E]' : 'bg-[#00D1D8]'}`}
              style={{ width: `${renderPct}%` }}
            />
          </div>
          <button
            type="button"
            onClick={() => abortRenderRef.current?.abort()}
            className={`w-full py-2 rounded-lg text-xs font-bold cursor-pointer border ${
              isAM ? 'border-[#CBD5E1] text-[#0A0A0A] bg-white' : 'border-white/15 text-white bg-white/5'
            }`}
          >
            Batalkan Render
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <button
            type="button"
            onClick={handleRestartPreviewFromStart}
            className={`w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer border min-h-[42px] ${
              isAM
                ? 'bg-white text-[#0A0A0A] border-[#CBD5E1] hover:bg-[#F8FAFC]'
                : 'bg-white/5 text-white border-white/15 hover:bg-white/10'
            }`}
          >
            <Play className={`w-3.5 h-3.5 ${isAM ? 'text-[#0F7B53]' : 'text-[#00D1D8]'}`} />
            <span>Putar dari 0s + Suara Sebelum Ekspor</span>
          </button>
          <button
            type="button"
            onClick={handleExportVideo}
            className={`w-full py-3.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer min-h-[48px] ${
              isAM
                ? 'bg-[#0A0A0A] hover:bg-[#1E2028] text-white'
                : 'bg-[#00D1D8] hover:bg-[#00bcc2] text-[#0A0A0A]'
            }`}
          >
            <Download className="w-4 h-4" />
            <span>
              Ekspor Video MP4 ({quality} · {fps}fps)
            </span>
          </button>
        </div>
      )}

      {exportResult && (
        <div className="rounded-xl border border-[#0F7B53] bg-[#E9F7F1] text-[#0A0A0A] p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-[#0F7B53] font-bold text-xs sm:text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Video {exportResult.result.extension.toUpperCase()} Siap! ({exportResult.result.actualWidth}×{exportResult.result.actualHeight} · {exportResult.result.actualFps}fps ·{' '}
              {(exportResult.result.blob.size / (1024 * 1024)).toFixed(2)} MB)
            </span>
          </div>
          {exportResult.result.note && (
            <div className="text-[11px] font-medium bg-[#FFF9E6] border border-[#FDE68A] rounded-lg px-2.5 py-1.5">
              {exportResult.result.note}
            </div>
          )}
          <video
            src={exportResult.url}
            controls
            playsInline
            className="w-full max-h-56 bg-black rounded-lg"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <a
              href={exportResult.url}
              download={exportResult.fileName}
              className="py-2.5 rounded-lg bg-[#0A0A0A] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Ulang</span>
            </a>
            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
              <button
                type="button"
                onClick={handleShareVideo}
                className="py-2.5 rounded-lg bg-white border border-[#CBD5E1] text-[#0A0A0A] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Bagikan Video</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
      className="fixed inset-0 z-50 bg-[#0A0A0A]/88 flex items-center justify-center lg:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Editor Template ${template.title}`}
      onClick={rendering ? undefined : handleClose}
    >
      {/* Hidden File Inputs & Always-Mounted Pre-Buffered Audio */}
      <input
        ref={batchFileRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleBatchUpload}
        className="hidden"
      />
      <input
        ref={singleFileRef}
        type="file"
        accept="image/*"
        onChange={handleSingleSlotUpload}
        className="hidden"
      />
      <input
        ref={audioFileRef}
        type="file"
        accept="audio/*"
        onChange={handleAudioPick}
        className="hidden"
      />
      <input
        ref={xmlFileRef}
        type="file"
        accept=".xml,text/xml,application/xml"
        onChange={handleXmlPick}
        className="hidden"
      />
      <audio
        ref={audioElRef}
        preload="auto"
        playsInline
        loop
        onCanPlay={() => {
          const el = audioElRef.current;
          if (
            el &&
            audioAllowedRef.current &&
            playingRef.current &&
            soundOnRef.current &&
            !(decodedAudioBufferRef.current && synthRef.current?.isUnlocked()) &&
            el.paused
          ) {
            void el.play().catch(() => {});
          }
        }}
        onEnded={() => {
          const el = audioElRef.current;
          if (
            el &&
            audioAllowedRef.current &&
            playingRef.current &&
            soundOnRef.current &&
            !(decodedAudioBufferRef.current && synthRef.current?.isUnlocked())
          ) {
            try {
              el.currentTime = 0;
              void el.play().catch(() => {});
            } catch {
              // ignore restart error
            }
          }
        }}
        onError={() => {
          const el = audioElRef.current;
          if (el?.getAttribute('src') && !decodedAudioBufferRef.current && !cachedAudioBlobUrl) {
            setAudioLoadError(true);
          }
        }}
        className="hidden"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 8 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        onPointerDown={unlockAudioOnGesture}
        onClick={(e) => e.stopPropagation()}
        className={`w-full h-[100dvh] lg:h-auto lg:max-w-6xl lg:max-h-[92vh] flex flex-col overflow-hidden lg:rounded-2xl lg:border ${
          isAM
            ? 'bg-[#FFFFFF] text-[#0A0A0A] lg:border-[#E2E8F0] shadow-2xl'
            : 'bg-[#0B0B0E] text-white lg:border-white/15 shadow-2xl'
        }`}
      >
        {/* TOP HEADER BAR */}
        {isAM ? (
          /* Alight Motion "Editor Template" Top Bar */
          <div className="h-14 px-3 sm:px-5 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              disabled={rendering}
              onClick={handleClose}
              aria-label="Kembali"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#0A0A0A] hover:bg-[#F1F5F9] rounded-xl cursor-pointer disabled:opacity-40"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="min-w-0 text-center">
              <h2 className="text-base sm:text-lg font-bold text-[#0A0A0A] truncate">
                Editor Template
              </h2>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onToggleFavorite(template.id)}
                aria-label={isFavorite ? 'Hapus dari tersimpan' : 'Simpan template'}
                className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center cursor-pointer ${
                  isFavorite ? 'text-[#D61F26] bg-[#FEE2E2]' : 'text-[#475569] hover:bg-[#F1F5F9]'
                }`}
              >
                <Bookmark className="w-4 h-4" fill={isFavorite ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                onClick={() => setActivePanel((p) => (p === 'simpan' ? 'klip' : 'simpan'))}
                className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold text-[#0A0A0A] hover:bg-[#F1F5F9] cursor-pointer min-h-[40px] whitespace-nowrap"
              >
                {activePanel === 'simpan' ? 'Kembali Edit' : 'Berikutnya'}
              </button>
            </div>
          </div>
        ) : (
          /* CapCut Dark Studio Top Bar */
          <div className="h-14 px-3 sm:px-5 bg-[#0B0B0E] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              disabled={rendering}
              onClick={handleClose}
              aria-label="Kembali"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-white hover:bg-white/10 rounded-xl cursor-pointer disabled:opacity-40"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <button
              type="button"
              onClick={() => setActivePanel((p) => (p === 'audio' ? 'klip' : 'audio'))}
              className="px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-2 max-w-[190px] sm:max-w-[260px] cursor-pointer min-h-[38px]"
            >
              <Music className="w-3.5 h-3.5 shrink-0 text-[#00D1D8]" />
              <span className="text-white/30">|</span>
              <span className="truncate">{audioDisplayLabel}</span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onToggleFavorite(template.id)}
                aria-label={isFavorite ? 'Hapus dari tersimpan' : 'Simpan template'}
                className={`min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center cursor-pointer ${
                  isFavorite ? 'text-[#00D1D8] bg-white/10' : 'text-white/70 hover:bg-white/10'
                }`}
              >
                <Bookmark className="w-4 h-4" fill={isFavorite ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('simpan')}
                className="px-4 py-2 rounded-lg bg-[#00D1D8] hover:bg-[#00bcc2] text-[#0A0A0A] text-xs sm:text-sm font-bold cursor-pointer min-h-[38px] whitespace-nowrap"
              >
                Ekspor
              </button>
            </div>
          </div>
        )}

        {/* STUDIO BODY */}
        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 overflow-hidden">
          {/* LEFT / MAIN VIEWPORT: Preview + Timeline + Photo Clip Strip */}
          <div className="flex-1 min-h-0 lg:col-span-7 flex flex-col justify-between overflow-y-auto px-3 sm:px-5 py-2.5 sm:py-4 gap-2.5 sm:gap-3">
            {/* Render Error Banner */}
            {renderError && (
              <div className="rounded-xl border border-[#EF4444] bg-[#FEE2E2] text-[#991B1B] px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2 shrink-0">
                <span>{renderError}</span>
                <button
                  type="button"
                  onClick={() => setRenderError('')}
                  className="p-0.5 cursor-pointer"
                  aria-label="Tutup pesan error"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Video Preview Container */}
            <div className="flex-1 min-h-[190px] flex items-center justify-center">
              <div
                onClick={() => {
                  unlockAudioOnGesture();
                  setPlaying((p) => !p);
                }}
                className={`relative cursor-pointer overflow-hidden flex items-center justify-center bg-black ${
                  isAM ? 'rounded-2xl shadow-lg w-full max-w-[340px] lg:max-w-[360px]' : 'rounded-xl'
                } ${
                  aspectRatio === '9:16'
                    ? isAM
                      ? 'aspect-[9/16] max-h-[36dvh] sm:max-h-[42dvh] lg:max-h-[50vh] w-auto'
                      : 'aspect-[9/16] h-[36dvh] sm:h-[44dvh] lg:h-[52vh] max-h-[460px]'
                    : aspectRatio === '1:1'
                      ? 'aspect-square h-[32dvh] sm:h-[38dvh] lg:h-[44vh] max-h-[380px]'
                      : 'aspect-video w-full max-w-[480px]'
                }`}
              >
                <canvas ref={canvasRef} className="w-full h-full block object-contain" />

                {/* Centered Play Overlay when paused (especially clean for AM Screenshot 2) */}
                {!playing && !rendering && (
                  <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                    <div className="w-12 h-12 rounded-full bg-black/55 text-white flex items-center justify-center backdrop-blur-xs">
                      <Play className="w-6 h-6 ml-0.5" fill="currentColor" />
                    </div>
                  </div>
                )}

                {/* Corner Sound Toggle & Automatic Ratio Info */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    unlockAudioOnGesture();
                    setSoundOn((s) => !s);
                  }}
                  aria-label={soundOn ? 'Matikan suara' : 'Nyalakan suara'}
                  className="absolute bottom-2.5 right-2.5 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 cursor-pointer"
                >
                  {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>

                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/60 text-white font-mono text-[10px] font-bold">
                  {aspectRatio}
                </span>

                {rendering && (
                  <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-3 text-center text-white space-y-1.5">
                    <Loader2 className={`w-7 h-7 animate-spin ${isAM ? 'text-[#F5B82E]' : 'text-[#00D1D8]'}`} />
                    <div className="text-base font-bold tabular-nums">{renderPct}%</div>
                    <div className="font-mono text-[11px] text-white/80">{renderLabel}</div>
                  </div>
                )}
              </div>
            </div>

            {/* TIMELINE & PLAYBACK CONTROLS */}
            {isAM ? (
              /* Alight Motion Timeline Scrubber (Screenshot 2: timestamp pill + yellow bar + 00:00:00 / duration) */
              <div className="space-y-1.5 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#1E2028] text-white font-mono text-[11px] font-bold tabular-nums">
                    {formatAMClock(currentTime)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        unlockAudioOnGesture();
                        setPlaying((p) => !p);
                      }}
                      aria-label={playing ? 'Jeda' : 'Putar'}
                      className="px-2.5 py-1 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0A0A0A] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{playing ? 'Jeda' : 'Putar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRestartPreviewFromStart}
                      aria-label="Ulangi dari awal"
                      className="p-1.5 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0A0A0A] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="relative h-5 flex items-center">
                  <div className="w-full h-1.5 bg-[#E5E7EB] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#F5B82E]"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={durationSec}
                    step={0.1}
                    value={currentTime}
                    onChange={(e) => handleScrub(Number(e.target.value))}
                    aria-label="Timeline video"
                    className="absolute inset-0 w-full opacity-0 cursor-pointer"
                  />
                  <div
                    className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-5 rounded bg-[#1E2028] shadow"
                    style={{ left: `${progressPct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between font-mono text-[11px] text-[#64748B] tabular-nums">
                  <span>{formatAMClock(currentTime)}</span>
                  <span>{formatAMClock(durationSec)}</span>
                </div>
              </div>
            ) : (
              /* CapCut Timeline & Edit Row (Screenshot 1: 00:01 | 00:52 — Play — [✂ Edit]) */
              <div className="space-y-1.5 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-mono text-[11px] tabular-nums text-white min-w-[84px]">
                    <span>{formatMMSS(currentTime)}</span>
                    <span className="mx-1.5 text-white/30">|</span>
                    <span className="text-white/50">{formatMMSS(durationSec)}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        unlockAudioOnGesture();
                        setPlaying((p) => !p);
                      }}
                      aria-label={playing ? 'Jeda' : 'Putar'}
                      className="w-11 h-9 rounded-lg flex items-center justify-center text-white hover:bg-white/10 cursor-pointer"
                    >
                      {playing ? <Pause className="w-5 h-5" fill="currentColor" /> : <Play className="w-5 h-5" fill="currentColor" />}
                    </button>
                    <button
                      type="button"
                      onClick={handleRestartPreviewFromStart}
                      aria-label="Putar ulang dari awal"
                      title="Putar ulang dari 0s + Suara"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActivePanel((p) => (p === 'edit' ? 'klip' : 'edit'))}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer min-h-[36px] ${
                      activePanel === 'edit'
                        ? 'bg-[#00D1D8] text-[#0A0A0A] border-[#00D1D8]'
                        : 'bg-white/[0.06] text-white border-white/20 hover:bg-white/10'
                    }`}
                  >
                    <Scissors className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                </div>

                <input
                  type="range"
                  min={0}
                  max={durationSec}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => handleScrub(Number(e.target.value))}
                  aria-label="Timeline video"
                  className="w-full h-1 accent-[#00D1D8] cursor-pointer"
                />
              </div>
            )}

            {/* HORIZONTAL PHOTO SLOT STRIP ("Ganti media" for AM / Clip Strip for CapCut) */}
            <div className="space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-2">
                {isAM ? (
                  <h3 className="text-lg sm:text-xl font-bold text-[#0A0A0A]">Ganti media</h3>
                ) : (
                  <span className="text-[11px] font-medium text-white/75">
                    {userPhotoCount === 0
                      ? `Pilih foto (${slots.length} klip kosong)`
                      : `${userPhotoCount} dari ${slots.length} foto terpasang`}
                  </span>
                )}

                <div className="flex items-center gap-1.5 shrink-0">
                  {isAM && (
                    <button
                      type="button"
                      onClick={() => {
                        pickingFileRef.current = true;
                        xmlFileRef.current?.click();
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer min-h-[34px] border ${
                        xmlPreset
                          ? 'bg-[#FFFBEB] text-[#92400E] border-[#F5B82E]'
                          : 'bg-white text-[#0A0A0A] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
                      <span>{xmlPreset ? 'XML Aktif' : 'Import .XML'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={uploadingPhotos}
                    onClick={() => {
                      pickingFileRef.current = true;
                      batchFileRef.current?.click();
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer min-h-[34px] disabled:opacity-50 ${
                      isAM
                        ? 'bg-[#0A0A0A] text-white hover:bg-[#1E2028]'
                        : 'bg-white/10 text-white hover:bg-white/15 border border-white/15'
                    }`}
                  >
                    {uploadingPhotos ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className={`w-3.5 h-3.5 ${isAM ? 'text-[#F5B82E]' : 'text-[#00D1D8]'}`} />
                    )}
                    <span>Banyak Foto</span>
                  </button>
                  {slots.length < 8 && (
                    <button
                      type="button"
                      onClick={handleAddSlot}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer min-h-[34px] border ${
                        isAM
                          ? 'bg-white text-[#0A0A0A] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                          : 'bg-white/5 text-white border-white/15 hover:bg-white/10'
                      }`}
                    >
                      + Slot
                    </button>
                  )}
                </div>
              </div>

              {isAM ? (
                /* Alight Motion Horizontal Media Cards (Screenshot 2: gold selected frame + swap icon + bottom timestamp badge) */
                <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1.5 snap-x">
                  {slots.map((slot, idx) => {
                    const selected = idx === selectedSlotIdx;
                    const clipDur = getSlotDurationSec(idx, slots, durationSec, beatMap);
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => {
                          unlockAudioOnGesture();
                          setSelectedSlotIdx(idx);
                          const bounds = getClipTimelineBounds(
                            durationSec,
                            slots.length,
                            slots.map((s) => s.clipSpec),
                            beatMap
                          );
                          handleScrub((bounds[idx] ?? 0) + 0.02);
                          if (!slot.isUserPhoto || selected) {
                            pickingFileRef.current = true;
                            replacingIdxRef.current = idx;
                            singleFileRef.current?.click();
                          }
                        }}
                        className={`relative w-[84px] h-[84px] sm:w-[94px] sm:h-[94px] shrink-0 snap-start rounded-xl overflow-hidden bg-[#111216] cursor-pointer text-left transition-transform active:scale-95 ${
                          selected
                            ? 'ring-[3px] ring-[#F5B82E]'
                            : 'ring-1 ring-[#CBD5E1]'
                        }`}
                      >
                        <img
                          src={slot.src}
                          alt={slot.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-1.5 left-1.5 w-5 h-5 rounded bg-black/65 text-white flex items-center justify-center">
                          <ImagePlus className="w-3 h-3" />
                        </span>
                        {slot.isUserPhoto && (
                          <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#0F7B53] text-white flex items-center justify-center">
                            <CheckCircle2 className="w-3 h-3" />
                          </span>
                        )}
                        {selected ? (
                          <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                            <ArrowLeftRight className="w-6 h-6 text-[#F5B82E] drop-shadow" strokeWidth={2.5} />
                          </div>
                        ) : !slot.isUserPhoto ? (
                          <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                            <span className="text-white/90 text-xs font-bold">+ Isi</span>
                          </div>
                        ) : null}
                        <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#1E2028]/90 text-white font-mono text-[10px] font-bold tabular-nums whitespace-nowrap">
                          {formatAMClock(clipDur)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                /* CapCut Horizontal Clip Cards (Screenshot 1: numbered thumbnails + bottom duration + red/green dot below) */
                <div className="flex items-start gap-2 overflow-x-auto pb-1 snap-x">
                  {slots.map((slot, idx) => {
                    const selected = idx === selectedSlotIdx;
                    const clipDur = getSlotDurationSec(idx, slots, durationSec, beatMap);
                    return (
                      <div
                        key={slot.id}
                        className="w-[64px] sm:w-[72px] shrink-0 snap-start flex flex-col items-center gap-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            unlockAudioOnGesture();
                            setSelectedSlotIdx(idx);
                            const bounds = getClipTimelineBounds(
                              durationSec,
                              slots.length,
                              slots.map((s) => s.clipSpec),
                              beatMap
                            );
                            handleScrub((bounds[idx] ?? 0) + 0.02);
                            if (!slot.isUserPhoto || selected) {
                              pickingFileRef.current = true;
                              replacingIdxRef.current = idx;
                              singleFileRef.current?.click();
                            }
                          }}
                          className={`relative w-full aspect-[3/4] rounded-lg overflow-hidden bg-[#1A1A1E] cursor-pointer text-left transition-transform active:scale-95 ${
                            selected ? 'ring-2 ring-[#00D1D8]' : 'border border-white/15'
                          }`}
                        >
                          <img
                            src={slot.src}
                            alt={slot.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute top-1 left-1 px-1 rounded bg-black/65 text-white font-mono text-[9px] font-bold tabular-nums">
                            {idx + 1}
                          </span>
                          {!slot.isUserPhoto ? (
                            <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                              <ImagePlus className="w-5 h-5 text-white drop-shadow" />
                            </div>
                          ) : (
                            <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#0F7B53] text-white flex items-center justify-center">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                            </span>
                          )}
                          <span className="absolute bottom-1 inset-x-0 text-center font-mono text-[10px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] tabular-nums">
                            {clipDur.toFixed(1)}s
                          </span>
                        </button>
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            slot.isUserPhoto ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
                          }`}
                          aria-label={slot.isUserPhoto ? 'Foto terpasang' : 'Foto kosong'}
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Quick Slot Action Pill Row for AM mobile (so Audio/Efek/Zoom are 1 tap away) */}
              {isAM && (
                <div className="flex lg:hidden items-center gap-1.5 pt-0.5 overflow-x-auto">
                  {(
                    [
                      { id: 'edit', label: 'Atur Slot', icon: Scissors },
                      { id: 'audio', label: 'Audio', icon: Music },
                      { id: 'teks', label: 'Efek & Teks', icon: Sliders },
                      { id: 'simpan', label: 'Ekspor MP4', icon: Download },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = activePanel === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActivePanel(active ? 'klip' : item.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer border min-h-[36px] ${
                          active
                            ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                            : 'bg-[#F8FAFC] text-[#0A0A0A] border-[#E2E8F0]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Mobile Expanded Drawer (appears cleanly when user taps Edit / Audio / Teks / Ekspor) */}
            {activePanel !== 'klip' && (
              <div className="lg:hidden space-y-2 pt-1 pb-2 shrink-0">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold opacity-80">
                    {activePanel === 'edit'
                      ? `Atur Klip ${selectedSlotIdx + 1}`
                      : activePanel === 'audio'
                        ? 'Pengaturan Musik & Suara'
                        : activePanel === 'teks'
                          ? 'Efek, Filter & Teks'
                          : 'Ekspor Video MP4'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActivePanel('klip')}
                    className="text-xs font-bold text-[#00D1D8] cursor-pointer px-2 py-1"
                  >
                    Tutup
                  </button>
                </div>
                {activePanel === 'edit' && renderSlotEditPanel()}
                {activePanel === 'audio' && renderAudioPanel()}
                {activePanel === 'teks' && renderTeksEfekPanel()}
                {activePanel === 'simpan' && renderExportPanel()}
              </div>
            )}
          </div>

          {/* RIGHT DESKTOP INSPECTOR COLUMN (visible on lg: viewports so 1440px screen has rich 2-col balance) */}
          <div
            className={`hidden lg:flex lg:col-span-5 flex-col min-h-0 border-l ${
              isAM ? 'border-[#E2E8F0] bg-white' : 'border-white/10 bg-[#111115]'
            }`}
          >
            <div
              className={`grid grid-cols-4 border-b shrink-0 ${
                isAM ? 'border-[#E2E8F0] bg-[#F8FAFC]' : 'border-white/10 bg-[#0B0B0E]'
              }`}
            >
              {(
                [
                  { id: 'klip', label: 'Klip', icon: Film },
                  { id: 'audio', label: 'Audio', icon: Music },
                  { id: 'teks', label: 'Efek', icon: Sliders },
                  { id: 'simpan', label: 'Ekspor', icon: Download },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activePanel === tab.id || (activePanel === 'edit' && tab.id === 'klip');
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActivePanel(tab.id)}
                    className={`py-3 px-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer border-b-2 transition-colors ${
                      active
                        ? isAM
                          ? 'border-[#F5B82E] text-[#0A0A0A] bg-white'
                          : 'border-[#00D1D8] text-[#00D1D8] bg-white/[0.04]'
                        : isAM
                          ? 'border-transparent text-[#64748B] hover:text-[#0A0A0A]'
                          : 'border-transparent text-white/60 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {(activePanel === 'klip' || activePanel === 'edit') && renderSlotEditPanel()}
              {activePanel === 'audio' && renderAudioPanel()}
              {activePanel === 'teks' && renderTeksEfekPanel()}
              {activePanel === 'simpan' && renderExportPanel()}
            </div>
          </div>
        </div>

        {/* CAPCUT MOBILE BOTTOM 3-TAB BAR (Screenshot 1: Klip/Foto, Audio, Teks) */}
        {!isAM && (
          <div className="lg:hidden grid grid-cols-3 h-16 bg-[#0B0B0E] border-t border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'klip' ? 'edit' : 'klip')}
              className="flex flex-col items-center justify-center gap-1 text-white cursor-pointer"
            >
              <Film className={`w-5 h-5 ${activePanel === 'klip' || activePanel === 'edit' ? 'text-white' : 'text-white/50'}`} />
              <span
                className={`w-5 h-0.5 rounded-full ${
                  activePanel === 'klip' || activePanel === 'edit' ? 'bg-[#00D1D8]' : 'bg-transparent'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'audio' ? 'klip' : 'audio')}
              className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                activePanel === 'audio' ? 'text-[#00D1D8]' : 'text-white/65'
              }`}
            >
              <Music className="w-5 h-5" />
              <span className="text-[10px] font-semibold">Audio</span>
            </button>

            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'teks' ? 'klip' : 'teks')}
              className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                activePanel === 'teks' ? 'text-[#00D1D8]' : 'text-white/65'
              }`}
            >
              <Type className="w-5 h-5" />
              <span className="text-[10px] font-semibold">Teks</span>
            </button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
