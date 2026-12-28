import crypto from 'crypto';

export const NEXA_WEB_ORIGIN = 'https://api.nexadev.my.id';
export const NEXA_LOGIN_URL = `${NEXA_WEB_ORIGIN}/home/login.php`;
export const NEXA_DASHBOARD_URL = `${NEXA_WEB_ORIGIN}/home/dashboard.php`;
export const NEXA_ACCOUNT_SETTING_KEY = 'nexa_account_session_v1';

export interface NexaDashboardDetailItem {
  label: string;
  value: string;
}

export interface NexaHistoryPoint {
  ts: number;
  value: number;
}

export interface NexaDashboardProfile {
  fetchedAt: string;
  latencyMs: number;
  dashboardHash: string;
  apiKey: string;
  accountUsername: string;
  accountName: string;
  email: string;
  plan: string;
  status: string;
  limitRemaining: number | null;
  limitTotal: number | null;
  limitUsed: number | null;
  limitPercent: number | null;
  limitText: string;
  resetInfo: string;
  resetTimerSeconds: number | null;
  resetTargetMs: number | null;
  resetElapsedPercent: number | null;
  expiresAt: string;
  totalRequests: string;
  todayRequests: string;
  todayRequestsCount: number | null;
  totalRequestsCount: number | null;
  successRequestsCount: number | null;
  details: NexaDashboardDetailItem[];
}

export interface NexaAccountStoredState {
  version: 1;
  username: string;
  password: string;
  cookieLogin: string;
  activeCookie: string;
  updatedAt: string;
  lastLoginAt: string | null;
  lastLoginMethod: 'cookie' | 'auto-login' | null;
  lastSyncAt: string | null;
  lastSyncOk: boolean;
  lastSyncError: string | null;
  lastChangedAt: string | null;
  recentChanges: string[];
  limitHistory: NexaHistoryPoint[];
  requestHistory: NexaHistoryPoint[];
  profile: NexaDashboardProfile | null;
}

export interface NexaEncryptedEnvelope {
  v: 1;
  alg: 'aes-256-gcm';
  iv: string;
  tag: string;
  data: string;
}

export interface NexaAdminAccountView {
  configured: boolean;
  hasPassword: boolean;
  hasCookieLogin: boolean;
  username: string;
  cookiePreview: string;
  activeCookiePreview: string;
  updatedAt: string | null;
  lastLoginAt: string | null;
  lastLoginMethod: 'cookie' | 'auto-login' | null;
  lastSyncAt: string | null;
  lastSyncOk: boolean;
  lastSyncError: string | null;
  lastChangedAt: string | null;
  recentChanges: string[];
  limitHistory: NexaHistoryPoint[];
  requestHistory: NexaHistoryPoint[];
  apiKeyConfigured: boolean;
  apiKeySource: 'dashboard-auto' | 'env-fallback' | 'none';
  apiKeyMasked: string;
  apiKeyLength: number;
  profile: {
    fetchedAt: string;
    latencyMs: number;
    dashboardHash: string;
    accountUsername: string;
    accountName: string;
    email: string;
    plan: string;
    status: string;
    limitRemaining: number | null;
    limitTotal: number | null;
    limitUsed: number | null;
    limitPercent: number | null;
    limitText: string;
    resetInfo: string;
    resetTimerSeconds: number | null;
    resetTargetMs: number | null;
    resetElapsedPercent: number | null;
    expiresAt: string;
    totalRequests: string;
    todayRequests: string;
    todayRequestsCount: number | null;
    totalRequestsCount: number | null;
    successRequestsCount: number | null;
    details: NexaDashboardDetailItem[];
  } | null;
}

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function deriveEncryptionKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(`nexa-account-cipher:${secret}`).digest();
}

export function encryptNexaAccountState(
  state: NexaAccountStoredState,
  secret: string
): NexaEncryptedEnvelope {
  const key = deriveEncryptionKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(state), 'utf-8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64url'),
    tag: tag.toString('base64url'),
    data: encrypted.toString('base64url'),
  };
}

export function decryptNexaAccountState(
  raw: string | null,
  secret: string
): NexaAccountStoredState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<NexaEncryptedEnvelope>;
    if (
      !parsed ||
      parsed.v !== 1 ||
      parsed.alg !== 'aes-256-gcm' ||
      typeof parsed.iv !== 'string' ||
      typeof parsed.tag !== 'string' ||
      typeof parsed.data !== 'string'
    ) {
      return null;
    }
    const key = deriveEncryptionKey(secret);
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(parsed.iv, 'base64url')
    );
    decipher.setAuthTag(Buffer.from(parsed.tag, 'base64url'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(parsed.data, 'base64url')),
      decipher.final(),
    ]).toString('utf-8');
    const state = JSON.parse(decrypted) as Partial<NexaAccountStoredState>;
    if (!state || typeof state.username !== 'string') return null;
    return {
      version: 1,
      username: state.username,
      password: typeof state.password === 'string' ? state.password : '',
      cookieLogin: typeof state.cookieLogin === 'string' ? state.cookieLogin : '',
      activeCookie: typeof state.activeCookie === 'string' ? state.activeCookie : '',
      updatedAt: typeof state.updatedAt === 'string' ? state.updatedAt : new Date().toISOString(),
      lastLoginAt: typeof state.lastLoginAt === 'string' ? state.lastLoginAt : null,
      lastLoginMethod:
        state.lastLoginMethod === 'cookie' || state.lastLoginMethod === 'auto-login'
          ? state.lastLoginMethod
          : null,
      lastSyncAt: typeof state.lastSyncAt === 'string' ? state.lastSyncAt : null,
      lastSyncOk: Boolean(state.lastSyncOk),
      lastSyncError: typeof state.lastSyncError === 'string' ? state.lastSyncError : null,
      lastChangedAt: typeof state.lastChangedAt === 'string' ? state.lastChangedAt : null,
      recentChanges: Array.isArray(state.recentChanges)
        ? state.recentChanges.filter((item): item is string => typeof item === 'string').slice(0, 12)
        : [],
      limitHistory: Array.isArray(state.limitHistory)
        ? state.limitHistory
            .filter(
              (pt): pt is NexaHistoryPoint =>
                Boolean(pt) &&
                typeof pt.ts === 'number' &&
                Number.isFinite(pt.ts) &&
                typeof pt.value === 'number' &&
                Number.isFinite(pt.value)
            )
            .slice(-24)
        : [],
      requestHistory: Array.isArray(state.requestHistory)
        ? state.requestHistory
            .filter(
              (pt): pt is NexaHistoryPoint =>
                Boolean(pt) &&
                typeof pt.ts === 'number' &&
                Number.isFinite(pt.ts) &&
                typeof pt.value === 'number' &&
                Number.isFinite(pt.value)
            )
            .slice(-24)
        : [],
      profile: state.profile && typeof state.profile === 'object' ? state.profile : null,
    };
  } catch {
    return null;
  }
}

export function sanitizeCookieInput(raw: string): string {
  const cleaned = raw
    .replace(/^cookie\s*:/i, '')
    .replace(/[\r\n]+/g, '; ')
    .trim();
  const pairs: string[] = [];
  const seen = new Set<string>();
  for (const part of cleaned.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!name || /[\s;,\u0000-\u001f\u007f]/.test(name)) continue;
    if (/^(path|domain|expires|max-age|secure|httponly|samesite|priority|partitioned)$/i.test(name)) {
      continue;
    }
    const safeVal = val.replace(/[\r\n\u0000-\u001f\u007f]/g, '');
    if (!seen.has(name)) {
      seen.add(name);
      pairs.push(`${name}=${safeVal}`);
    } else {
      const idx = pairs.findIndex((p) => p.startsWith(`${name}=`));
      if (idx >= 0) pairs[idx] = `${name}=${safeVal}`;
    }
  }
  return pairs.join('; ');
}

function getSetCookieHeaders(res: globalThis.Response): string[] {
  const hdrs = res.headers as unknown as { getSetCookie?: () => string[] };
  if (typeof hdrs.getSetCookie === 'function') {
    return hdrs.getSetCookie();
  }
  const single = res.headers.get('set-cookie');
  return single ? [single] : [];
}

function parseCookieHeaderToMap(header: string): Map<string, string> {
  const map = new Map<string, string>();
  const sanitized = sanitizeCookieInput(header);
  if (!sanitized) return map;
  for (const part of sanitized.split(';')) {
    const trimmed = part.trim();
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim();
    if (name) map.set(name, value);
  }
  return map;
}

function applySetCookiesToMap(map: Map<string, string>, setCookies: string[]): void {
  for (const raw of setCookies) {
    const firstPart = raw.split(';')[0]?.trim() || '';
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = firstPart.slice(0, eqIdx).trim();
    const value = firstPart.slice(eqIdx + 1).trim();
    if (!name) continue;
    if (value === 'deleted' || value === '') {
      map.delete(name);
    } else {
      map.set(name, value);
    }
  }
}

function serializeCookieMap(map: Map<string, string>): string {
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

export function maskCookieHeader(raw: string): string {
  const map = parseCookieHeaderToMap(raw);
  if (map.size === 0) return 'Belum diisi';
  return Array.from(map.entries())
    .map(([k, v]) => {
      if (v.length <= 6) return `${k}=••••`;
      return `${k}=${v.slice(0, 3)}••••${v.slice(-3)}`;
    })
    .join('; ');
}

export function maskApiKey(raw: string): string {
  const key = raw.trim();
  if (!key) return '';
  if (key.length <= 8) return `${key.slice(0, 2)}••••`;
  return `${key.slice(0, 5)}••••••••${key.slice(-4)}`;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function isLoginPageHtml(html: string): boolean {
  const lower = html.toLowerCase();
  return (
    lower.includes('id="loginform"') ||
    lower.includes("id='loginform'") ||
    (lower.includes('name="username"') && lower.includes('name="password"')) ||
    lower.includes('masuk sekarang')
  );
}

function extractLoginErrorFromHtml(html: string): string | null {
  const alertMatch = html.match(/<div[^>]*class=["'][^"']*(?:alert|error|danger)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  if (alertMatch) {
    const text = stripTags(alertMatch[1]);
    if (text) return text;
  }
  if (/username atau password salah/i.test(html)) {
    return 'Username atau password NexaDev salah.';
  }
  return null;
}

function isPlaceholderApiKey(candidate: string): boolean {
  const c = candidate.trim().toLowerCase();
  if (!c || c.length < 8 || c.length > 160) return true;
  if (
    c.includes('your_api_key') ||
    c.includes('your_key') ||
    c.includes('apikey_kamu') ||
    c.includes('example') ||
    c.includes('contoh') ||
    c.includes('placeholder') ||
    c === 'undefined' ||
    c === 'null'
  ) {
    return true;
  }
  if (/\s/.test(candidate)) return true;
  return false;
}

function parseNumericToken(raw: string): number | null {
  const cleaned = raw.replace(/[.,\s]/g, '');
  if (!/^\d+$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function parseNexaDashboardHtml(html: string, latencyMs: number): NexaDashboardProfile {
  const fetchedAt = new Date().toISOString();
  const details: NexaDashboardDetailItem[] = [];
  const seenDetails = new Set<string>();

  const pushDetail = (rawLabel: string, rawValue: string) => {
    const label = rawLabel.replace(/[:：]+$/, '').trim().slice(0, 64);
    const value = rawValue.trim().slice(0, 180);
    if (!label || !value) return;
    if (label.length < 2 || value.length < 1) return;
    // Skip noise/script/template text
    if (/[{};]|function\(|lucide\.createIcons/i.test(label) || /function\(/i.test(value)) return;
    const dedupeKey = `${label.toLowerCase()}::${value.toLowerCase()}`;
    if (seenDetails.has(dedupeKey)) return;
    seenDetails.add(dedupeKey);
    details.push({ label, value });
  };

  // 1. Extract API Key from multiple reliable HTML signals
  let apiKey = '';
  const apiKeyPatterns: RegExp[] = [
    // Explicit element with id/name/data mentioning apikey
    /<input[^>]+(?:id|name)=["'][^"']*(?:api[_-]?key|apikey|user[_-]?key|token)[^"']*["'][^>]+value=["']([^"']+)["']/gi,
    /<input[^>]+value=["']([^"']+)["'][^>]+(?:id|name)=["'][^"']*(?:api[_-]?key|apikey|user[_-]?key|token)[^"']*["']/gi,
    /<(?:code|span|div|p|strong|pre)[^>]+(?:id|class)=["'][^"']*(?:api[_-]?key|apikey|key-val|key-code|token)[^"']*["'][^>]*>([^<]{8,160})<\/(?:code|span|div|p|strong|pre)>/gi,
    // Label "API Key" followed shortly by code/span/input/value
    /(?:api[\s_-]?key|kunci\s*api|apikey\s*anda)[\s\S]{0,220}?(?:value=["']|<code[^>]*>|<span[^>]*>|<strong[^>]*>)([A-Za-z0-9._-]{8,160})/gi,
    // Example API URLs on dashboard containing ?key=ACTUAL_KEY or &key=ACTUAL_KEY
    /[?&](?:api)?key=([A-Za-z0-9._-]{8,160})/gi,
    // Script variable/JSON property
    /["']?(?:api[_-]?key|apikey)["']?\s*[:=]\s*["']([A-Za-z0-9._-]{8,160})["']/gi,
  ];

  for (const regex of apiKeyPatterns) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(html)) !== null) {
      const candidate = decodeHtmlEntities((m[1] || '').trim());
      if (!isPlaceholderApiKey(candidate)) {
        apiKey = candidate;
        break;
      }
    }
    if (apiKey) break;
  }

  // 2. Clean HTML without script/style/svg for structured label-value extraction
  const cleanHtml = html
    .replace(/<script[\s\S]*?<\/script>/gi, '\n')
    .replace(/<style[\s\S]*?<\/style>/gi, '\n')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '\n');

  // Extract <tr><th>Label</th><td>Value</td></tr> or 2-3 column table rows
  const trMatches = cleanHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi);
  for (const tr of trMatches) {
    const cells = [...tr[1].matchAll(/<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)>/gi)].map((c) =>
      stripTags(c[1])
    );
    if (cells.length === 2 && cells[0] && cells[1]) {
      pushDetail(cells[0], cells[1]);
    }
  }

  // Extract <dt>Label</dt><dd>Value</dd>
  const dtMatches = cleanHtml.matchAll(/<dt\b[^>]*>([\s\S]*?)<\/dt>\s*<dd\b[^>]*>([\s\S]*?)<\/dd>/gi);
  for (const dt of dtMatches) {
    pushDetail(stripTags(dt[1]), stripTags(dt[2]));
  }

  // Extract common stat/card containers (value + label or label + value)
  const cardMatches = cleanHtml.matchAll(
    /<(?:div|li|section)\b[^>]*class=["'][^"']*(?:card|stat|metric|info|box|item|row|badge-box|summary)[^"']*["'][^>]*>([\s\S]{1,700}?)<\/(?:div|li|section)>/gi
  );
  for (const card of cardMatches) {
    const blockText = card[1]
      .replace(/<\/(?:div|p|span|h1|h2|h3|h4|h5|strong|label|small|dt|dd|li)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n');
    const lines = blockText
      .split('\n')
      .map((l) => stripTags(l))
      .filter((l) => l.length > 0 && l.length < 140);
    if (lines.length === 2) {
      // Heuristic: determine which is label and which is value
      const [a, b] = lines;
      const aLooksNumeric = /^[\d.,/%+\-∞]+(\s*(?:\/\s*[\d.,]+|req|hit|hari|day|unlimited))?$/i.test(a);
      const bLooksNumeric = /^[\d.,/%+\-∞]+(\s*(?:\/\s*[\d.,]+|req|hit|hari|day|unlimited))?$/i.test(b);
      if (aLooksNumeric && !bLooksNumeric) {
        pushDetail(b, a);
      } else {
        pushDetail(a, b);
      }
    }
  }

  // Also parse clean text line-by-line for "Label: Value" patterns
  const plainLines = cleanHtml
    .replace(/<\/(?:p|div|li|tr|h1|h2|h3|h4|h5|label|span|strong|td|th|dt|dd|br|code|pre|small|em|b)[^>]*>/gi, '\n')
    .split('\n')
    .map((line) => stripTags(line))
    .filter((line) => line.length >= 1 && line.length <= 220);

  for (const line of plainLines) {
    const colonMatch = line.match(/^([A-Za-z0-9\s/_().-]{2,40})\s*[:：]\s*(.{1,140})$/);
    if (colonMatch) {
      const k = colonMatch[1].trim();
      const v = colonMatch[2].trim();
      if (!/^https?$/i.test(k)) {
        pushDetail(k, v);
      }
    }
  }

  // Scan adjacent line pairs for well-known dashboard cards even with deeply nested HTML tags
  const knownMetricLabelRe =
    /^(api\s*key|apikey|kunci\s*api|username|nama|email|paket|plan|tier|role|status|sisa\s*limit|limit\s*harian|daily\s*limit|total\s*limit|limit|kuota|quota|terpakai|limit\s*terpakai|used|remaining|total\s*request(?:s)?|request\s*hari\s*ini|today\s*request(?:s)?|reset(?:\s*limit)?|expired|masa\s*aktif|berlaku\s*sampai)$/i;
  const numericLabelRe =
    /^(sisa\s*limit|limit\s*harian|daily\s*limit|total\s*limit|limit|kuota|quota|terpakai|limit\s*terpakai|used|remaining|total\s*request(?:s)?|request\s*hari\s*ini|today\s*request(?:s)?)$/i;
  const statValueRe =
    /^(?:\d[\d.,/\s%+-]*(?:\s*(?:req|hit|kali|hari|day|left|tersisa))?|unlimited|tanpa\s*batas|∞|vip|free|gratis|pro|premium|standar|basic|aktif|active|nonaktif|inactive)$/i;
  const consumedLines = new Set<number>();

  // Pass 1: Label followed by Value (with guard for numeric labels when value sits above instead)
  for (let i = 0; i < plainLines.length - 1; i += 1) {
    if (consumedLines.has(i) || consumedLines.has(i + 1)) continue;
    const cur = plainLines[i];
    const nxt = plainLines[i + 1];
    if (
      !knownMetricLabelRe.test(cur) ||
      nxt.length > 140 ||
      knownMetricLabelRe.test(nxt) ||
      /^(halo|welcome|selamat)/i.test(nxt)
    ) {
      continue;
    }
    if (apiKey && nxt.includes(apiKey) && !/api[\s_-]?key|kunci\s*api/i.test(cur)) {
      continue;
    }
    if (numericLabelRe.test(cur) && !statValueRe.test(nxt)) {
      continue;
    }
    pushDetail(cur, nxt);
    consumedLines.add(i);
    consumedLines.add(i + 1);
  }

  // Pass 2: Big stat value placed above a metric label (unconsumed lines only)
  for (let i = 1; i < plainLines.length; i += 1) {
    if (consumedLines.has(i) || consumedLines.has(i - 1)) continue;
    const prevLine = plainLines[i - 1];
    const cur = plainLines[i];
    if (knownMetricLabelRe.test(cur) && statValueRe.test(prevLine)) {
      pushDetail(cur, prevLine);
      consumedLines.add(i - 1);
      consumedLines.add(i);
    }
  }

  // Also inspect script variables if dashboard renders JS objects (e.g. const user = {...})
  const scriptJsonRegex = /["']([a-zA-Z0-9_]{2,32})["']\s*:\s*(?:"([^"\n]{1,120})"|(\d+)|true|false)/g;
  const scriptsOnly = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((m) => m[1])
    .filter((s) => !s.includes('window.__CF$cv$params'))
    .join('\n');
  let sm: RegExpExecArray | null;
  while ((sm = scriptJsonRegex.exec(scriptsOnly)) !== null) {
    const key = sm[1];
    const val = sm[2] ?? sm[3] ?? '';
    if (
      val &&
      /^(username|name|email|plan|tier|role|status|limit|quota|remaining|sisa_limit|used|terpakai|requests|today|expired|expires_at|reset|apikey|api_key)$/i.test(
        key
      )
    ) {
      pushDetail(key.replace(/_/g, ' '), val);
    }
  }

  // 3. Map extracted details & full text into canonical fields
  const joinedPlain = plainLines.join('\n');
  const findDetail = (...patterns: RegExp[]): string => {
    for (const pat of patterns) {
      const hit = details.find((d) => pat.test(d.label));
      if (hit) return hit.value;
    }
    return '';
  };

  const findLimitDetail = (...patterns: RegExp[]): string => {
    for (const pat of patterns) {
      const hit = details.find(
        (d) => pat.test(d.label) && (/[\d∞]/.test(d.value) || /unlimited|tanpa\s*batas/i.test(d.value))
      );
      if (hit) return hit.value;
    }
    return findDetail(...patterns);
  };

  let accountUsername = findDetail(/^(username|user|id\s*akun)$/i, /username/i);
  if (!accountUsername) {
    const m = joinedPlain.match(/(?:halo|welcome|selamat datang|hi),?\s*@?([A-Za-z0-9_.-]{3,40})/i);
    if (m) accountUsername = m[1];
  }

  const accountName = findDetail(/^(nama|name|full\s*name)$/i) || accountUsername;
  const email = findDetail(/email/i) || (joinedPlain.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/)?.[0] || '');
  const plan = findDetail(/^(plan|paket|tier|role|level|membership)$/i, /paket|plan|tier/i);
  const status = findDetail(/^(status|status\s*akun|account\s*status)$/i, /status/i) || 'Aktif';
  const resetInfo =
    joinedPlain.match(/reset\s+otomatis[^\n]{0,40}/i)?.[0]?.trim() ||
    findDetail(/reset/i) ||
    (joinedPlain.match(/reset[^\n:]{0,25}[:\s]+([^\n]{3,60})/i)?.[1]?.trim() || '') ||
    'Reset otomatis jam 00:00 WIB';

  // Extract live RESET TIMER directly from dashboard.php so countdown matches Nexa API exactly
  const fetchedMs = Date.parse(fetchedAt) || Date.now();
  const MS_IN_DAY = 86_400_000;
  let resetTimerSeconds: number | null = null;
  let resetTargetMs: number | null = null;
  let resetElapsedPercent: number | null = null;

  // Compute exact daily anchor matching NexaDev dashboard.php (10:00:00.000 UTC / 17:00:00.000 WIB)
  const nexasAnchor = new Date(fetchedMs);
  nexasAnchor.setUTCHours(10, 0, 0, 0);
  if (nexasAnchor.getTime() <= fetchedMs) nexasAnchor.setUTCDate(nexasAnchor.getUTCDate() + 1);
  const nexasAnchorMs = nexasAnchor.getTime();

  const flatForReset = joinedPlain.replace(/\s+/g, ' ');
  const resetClockMatch = flatForReset.match(
    /reset\s*timer[^0-9]{0,28}(\d{1,2})\s*:\s*(\d{2})\s*:\s*(\d{2})/i
  );
  if (resetClockMatch) {
    const hh = Number(resetClockMatch[1]);
    const mm = Number(resetClockMatch[2]);
    const ss = Number(resetClockMatch[3]);
    const secs = hh * 3600 + mm * 60 + ss;
    // Ignore unhydrated 00:00:00 placeholder
    if (secs > 0 && secs <= 86_400) {
      const candidateTargetMs = fetchedMs + secs * 1000;
      const deltaFromAnchor = Math.abs(candidateTargetMs - nexasAnchorMs);
      // Snap to exact anchor when within +/-30s to eliminate HTTP round-trip latency drift;
      // if Nexa ever shifts their schedule by >30s, snap to the nearest whole minute.
      resetTargetMs =
        deltaFromAnchor <= 30_000
          ? nexasAnchorMs
          : Math.round(candidateTargetMs / 60_000) * 60_000;
      resetTimerSeconds = Math.max(0, Math.round((resetTargetMs - fetchedMs) / 1000));
    }
  }

  // Always derive elapsed % from true WIB day progress (UTC+7), never raw UTC HTML (which gives 40% at 16:36 WIB instead of 69%)
  const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
  const wibElapsedMs = (((fetchedMs + WIB_OFFSET_MS) % MS_IN_DAY) + MS_IN_DAY) % MS_IN_DAY;
  resetElapsedPercent = Math.min(100, Math.max(0, Math.round((wibElapsedMs / MS_IN_DAY) * 100)));

  // Fallback to inline JS reset timestamp or UTC schedule if HTML timer was dynamically hydrated
  if (resetTargetMs === null) {
    const tsMatch = scriptsOnly.match(
      /["']?(?:reset_at|resetAt|reset_time|resetTime|next_reset|nextReset|resetTimestamp)["']?\s*[:=]\s*["']?([^"',;\n}]+)/i
    );
    if (tsMatch) {
      const rawVal = tsMatch[1].trim();
      if (/^\d{10,13}$/.test(rawVal)) {
        const parsedTs = rawVal.length === 10 ? Number(rawVal) * 1000 : Number(rawVal);
        if (parsedTs > fetchedMs - 1000 && parsedTs < fetchedMs + 2 * MS_IN_DAY) {
          resetTargetMs = parsedTs;
        }
      } else {
        const parsedIso = Date.parse(rawVal);
        if (Number.isFinite(parsedIso) && parsedIso > fetchedMs - 1000 && parsedIso < fetchedMs + 2 * MS_IN_DAY) {
          resetTargetMs = parsedIso;
        }
      }
    }
  }

  if (resetTargetMs === null) {
    const utcHourMatch = scriptsOnly.match(/setUTCHours\(\s*(\d{1,2})\s*,\s*(\d{1,2})/i);
    if (utcHourMatch) {
      const targetH = Number(utcHourMatch[1]) % 24;
      const targetM = Number(utcHourMatch[2]) % 60;
      const d = new Date(fetchedMs);
      d.setUTCHours(targetH, targetM, 0, 0);
      if (d.getTime() <= fetchedMs) d.setUTCDate(d.getUTCDate() + 1);
      resetTargetMs = d.getTime();
    }
  }

  // Last-resort fallback calibrated to NexaDev dashboard.php's live countdown anchor (10:00 UTC / 17:00 WIB)
  if (resetTargetMs === null) {
    resetTargetMs = nexasAnchorMs;
  }
  if (resetTimerSeconds === null && resetTargetMs !== null) {
    resetTimerSeconds = Math.max(0, Math.round((resetTargetMs - fetchedMs) / 1000));
  }

  const expiresAt = findDetail(/expir|kadaluarsa|masa\s*aktif|berlaku/i);

  // Extract REQUESTS card directly matching NexaDev dashboard:
  // e.g. "10 hari ini · Total 17", "TODAY 10 TOTAL 17 SUCCESS 7"
  const parseFirstInt = (text: string): number | null => {
    const m = text.match(/[\d.,]+/);
    return m ? parseNumericToken(m[0]) : null;
  };

  let todayRequestsCount: number | null = null;
  let totalRequestsCount: number | null = null;
  let successRequestsCount: number | null = null;

  const hariIniTotalMatch = joinedPlain.match(
    /([\d.,]+)\s*hari\s*ini\s*[·•|\-–]\s*total\s*([\d.,]+)/i
  );
  if (hariIniTotalMatch) {
    todayRequestsCount = parseNumericToken(hariIniTotalMatch[1]);
    totalRequestsCount = parseNumericToken(hariIniTotalMatch[2]);
  }

  // Also check explicit "TODAY", "TOTAL", "SUCCESS" labels (either "TODAY\n10" or "TODAY 10")
  const flatText = joinedPlain.replace(/\s+/g, ' ');
  if (todayRequestsCount === null) {
    const m = flatText.match(/\btoday\b\s*[:\-]?\s*([\d.,]+)/i);
    if (m) todayRequestsCount = parseNumericToken(m[1]);
  }
  if (totalRequestsCount === null) {
    const m = flatText.match(/\btotal\b\s*[:\-]?\s*([\d.,]+)/i);
    if (m) totalRequestsCount = parseNumericToken(m[1]);
  }
  const successMatch = flatText.match(/\bsuccess\b\s*[:\-]?\s*([\d.,]+)/i);
  if (successMatch) {
    successRequestsCount = parseNumericToken(successMatch[1]);
  }

  // Fallback to detail rows or script variables
  const totalRequestsDetail = findDetail(/total\s*req|total\s*hit|semua\s*req/i);
  const todayRequestsDetail = findDetail(/hari\s*ini|today\s*req|req\s*today|hit\s*hari/i);
  if (todayRequestsCount === null && todayRequestsDetail) {
    todayRequestsCount = parseFirstInt(todayRequestsDetail);
  }
  if (totalRequestsCount === null && totalRequestsDetail) {
    totalRequestsCount = parseFirstInt(totalRequestsDetail);
  }

  // Also check inline JS objects for today/total/success/limit keys
  const reqScriptToday = scriptsOnly.match(/["']?(?:today|today_requests|req_today|requests_today)["']?\s*[:=]\s*["']?(\d+)/i);
  const reqScriptTotal = scriptsOnly.match(/["']?(?:total_requests|total_req|requests_total|total_hit)["']?\s*[:=]\s*["']?(\d+)/i);
  const reqScriptSuccess = scriptsOnly.match(/["']?(?:success|success_requests|req_success|ok_count)["']?\s*[:=]\s*["']?(\d+)/i);
  if (todayRequestsCount === null && reqScriptToday) todayRequestsCount = Number(reqScriptToday[1]);
  if (totalRequestsCount === null && reqScriptTotal) totalRequestsCount = Number(reqScriptTotal[1]);
  if (successRequestsCount === null && reqScriptSuccess) successRequestsCount = Number(reqScriptSuccess[1]);

  const totalRequests =
    totalRequestsCount !== null ? totalRequestsCount.toLocaleString('id-ID') : totalRequestsDetail;
  const todayRequests =
    todayRequestsCount !== null ? todayRequestsCount.toLocaleString('id-ID') : todayRequestsDetail;

  // Limit parsing: look for "LIMIT TERSISA\n1693 / 5" or "1693/5" and "33860% tersisa dari limit harian"
  const remainingDetail = findLimitDetail(/limit\s*tersisa|sisa\s*limit|remaining\s*limit|sisa\s*kuota|remaining/i);
  const usedDetail = findLimitDetail(/terpakai|limit\s*used|used\s*limit|digunakan|pemakaian/i);
  const totalDetail = findLimitDetail(/^(limit|limit\s*harian|daily\s*limit|total\s*limit|kuota|quota|max\s*limit)$/i, /limit|kuota|quota/i);

  let limitRemaining: number | null = null;
  let limitTotal: number | null = null;
  let limitUsed: number | null = null;
  let limitPercent: number | null = null;
  let limitText = '';

  const parsePair = (text: string): [number, number] | null => {
    const m = text.match(/([\d.,]+)\s*\/\s*([\d.,]+)/);
    if (!m) return null;
    const a = parseNumericToken(m[1]);
    const b = parseNumericToken(m[2]);
    if (a === null || b === null) return null;
    return [a, b];
  };

  // Explicit NexaDev dashboard layout: "LIMIT TERSISA ... 1693 / 5"
  const nexaLimitMatch = flatText.match(/limit\s*tersisa[^0-9]{0,24}([\d.,]+)\s*\/\s*([\d.,]+)/i);
  const nexaPctMatch = flatText.match(/([\d.,]+)\s*%\s*tersisa\s*dari\s*limit/i);
  if (nexaPctMatch) {
    limitPercent = parseNumericToken(nexaPctMatch[1]);
  }

  // Check if any limit text indicates Unlimited
  const unlimitedMatch =
    /unlimited|tanpa\s*batas|∞/i.test(totalDetail) ||
    /unlimited|tanpa\s*batas|∞/i.test(remainingDetail) ||
    joinedPlain.match(/limit[^\n]{0,30}(unlimited|tanpa\s*batas|∞)/i);

  if (unlimitedMatch && !nexaLimitMatch) {
    limitText = 'Unlimited';
  } else if (nexaLimitMatch) {
    // IMPORTANT: NexaDev shows <remaining> / <daily_limit> directly, even when remaining > daily_limit (e.g. 1693 / 5 = 33860%)
    const rem = parseNumericToken(nexaLimitMatch[1]);
    const tot = parseNumericToken(nexaLimitMatch[2]);
    limitRemaining = rem;
    limitTotal = tot;
    if (rem !== null && tot !== null) {
      limitUsed = tot >= rem ? tot - rem : 0;
      if (limitPercent === null && tot > 0) {
        limitPercent = Math.round((rem / tot) * 100);
      }
      limitText = `${rem.toLocaleString('id-ID')} / ${tot.toLocaleString('id-ID')}`;
    }
  } else {
    const pairCandidate =
      parsePair(remainingDetail) ||
      parsePair(usedDetail) ||
      parsePair(totalDetail) ||
      parsePair(joinedPlain.match(/(?:limit|kuota|quota)[^\n]{0,40}[\d.,]+\s*\/\s*[\d.,]+/i)?.[0] || '');

    if (pairCandidate) {
      const [firstNum, secondNum] = pairCandidate;
      if (usedDetail && parsePair(usedDetail)) {
        limitUsed = firstNum;
        limitTotal = secondNum;
        limitRemaining = Math.max(0, secondNum - firstNum);
      } else {
        // Keep exact order (<remaining> / <total>) even when remaining exceeds total
        limitRemaining = firstNum;
        limitTotal = secondNum;
        limitUsed = secondNum >= firstNum ? secondNum - firstNum : 0;
      }
      if (limitPercent === null && limitTotal && limitTotal > 0 && limitRemaining !== null) {
        limitPercent = Math.round((limitRemaining / limitTotal) * 100);
      }
      limitText = `${limitRemaining.toLocaleString('id-ID')} / ${limitTotal.toLocaleString('id-ID')}`;
    } else {
      const remNum = remainingDetail ? parseNumericToken(remainingDetail.match(/[\d.,]+/)?.[0] || '') : null;
      const totNum = totalDetail ? parseNumericToken(totalDetail.match(/[\d.,]+/)?.[0] || '') : null;
      const usedNum = usedDetail ? parseNumericToken(usedDetail.match(/[\d.,]+/)?.[0] || '') : null;

      if (remNum !== null) limitRemaining = remNum;
      if (totNum !== null) limitTotal = totNum;
      if (usedNum !== null) limitUsed = usedNum;

      if (limitRemaining === null && limitTotal !== null && limitUsed !== null) {
        limitRemaining = Math.max(0, limitTotal - limitUsed);
      } else if (limitUsed === null && limitTotal !== null && limitRemaining !== null) {
        limitUsed = limitTotal >= limitRemaining ? limitTotal - limitRemaining : 0;
      }

      if (limitPercent === null && limitTotal && limitTotal > 0 && limitRemaining !== null) {
        limitPercent = Math.round((limitRemaining / limitTotal) * 100);
      }

      if (limitRemaining !== null && limitTotal !== null) {
        limitText = `${limitRemaining.toLocaleString('id-ID')} / ${limitTotal.toLocaleString('id-ID')}`;
      } else if (limitRemaining !== null) {
        limitText = `Sisa ${limitRemaining.toLocaleString('id-ID')}`;
      } else if (limitTotal !== null) {
        limitText = `Limit ${limitTotal.toLocaleString('id-ID')}`;
      } else {
        limitText = remainingDetail || totalDetail || usedDetail || '—';
      }
    }
  }

  // Fallback JS numbers for limit if HTML was dynamically hydrated
  if (limitRemaining === null) {
    const sRem = scriptsOnly.match(/["']?(?:limit_remaining|sisa_limit|remaining|limit_sisa)["']?\s*[:=]\s*["']?(\d+)/i);
    if (sRem) limitRemaining = Number(sRem[1]);
  }
  if (limitTotal === null) {
    const sTot = scriptsOnly.match(/["']?(?:daily_limit|limit_harian|max_limit|limit_total)["']?\s*[:=]\s*["']?(\d+)/i);
    if (sTot) limitTotal = Number(sTot[1]);
  }
  if (limitPercent === null && limitRemaining !== null && limitTotal !== null && limitTotal > 0) {
    limitPercent = Math.round((limitRemaining / limitTotal) * 100);
  }
  if (!limitText || limitText === '—') {
    if (limitRemaining !== null && limitTotal !== null) {
      limitText = `${limitRemaining.toLocaleString('id-ID')} / ${limitTotal.toLocaleString('id-ID')}`;
    } else if (limitRemaining !== null) {
      limitText = String(limitRemaining);
    }
  }

  // Never include full raw API key in general `details` list if masked version is safer; keep a masked hint there
  const sanitizedDetails = details
    .filter((d) => !/^(password|sandi|pass)$/i.test(d.label))
    .map((d) =>
      /api[\s_-]?key|kunci\s*api|apikey/i.test(d.label) && apiKey && d.value.includes(apiKey)
        ? { label: d.label, value: maskApiKey(apiKey) }
        : d
    )
    .slice(0, 36);

  const hashPayload = {
    apiKeyHash: apiKey ? sha256(apiKey) : '',
    accountUsername,
    plan,
    status,
    limitRemaining,
    limitTotal,
    limitUsed,
    limitPercent,
    limitText,
    resetInfo,
    expiresAt,
    totalRequests,
    todayRequests,
    todayRequestsCount,
    totalRequestsCount,
    successRequestsCount,
  };

  return {
    fetchedAt,
    latencyMs,
    dashboardHash: sha256(JSON.stringify(hashPayload)),
    apiKey,
    accountUsername,
    accountName,
    email,
    plan,
    status,
    limitRemaining,
    limitTotal,
    limitUsed,
    limitPercent,
    limitText,
    resetInfo,
    resetTimerSeconds,
    resetTargetMs,
    resetElapsedPercent,
    expiresAt,
    totalRequests,
    todayRequests,
    todayRequestsCount,
    totalRequestsCount,
    successRequestsCount,
    details: sanitizedDetails,
  };
}

export function diffNexaDashboardProfiles(
  prev: NexaDashboardProfile | null,
  next: NexaDashboardProfile
): string[] {
  if (!prev) {
    const init: string[] = [];
    if (next.apiKey) init.push(`API Key terdeteksi otomatis (${maskApiKey(next.apiKey)})`);
    if (next.limitText) init.push(`Limit saat ini: ${next.limitText}`);
    if (next.plan) init.push(`Paket aktif: ${next.plan}`);
    return init;
  }

  const changes: string[] = [];
  if (prev.apiKey !== next.apiKey && next.apiKey) {
    changes.push(
      prev.apiKey
        ? `API Key diperbarui (${maskApiKey(prev.apiKey)} -> ${maskApiKey(next.apiKey)})`
        : `API Key baru terdeteksi (${maskApiKey(next.apiKey)})`
    );
  }
  if (prev.limitText !== next.limitText && next.limitText) {
    changes.push(`Limit berubah: ${prev.limitText || '-'} -> ${next.limitText}`);
  } else if (prev.limitRemaining !== next.limitRemaining && next.limitRemaining !== null) {
    changes.push(`Sisa limit berubah: ${prev.limitRemaining ?? '-'} -> ${next.limitRemaining}`);
  }
  if (prev.limitUsed !== next.limitUsed && next.limitUsed !== null) {
    changes.push(`Pemakaian limit: ${prev.limitUsed ?? '-'} -> ${next.limitUsed}`);
  }
  if (prev.plan !== next.plan && (prev.plan || next.plan)) {
    changes.push(`Paket/Plan berubah: ${prev.plan || '-'} -> ${next.plan || '-'}`);
  }
  if (prev.status !== next.status && (prev.status || next.status)) {
    changes.push(`Status akun berubah: ${prev.status || '-'} -> ${next.status || '-'}`);
  }
  if (prev.totalRequests !== next.totalRequests && next.totalRequests) {
    changes.push(`Total request berubah: ${prev.totalRequests || '-'} -> ${next.totalRequests}`);
  }
  if (prev.expiresAt !== next.expiresAt && (prev.expiresAt || next.expiresAt)) {
    changes.push(`Masa aktif berubah: ${prev.expiresAt || '-'} -> ${next.expiresAt || '-'}`);
  }

  // Detect any newly added or changed detail metric
  const prevMap = new Map(prev.details.map((d) => [d.label.toLowerCase(), d.value]));
  for (const d of next.details) {
    const oldVal = prevMap.get(d.label.toLowerCase());
    if (oldVal === undefined) {
      changes.push(`Detail baru terdeteksi [${d.label}]: ${d.value}`);
    } else if (oldVal !== d.value && !/limit|request|plan|status|expir/i.test(d.label)) {
      changes.push(`${d.label} berubah: ${oldVal} -> ${d.value}`);
    }
    if (changes.length >= 10) break;
  }

  return changes;
}

const REQUEST_HEADERS_BASE = {
  'User-Agent': 'WahyuDevTools-AutoSession/1.0 (+https://api.nexadev.my.id)',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
};

async function fetchDashboardWithCookieJar(
  cookieJar: Map<string, string>
): Promise<{
  authenticated: boolean;
  html: string;
  latencyMs: number;
  redirectLocation: string | null;
}> {
  const startedAt = Date.now();
  let currentUrl = NEXA_DASHBOARD_URL;
  let lastRedirect: string | null = null;

  for (let hop = 0; hop < 3; hop += 1) {
    const cookieHeader = serializeCookieMap(cookieJar);
    const res = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(18000),
      headers: {
        ...REQUEST_HEADERS_BASE,
        Referer: NEXA_LOGIN_URL,
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      },
    });

    applySetCookiesToMap(cookieJar, getSetCookieHeaders(res));

    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      lastRedirect = location;
      let resolved: URL;
      try {
        resolved = new URL(location, currentUrl);
      } catch {
        return {
          authenticated: false,
          html: '',
          latencyMs: Math.max(1, Date.now() - startedAt),
          redirectLocation: location,
        };
      }
      if (resolved.origin !== NEXA_WEB_ORIGIN || /\/login\.php/i.test(resolved.pathname)) {
        return {
          authenticated: false,
          html: '',
          latencyMs: Math.max(1, Date.now() - startedAt),
          redirectLocation: location,
        };
      }
      currentUrl = resolved.toString();
      continue;
    }

    const html = await res.text();
    const latencyMs = Math.max(1, Date.now() - startedAt);
    if (!res.ok || isLoginPageHtml(html)) {
      return {
        authenticated: false,
        html,
        latencyMs,
        redirectLocation: lastRedirect,
      };
    }

    return {
      authenticated: true,
      html,
      latencyMs,
      redirectLocation: lastRedirect,
    };
  }

  return {
    authenticated: false,
    html: '',
    latencyMs: Math.max(1, Date.now() - startedAt),
    redirectLocation: lastRedirect,
  };
}

async function performWebAutoLogin(params: {
  username: string;
  password: string;
  cookieJar: Map<string, string>;
}): Promise<{
  html: string;
  latencyMs: number;
}> {
  const startedAt = Date.now();
  const { username, password, cookieJar } = params;

  // Step 1 (STRICT): Hit https://api.nexadev.my.id/home/login.php first
  const initialCookie = serializeCookieMap(cookieJar);
  const getLoginRes = await fetch(NEXA_LOGIN_URL, {
    method: 'GET',
    redirect: 'manual',
    cache: 'no-store',
    signal: AbortSignal.timeout(18000),
    headers: {
      ...REQUEST_HEADERS_BASE,
      ...(initialCookie ? { Cookie: initialCookie } : {}),
    },
  });
  applySetCookiesToMap(cookieJar, getSetCookieHeaders(getLoginRes));

  // If GET login.php immediately redirects to dashboard.php, cookie/cache session is already authenticated
  const getLoc = getLoginRes.headers.get('location');
  if (getLoginRes.status >= 300 && getLoginRes.status < 400 && getLoc) {
    let resolvedLoc: URL | null = null;
    try {
      resolvedLoc = new URL(getLoc, NEXA_LOGIN_URL);
    } catch {
      resolvedLoc = null;
    }
    if (resolvedLoc && resolvedLoc.origin === NEXA_WEB_ORIGIN && /dashboard\.php/i.test(resolvedLoc.pathname)) {
      const dash = await fetchDashboardWithCookieJar(cookieJar);
      if (dash.authenticated) {
        return { html: dash.html, latencyMs: Math.max(1, Date.now() - startedAt) };
      }
    }
  }

  const loginPageHtml = await getLoginRes.text().catch(() => '');

  // Extract any hidden form fields if present on login.php
  const formBody = new URLSearchParams();
  if (loginPageHtml) {
    const hiddenInputs = loginPageHtml.matchAll(/<input[^>]+type=["']hidden["'][^>]*>/gi);
    for (const inp of hiddenInputs) {
      const nameM = inp[0].match(/name=["']([^"']+)["']/i);
      const valM = inp[0].match(/value=["']([^"']*)["']/i);
      if (nameM && nameM[1]) {
        formBody.set(nameM[1], decodeHtmlEntities(valM ? valM[1] : ''));
      }
    }
  }
  formBody.set('username', username);
  formBody.set('password', password);

  // Step 1b: Submit credentials strictly to https://api.nexadev.my.id/home/login.php
  const postCookie = serializeCookieMap(cookieJar);
  const postRes = await fetch(NEXA_LOGIN_URL, {
    method: 'POST',
    redirect: 'manual',
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
    headers: {
      ...REQUEST_HEADERS_BASE,
      'Content-Type': 'application/x-www-form-urlencoded',
      Origin: NEXA_WEB_ORIGIN,
      Referer: NEXA_LOGIN_URL,
      ...(postCookie ? { Cookie: postCookie } : {}),
    },
    body: formBody.toString(),
  });
  applySetCookiesToMap(cookieJar, getSetCookieHeaders(postRes));

  const postLoc = postRes.headers.get('location');
  if (postRes.status >= 300 && postRes.status < 400) {
    let resolvedPostLoc: URL | null = null;
    if (postLoc) {
      try {
        resolvedPostLoc = new URL(postLoc, NEXA_LOGIN_URL);
      } catch {
        resolvedPostLoc = null;
      }
    }
    const redirectedBackToLogin = Boolean(
      resolvedPostLoc && /\/login\.php/i.test(resolvedPostLoc.pathname)
    );
    if (!redirectedBackToLogin) {
      // Step 2 (STRICT): Login succeeded -> fetch https://api.nexadev.my.id/home/dashboard.php
      const dash = await fetchDashboardWithCookieJar(cookieJar);
      if (dash.authenticated) {
        return { html: dash.html, latencyMs: Math.max(1, Date.now() - startedAt) };
      }
    }
  }

  const postHtml = await postRes.text();
  const loginErr = extractLoginErrorFromHtml(postHtml);
  if (loginErr) {
    throw new Error(loginErr);
  }

  if (!isLoginPageHtml(postHtml) && postRes.ok) {
    // Verify strictly via https://api.nexadev.my.id/home/dashboard.php
    const dash = await fetchDashboardWithCookieJar(cookieJar);
    if (dash.authenticated) {
      return { html: dash.html, latencyMs: Math.max(1, Date.now() - startedAt) };
    }
  }

  throw new Error(
    'Auto-login ke https://api.nexadev.my.id/home/login.php belum terautentikasi ke dashboard.php. Periksa Username, Password, dan Cookie/Cache Login.'
  );
}

export async function syncNexaAccountSession(
  state: NexaAccountStoredState,
  options: { forceLogin?: boolean } = {}
): Promise<NexaAccountStoredState> {
  const nowIso = new Date().toISOString();
  const cookieJar = parseCookieHeaderToMap(state.cookieLogin);
  // Overlay any newer activeCookie (like refreshed PHPSESSID) unless forceLogin wants fresh cookieLogin first
  if (!options.forceLogin && state.activeCookie) {
    for (const [k, v] of parseCookieHeaderToMap(state.activeCookie).entries()) {
      cookieJar.set(k, v);
    }
  }

  let html = '';
  let latencyMs = 1;
  let methodUsed: 'cookie' | 'auto-login' = 'cookie';
  let loggedInAt = state.lastLoginAt;

  // 1. Try cookie session directly first (unless forceLogin is requested)
  if (!options.forceLogin && cookieJar.size > 0) {
    const firstTry = await fetchDashboardWithCookieJar(cookieJar);
    latencyMs = firstTry.latencyMs;
    if (firstTry.authenticated) {
      html = firstTry.html;
      methodUsed = 'cookie';
    }
  }

  // 2. If cookie failed/missing/expired (or forceLogin), auto-login using username + password
  if (!html) {
    if (!state.username || !state.password) {
      throw new Error(
        'Cookie login sudah kedaluwarsa dan Password belum tersimpan untuk auto-login otomatis.'
      );
    }
    const loginAttempt = await performWebAutoLogin({
      username: state.username,
      password: state.password,
      cookieJar,
    });
    html = loginAttempt.html;
    latencyMs = loginAttempt.latencyMs;
    methodUsed = 'auto-login';
    loggedInAt = nowIso;
  }

  const parsedProfile = parseNexaDashboardHtml(html, latencyMs);
  // Preserve prior API key only if dashboard somehow omitted it on a partial HTML frame
  if (!parsedProfile.apiKey && state.profile?.apiKey) {
    parsedProfile.apiKey = state.profile.apiKey;
  }

  const changes = diffNexaDashboardProfiles(state.profile, parsedProfile);
  const refreshedCookie = serializeCookieMap(cookieJar);
  const nowTs = Date.now();

  const prevLimitHistory = Array.isArray(state.limitHistory) ? state.limitHistory : [];
  const nextLimitHistory =
    parsedProfile.limitRemaining !== null
      ? [...prevLimitHistory, { ts: nowTs, value: parsedProfile.limitRemaining }].slice(-24)
      : prevLimitHistory;

  const prevReqHistory = Array.isArray(state.requestHistory) ? state.requestHistory : [];
  const reqSampleVal =
    parsedProfile.todayRequestsCount !== null
      ? parsedProfile.todayRequestsCount
      : parsedProfile.totalRequestsCount;
  const nextReqHistory =
    reqSampleVal !== null
      ? [...prevReqHistory, { ts: nowTs, value: reqSampleVal }].slice(-24)
      : prevReqHistory;

  return {
    ...state,
    activeCookie: refreshedCookie || state.activeCookie || state.cookieLogin,
    lastLoginAt: loggedInAt,
    lastLoginMethod: methodUsed,
    lastSyncAt: nowIso,
    lastSyncOk: true,
    lastSyncError: null,
    lastChangedAt: changes.length > 0 ? nowIso : state.lastChangedAt,
    recentChanges:
      changes.length > 0 ? [...changes, ...state.recentChanges].slice(0, 10) : state.recentChanges,
    limitHistory: nextLimitHistory,
    requestHistory: nextReqHistory,
    profile: parsedProfile,
  };
}

export function buildAdminNexaAccountView(
  state: NexaAccountStoredState | null,
  envFallbackKey: string
): NexaAdminAccountView {
  const cleanEnvKey = envFallbackKey.trim();
  const dashboardKey = state?.profile?.apiKey?.trim() || '';
  const effectiveKey = dashboardKey || cleanEnvKey;
  const apiKeySource: NexaAdminAccountView['apiKeySource'] = dashboardKey
    ? 'dashboard-auto'
    : cleanEnvKey
      ? 'env-fallback'
      : 'none';

  if (!state) {
    return {
      configured: false,
      hasPassword: false,
      hasCookieLogin: false,
      username: '',
      cookiePreview: 'Belum diisi',
      activeCookiePreview: 'Belum ada sesi',
      updatedAt: null,
      lastLoginAt: null,
      lastLoginMethod: null,
      lastSyncAt: null,
      lastSyncOk: false,
      lastSyncError: null,
      lastChangedAt: null,
      recentChanges: [],
      limitHistory: [],
      requestHistory: [],
      apiKeyConfigured: Boolean(effectiveKey),
      apiKeySource,
      apiKeyMasked: effectiveKey ? maskApiKey(effectiveKey) : '',
      apiKeyLength: effectiveKey.length,
      profile: null,
    };
  }

  const { profile } = state;
  return {
    configured: Boolean(state.username && (state.password || state.cookieLogin)),
    hasPassword: Boolean(state.password),
    hasCookieLogin: Boolean(state.cookieLogin),
    username: state.username,
    cookiePreview: maskCookieHeader(state.cookieLogin),
    activeCookiePreview: maskCookieHeader(state.activeCookie || state.cookieLogin),
    updatedAt: state.updatedAt,
    lastLoginAt: state.lastLoginAt,
    lastLoginMethod: state.lastLoginMethod,
    lastSyncAt: state.lastSyncAt,
    lastSyncOk: state.lastSyncOk,
    lastSyncError: state.lastSyncError,
    lastChangedAt: state.lastChangedAt,
    recentChanges: state.recentChanges,
    limitHistory: Array.isArray(state.limitHistory) ? state.limitHistory.slice(-24) : [],
    requestHistory: Array.isArray(state.requestHistory) ? state.requestHistory.slice(-24) : [],
    apiKeyConfigured: Boolean(effectiveKey),
    apiKeySource,
    apiKeyMasked: effectiveKey ? maskApiKey(effectiveKey) : '',
    apiKeyLength: effectiveKey.length,
    profile: profile
      ? {
          fetchedAt: profile.fetchedAt,
          latencyMs: profile.latencyMs,
          dashboardHash: profile.dashboardHash,
          accountUsername: profile.accountUsername || state.username,
          accountName: profile.accountName || state.username,
          email: profile.email,
          plan: profile.plan,
          status: profile.status,
          limitRemaining: profile.limitRemaining,
          limitTotal: profile.limitTotal,
          limitUsed: profile.limitUsed,
          limitPercent:
            profile.limitPercent ??
            (profile.limitRemaining !== null && profile.limitTotal !== null && profile.limitTotal > 0
              ? Math.round((profile.limitRemaining / profile.limitTotal) * 100)
              : null),
          limitText: profile.limitText,
          resetInfo: profile.resetInfo,
          resetTimerSeconds: profile.resetTimerSeconds ?? null,
          resetTargetMs: profile.resetTargetMs ?? null,
          resetElapsedPercent: profile.resetElapsedPercent ?? null,
          expiresAt: profile.expiresAt,
          totalRequests: profile.totalRequests,
          todayRequests: profile.todayRequests,
          todayRequestsCount: profile.todayRequestsCount ?? null,
          totalRequestsCount: profile.totalRequestsCount ?? null,
          successRequestsCount: profile.successRequestsCount ?? null,
          details: profile.details,
        }
      : null,
  };
}
