import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  FILTER_PRESETS,
  type AspectRatioId,
  type MotionStyleId,
  type TemplateClipSpec,
  type VideoFilterId,
  type VideoTemplate,
} from '../data/videoTemplates';

export interface SlotTransform {
  zoom: number; // 1.0 - 2.2
  offsetX: number; // -0.5 - 0.5
  offsetY: number; // -0.5 - 0.5
}

export interface NormalizedCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface AudioBeatMap {
  durationSec: number;
  estimatedBpm: number;
  hopSec: number;
  energyCurve: number[];
  beatTimes: number[];
  beatStrengths: number[];
  cutTimes: number[]; // length = slotCount + 1: [0, c1, c2, ..., durationSec]
}

export interface AmXmlKeyframe {
  t: number; // seconds
  v: number[];
  curve?: [number, number, number, number];
}

export interface AmXmlLayerClip {
  startSec: number;
  endSec: number;
  scaleKfs: AmXmlKeyframe[];
  rotKfs: AmXmlKeyframe[];
  locKfs: AmXmlKeyframe[];
}

export interface AmXmlPresetData {
  title: string;
  durationSec: number;
  aspectRatio: AspectRatioId;
  hasTiles: boolean;
  hasSwing: boolean;
  hasShake: boolean;
  hasExposureFlash: boolean;
  clips: AmXmlLayerClip[];
}

export interface RenderOptions {
  motionStyle: MotionStyleId;
  filter: VideoFilterId;
  bpm: number;
  beatIntensity: number; // 0 - 1.5
  durationSec: number;
  aspectRatio: AspectRatioId;
  overlayTitle: string;
  overlaySubtitle: string;
  showTextOverlay: boolean;
  showWatermark: boolean;
  platformEngine?: 'capcut' | 'alight-motion' | 'tiktok' | 'youtube';
  beatMap?: AudioBeatMap | null;
  xmlPreset?: AmXmlPresetData | null;
  clipSpecs?: TemplateClipSpec[];
  showEmptySlotTags?: boolean;
}

export interface LoadedSlotImage {
  img: HTMLImageElement;
  transform: SlotTransform;
  cropRect?: NormalizedCropRect;
  isUserPhoto?: boolean;
}

const DEFAULT_CROP: NormalizedCropRect = { sx: 0, sy: 0, sw: 1, sh: 1 };

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
}

function easeInOutQuad(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

/**
 * Evaluates a cubic-bezier easing curve (matching Alight Motion Graph Editor & CapCut Speed Curves).
 */
function cubicBezierY(x1: number, y1: number, x2: number, y2: number, progress: number): number {
  const x = clamp(progress, 0, 1);
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  const sampleX = (u: number) =>
    3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u;
  const sampleY = (u: number) =>
    3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;

  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 10; i += 1) {
    const mid = (lo + hi) * 0.5;
    if (sampleX(mid) < x) lo = mid;
    else hi = mid;
  }
  return sampleY((lo + hi) * 0.5);
}

function getFilterCss(filter: VideoFilterId): string {
  return FILTER_PRESETS.find((f) => f.id === filter)?.css ?? 'none';
}

/**
 * Automatically detects baked black letterbox/pillarbox bars on TikTok reference covers
 * so preview frames & slots don't sit inside static dead black borders.
 */
export function detectLetterboxBounds(img: HTMLImageElement): NormalizedCropRect {
  if (typeof document === 'undefined') return DEFAULT_CROP;
  const iw = img.naturalWidth || img.width || 0;
  const ih = img.naturalHeight || img.height || 0;
  if (iw < 24 || ih < 24) return DEFAULT_CROP;

  try {
    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) return DEFAULT_CROP;
    ctx.drawImage(img, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;

    const isDarkRow = (y: number) => {
      let sum = 0;
      let bright = 0;
      for (let x = 2; x < size - 2; x += 2) {
        const idx = (y * size + x) * 4;
        const lum = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
        sum += lum;
        if (lum > 38) bright += 1;
      }
      const samples = Math.floor((size - 4) / 2);
      return sum / samples < 20 && bright <= 2;
    };

    const isDarkCol = (x: number, yStart: number, yEnd: number) => {
      let sum = 0;
      let bright = 0;
      let count = 0;
      for (let y = yStart; y < yEnd; y += 2) {
        const idx = (y * size + x) * 4;
        const lum = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
        sum += lum;
        if (lum > 38) bright += 1;
        count += 1;
      }
      return count > 0 && sum / count < 20 && bright <= 2;
    };

    let top = 0;
    while (top < size * 0.36 && isDarkRow(top)) top += 1;
    let bottom = size - 1;
    while (bottom > size * 0.64 && isDarkRow(bottom)) bottom -= 1;

    let left = 0;
    while (left < size * 0.28 && isDarkCol(left, top, bottom + 1)) left += 1;
    let right = size - 1;
    while (right > size * 0.72 && isDarkCol(right, top, bottom + 1)) right -= 1;

    // Add tiny safety margin inside detected content to trim soft anti-aliased bar edges
    if (top > 3) top = Math.min(size * 0.36, top + 1);
    if (bottom < size - 4) bottom = Math.max(size * 0.64, bottom - 1);
    if (left > 3) left = Math.min(size * 0.28, left + 1);
    if (right < size - 4) right = Math.max(size * 0.72, right - 1);

    const sx = left / size;
    const sy = top / size;
    const sw = (right - left + 1) / size;
    const sh = (bottom - top + 1) / size;

    if (sw < 0.38 || sh < 0.38) return DEFAULT_CROP;
    if (sx < 0.04 && sy < 0.04 && sw > 0.92 && sh > 0.92) return DEFAULT_CROP;
    return { sx, sy, sw, sh };
  } catch {
    return DEFAULT_CROP;
  }
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  scaleExtra: number,
  transform: SlotTransform,
  cropRect: NormalizedCropRect = DEFAULT_CROP,
  mirrorTiles = false
) {
  const natW = img.naturalWidth || img.width || 1;
  const natH = img.naturalHeight || img.height || 1;
  const srcX = cropRect.sx * natW;
  const srcY = cropRect.sy * natH;
  const srcW = Math.max(2, cropRect.sw * natW);
  const srcH = Math.max(2, cropRect.sh * natH);

  const baseScale = Math.max(w / srcW, h / srcH);
  // Allow zoom-out down to 0.68 when mirrorTiles is enabled (authentic Alight Motion Tiles zoom-out)
  const effectiveScale = baseScale * Math.max(0.68, transform.zoom * scaleExtra);
  const drawW = srcW * effectiveScale;
  const drawH = srcH * effectiveScale;
  const maxPanX = Math.max(0, (drawW - w) * 0.5);
  const maxPanY = Math.max(0, (drawH - h) * 0.5);
  const dx = (w - drawW) * 0.5 + transform.offsetX * maxPanX * 2;
  const dy = (h - drawH) * 0.5 + transform.offsetY * maxPanY * 2;

  const needsTiles =
    mirrorTiles || dx > -w * 0.1 || dy > -h * 0.1 || dx + drawW < w * 1.1 || dy + drawH < h * 1.1;

  if (needsTiles) {
    // Full 3x3 mirrored tile grid (sides + corners) so tilts, shakes & zoom-outs match AM Tiles cleanly
    for (let gy = -1; gy <= 1; gy += 1) {
      for (let gx = -1; gx <= 1; gx += 1) {
        if (gx === 0 && gy === 0) continue;
        const flipX = Math.abs(gx) % 2 === 1 ? -1 : 1;
        const flipY = Math.abs(gy) % 2 === 1 ? -1 : 1;
        const tileX = dx + gx * drawW;
        const tileY = dy + gy * drawH;
        ctx.save();
        ctx.translate(tileX + (flipX < 0 ? drawW : 0), tileY + (flipY < 0 ? drawH : 0));
        ctx.scale(flipX, flipY);
        ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, drawW, drawH);
        ctx.restore();
      }
    }
  }

  ctx.drawImage(img, srcX, srcY, srcW, srcH, dx, dy, drawW, drawH);
}

/**
 * Decodes an audio Blob/File or URL into an AudioBuffer for real beat & drop detection.
 */
export async function decodeAudioForAnalysis(
  customAudioFile?: File | null,
  audioUrl?: string,
  signal?: AbortSignal
): Promise<AudioBuffer | null> {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  let rawBytes: ArrayBuffer | null = null;
  try {
    if (customAudioFile) {
      rawBytes = await customAudioFile.arrayBuffer();
    } else if (audioUrl) {
      const resp = await fetch(audioUrl, { signal, credentials: 'same-origin' });
      if (resp.ok) {
        rawBytes = await resp.arrayBuffer();
      }
    }
  } catch {
    return null;
  }

  if (!rawBytes || rawBytes.byteLength < 512) return null;
  const tmpCtx = new AudioCtx();
  try {
    return await tmpCtx.decodeAudioData(rawBytes.slice(0));
  } catch {
    return null;
  } finally {
    void tmpCtx.close().catch(() => {});
  }
}

/**
 * Extracts real beat timestamps, drop strengths, BPM estimate & beat-snapped photo cut timings
 * from an actual AudioBuffer so CapCut & Alight Motion animations hit real musical drops.
 */
export function analyzeAudioBeatMap(
  audioBuffer: AudioBuffer | null,
  targetDurationSec: number,
  slotCount: number,
  fallbackBpm: number
): AudioBeatMap | null {
  if (!audioBuffer || audioBuffer.length < 1024 || audioBuffer.duration < 0.5) return null;

  const durationSec = Math.max(2, targetDurationSec);
  const hopSec = 0.025; // 25ms steps
  const totalSteps = Math.max(16, Math.ceil(durationSec / hopSec));
  const sr = audioBuffer.sampleRate;
  const hopSamples = Math.max(64, Math.floor(sr * hopSec));
  const ch0 = audioBuffer.getChannelData(0);
  const chLen = ch0.length;

  const rmsRaw: number[] = new Array(totalSteps).fill(0);
  const lowRaw: number[] = new Array(totalSteps).fill(0);
  let lpPrev = 0;

  for (let i = 0; i < totalSteps; i += 1) {
    const startTime = (i * hopSec) % audioBuffer.duration;
    const startSample = Math.floor(startTime * sr) % chLen;
    let sumSq = 0;
    let lowSq = 0;
    // Subsample every 2 samples for fast ~5ms analysis on mobile
    let count = 0;
    for (let j = 0; j < hopSamples; j += 2) {
      const s = ch0[(startSample + j) % chLen] || 0;
      lpPrev = lpPrev * 0.86 + s * 0.14; // simple bass-emphasis lowpass
      sumSq += s * s;
      lowSq += lpPrev * lpPrev;
      count += 1;
    }
    rmsRaw[i] = Math.sqrt(sumSq / Math.max(1, count));
    lowRaw[i] = Math.sqrt(lowSq / Math.max(1, count));
  }

  const sorted = [...rmsRaw].sort((a, b) => a - b);
  const p95 = Math.max(0.001, sorted[Math.floor(sorted.length * 0.95)] || 0.05);
  const sortedLow = [...lowRaw].sort((a, b) => a - b);
  const p95Low = Math.max(0.001, sortedLow[Math.floor(sortedLow.length * 0.95)] || 0.05);

  const energyCurve: number[] = new Array(totalSteps).fill(0);
  const flux: number[] = new Array(totalSteps).fill(0);

  for (let i = 0; i < totalSteps; i += 1) {
    const normRms = clamp(rmsRaw[i] / p95, 0, 1.35);
    const normLow = clamp(lowRaw[i] / p95Low, 0, 1.35);
    const prevLow = i > 0 ? clamp(lowRaw[i - 1] / p95Low, 0, 1.35) : normLow;
    const prevRms = i > 0 ? clamp(rmsRaw[i - 1] / p95, 0, 1.35) : normRms;
    const onset = Math.max(0, normLow - prevLow) * 1.45 + Math.max(0, normRms - prevRms) * 0.75;
    energyCurve[i] = clamp(normLow * 0.6 + normRms * 0.4, 0, 1.2);
    flux[i] = onset + normLow * 0.28;
  }

  // Peak picking for real beat drops
  const beatTimes: number[] = [];
  const beatStrengths: number[] = [];
  const minGapSteps = 10; // >= 0.25s between peaks (~240 BPM cap)
  let lastPeakIdx = -minGapSteps;

  for (let i = 2; i < totalSteps - 2; i += 1) {
    let localSum = 0;
    let localCount = 0;
    for (let k = Math.max(0, i - 10); k <= Math.min(totalSteps - 1, i + 10); k += 1) {
      localSum += flux[k];
      localCount += 1;
    }
    const localAvg = localSum / Math.max(1, localCount);
    const isPeak = flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1] && flux[i] > localAvg * 1.24 + 0.08;
    if (isPeak) {
      if (i - lastPeakIdx >= minGapSteps) {
        beatTimes.push(i * hopSec);
        beatStrengths.push(clamp(0.45 + flux[i] * 0.85, 0.4, 1.45));
        lastPeakIdx = i;
      } else if (beatStrengths.length > 0 && flux[i] > flux[lastPeakIdx]) {
        beatTimes[beatTimes.length - 1] = i * hopSec;
        beatStrengths[beatStrengths.length - 1] = clamp(0.45 + flux[i] * 0.85, 0.4, 1.45);
        lastPeakIdx = i;
      }
    }
  }

  // Estimate real BPM from median inter-beat interval
  let estimatedBpm = clamp(fallbackBpm || 124, 70, 165);
  if (beatTimes.length >= 4) {
    const intervals: number[] = [];
    for (let i = 1; i < beatTimes.length; i += 1) {
      let dt = beatTimes[i] - beatTimes[i - 1];
      while (dt < 0.34 && dt > 0.05) dt *= 2;
      while (dt > 0.92) dt *= 0.5;
      if (dt >= 0.34 && dt <= 0.92) intervals.push(dt);
    }
    if (intervals.length >= 3) {
      intervals.sort((a, b) => a - b);
      const med = intervals[Math.floor(intervals.length / 2)];
      const rawBpm = Math.round(60 / med);
      if (rawBpm >= 72 && rawBpm <= 165) estimatedBpm = rawBpm;
    }
  }

  // Snap photo cut boundaries onto strongest detected beat drops
  const safeSlots = Math.max(1, slotCount);
  const cutTimes: number[] = [0];
  for (let s = 1; s < safeSlots; s += 1) {
    const ideal = (s / safeSlots) * durationSec;
    const prevBound = cutTimes[s - 1];
    const windowRadius = (durationSec / safeSlots) * 0.38;
    const minCut = Math.max(prevBound + 0.7, ideal - windowRadius);
    const maxCut = Math.min(durationSec - (safeSlots - s) * 0.7, ideal + windowRadius);

    let bestT = ideal;
    let bestScore = -1;
    for (let b = 0; b < beatTimes.length; b += 1) {
      const bt = beatTimes[b];
      if (bt >= minCut && bt <= maxCut) {
        const proximityBonus = 1 - Math.abs(bt - ideal) / Math.max(0.2, windowRadius) * 0.25;
        const score = beatStrengths[b] * proximityBonus;
        if (score > bestScore) {
          bestScore = score;
          bestT = bt;
        }
      }
    }
    cutTimes.push(clamp(Math.round(bestT * 100) / 100, prevBound + 0.6, durationSec - 0.5));
  }
  cutTimes.push(durationSec);

  return {
    durationSec,
    estimatedBpm,
    hopSec,
    energyCurve,
    beatTimes,
    beatStrengths,
    cutTimes,
  };
}

/**
 * Parses an authentic Alight Motion `.xml` preset file on the client so XML keyframes,
 * bezier easing curves, and Tiles / Swing / Shake / Exposure flags drive playback directly.
 */
export function parseAlightMotionXml(xmlText: string): AmXmlPresetData | null {
  if (typeof DOMParser === 'undefined' || !xmlText.includes('<scene')) return null;
  try {
    const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
    const scene = doc.querySelector('scene');
    if (!scene) return null;

    const title = (scene.getAttribute('title') || 'Preset XML Alight Motion').trim().slice(0, 72);
    const totalMs = Number(scene.getAttribute('totalTime') || '12000');
    const rawDuration = totalMs > 200 ? totalMs / 1000 : totalMs;
    const durationSec = clamp(Math.round(rawDuration || 12), 6, 24);
    const w = Number(scene.getAttribute('width') || '1080');
    const h = Number(scene.getAttribute('height') || '1920');
    const aspectRatio: AspectRatioId =
      Math.abs(w - h) <= Math.min(w, h) * 0.16 ? '1:1' : w > h * 1.2 ? '16:9' : '9:16';

    const lowXml = xmlText.toLowerCase();
    const hasTiles = /tiles|mirror/.test(lowXml);
    const hasSwing = /oscillate|swing|rotate|rotation/.test(lowXml);
    const hasShake = /shake|turbulent|displace|random/.test(lowXml);
    const hasExposureFlash = /exposure|gamma|brightness|flash|glow/.test(lowXml);

    const parseKfs = (parent: Element | null, tag: string): AmXmlKeyframe[] => {
      if (!parent) return [];
      const el = parent.querySelector(`transform > ${tag}`) || parent.querySelector(tag);
      if (!el) return [];
      const kfs: AmXmlKeyframe[] = [];
      el.querySelectorAll('kf').forEach((kf) => {
        const rawT = Number(kf.getAttribute('t') || '0');
        const t = rawT > 50 ? rawT / 1000 : rawT;
        const vStr = kf.getAttribute('v') || '1';
        const v = vStr
          .split(',')
          .map((n) => Number(n.trim()))
          .filter((n) => Number.isFinite(n));
        const curveEl = kf.querySelector('curve');
        const curve: [number, number, number, number] | undefined = curveEl
          ? [
              clamp(Number(curveEl.getAttribute('x') ?? 0.25), 0, 1),
              clamp(Number(curveEl.getAttribute('y') ?? 0), -0.5, 1.5),
              clamp(Number(curveEl.getAttribute('x2') ?? 0.75), 0, 1),
              clamp(Number(curveEl.getAttribute('y2') ?? 1), -0.5, 1.5),
            ]
          : undefined;
        kfs.push({ t, v: v.length > 0 ? v : [1], curve });
      });
      return kfs.sort((a, b) => a.t - b.t);
    };

    const layerNodes = Array.from(scene.querySelectorAll('shape, image, media, video, embedScene'));
    const clips: AmXmlLayerClip[] = [];
    for (const node of layerNodes) {
      const startMs = Number(node.getAttribute('startTime') || '0');
      const endMs = Number(node.getAttribute('endTime') || String(durationSec * 1000));
      const startSec = clamp(startMs > 200 ? startMs / 1000 : startMs, 0, durationSec);
      const endSec = clamp(endMs > 200 ? endMs / 1000 : endMs, startSec + 0.3, durationSec);
      if (endSec - startSec < 0.3) continue;
      clips.push({
        startSec,
        endSec,
        scaleKfs: parseKfs(node, 'scale'),
        rotKfs: parseKfs(node, 'rotation'),
        locKfs: parseKfs(node, 'location'),
      });
      if (clips.length >= 8) break;
    }

    return {
      title,
      durationSec,
      aspectRatio,
      hasTiles: hasTiles || clips.length > 0,
      hasSwing,
      hasShake,
      hasExposureFlash,
      clips,
    };
  } catch {
    return null;
  }
}

function evalXmlTrack(kfs: AmXmlKeyframe[], localTime: number, defaultVal: number): number {
  if (kfs.length === 0) return defaultVal;
  if (localTime <= kfs[0].t) return kfs[0].v[0] ?? defaultVal;
  if (localTime >= kfs[kfs.length - 1].t) return kfs[kfs.length - 1].v[0] ?? defaultVal;
  for (let i = 0; i < kfs.length - 1; i += 1) {
    const a = kfs[i];
    const b = kfs[i + 1];
    if (localTime >= a.t && localTime <= b.t) {
      const span = Math.max(0.001, b.t - a.t);
      const u = (localTime - a.t) / span;
      const eased = a.curve ? cubicBezierY(a.curve[0], a.curve[1], a.curve[2], a.curve[3], u) : easeInOutQuad(u);
      const va = a.v[0] ?? defaultVal;
      const vb = b.v[0] ?? defaultVal;
      return va + (vb - va) * eased;
    }
  }
  return defaultVal;
}

function sampleBeatEnvelope(
  t: number,
  bpm: number,
  beatIntensity: number,
  beatMap?: AudioBeatMap | null
): { beatHit: number; dropEnergy: number; isDropPeak: boolean } {
  if (beatMap && beatMap.beatTimes.length > 0) {
    const idx = clamp(Math.floor(t / beatMap.hopSec), 0, beatMap.energyCurve.length - 1);
    const energy = beatMap.energyCurve[idx] ?? 0.5;
    let bestHit = 0;
    for (let i = 0; i < beatMap.beatTimes.length; i += 1) {
      const dt = t - beatMap.beatTimes[i];
      if (dt >= 0 && dt <= 0.34) {
        const decay = Math.pow(1 - dt / 0.34, 1.85) * beatMap.beatStrengths[i];
        if (decay > bestHit) bestHit = decay;
      }
    }
    return {
      beatHit: clamp(bestHit * beatIntensity, 0, 1.65),
      dropEnergy: clamp(energy, 0, 1.2),
      isDropPeak: bestHit > 0.72,
    };
  }

  const beatPeriod = 60 / clamp(bpm || 124, 60, 180);
  const beatPhase = (t % beatPeriod) / beatPeriod;
  const beatHit = Math.pow(Math.max(0, 1 - beatPhase * 1.9), 2.0) * beatIntensity;
  return {
    beatHit: clamp(beatHit, 0, 1.5),
    dropEnergy: 0.65,
    isDropPeak: beatPhase < 0.14,
  };
}

export function getClipTimelineBounds(
  durationSec: number,
  slotCount: number,
  clipSpecs?: TemplateClipSpec[],
  beatMap?: AudioBeatMap | null
): number[] {
  const safeDuration = Math.max(2, durationSec);
  const count = Math.max(1, slotCount);
  if (clipSpecs && clipSpecs.length === count) {
    const weights = clipSpecs.map((s) => Math.max(0.35, Number(s.durationSec) || 1));
    const sum = weights.reduce((a, b) => a + b, 0) || count;
    const cuts = [0];
    let acc = 0;
    for (let i = 0; i < count - 1; i += 1) {
      acc += (safeDuration * weights[i]) / sum;
      cuts.push(acc);
    }
    cuts.push(safeDuration);
    return cuts;
  }
  if (beatMap?.cutTimes && beatMap.cutTimes.length === count + 1) {
    return beatMap.cutTimes;
  }
  const cuts = [0];
  for (let i = 1; i < count; i += 1) {
    cuts.push((safeDuration * i) / count);
  }
  cuts.push(safeDuration);
  return cuts;
}

/**
 * Draws a single frame of a Vortex Motion template onto a 2D canvas.
 * Shared identically between real-time preview and MP4 export so WYSIWYG matches 100%.
 */
export function renderTemplateFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  images: LoadedSlotImage[],
  opts: RenderOptions,
  _template?: VideoTemplate
): void {
  const safeDuration = Math.max(2, opts.durationSec);
  const t = ((timeSec % safeDuration) + safeDuration) % safeDuration;
  const slotCount = Math.max(1, images.length);

  // Use per-clip timeline bounds (CapCut fragment/AM clip durations or beat cuts)
  let activeIdx = 0;
  let slotStart = 0;
  let slotEnd = safeDuration;
  const cutTimes = getClipTimelineBounds(safeDuration, slotCount, opts.clipSpecs, opts.beatMap);
  for (let i = 0; i < slotCount; i += 1) {
    if (t >= cutTimes[i] && (t < cutTimes[i + 1] || i === slotCount - 1)) {
      activeIdx = i;
      slotStart = cutTimes[i];
      slotEnd = cutTimes[i + 1];
      break;
    }
  }

  const prevIdx = (activeIdx - 1 + slotCount) % slotCount;
  const slotDuration = Math.max(0.35, slotEnd - slotStart);
  const slotProgress = clamp((t - slotStart) / slotDuration, 0, 1);

  const active = images[activeIdx];
  const prev = images[prevIdx];
  if (!active) {
    ctx.fillStyle = '#0A0A0A';
    ctx.fillRect(0, 0, width, height);
    return;
  }

  const effectiveBpm = opts.beatMap?.estimatedBpm || opts.bpm || 124;
  const { beatHit, dropEnergy, isDropPeak } = sampleBeatEnvelope(t, effectiveBpm, opts.beatIntensity, opts.beatMap);
  const beatPeriod = 60 / clamp(effectiveBpm, 60, 180);
  const halfBeatPhase = (t % (beatPeriod * 0.5)) / (beatPeriod * 0.5);
  const microPulse = Math.pow(Math.max(0, 1 - halfBeatPhase * 2.1), 2.2) * opts.beatIntensity * 0.45;

  const engine = opts.platformEngine || _template?.platform;
  const isAmEngine = engine === 'alight-motion';
  const isCapCutEngine = engine === 'capcut' || engine === 'tiktok';

  // Per-clip cubic-bezier entry & exit curves (real AM / CapCut timing curves)
  const entryWindow = isAmEngine ? 0.28 : 0.24;
  const exitWindow = 0.84;
  const entryProgress = clamp(slotProgress / entryWindow, 0, 1);
  const entryEase = cubicBezierY(0.08, 0.94, 0.16, 1.0, entryProgress); // sharp snap-in + settle
  const transIn = 1 - entryEase;
  const exitProgress = slotProgress > exitWindow ? clamp((slotProgress - exitWindow) / (1 - exitWindow), 0, 1) : 0;
  const exitPull = cubicBezierY(0.76, 0.02, 0.95, 0.35, exitProgress); // anticipation snap-out

  ctx.save();
  ctx.fillStyle = '#0A0A0A';
  ctx.fillRect(0, 0, width, height);

  const filterCss = getFilterCss(opts.filter);

  let scale = 1.02;
  let rotateRad = 0;
  let shakeX = 0;
  let shakeY = 0;
  let flashAlpha = 0;
  let rgbSplit = 0;
  let crossfade = 0;
  let motionBlurCopies = 0;
  let motionBlurVecX = 0;
  let motionBlurVecY = 0;
  let mirrorTiles = isAmEngine;
  let drawLetterbox = false;
  let drawVhs = false;
  let drawSpeedlines = false;
  let drawWarmLeak = false;
  let drawAmGlow = false;

  const dirSign = activeIdx % 2 === 0 ? 1 : -1;
  const clipVariant = activeIdx % 4;

  // Apply real imported Alight Motion XML clip tracks, or per-clip TemplateClipSpec, or motionStyle fallback
  const xmlClip = opts.xmlPreset?.clips[activeIdx % Math.max(1, opts.xmlPreset?.clips.length || 0)];
  const clipSpec = opts.clipSpecs?.[activeIdx];

  if (xmlClip) {
    const localTime = t - slotStart;
    scale = clamp(evalXmlTrack(xmlClip.scaleKfs, localTime, 1.02), 0.7, 2.2);
    const deg = evalXmlTrack(xmlClip.rotKfs, localTime, 0);
    rotateRad = (deg * Math.PI) / 180;
    mirrorTiles = opts.xmlPreset?.hasTiles ?? true;
    if (opts.xmlPreset?.hasSwing) {
      rotateRad += Math.sin(slotProgress * Math.PI * 2) * 0.14 * dirSign;
    }
    if (opts.xmlPreset?.hasShake) {
      shakeX += Math.sin(t * 42) * width * 0.028 * beatHit;
      shakeY += Math.cos(t * 47) * height * 0.022 * beatHit;
    }
    if (opts.xmlPreset?.hasExposureFlash) {
      flashAlpha = clamp(transIn * 0.45 + beatHit * 0.22, 0, 0.58);
    }
    drawAmGlow = true;
  } else if (clipSpec) {
    // Per-clip CapCut / Alight Motion graph curve + layer toggles
    const curveEase =
      clipSpec.speedCurve === 'linear'
        ? slotProgress
        : clipSpec.speedCurve === 'bounce'
          ? cubicBezierY(0.16, 1.18, 0.3, 1.0, entryProgress)
          : clipSpec.speedCurve === 'velocity'
            ? cubicBezierY(0.06, 0.96, 0.14, 1.0, entryProgress)
            : entryEase;
    const curveRem = 1 - curveEase;

    switch (clipSpec.motionPreset) {
      case 'tiles-bounce':
        scale = (isAmEngine ? 1.54 - curveEase * 0.68 : 1.44 - curveEase * 0.42) + beatHit * 0.14 + exitPull * 0.26;
        rotateRad = dirSign * (curveRem * 0.22 - exitPull * 0.12) + Math.sin(slotProgress * Math.PI) * 0.04 * dirSign;
        break;
      case 'whip-left':
        scale = 1.08 + beatHit * 0.12 + Math.sin(slotProgress * Math.PI) * 0.06;
        shakeX = curveRem * width * 0.46 - exitPull * width * 0.26;
        rotateRad = -curveRem * 0.08 + Math.sin(slotProgress * Math.PI * 1.5) * 0.04;
        break;
      case 'whip-right':
        scale = 1.08 + beatHit * 0.12 + Math.sin(slotProgress * Math.PI) * 0.06;
        shakeX = -curveRem * width * 0.46 + exitPull * width * 0.26;
        rotateRad = curveRem * 0.08 - Math.sin(slotProgress * Math.PI * 1.5) * 0.04;
        break;
      case 'swing-3d':
        scale = (isAmEngine ? 0.88 + curveEase * 0.22 : 1.05 + curveEase * 0.12) + beatHit * 0.13;
        rotateRad = Math.sin(slotProgress * Math.PI * 1.6) * 0.16 * dirSign + curveRem * 0.15 * dirSign;
        shakeY = Math.cos(slotProgress * Math.PI * 2) * height * 0.032;
        break;
      case 'drop-slam':
        scale = 1.32 - curveEase * 0.28 + beatHit * 0.16 + exitPull * 0.22;
        shakeY = -curveRem * height * 0.3 + Math.sin(t * 36) * height * 0.015 * beatHit;
        rotateRad = -dirSign * curveRem * 0.14;
        break;
      case 'beat-pulse':
        scale = 1.06 + beatHit * 0.2 + microPulse * 0.07 + curveRem * 0.18;
        rotateRad = Math.sin(t * 8.5) * 0.04 * beatHit * dirSign;
        break;
      case 'pan-ken':
        scale = 1.05 + slotProgress * 0.09 + beatHit * 0.025;
        shakeX = (slotProgress - 0.5) * width * 0.045 * dirSign;
        shakeY = (slotProgress - 0.5) * height * 0.02;
        break;
      case 'zoom-burst':
      default:
        scale = 1.58 - curveEase * 0.56 + beatHit * 0.15 + exitPull * 0.28;
        rotateRad = dirSign * (curveRem * 0.24 - exitPull * 0.14);
        break;
    }

    // Per-clip transition in
    if (clipSpec.transitionIn === 'crossfade') {
      crossfade = clamp(1 - slotProgress / 0.28, 0, 1);
    } else if (clipSpec.transitionIn === 'whip') {
      shakeX += dirSign * curveRem * width * 0.16;
    } else if (clipSpec.transitionIn === 'zoom') {
      scale += curveRem * 0.22;
    } else if (clipSpec.transitionIn === 'shake') {
      shakeX += Math.sin(t * 54) * width * 0.032 * (curveRem + beatHit * 0.5);
      shakeY += Math.cos(t * 49) * height * 0.024 * (curveRem + beatHit * 0.5);
    } else if (clipSpec.transitionIn === 'flash') {
      flashAlpha = clamp(curveRem * 0.46, 0, 0.54);
    }

    mirrorTiles = clipSpec.hasMirrorTiles;
    if (clipSpec.hasShake) {
      shakeX += Math.sin(t * 46) * width * 0.024 * beatHit;
      shakeY += Math.cos(t * 51) * height * 0.018 * beatHit;
    }
    if (clipSpec.hasFlash) {
      flashAlpha = Math.max(flashAlpha, clamp(curveRem * 0.4 + (isDropPeak ? beatHit * 0.22 : 0), 0, 0.56));
    }
    if (clipSpec.hasRgbSplit) {
      rgbSplit = (beatHit * 0.013 + curveRem * 0.008) * width;
    }
    if (clipSpec.hasMotionBlur && (curveRem > 0.18 || exitPull > 0.2 || beatHit > 0.6)) {
      motionBlurCopies = 2;
      motionBlurVecX = shakeX * 0.42 + dirSign * (curveRem + exitPull) * width * 0.032;
      motionBlurVecY = shakeY * 0.42 + curveRem * height * 0.018;
    }

    drawWarmLeak = opts.motionStyle === 'aesthetic-film';
    drawLetterbox = opts.motionStyle === 'cinematic-story';
    drawVhs = opts.motionStyle === 'retro-vhs';
    drawSpeedlines = opts.motionStyle === 'manga-flash';
    drawAmGlow = isAmEngine && opts.motionStyle !== 'aesthetic-film' && opts.motionStyle !== 'cinematic-story';
  } else {
    switch (opts.motionStyle) {
      case 'jedag-jedug': {
        // Punchy JJ beat drop: slams from 1.48 -> 0.94/1.04 with tile mirror + bass shake + flash
        const bounceZoom = isAmEngine
          ? (clipVariant % 2 === 0 ? 1.42 - entryEase * 0.56 : 0.8 + entryEase * 0.28)
          : 1.46 - entryEase * 0.44;
        scale = bounceZoom + beatHit * 0.18 + microPulse * 0.06 + exitPull * 0.24;
        rotateRad =
          dirSign * (transIn * 0.22 - exitPull * 0.14) +
          Math.sin(t * 9.5) * 0.045 * beatHit;
        shakeX = Math.sin(t * 46) * width * 0.032 * beatHit + dirSign * transIn * width * 0.08;
        shakeY = Math.cos(t * 51) * height * 0.024 * beatHit;
        flashAlpha = clamp(transIn * 0.48 + (isDropPeak ? beatHit * 0.22 : 0), 0, 0.58);
        rgbSplit = (beatHit * 0.011 + transIn * 0.008) * width;
        motionBlurCopies = transIn > 0.25 || beatHit > 0.65 ? 2 : 0;
        motionBlurVecX = shakeX * 0.45 + dirSign * transIn * width * 0.035;
        motionBlurVecY = shakeY * 0.45;
        mirrorTiles = true;
        break;
      }
      case 'velocity-drift': {
        // Real Velocity Ramp: fast whip/zoom entry, silky smooth slow-mo middle glide, pull-out into next photo
        if (clipVariant === 0) {
          // Zoom-out Tile bounce (classic AM / CapCut velocity opener)
          scale = (isAmEngine ? 1.56 - entryEase * 0.7 : 1.44 - entryEase * 0.42) + beatHit * 0.12 + exitPull * 0.28;
          rotateRad = dirSign * (transIn * 0.24 - exitPull * 0.12) + Math.sin(slotProgress * Math.PI) * 0.05 * dirSign;
        } else if (clipVariant === 1) {
          // Horizontal Whip Pan across mirrored edges
          scale = 1.06 + beatHit * 0.11 + Math.sin(slotProgress * Math.PI) * 0.08;
          shakeX = dirSign * (transIn * width * 0.42 - exitPull * width * 0.24) + Math.sin(t * 22) * width * 0.012 * beatHit;
          rotateRad = dirSign * Math.sin(slotProgress * Math.PI * 2) * 0.07;
        } else if (clipVariant === 2) {
          // 3D Swing Pendulum + Beat Pump
          scale = (isAmEngine ? 0.84 + entryEase * 0.24 : 1.04 + entryEase * 0.14) + beatHit * 0.14;
          rotateRad = Math.sin(slotProgress * Math.PI * 1.5) * 0.16 * dirSign + transIn * 0.18 * dirSign;
          shakeY = Math.cos(slotProgress * Math.PI * 2) * height * 0.035;
        } else {
          // Vertical Drop Slam + Tilt Settle
          scale = 1.28 - entryEase * 0.26 + beatHit * 0.15 + exitPull * 0.22;
          shakeY = -transIn * height * 0.28 + Math.sin(t * 36) * height * 0.016 * beatHit;
          rotateRad = -dirSign * transIn * 0.16;
        }
        flashAlpha = clamp(transIn * 0.34 + (isDropPeak ? beatHit * 0.14 : 0), 0, 0.46);
        motionBlurCopies = transIn > 0.2 || exitPull > 0.25 ? 2 : 0;
        motionBlurVecX = dirSign * (transIn + exitPull) * width * 0.04;
        motionBlurVecY = transIn * height * 0.025;
        mirrorTiles = true;
        drawAmGlow = isAmEngine;
        break;
      }
      case 'aesthetic-film': {
        const panDir = dirSign;
        scale = 1.06 + slotProgress * 0.09 + beatHit * 0.02;
        shakeX = (slotProgress - 0.5) * width * 0.045 * panDir;
        shakeY = (slotProgress - 0.5) * height * 0.02;
        crossfade = clamp(1 - slotProgress / 0.28, 0, 1);
        drawWarmLeak = true;
        mirrorTiles = false;
        break;
      }
      case 'phonk-impact': {
        scale = 1.52 - entryEase * 0.5 + beatHit * 0.22 + exitPull * 0.28;
        rotateRad = dirSign * (transIn * 0.28 + Math.sin(t * 14) * 0.065 * beatHit);
        shakeX = Math.sin(t * 64) * width * 0.038 * beatHit;
        shakeY = Math.cos(t * 71) * height * 0.03 * beatHit;
        rgbSplit = (beatHit * 0.018 + transIn * 0.012) * width;
        flashAlpha = clamp(transIn * 0.45 + beatHit * 0.24, 0, 0.56);
        motionBlurCopies = 2;
        motionBlurVecX = shakeX * 0.55;
        motionBlurVecY = shakeY * 0.55;
        mirrorTiles = true;
        break;
      }
      case 'retro-vhs': {
        scale = 1.05 + slotProgress * 0.06 + beatHit * 0.05;
        shakeX = Math.sin(t * 36) * width * 0.008 * (beatHit + 0.3);
        rgbSplit = width * 0.0055;
        crossfade = clamp(1 - slotProgress / 0.16, 0, 1);
        drawVhs = true;
        break;
      }
      case 'cinematic-story': {
        scale = 1.04 + slotProgress * 0.08;
        shakeX = (slotProgress - 0.5) * width * 0.03 * dirSign;
        crossfade = clamp(1 - slotProgress / 0.34, 0, 1);
        drawLetterbox = true;
        mirrorTiles = false;
        break;
      }
      case 'zoom-burst': {
        scale = 1.62 - entryEase * 0.6 + beatHit * 0.12 + exitPull * 0.32;
        rotateRad = dirSign * (transIn * 0.26 - exitPull * 0.15);
        shakeX = dirSign * transIn * width * 0.14;
        flashAlpha = clamp(transIn * 0.38, 0, 0.44);
        motionBlurCopies = transIn > 0.18 || exitPull > 0.2 ? 2 : 0;
        motionBlurVecX = dirSign * transIn * width * 0.04;
        mirrorTiles = true;
        break;
      }
      case 'manga-flash': {
        scale = 1.38 - entryEase * 0.34 + beatHit * 0.18;
        rotateRad = Math.sin(t * 14) * 0.045 * beatHit + dirSign * transIn * 0.16;
        shakeX = Math.sin(t * 58) * width * 0.026 * beatHit;
        shakeY = Math.cos(t * 52) * height * 0.02 * beatHit;
        drawSpeedlines = true;
        flashAlpha = clamp(transIn * 0.45 + beatHit * 0.16, 0, 0.52);
        mirrorTiles = true;
        break;
      }
    }
  }

  // Distinct platform finish: CapCut crisp speed-ramp vs Alight Motion mirrored swing & exposure glow
  if (!clipSpec && isCapCutEngine && opts.motionStyle !== 'aesthetic-film' && opts.motionStyle !== 'cinematic-story') {
    scale += microPulse * 0.065;
    flashAlpha = Math.max(flashAlpha, clamp(transIn * 0.36, 0, 0.45));
    rgbSplit = Math.max(rgbSplit, transIn * width * 0.006);
  } else if (!clipSpec && isAmEngine && opts.motionStyle !== 'aesthetic-film' && opts.motionStyle !== 'cinematic-story') {
    mirrorTiles = true;
    drawAmGlow = true;
    rotateRad += Math.sin(t * 3.4) * 0.032 * (0.45 + dropEnergy * 0.75);
  } else if (clipSpec && isAmEngine && opts.motionStyle !== 'aesthetic-film' && opts.motionStyle !== 'cinematic-story') {
    rotateRad += Math.sin(t * 3.2) * 0.025 * (0.4 + dropEnergy * 0.6);
  }

  // Base sample crop variation so unfilled template previews look dynamically distinct per slot
  const emptySampleVar = !active.isUserPhoto && !images.some((s) => s.isUserPhoto);
  const effectiveTransform: SlotTransform = emptySampleVar
    ? {
        zoom: clamp(active.transform.zoom + (activeIdx % 3) * 0.12, 1, 1.8),
        offsetX: clamp(active.transform.offsetX + (activeIdx % 2 === 0 ? -0.08 : 0.08), -0.4, 0.4),
        offsetY: clamp(active.transform.offsetY + ((activeIdx % 3) - 1) * 0.06, -0.35, 0.35),
      }
    : active.transform;
  const cropRect = active.cropRect || DEFAULT_CROP;

  // Draw base image layer + directional motion blur ghosts
  ctx.save();
  ctx.filter = filterCss;

  if (crossfade > 0.02 && prev && prevIdx !== activeIdx) {
    ctx.save();
    ctx.globalAlpha = crossfade;
    ctx.translate(width * 0.5, height * 0.5);
    ctx.scale(1.06, 1.06);
    ctx.translate(-width * 0.5, -height * 0.5);
    drawCoverImage(ctx, prev.img, width, height, 1.0, prev.transform, prev.cropRect || DEFAULT_CROP, mirrorTiles);
    ctx.restore();
  }

  if (motionBlurCopies > 0) {
    for (let m = motionBlurCopies; m >= 1; m -= 1) {
      const f = m / (motionBlurCopies + 1);
      ctx.save();
      ctx.globalAlpha = 0.22 * (1 - f * 0.35);
      ctx.translate(
        width * 0.5 + shakeX - motionBlurVecX * f,
        height * 0.5 + shakeY - motionBlurVecY * f
      );
      ctx.rotate(rotateRad * (1 - f * 0.25));
      ctx.scale(scale * (1 + f * 0.05), scale * (1 + f * 0.05));
      ctx.translate(-width * 0.5, -height * 0.5);
      drawCoverImage(ctx, active.img, width, height, 1.0, effectiveTransform, cropRect, mirrorTiles);
      ctx.restore();
    }
  }

  ctx.save();
  ctx.globalAlpha = crossfade > 0.02 && prev && prevIdx !== activeIdx ? 1 - crossfade : 1;
  ctx.translate(width * 0.5 + shakeX, height * 0.5 + shakeY);
  ctx.rotate(rotateRad);
  ctx.scale(scale, scale);
  ctx.translate(-width * 0.5, -height * 0.5);
  drawCoverImage(ctx, active.img, width, height, 1.0, effectiveTransform, cropRect, mirrorTiles);
  ctx.restore();

  // Chromatic RGB split echo (lightweight additive/alpha ghost pass)
  if (rgbSplit >= 1.5) {
    ctx.save();
    ctx.globalAlpha = 0.24;
    ctx.globalCompositeOperation = 'screen';
    ctx.translate(width * 0.5 + shakeX + rgbSplit, height * 0.5 + shakeY);
    ctx.rotate(rotateRad);
    ctx.scale(scale, scale);
    ctx.translate(-width * 0.5, -height * 0.5);
    drawCoverImage(ctx, active.img, width, height, 1.0, effectiveTransform, cropRect, mirrorTiles);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = '#D61F26';
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  ctx.restore(); // reset filter

  // Warm sunlight leak overlay for Aesthetic Film
  if (drawWarmLeak) {
    const leakX = width * (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(t * 0.7)));
    const grad = ctx.createRadialGradient(leakX, height * 0.18, width * 0.04, leakX, height * 0.18, width * 0.9);
    grad.addColorStop(0, 'rgba(255, 204, 128, 0.28)');
    grad.addColorStop(0.5, 'rgba(214, 108, 60, 0.12)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // Alight Motion ambient exposure glow pulse on beat drop
  if (drawAmGlow && (beatHit > 0.08 || transIn > 0.08)) {
    const glowStrength = clamp(beatHit * 0.25 + transIn * 0.2, 0, 0.44);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(width * 0.5, height * 0.48, width * 0.06, width * 0.5, height * 0.48, width * 0.85);
    g.addColorStop(0, `rgba(255, 255, 255, ${glowStrength})`);
    g.addColorStop(0.55, `rgba(245, 184, 46, ${glowStrength * 0.22})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Manga radial speedlines on beat impact
  if (drawSpeedlines) {
    const alpha = clamp(0.18 + beatHit * 0.48, 0, 0.72);
    ctx.save();
    ctx.translate(width * 0.5, height * 0.5);
    const rays = 36;
    const outer = Math.hypot(width, height) * 0.62;
    const inner = Math.min(width, height) * (0.34 - beatHit * 0.05);
    ctx.strokeStyle = `rgba(10, 10, 10, ${alpha * 0.85})`;
    for (let i = 0; i < rays; i += 1) {
      const ang = (i / rays) * Math.PI * 2 + Math.floor(t * 8) * 0.07;
      const lenBoost = i % 3 === 0 ? 0.86 : 1;
      ctx.lineWidth = i % 2 === 0 ? Math.max(2, width * 0.008) : Math.max(1.5, width * 0.004);
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * inner * lenBoost, Math.sin(ang) * inner * lenBoost);
      ctx.lineTo(Math.cos(ang) * outer, Math.sin(ang) * outer);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Retro VHS scanlines + recording timestamp
  if (drawVhs) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.13)';
    const step = Math.max(4, Math.round(height / 150));
    for (let y = 0; y < height; y += step * 2) {
      ctx.fillRect(0, y, width, Math.max(1, Math.round(step * 0.55)));
    }
    const barY = ((t * height * 0.35) % (height + 40)) - 20;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.fillRect(0, barY, width, Math.max(6, height * 0.012));

    const fs = Math.max(14, Math.round(width * 0.036));
    ctx.font = `700 ${fs}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#FFE8A3';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 4;
    const secs = Math.floor(t).toString().padStart(2, '0');
    const blink = Math.floor(t * 2) % 2 === 0 ? '● ' : '  ';
    ctx.fillText(`${blink}REC 00:${secs}`, width * 0.06, height * 0.08);
    ctx.restore();
  }

  // Soft edge vignette for polished cinema contrast
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.3,
    width * 0.5,
    height * 0.5,
    Math.hypot(width, height) * 0.58
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  // Beat flash impact
  if (flashAlpha > 0.01) {
    ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha})`;
    ctx.fillRect(0, 0, width, height);
  }

  // Cinematic letterbox bars
  if (drawLetterbox) {
    const barH = Math.round(height * 0.09);
    ctx.fillStyle = '#0A0A0A';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  }

  // Clear preview indicator when slots don't have user photos yet (only in live preview, never forced into export)
  if (opts.showEmptySlotTags && !active.isUserPhoto) {
    ctx.save();
    const badgeText = `KLIP ${activeIdx + 1}/${slotCount} · PASANG FOTOMU`;
    const fontSize = Math.max(10, Math.round(width * 0.028));
    ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
    const padX = Math.round(fontSize * 0.85);
    const padY = Math.round(fontSize * 0.45);
    const textW = ctx.measureText(badgeText).width;
    const boxW = textW + padX * 2;
    const boxH = fontSize + padY * 2;
    const boxX = (width - boxW) * 0.5;
    const boxY = height * 0.84 - boxH * 0.5;
    ctx.fillStyle = 'rgba(10, 10, 10, 0.72)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = isAmEngine ? 'rgba(245, 184, 46, 0.9)' : 'rgba(0, 209, 216, 0.9)';
    ctx.lineWidth = Math.max(1, width * 0.003);
    ctx.strokeRect(boxX, boxY, boxW, boxH);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, width * 0.5, boxY + boxH * 0.52);
    ctx.restore();
  }

  // Subtle bottom gradient scrim when text overlay is shown
  if (opts.showTextOverlay && (opts.overlayTitle.trim() || opts.overlaySubtitle.trim())) {
    const scrimH = height * 0.34;
    const scrim = ctx.createLinearGradient(0, height - scrimH, 0, height);
    scrim.addColorStop(0, 'rgba(0,0,0,0)');
    scrim.addColorStop(1, 'rgba(0,0,0,0.78)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, height - scrimH, width, scrimH);

    const textLift = beatHit * height * 0.008;
    const baseY = drawLetterbox ? height * 0.85 : height * 0.88;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    if (opts.overlayTitle.trim()) {
      const titleSize = Math.max(22, Math.round(width * (opts.aspectRatio === '16:9' ? 0.055 : 0.082)));
      ctx.font = `900 ${titleSize}px "Dela Gothic One", "Plus Jakarta Sans", sans-serif`;
      ctx.lineWidth = Math.max(3, titleSize * 0.1);
      ctx.strokeStyle = '#0A0A0A';
      ctx.lineJoin = 'round';
      ctx.strokeText(opts.overlayTitle.trim().slice(0, 28), width * 0.5, baseY - textLift);
      ctx.fillStyle = '#FAF8F3';
      ctx.fillText(opts.overlayTitle.trim().slice(0, 28), width * 0.5, baseY - textLift);
    }

    if (opts.overlaySubtitle.trim()) {
      const subSize = Math.max(12, Math.round(width * (opts.aspectRatio === '16:9' ? 0.02 : 0.032)));
      ctx.font = `700 ${subSize}px "JetBrains Mono", monospace`;
      ctx.fillStyle = '#FF6B6B';
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.shadowBlur = 4;
      ctx.fillText(
        opts.overlaySubtitle.trim().slice(0, 36),
        width * 0.5,
        baseY + subSize * 1.35 - textLift
      );
    }
    ctx.restore();
  }

  // Optional clean small watermark
  if (opts.showWatermark) {
    ctx.save();
    const wmSize = Math.max(11, Math.round(width * 0.024));
    ctx.font = `700 ${wmSize}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(250, 248, 243, 0.78)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
    ctx.shadowBlur = 3;
    ctx.fillText('Vortex Motion', width - width * 0.045, drawLetterbox ? height * 0.125 : height * 0.055);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Persistent Web Audio API engine for both gapless AudioBuffer looping and procedural beat preview.
 * Keeps a single AudioContext alive across pause/play/BPM edits so mobile browsers never suspend or drop sound.
 */
export class BeatSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private nextNoteTime = 0;
  private bpm = 124;
  private style: MotionStyleId = 'jedag-jedug';
  private mode: 'idle' | 'synth' | 'buffer' = 'idle';
  private bufferSource: AudioBufferSourceNode | null = null;
  private activeBuffer: AudioBuffer | null = null;
  private primed = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx && this.ctx.state !== 'closed') {
      return this.ctx;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      const ctx = new AudioCtx();
      const gain = ctx.createGain();
      gain.gain.value = 1;
      gain.connect(ctx.destination);
      this.ctx = ctx;
      this.masterGain = gain;
      this.primed = false;
      return ctx;
    } catch {
      return null;
    }
  }

  unlock(): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (!this.primed && this.masterGain) {
      try {
        const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.masterGain);
        src.start(0);
        this.primed = true;
      } catch {
        // ignore priming error
      }
    }
    return ctx.state === 'running';
  }

  isUnlocked(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  getMode(): 'idle' | 'synth' | 'buffer' {
    return this.mode;
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private stopBufferSourceOnly(): void {
    if (this.bufferSource) {
      try {
        this.bufferSource.onended = null;
        this.bufferSource.stop();
        this.bufferSource.disconnect();
      } catch {
        // ignore
      }
      this.bufferSource = null;
    }
    this.activeBuffer = null;
  }

  private scheduleSynthStep(noteTime: number): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const style = this.style;
    const isKick =
      style === 'phonk-impact' || style === 'jedag-jedug' || style === 'manga-flash'
        ? this.step % 2 === 0 || this.step % 8 === 7
        : this.step % 4 === 0;
    const isHat = this.step % 2 === 1;

    if (isKick) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = style === 'phonk-impact' ? 'triangle' : 'sine';
      const startFreq = style === 'aesthetic-film' || style === 'cinematic-story' ? 110 : 160;
      osc.frequency.setValueAtTime(startFreq, noteTime);
      osc.frequency.exponentialRampToValueAtTime(42, noteTime + 0.14);
      gain.gain.setValueAtTime(style === 'aesthetic-film' ? 0.12 : 0.24, noteTime);
      gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(noteTime);
      osc.stop(noteTime + 0.19);
    }

    if (isHat && style !== 'aesthetic-film' && style !== 'cinematic-story') {
      const bufSize = Math.floor(this.ctx.sampleRate * 0.03);
      const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufSize; i += 1) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 6500;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.06, noteTime);
      gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.03);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(noteTime);
    }

    this.step = (this.step + 1) % 16;
  }

  start(bpm: number, style: MotionStyleId): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    this.bpm = clamp(bpm, 60, 180);
    this.style = style;

    // Seamless BPM / style updates without tearing down AudioContext or dropping beats
    if (this.mode === 'synth' && this.timer !== null) {
      return;
    }

    this.stopBufferSourceOnly();
    this.clearTimer();
    this.mode = 'synth';
    this.step = 0;
    this.nextNoteTime = ctx.currentTime + 0.02;

    const pump = () => {
      if (!this.ctx || this.mode !== 'synth') return;
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
        return;
      }
      if (this.ctx.state !== 'running') return;
      if (this.nextNoteTime < this.ctx.currentTime - 0.25) {
        this.nextNoteTime = this.ctx.currentTime + 0.02;
      }
      const stepSec = 60 / clamp(this.bpm, 60, 180) / 2;
      while (this.nextNoteTime < this.ctx.currentTime + 0.16) {
        this.scheduleSynthStep(this.nextNoteTime);
        this.nextNoteTime += stepSec;
      }
    };

    pump();
    this.timer = window.setInterval(pump, 25);
  }

  startBuffer(buffer: AudioBuffer, offsetSec = 0): boolean {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    if (this.mode === 'buffer' && this.activeBuffer === buffer && this.bufferSource) {
      return true;
    }

    this.clearTimer();
    this.stopBufferSourceOnly();

    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(this.masterGain);
      const dur = Math.max(0.1, buffer.duration || 1);
      const safeOffset = ((offsetSec % dur) + dur) % dur;
      src.start(0, safeOffset);
      this.bufferSource = src;
      this.activeBuffer = buffer;
      this.mode = 'buffer';
      return true;
    } catch {
      this.mode = 'idle';
      this.activeBuffer = null;
      this.bufferSource = null;
      return false;
    }
  }

  seekBuffer(buffer: AudioBuffer, offsetSec: number): void {
    if (this.mode !== 'buffer') return;
    this.stopBufferSourceOnly();
    this.startBuffer(buffer, offsetSec);
  }

  stop(): void {
    this.clearTimer();
    this.stopBufferSourceOnly();
    this.mode = 'idle';
  }

  dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.primed = false;
    }
  }
}

export interface ExportVideoParams {
  width: number;
  height: number;
  fps: number;
  images: LoadedSlotImage[];
  options: RenderOptions;
  customAudioFile?: File | null;
  previewAudioUrl?: string;
  onProgress?: (pct: number, label: string) => void;
  signal?: AbortSignal;
}

export interface ExportVideoResult {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  engine: 'webcodecs-mp4' | 'mediarecorder';
  actualWidth: number;
  actualHeight: number;
  actualFps: number;
  note?: string;
}

function canUseWebCodecsMp4(): boolean {
  return typeof window !== 'undefined' && typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
}

function computeEvenDim(n: number): number {
  const rounded = Math.max(2, Math.round(n));
  return rounded % 2 === 0 ? rounded : rounded - 1;
}

function computeBitrate(width: number, height: number, fps: number): number {
  const pixels = width * height;
  const fpsBoost = fps >= 90 ? 1.25 : fps >= 60 ? 1.12 : 1.0;
  if (pixels >= 1440 * 2000) return Math.round(9_000_000 * fpsBoost);
  if (pixels >= 1080 * 1080) return Math.round(5_500_000 * fpsBoost);
  if (pixels >= 720 * 720) return Math.round(3_200_000 * fpsBoost);
  return Math.round(1_800_000 * fpsBoost);
}

function downscaleDims(width: number, height: number, maxShortSide: number): [number, number] {
  const shortSide = Math.min(width, height);
  if (shortSide <= maxShortSide) return [computeEvenDim(width), computeEvenDim(height)];
  const ratio = maxShortSide / shortSide;
  return [computeEvenDim(width * ratio), computeEvenDim(height * ratio)];
}

const EXPORT_AUDIO_SAMPLE_RATE = 48000;

async function prepareExportAudioBuffer(
  durationSec: number,
  options: RenderOptions,
  customAudioFile?: File | null,
  previewAudioUrl?: string,
  signal?: AbortSignal
): Promise<AudioBuffer | null> {
  if (typeof window === 'undefined') return null;
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!OfflineCtx) return null;

  const targetFrames = Math.max(1, Math.ceil(EXPORT_AUDIO_SAMPLE_RATE * durationSec));
  let decodedSource: AudioBuffer | null = null;

  const tryDecodeBytes = async (rawBuf: ArrayBuffer) => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const tmpCtx = new AudioCtx({ sampleRate: EXPORT_AUDIO_SAMPLE_RATE });
    try {
      return await tmpCtx.decodeAudioData(rawBuf.slice(0));
    } catch {
      return null;
    } finally {
      void tmpCtx.close().catch(() => {});
    }
  };

  if (customAudioFile) {
    try {
      const buf = await customAudioFile.arrayBuffer();
      decodedSource = await tryDecodeBytes(buf);
    } catch {
      decodedSource = null;
    }
  } else if (previewAudioUrl) {
    try {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 10000);
      const onAbort = () => ctrl.abort();
      signal?.addEventListener('abort', onAbort, { once: true });
      const resp = await fetch(previewAudioUrl, { signal: ctrl.signal });
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      if (resp.ok) {
        const buf = await resp.arrayBuffer();
        decodedSource = await tryDecodeBytes(buf);
      }
    } catch {
      decodedSource = null;
    }
  }

  try {
    const offline = new OfflineCtx(2, targetFrames, EXPORT_AUDIO_SAMPLE_RATE);

    if (decodedSource && decodedSource.duration > 0.2) {
      const src = offline.createBufferSource();
      src.buffer = decodedSource;
      src.loop = true;
      src.loopStart = 0;
      src.loopEnd = decodedSource.duration;

      const master = offline.createGain();
      master.gain.setValueAtTime(0.95, 0);
      if (durationSec > 0.5) {
        master.gain.setValueAtTime(0.95, Math.max(0, durationSec - 0.3));
        master.gain.linearRampToValueAtTime(0.01, durationSec);
      }
      src.connect(master);
      master.connect(offline.destination);
      src.start(0);
      return await offline.startRendering();
    }

    const stepSec = 60 / clamp(options.bpm || 120, 60, 180) / 2;
    let step = 0;
    for (let t = 0; t < durationSec - 0.05; t += stepSec) {
      const isKick =
        options.motionStyle === 'phonk-impact' ||
        options.motionStyle === 'jedag-jedug' ||
        options.motionStyle === 'manga-flash'
          ? step % 2 === 0 || step % 8 === 7
          : step % 4 === 0;
      const isHat = step % 2 === 1;

      if (isKick) {
        const osc = offline.createOscillator();
        const gain = offline.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(138, t);
        osc.frequency.exponentialRampToValueAtTime(42, t + 0.13);
        gain.gain.setValueAtTime(0.32, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        osc.connect(gain);
        gain.connect(offline.destination);
        osc.start(t);
        osc.stop(Math.min(durationSec, t + 0.16));
      }
      if (isHat) {
        const hatOsc = offline.createOscillator();
        const hatGain = offline.createGain();
        hatOsc.type = 'triangle';
        hatOsc.frequency.setValueAtTime(840 + (step % 4) * 110, t);
        hatGain.gain.setValueAtTime(0.07, t);
        hatGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        hatOsc.connect(hatGain);
        hatGain.connect(offline.destination);
        hatOsc.start(t);
        hatOsc.stop(Math.min(durationSec, t + 0.06));
      }
      step += 1;
    }

    return await offline.startRendering();
  } catch {
    return null;
  }
}

async function isWebCodecsAacSupported(): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return false;
  try {
    const check = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      numberOfChannels: 2,
      sampleRate: EXPORT_AUDIO_SAMPLE_RATE,
      bitrate: 128_000,
    });
    return Boolean(check.supported);
  } catch {
    return false;
  }
}

/**
 * Exports a real downloadable video in the browser across ALL phones (540p–1440p, 30–120fps)
 * with embedded audio & exact beat-synced choreography matching the preview.
 */
export async function exportTemplateVideo(params: ExportVideoParams): Promise<ExportVideoResult> {
  const { width, height, fps, images, options, customAudioFile, previewAudioUrl, onProgress, signal } = params;
  const reqW = computeEvenDim(width);
  const reqH = computeEvenDim(height);
  const reqFps = clamp(Math.round(fps || 30), 24, 120);

  onProgress?.(1, 'Menyiapkan trek audio & sinkron beat...');
  const audioBuffer = await prepareExportAudioBuffer(
    options.durationSec,
    options,
    customAudioFile,
    previewAudioUrl,
    signal
  );

  // Ensure exported video uses beatMap synced cleanly to the prepared audioBuffer
  const exportBeatMap =
    options.beatMap ||
    analyzeAudioBeatMap(audioBuffer, options.durationSec, images.length, options.bpm);
  const exportOptions: RenderOptions = {
    ...options,
    beatMap: exportBeatMap,
    showEmptySlotTags: false,
  };

  const candidateTargets: Array<{ w: number; h: number; f: number }> = [
    { w: reqW, h: reqH, f: reqFps },
  ];
  const pushUnique = (w: number, h: number, f: number) => {
    if (!candidateTargets.some((c) => c.w === w && c.h === h && c.f === f)) {
      candidateTargets.push({ w, h, f });
    }
  };

  if (reqFps > 60) {
    pushUnique(reqW, reqH, 60);
  }
  const [w1080, h1080] = downscaleDims(reqW, reqH, 1080);
  if (w1080 !== reqW || h1080 !== reqH) {
    pushUnique(w1080, h1080, Math.min(reqFps, 60));
  }
  const [w720, h720] = downscaleDims(reqW, reqH, 720);
  pushUnique(w720, h720, 60);
  pushUnique(w720, h720, 30);
  const [w540, h540] = downscaleDims(reqW, reqH, 540);
  pushUnique(w540, h540, 30);

  const codecCandidates = [
    'avc1.640033',
    'avc1.640032',
    'avc1.64002a',
    'avc1.4d002a',
    'avc1.420028',
    'avc1.42001f',
  ];

  const aacSupported = audioBuffer ? await isWebCodecsAacSupported() : false;

  if (canUseWebCodecsMp4() && (!audioBuffer || aacSupported)) {
    for (const target of candidateTargets) {
      let chosenCodec = '';
      const bitrate = computeBitrate(target.w, target.h, target.f);
      for (const codec of codecCandidates) {
        try {
          const check = await VideoEncoder.isConfigSupported({
            codec,
            width: target.w,
            height: target.h,
            bitrate,
            framerate: target.f,
          });
          if (check.supported) {
            chosenCodec = codec;
            break;
          }
        } catch {
          // Try next profile
        }
      }

      if (!chosenCodec) continue;

      try {
        const res = await encodeWithWebCodecsMp4(
          target.w,
          target.h,
          target.f,
          bitrate,
          chosenCodec,
          images,
          exportOptions,
          aacSupported ? audioBuffer : null,
          onProgress,
          signal
        );
        const adjusted = target.w !== reqW || target.h !== reqH || target.f !== reqFps;
        if (adjusted) {
          const shortReq = Math.min(reqW, reqH);
          const shortAct = Math.min(target.w, target.h);
          res.note = `Perangkat HP menyesuaikan otomatis ke ${shortAct}p · ${target.f}fps (dari ${shortReq}p · ${reqFps}fps) agar ekspor tetap lancar tanpa error.`;
        }
        return res;
      } catch (err) {
        if (signal?.aborted) throw err;
      }
    }
  }

  const mrTargets = [
    { w: reqW, h: reqH, f: Math.min(reqFps, 60) },
    { w: w720, h: h720, f: 30 },
    { w: w540, h: h540, f: 30 },
  ];
  let lastErr: unknown = null;
  for (const t of mrTargets) {
    try {
      const res = await encodeWithMediaRecorder(t.w, t.h, t.f, images, exportOptions, audioBuffer, onProgress, signal);
      const adjusted = t.w !== reqW || t.h !== reqH || t.f !== reqFps;
      if (adjusted) {
        const shortReq = Math.min(reqW, reqH);
        const shortAct = Math.min(t.w, t.h);
        res.note = `Mode kompatibel HP digunakan (${shortAct}p · ${t.f}fps dari ${shortReq}p · ${reqFps}fps) agar video + audio tetap tersimpan mulus.`;
      }
      return res;
    } catch (err) {
      if (signal?.aborted) throw err;
      lastErr = err;
    }
  }

  if (canUseWebCodecsMp4()) {
    for (const target of candidateTargets) {
      try {
        const check = await VideoEncoder.isConfigSupported({
          codec: 'avc1.42001f',
          width: target.w,
          height: target.h,
          bitrate: computeBitrate(target.w, target.h, target.f),
          framerate: target.f,
        });
        if (!check.supported) continue;
        return await encodeWithWebCodecsMp4(
          target.w,
          target.h,
          target.f,
          computeBitrate(target.w, target.h, target.f),
          'avc1.42001f',
          images,
          exportOptions,
          null,
          onProgress,
          signal
        );
      } catch (err) {
        if (signal?.aborted) throw err;
      }
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error('Browser ini belum mendukung perekaman video otomatis. Coba gunakan Chrome terbaru.');
}

async function encodeWithWebCodecsMp4(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
  codec: string,
  images: LoadedSlotImage[],
  options: RenderOptions,
  audioBuffer: AudioBuffer | null,
  onProgress?: (pct: number, label: string) => void,
  signal?: AbortSignal
): Promise<ExportVideoResult> {
  const totalFrames = Math.max(1, Math.round(options.durationSec * fps));
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
    },
    ...(audioBuffer
      ? {
          audio: {
            codec: 'aac',
            numberOfChannels: 2,
            sampleRate: EXPORT_AUDIO_SAMPLE_RATE,
          },
        }
      : {}),
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure({
    codec,
    width,
    height,
    bitrate,
    framerate: fps,
  });

  let audioEncoder: AudioEncoder | null = null;
  if (audioBuffer) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });
    audioEncoder.configure({
      codec: 'mp4a.40.2',
      numberOfChannels: 2,
      sampleRate: EXPORT_AUDIO_SAMPLE_RATE,
      bitrate: 128_000,
    });
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung canvas 2D.');

  const frameDurationUs = Math.round(1_000_000 / fps);
  onProgress?.(2, 'Menyiapkan frame video MP4...');

  for (let i = 0; i < totalFrames; i += 1) {
    if (signal?.aborted) {
      encoder.close();
      audioEncoder?.close();
      throw new DOMException('Render dibatalkan.', 'AbortError');
    }
    if (encodeError) {
      encoder.close();
      audioEncoder?.close();
      throw encodeError;
    }

    const timeSec = i / fps;
    renderTemplateFrame(ctx, width, height, timeSec, images, options);

    const frame = new VideoFrame(canvas, {
      timestamp: i * frameDurationUs,
      duration: frameDurationUs,
    });
    encoder.encode(frame, { keyFrame: i % Math.max(15, fps * 2) === 0 });
    frame.close();

    if (encoder.encodeQueueSize > 8) {
      await new Promise<void>((resolve) => {
        const wait = () => {
          if (encoder.encodeQueueSize <= 3 || signal?.aborted || encodeError) resolve();
          else window.setTimeout(wait, 12);
        };
        wait();
      });
    }

    if (i % 4 === 0 || i === totalFrames - 1) {
      const pct = Math.min(90, Math.round(((i + 1) / totalFrames) * 86) + 3);
      onProgress?.(pct, `Merender MP4 (${i + 1}/${totalFrames} frame)...`);
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    }
  }

  if (audioBuffer && audioEncoder) {
    onProgress?.(93, 'Menggabungkan suara ke video MP4...');
    const left = audioBuffer.getChannelData(0);
    const right = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : left;
    const totalSamples = audioBuffer.length;
    const chunkSamples = 1024;

    for (let offset = 0; offset < totalSamples; offset += chunkSamples) {
      if (signal?.aborted || encodeError) break;
      const len = Math.min(chunkSamples, totalSamples - offset);
      const planar = new Float32Array(len * 2);
      planar.set(left.subarray(offset, offset + len), 0);
      planar.set(right.subarray(offset, offset + len), len);

      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: EXPORT_AUDIO_SAMPLE_RATE,
        numberOfFrames: len,
        numberOfChannels: 2,
        timestamp: Math.round((offset / EXPORT_AUDIO_SAMPLE_RATE) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();
    }
    await audioEncoder.flush();
    audioEncoder.close();
  }

  onProgress?.(98, 'Menyusun file MP4...');
  await encoder.flush();
  encoder.close();
  muxer.finalize();

  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  onProgress?.(100, 'Video MP4 siap disimpan!');
  return {
    blob,
    mimeType: 'video/mp4',
    extension: 'mp4',
    engine: 'webcodecs-mp4',
    actualWidth: width,
    actualHeight: height,
    actualFps: fps,
  };
}

async function encodeWithMediaRecorder(
  width: number,
  height: number,
  fps: number,
  images: LoadedSlotImage[],
  options: RenderOptions,
  audioBuffer: AudioBuffer | null,
  onProgress?: (pct: number, label: string) => void,
  signal?: AbortSignal
): Promise<ExportVideoResult> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung canvas 2D.');

  const canvasStream = canvas.captureStream(fps);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  let audioCtx: AudioContext | null = null;
  let bufferSrc: AudioBufferSourceNode | null = null;
  if (audioBuffer) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx({ sampleRate: EXPORT_AUDIO_SAMPLE_RATE });
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        const dest = audioCtx.createMediaStreamDestination();
        bufferSrc = audioCtx.createBufferSource();
        bufferSrc.buffer = audioBuffer;
        bufferSrc.connect(dest);
        combinedTracks.push(...dest.stream.getAudioTracks());
      }
    } catch {
      audioCtx = null;
    }
  }

  const stream = new MediaStream(combinedTracks);
  const mimeCandidates = [
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const chosenMime =
    typeof MediaRecorder !== 'undefined'
      ? mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || ''
      : '';

  if (!chosenMime) {
    stream.getTracks().forEach((tr) => tr.stop());
    if (audioCtx) void audioCtx.close().catch(() => {});
    throw new Error('Browser ini belum mendukung perekaman video otomatis. Coba gunakan Chrome terbaru.');
  }

  const recorder = new MediaRecorder(stream, {
    mimeType: chosenMime,
    videoBitsPerSecond: computeBitrate(width, height, fps),
  });
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: chosenMime }));
    recorder.onerror = () => reject(new Error('Gagal merekam video di browser.'));
  });

  recorder.start(200);
  if (bufferSrc) bufferSrc.start(0);
  const durationMs = options.durationSec * 1000;
  const startMs = performance.now();

  try {
    await new Promise<void>((resolve, reject) => {
      const step = () => {
        if (signal?.aborted) {
          recorder.stop();
          reject(new DOMException('Render dibatalkan.', 'AbortError'));
          return;
        }
        const elapsed = performance.now() - startMs;
        const timeSec = Math.min(options.durationSec, elapsed / 1000);
        renderTemplateFrame(ctx, width, height, timeSec, images, options);
        const pct = Math.min(98, Math.round((elapsed / durationMs) * 96) + 1);
        onProgress?.(pct, `Merekam video + suara (${pct}%)...`);
        if (elapsed >= durationMs) {
          recorder.stop();
          resolve();
          return;
        }
        window.requestAnimationFrame(step);
      };
      window.requestAnimationFrame(step);
    });
  } finally {
    try {
      bufferSrc?.stop();
    } catch {
      // ignore
    }
    if (audioCtx) void audioCtx.close().catch(() => {});
  }

  const blob = await donePromise;
  stream.getTracks().forEach((tr) => tr.stop());
  const isMp4 = chosenMime.includes('mp4');
  onProgress?.(100, isMp4 ? 'Video MP4 siap disimpan!' : 'Video siap disimpan!');
  return {
    blob,
    mimeType: chosenMime,
    extension: isMp4 ? 'mp4' : 'webm',
    engine: 'mediarecorder',
    actualWidth: width,
    actualHeight: height,
    actualFps: fps,
  };
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar.'));
    img.src = src;
  });
}
