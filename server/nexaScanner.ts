import crypto from 'crypto';
import { BUNDLED_NEXA_BASELINE } from './nexaBaseline.ts';

export const NEXA_UPSTREAM_ORIGIN = 'https://api.nexadev.my.id';
export const NEXA_BASELINE_SETTING_KEY = 'nexa_scanner_baseline_v1';

export interface NexaParamSpec {
  n: string;
  t: string;
  r: number;
  d: string;
}

export interface NexaNormalizedEndpoint {
  uid: string;
  id: string;
  source: 'builtin' | 'custom';
  name: string;
  method: string;
  path: string;
  desc: string;
  folder: string;
  subfolder: string;
  outputType: string;
  needKey: boolean;
  keyParam: string;
  keyDesc: string;
  params: NexaParamSpec[];
  ex: string;
  updatedAt: string;
  createdAt: string;
  fieldHash: string;
}

export interface NexaNormalizedCategory {
  key: string;
  label: string;
  icon: string;
  subs: string[];
}

export interface NexaRemoteSnapshot {
  capturedAt: string;
  upstream: string;
  pageHash: string;
  catalogHash: string;
  categoriesHash: string;
  builtinCount: number;
  customCount: number;
  totalCount: number;
  categories: NexaNormalizedCategory[];
  endpoints: NexaNormalizedEndpoint[];
}

export interface NexaStoredBaseline {
  bundledCatalogHash: string;
  savedAt: string;
  snapshot: NexaRemoteSnapshot;
}

export interface NexaFieldDiff {
  field: string;
  before: string;
  after: string;
}

export interface NexaEndpointChange {
  type: 'added' | 'modified' | 'removed';
  uid: string;
  id: string;
  source: 'builtin' | 'custom';
  name: string;
  method: string;
  path: string;
  folder: string;
  subfolder: string;
  outputType: string;
  needKey: boolean;
  params: NexaParamSpec[];
  desc: string;
  ex: string;
  updatedAt: string;
  inLocalProxy: boolean;
  changedFields: NexaFieldDiff[];
}

export interface NexaCategoryChange {
  type: 'added' | 'modified' | 'removed';
  key: string;
  label: string;
  detail: string;
}

export interface NexaLocalKeyMismatch {
  path: string;
  name: string;
  remoteNeedKey: boolean;
  localNeedKey: boolean;
}

export interface NexaScanResult {
  ok: true;
  checkedAt: string;
  latencyMs: number;
  upstream: string;
  upstreamReachable: boolean;
  baselineCapturedAt: string;
  baselineSource: 'database' | 'bundled-seed';
  hasUpdates: boolean;
  summary: {
    added: number;
    modified: number;
    removed: number;
    categoryChanges: number;
    webScriptChanged: boolean;
    localKeyMismatches: number;
    totalRemoteEndpoints: number;
    totalRemoteBuiltin: number;
    totalRemoteCustom: number;
    totalLocalAllowedPaths: number;
  };
  changes: NexaEndpointChange[];
  categoryChanges: NexaCategoryChange[];
  localKeyMismatches: NexaLocalKeyMismatch[];
  webScriptChanged: boolean;
  remoteCatalogHash: string;
  baselineCatalogHash: string;
  remotePageHash: string;
  baselinePageHash: string;
  latestSnapshot: NexaRemoteSnapshot;
  copyPayload: string;
}

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function cleanPath(p: string): string {
  const trimmed = p.trim();
  if (!trimmed) return '/';
  return trimmed.length > 1 && trimmed.endsWith('/') ? trimmed.slice(0, -1) : trimmed;
}

function stripDynamicCfScripts(html: string): string {
  return html
    .replace(/<script[^>]*>[^<]*window\.__CF\$cv\$params[\s\S]*?<\/script>/gi, '')
    .replace(/<script[^>]+cloudflareinsights[^>]*><\/script>/gi, '');
}

function extractJsonArrayFromHtml(html: string, varName: string): Array<Record<string, unknown>> {
  const idx = html.indexOf(varName);
  if (idx < 0) return [];
  const start = html.indexOf('[', idx);
  if (start < 0) return [];

  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = start; i < html.length; i += 1) {
    const ch = html[i];
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inStr = false;
      }
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === '[') {
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        try {
          const parsed = JSON.parse(html.slice(start, i + 1));
          return Array.isArray(parsed) ? (parsed as Array<Record<string, unknown>>) : [];
        } catch {
          return [];
        }
      }
    }
  }
  return [];
}

function normalizeEndpoint(
  raw: Record<string, unknown>,
  source: 'builtin' | 'custom',
  index: number
): NexaNormalizedEndpoint {
  const id = String(raw.id ?? `idx_${index}`).trim();
  const paramsRaw = Array.isArray(raw.params) ? raw.params : [];
  const params: NexaParamSpec[] = paramsRaw.map((item) => {
    const p = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      n: String(p.n ?? '').trim(),
      t: String(p.t ?? 'string').trim(),
      r: Number(p.r ? 1 : 0),
      d: String(p.d ?? '').trim(),
    };
  });

  const base = {
    uid: `${source}:${id}`,
    id,
    source,
    name: String(raw.name ?? '').trim(),
    method: String(raw.m ?? 'GET').trim().toUpperCase(),
    path: String(raw.path ?? '').trim(),
    desc: String(raw.desc ?? '').trim(),
    folder: String(raw.folder ?? '').trim(),
    subfolder: String(raw.subfolder ?? '').trim(),
    outputType: String(raw.outputType ?? '').trim(),
    needKey: Boolean(raw.needKey),
    keyParam: String(raw.keyParam ?? '').trim(),
    keyDesc: String(raw.keyDesc ?? '').trim(),
    params,
    ex: String(raw.ex ?? '').trim(),
    updatedAt: String(raw.updated_at ?? '').trim(),
    createdAt: String(raw.created_at ?? '').trim(),
  };

  return {
    ...base,
    fieldHash: sha256(JSON.stringify(base)),
  };
}

function normalizeCategory(raw: Record<string, unknown>): NexaNormalizedCategory {
  return {
    key: String(raw.key ?? '').trim(),
    label: String(raw.label ?? '').trim(),
    icon: String(raw.icon ?? '').trim(),
    subs: Array.isArray(raw.subs) ? raw.subs.map((s) => String(s).trim()) : [],
  };
}

export function getBundledBaselineSnapshot(): NexaRemoteSnapshot {
  return BUNDLED_NEXA_BASELINE as unknown as NexaRemoteSnapshot;
}

export function parseStoredBaseline(raw: string | null): NexaStoredBaseline | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<NexaStoredBaseline>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.snapshot ||
      !Array.isArray(parsed.snapshot.endpoints)
    ) {
      return null;
    }
    return parsed as NexaStoredBaseline;
  } catch {
    return null;
  }
}

export async function fetchLiveNexaSnapshot(): Promise<{
  snapshot: NexaRemoteSnapshot;
  latencyMs: number;
}> {
  const startedAt = Date.now();
  const res = await fetch(`${NEXA_UPSTREAM_ORIGIN}/?_scan=${startedAt}`, {
    method: 'GET',
    cache: 'no-store',
    redirect: 'follow',
    signal: AbortSignal.timeout(25000),
    headers: {
      Accept: 'text/html,application/xhtml+xml,*/*',
      'Cache-Control': 'no-cache, no-store, max-age=0',
      Pragma: 'no-cache',
      'User-Agent': 'WahyuDevTools-UpdateScanner/1.0',
    },
  });

  if (!res.ok) {
    throw new Error(`Server api.nexadev.my.id mengembalikan HTTP ${res.status}.`);
  }

  const rawHtml = await res.text();
  const latencyMs = Math.max(1, Date.now() - startedAt);
  const stripped = stripDynamicCfScripts(rawHtml);
  const pageHash = sha256(stripped);

  const rawBuiltin = extractJsonArrayFromHtml(stripped, 'builtinEndpoints');
  const rawCustom = extractJsonArrayFromHtml(stripped, 'customEndpoints');
  const rawCats = extractJsonArrayFromHtml(stripped, 'allCategories');

  if (rawBuiltin.length === 0 && rawCustom.length === 0) {
    throw new Error(
      'Gagal mengekstrak daftar endpoint dari api.nexadev.my.id. Struktur halaman mungkin berubah.'
    );
  }

  const seenUids = new Set<string>();
  const dedupe = (ep: NexaNormalizedEndpoint, idx: number): NexaNormalizedEndpoint => {
    if (!seenUids.has(ep.uid)) {
      seenUids.add(ep.uid);
      return ep;
    }
    const uniqueUid = `${ep.uid}#${idx}`;
    seenUids.add(uniqueUid);
    const next = { ...ep, uid: uniqueUid };
    return {
      ...next,
      fieldHash: sha256(JSON.stringify({ ...next, fieldHash: undefined })),
    };
  };

  const builtin = rawBuiltin.map((e, i) => dedupe(normalizeEndpoint(e, 'builtin', i), i));
  const custom = rawCustom.map((e, i) => dedupe(normalizeEndpoint(e, 'custom', i), i));
  const categories = rawCats.map(normalizeCategory);
  const endpoints = [...builtin, ...custom].sort((a, b) => a.uid.localeCompare(b.uid));
  const categoriesHash = sha256(JSON.stringify(categories));
  const catalogHash = sha256(
    JSON.stringify({ categories, endpoints: endpoints.map((e) => e.fieldHash) })
  );

  return {
    latencyMs,
    snapshot: {
      capturedAt: new Date().toISOString(),
      upstream: NEXA_UPSTREAM_ORIGIN,
      pageHash,
      catalogHash,
      categoriesHash,
      builtinCount: builtin.length,
      customCount: custom.length,
      totalCount: endpoints.length,
      categories,
      endpoints,
    },
  };
}

function formatParamsLine(params: NexaParamSpec[]): string {
  if (!params || params.length === 0) return '(tanpa parameter)';
  return params
    .map((p) => `${p.n}:${p.t}${p.r ? '*' : ''}${p.d ? ` (${p.d})` : ''}`)
    .join(', ');
}

function formatFieldValue(val: unknown): string {
  if (typeof val === 'boolean') return val ? 'true (butuh API Key)' : 'false (publik)';
  if (Array.isArray(val)) return formatParamsLine(val as NexaParamSpec[]);
  const str = String(val ?? '').trim();
  return str || '(kosong)';
}

function buildDetailedCopyPayload(result: Omit<NexaScanResult, 'copyPayload' | 'latestSnapshot'>): string {
  const lines: string[] = [];
  lines.push(`[WAHYUDEV TOOLS · UPDATE TERDETEKSI DARI ${result.upstream}]`);
  lines.push(`Waktu Scan Real-Time : ${new Date(result.checkedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`);
  lines.push(`Baseline Pembanding  : ${result.baselineSource === 'database' ? 'Snapshot Terakhir DB' : 'Baseline Terakhir Web'} (${new Date(result.baselineCapturedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB)`);
  lines.push(`Latency Upstream     : ${result.latencyMs} ms`);
  lines.push(`Hash Katalog         : ${result.baselineCatalogHash.slice(0, 12)} -> ${result.remoteCatalogHash.slice(0, 12)}`);
  lines.push(`Hash Halaman/Script  : ${result.baselinePageHash.slice(0, 12)} -> ${result.remotePageHash.slice(0, 12)}`);
  lines.push('');
  lines.push('RINGKASAN PERUBAHAN:');
  lines.push(`- Penambahan Tools/Endpoint Baru : ${result.summary.added}`);
  lines.push(`- Perbaikan / Perubahan Endpoint : ${result.summary.modified}`);
  lines.push(`- Endpoint Dihapus               : ${result.summary.removed}`);
  lines.push(`- Perubahan Kategori             : ${result.summary.categoryChanges}`);
  lines.push(`- Mismatch API Key Lokal         : ${result.summary.localKeyMismatches}`);
  lines.push(`- Perubahan Script/Halaman Web   : ${result.webScriptChanged ? 'YA' : 'TIDAK'}`);
  lines.push('');

  const added = result.changes.filter((c) => c.type === 'added');
  const modified = result.changes.filter((c) => c.type === 'modified');
  const removed = result.changes.filter((c) => c.type === 'removed');

  if (added.length > 0) {
    lines.push('=== 1. TOOLS / ENDPOINT BARU ===');
    added.forEach((c, idx) => {
      lines.push(`${idx + 1}. [BARU] ${c.name} (${c.method} ${c.path})`);
      lines.push(`   - ID / Sumber   : ${c.id} (${c.source})`);
      lines.push(`   - Kategori      : ${c.folder || '-'}${c.subfolder ? ` / ${c.subfolder}` : ''}`);
      lines.push(`   - Output Type   : ${c.outputType || 'json'}`);
      lines.push(`   - Butuh API Key : ${c.needKey ? 'YA (NEXA_API_KEY)' : 'TIDAK (Publik)'}`);
      lines.push(`   - Parameter     : ${formatParamsLine(c.params)}`);
      lines.push(`   - Deskripsi     : ${c.desc || '-'}`);
      if (c.ex) lines.push(`   - Contoh URL    : ${c.ex}`);
      if (c.updatedAt) lines.push(`   - Updated At    : ${c.updatedAt}`);
    });
    lines.push('');
  }

  if (modified.length > 0) {
    lines.push('=== 2. PERBAIKAN / PERUBAHAN ENDPOINT ===');
    modified.forEach((c, idx) => {
      lines.push(`${idx + 1}. [UBAH] ${c.name} (${c.method} ${c.path}) [Terpasang di Proxy: ${c.inLocalProxy ? 'YA' : 'TIDAK'}]`);
      lines.push(`   - ID / Sumber   : ${c.id} (${c.source}) · Kategori: ${c.folder || '-'}`);
      for (const diff of c.changedFields) {
        lines.push(`   - ${diff.field}:`);
        lines.push(`       Sebelum : ${diff.before}`);
        lines.push(`       Sesudah : ${diff.after}`);
      }
      if (c.ex) lines.push(`   - Contoh URL    : ${c.ex}`);
    });
    lines.push('');
  }

  if (removed.length > 0) {
    lines.push('=== 3. ENDPOINT DIHAPUS DARI API.NEXADEV.MY.ID ===');
    removed.forEach((c, idx) => {
      lines.push(`${idx + 1}. [HAPUS] ${c.name} (${c.method} ${c.path}) [Terpasang di Proxy: ${c.inLocalProxy ? 'YA' : 'TIDAK'}]`);
    });
    lines.push('');
  }

  if (result.categoryChanges.length > 0) {
    lines.push('=== 4. PERUBAHAN KATEGORI ===');
    result.categoryChanges.forEach((cat, idx) => {
      lines.push(`${idx + 1}. [${cat.type.toUpperCase()}] ${cat.label} (${cat.key}) -> ${cat.detail}`);
    });
    lines.push('');
  }

  if (result.localKeyMismatches.length > 0) {
    lines.push('=== 5. SINKRONISASI STATUS API KEY PROXY ===');
    result.localKeyMismatches.forEach((m, idx) => {
      lines.push(`${idx + 1}. ${m.path} (${m.name}): lokal=${m.localNeedKey ? 'needKey' : 'publik'} -> remote=${m.remoteNeedKey ? 'needKey' : 'publik'}`);
    });
    lines.push('');
  }

  if (result.webScriptChanged && result.changes.length === 0 && result.categoryChanges.length === 0) {
    lines.push('=== PERUBAHAN STRUKTUR / SCRIPT HALAMAN ===');
    lines.push(`Hash halaman berubah dari ${result.baselinePageHash} menjadi ${result.remotePageHash} (kemungkinan ada fix/perubahan dokumentasi atau kode di halaman https://api.nexadev.my.id).`);
    lines.push('');
  }

  lines.push('INSTRUKSI UPDATE:');
  lines.push('Tolong perbarui WahyuDev Tools berdasarkan laporan real-time dari https://api.nexadev.my.id di atas:');
  lines.push('1. Sinkronkan NEXA_ALLOWED_PATHS & NEXA_KEYED_PATHS di server/app.ts.');
  lines.push('2. Tambahkan / perbarui / hapus tools & parameter di src/data/toolsCatalog.ts (dan komponen terkait bila perlu).');
  lines.push('3. Perbarui server/nexaBaseline.ts dan README.md (jumlah tools / chapter) agar tetap sinkron.');

  return lines.join('\n');
}

export function compareNexaSnapshot(options: {
  live: NexaRemoteSnapshot;
  baseline: NexaRemoteSnapshot;
  baselineSource: 'database' | 'bundled-seed';
  latencyMs: number;
  allowedPaths: Set<string>;
  keyedPaths: Set<string>;
}): NexaScanResult {
  const { live, baseline, baselineSource, latencyMs, allowedPaths, keyedPaths } = options;

  const cleanAllowed = new Set(Array.from(allowedPaths).map(cleanPath));
  const cleanKeyed = new Set(Array.from(keyedPaths).map(cleanPath));

  const baseMap = new Map(baseline.endpoints.map((e) => [e.uid, e]));
  const liveMap = new Map(live.endpoints.map((e) => [e.uid, e]));
  const changes: NexaEndpointChange[] = [];

  for (const ep of live.endpoints) {
    const prev = baseMap.get(ep.uid);
    const cp = cleanPath(ep.path);
    const inLocalProxy = cleanAllowed.has(cp);

    if (!prev) {
      changes.push({
        type: 'added',
        uid: ep.uid,
        id: ep.id,
        source: ep.source,
        name: ep.name,
        method: ep.method,
        path: ep.path,
        folder: ep.folder,
        subfolder: ep.subfolder,
        outputType: ep.outputType,
        needKey: ep.needKey,
        params: ep.params,
        desc: ep.desc,
        ex: ep.ex,
        updatedAt: ep.updatedAt,
        inLocalProxy,
        changedFields: [],
      });
      continue;
    }

    if (prev.fieldHash !== ep.fieldHash) {
      const changedFields: NexaFieldDiff[] = [];
      const inspectFields: Array<[keyof NexaNormalizedEndpoint, string]> = [
        ['name', 'Nama Tools'],
        ['method', 'HTTP Method'],
        ['path', 'Endpoint Path'],
        ['desc', 'Deskripsi'],
        ['folder', 'Kategori'],
        ['subfolder', 'Sub-kategori'],
        ['outputType', 'Output Type'],
        ['needKey', 'Butuh API Key'],
        ['keyParam', 'Nama Param Key'],
        ['params', 'Parameter'],
        ['ex', 'Contoh URL'],
        ['updatedAt', 'Timestamp Update'],
      ];
      for (const [key, label] of inspectFields) {
        const prevStr = JSON.stringify(prev[key]);
        const nextStr = JSON.stringify(ep[key]);
        if (prevStr !== nextStr) {
          changedFields.push({
            field: label,
            before: formatFieldValue(prev[key]),
            after: formatFieldValue(ep[key]),
          });
        }
      }
      if (changedFields.length > 0) {
        changes.push({
          type: 'modified',
          uid: ep.uid,
          id: ep.id,
          source: ep.source,
          name: ep.name,
          method: ep.method,
          path: ep.path,
          folder: ep.folder,
          subfolder: ep.subfolder,
          outputType: ep.outputType,
          needKey: ep.needKey,
          params: ep.params,
          desc: ep.desc,
          ex: ep.ex,
          updatedAt: ep.updatedAt,
          inLocalProxy,
          changedFields,
        });
      }
    }
  }

  for (const prev of baseline.endpoints) {
    if (!liveMap.has(prev.uid)) {
      const cp = cleanPath(prev.path);
      changes.push({
        type: 'removed',
        uid: prev.uid,
        id: prev.id,
        source: prev.source,
        name: prev.name,
        method: prev.method,
        path: prev.path,
        folder: prev.folder,
        subfolder: prev.subfolder,
        outputType: prev.outputType,
        needKey: prev.needKey,
        params: prev.params,
        desc: prev.desc,
        ex: prev.ex,
        updatedAt: prev.updatedAt,
        inLocalProxy: cleanAllowed.has(cp),
        changedFields: [],
      });
    }
  }

  const baseCatMap = new Map(baseline.categories.map((c) => [c.key, c]));
  const liveCatMap = new Map(live.categories.map((c) => [c.key, c]));
  const categoryChanges: NexaCategoryChange[] = [];

  for (const cat of live.categories) {
    const prev = baseCatMap.get(cat.key);
    if (!prev) {
      categoryChanges.push({
        type: 'added',
        key: cat.key,
        label: cat.label,
        detail: cat.subs.length ? `Sub: ${cat.subs.join(', ')}` : 'Kategori baru',
      });
    } else if (JSON.stringify(prev) !== JSON.stringify(cat)) {
      categoryChanges.push({
        type: 'modified',
        key: cat.key,
        label: cat.label,
        detail: `${prev.label} -> ${cat.label} (subs: ${cat.subs.join(', ') || '-'})`,
      });
    }
  }
  for (const prev of baseline.categories) {
    if (!liveCatMap.has(prev.key)) {
      categoryChanges.push({
        type: 'removed',
        key: prev.key,
        label: prev.label,
        detail: 'Kategori dihapus dari api.nexadev.my.id',
      });
    }
  }

  // Check if any actively proxied path has a needKey mismatch vs live upstream
  const liveByCleanPath = new Map<string, NexaNormalizedEndpoint[]>();
  for (const ep of live.endpoints) {
    const cp = cleanPath(ep.path);
    const list = liveByCleanPath.get(cp) || [];
    list.push(ep);
    liveByCleanPath.set(cp, list);
  }
  const localKeyMismatches: NexaLocalKeyMismatch[] = [];
  for (const [cp, eps] of liveByCleanPath.entries()) {
    if (!cleanAllowed.has(cp)) continue;
    const remoteNeedKey = eps.some((e) => e.needKey);
    const localNeedKey = cleanKeyed.has(cp);
    if (remoteNeedKey !== localNeedKey) {
      localKeyMismatches.push({
        path: eps[0].path,
        name: eps.map((e) => e.name).join(' / '),
        remoteNeedKey,
        localNeedKey,
      });
    }
  }

  const webScriptChanged = baseline.pageHash !== live.pageHash;
  const addedCount = changes.filter((c) => c.type === 'added').length;
  const modifiedCount = changes.filter((c) => c.type === 'modified').length;
  const removedCount = changes.filter((c) => c.type === 'removed').length;

  const hasUpdates =
    changes.length > 0 ||
    categoryChanges.length > 0 ||
    localKeyMismatches.length > 0 ||
    webScriptChanged;

  const coreResult: Omit<NexaScanResult, 'copyPayload' | 'latestSnapshot'> = {
    ok: true,
    checkedAt: live.capturedAt,
    latencyMs,
    upstream: NEXA_UPSTREAM_ORIGIN,
    upstreamReachable: true,
    baselineCapturedAt: baseline.capturedAt,
    baselineSource,
    hasUpdates,
    summary: {
      added: addedCount,
      modified: modifiedCount,
      removed: removedCount,
      categoryChanges: categoryChanges.length,
      webScriptChanged,
      localKeyMismatches: localKeyMismatches.length,
      totalRemoteEndpoints: live.totalCount,
      totalRemoteBuiltin: live.builtinCount,
      totalRemoteCustom: live.customCount,
      totalLocalAllowedPaths: allowedPaths.size,
    },
    changes,
    categoryChanges,
    localKeyMismatches,
    webScriptChanged,
    remoteCatalogHash: live.catalogHash,
    baselineCatalogHash: baseline.catalogHash,
    remotePageHash: live.pageHash,
    baselinePageHash: baseline.pageHash,
  };

  return {
    ...coreResult,
    latestSnapshot: live,
    copyPayload: hasUpdates ? buildDetailedCopyPayload(coreResult) : '',
  };
}
