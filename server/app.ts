import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import nodemailer from 'nodemailer';
import { isJwtFormat, verifyFirebaseIdTokenLocally } from '../src/lib/firebase-admin.ts';
import { getDatabaseProvider, isSqlConfigured } from '../src/db/index.ts';
import {
  deleteAllDbNotifications,
  deleteAtomicUserLimit,
  deleteDbChatMessageById,
  deleteDbChatThread,
  deleteDbNotificationById,
  deleteDbTopUpOrdersByEmail,
  deleteDbUserByEmail,
  getAppSetting,
  getAtomicUserLimit,
  getDbUserByEmail,
  insertDbChatMessage,
  insertDbNotification,
  listAtomicUserLimits,
  listDbChatMessages,
  listDbNotifications,
  listDbTopUpOrders,
  listDbUserAccountsSummary,
  listDbUsers,
  markDbChatThreadRead,
  markDbNotificationRead,
  mutateAtomicUserLimit,
  setAppSetting,
  touchDbUserLastSeen,
  upsertDbTopUpOrder,
  upsertDbUser,
} from '../src/db/users.ts';
import {
  generateDeepSeekBotReply,
  testAssistantBotConnection,
} from './aiReply.ts';
import {
  AI_BOT_SETTING_KEY,
  buildAiBotAdminView,
  decryptAiBotState,
  encryptAiBotState,
  resolveEffectiveAiBotCredentials,
  sanitizeModelInput,
  sanitizeProviderOption,
  type AiBotStoredState,
  type AiEncryptedEnvelope,
} from './aiBotConfig.ts';
import {
  NEXA_ACCOUNT_SETTING_KEY,
  buildAdminNexaAccountView,
  decryptNexaAccountState,
  encryptNexaAccountState,
  sanitizeCookieInput,
  syncNexaAccountSession,
  type NexaAccountStoredState,
} from './nexaAccount.ts';
import { TOPUP_PACKAGES } from '../src/data/topupPackages.ts';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  provider: 'email-otp' | 'google';
  emailVerified: boolean;
  role: 'admin' | 'user';
  isAdmin: boolean;
  apiKey: string;
  channelJoined: boolean;
  limitBalance: number;
  totalLimitUsed: number;
  limitVersion?: number;
  limitUpdatedAt?: number;
  createdAt: string;
  totalRequests: number;
  hasPassword?: boolean;
  lastSeenAt?: number;
  adminOnline24h?: boolean;
  aiAutoReplyEnabled?: boolean;
}

interface StoredAccount extends SessionUser {
  passwordHash?: string; // salt:scryptHex
  lastSeenAt?: number;
}

interface GlobalConfig {
  defaultSignupLimit: number;
  maxRegisteredUsers: number;
  adminOnline24h: boolean;
  aiAutoReplyEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceUntil: number | null;
  maintenanceActivatedAt: number | null;
  updatedAt: string;
}

interface TopUpOrder {
  id: string;
  email: string;
  name: string;
  username?: string;
  packageId: 'am-weekly' | 'capcut-weekly' | 'combo-weekly' | 'plus' | 'pro' | 'max';
  packageName: string;
  limitAmount: number;
  priceIdr: number;
  paymentMethod: 'seabank' | 'qris';
  senderName: string;
  note: string;
  proofImage?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  processedAt?: string;
}

interface ChatMessage {
  id: string;
  threadEmail: string; // lowercase email of the non-admin user
  senderRole: 'admin' | 'user' | 'ai';
  senderEmail: string;
  senderName: string;
  text: string;
  createdAt: string;
  readByAdmin: boolean;
  readByUser: boolean;
}

interface AppNotification {
  id: string;
  recipient: string; // lowercase email OR 'admin'
  title: string;
  body: string;
  type: 'topup' | 'chat' | 'purchase_request' | 'system';
  read: boolean;
  createdAt: string;
}

interface OtpRecord {
  jti: string;
  email: string;
  purpose: 'register' | 'reset' | 'google-register' | 'change-password';
  codeHash: string;
  otpToken: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
  sendCountHour: number;
  windowStart: number;
}

interface OtpChallengePayload {
  jti: string;
  email: string;
  purpose: 'register' | 'reset' | 'google-register' | 'change-password';
  codeHash: string;
  exp: number;
}

interface VerifiedSession {
  userId: string;
  email: string;
  name: string;
  provider: 'email-otp' | 'google';
  emailVerified: boolean;
  expiresAt: number;
  issuedAt?: number;
}

interface PersistedDbSnapshot {
  version: number;
  accounts: StoredAccount[];
  revokedApiKeys: string[];
  globalConfig?: GlobalConfig;
  chatMessages?: ChatMessage[];
  notifications?: AppNotification[];
  topupOrders?: TopUpOrder[];
  passwordHistoryByEmail?: Record<string, string[]>;
  aiBotConfigEncrypted?: AiEncryptedEnvelope | null;
}

// Runtime secrets (prefers SESSION_SECRET env var, otherwise shares generated secret via PostgreSQL across serverless instances)
const RUNTIME_SECRET = crypto.randomBytes(32).toString('hex');
let sharedSigningSecret: string | null = null;
function getSigningSecret(): string {
  return (process.env.SESSION_SECRET || '').trim() || sharedSigningSecret || RUNTIME_SECRET;
}

function getAdminEmail(): string {
  return (process.env.ADMIN_EMAIL || 'wahyuramadhandev@gmail.com').trim().toLowerCase();
}

function isAdminEmail(email: string): boolean {
  const target = email.trim().toLowerCase();
  const admin = getAdminEmail();
  if (target === admin) return true;
  if (target.endsWith('@gmail.com') && admin.endsWith('@gmail.com')) {
    return canonicalizeEmail(target) === canonicalizeEmail(admin);
  }
  return false;
}

class DbUnavailableError extends Error {
  constructor(message = 'Database sedang sibuk. Silakan coba sesaat lagi.') {
    super(message);
    this.name = 'DbUnavailableError';
  }
}

// Persistent account storage path (uses ./data/accounts.json locally, /tmp on read-only serverless)
function resolveStorePath(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return '/tmp/galaxyhub-accounts.json';
  }
  return path.resolve(process.cwd(), 'data', 'accounts.json');
}

const STORE_PATH = resolveStorePath();

// In-memory mirrors synced atomically to STORE_PATH
const accountsByEmail = new Map<string, StoredAccount>();
const apiKeysToEmail = new Map<string, string>();
const revokedApiKeys = new Set<string>();
const deletedEmails = new Set<string>();
const otpByEmail = new Map<string, OtpRecord>();
const otpAttemptsByJti = new Map<string, number>();
const consumedOtpJtis = new Map<string, number>();
const ipSendRate = new Map<string, { count: number; windowStart: number }>();
const ipVerifyRate = new Map<string, { count: number; windowStart: number }>();
const loginFailRate = new Map<string, { count: number; windowStart: number }>();
const limitVersionByEmail = new Map<string, number>();
const firebaseTokenCache = new Map<
  string,
  { user: { uid: string; email: string; name: string; emailVerified: boolean }; expiresAt: number }
>();

const ONLINE_WINDOW_MS = 180_000;
const PRESENCE_DB_TOUCH_THROTTLE_MS = 12_000;
const onlinePresenceByEmail = new Map<string, number>();
const lastDbPresenceTouchByEmail = new Map<string, number>();

function markUserOnline(email: string): void {
  const key = email.trim().toLowerCase();
  if (!key) return;
  const now = Date.now();
  const prevMem = onlinePresenceByEmail.get(key) || 0;
  const wasOffline = prevMem === 0 || now - prevMem > ONLINE_WINDOW_MS;
  onlinePresenceByEmail.set(key, now);
  const acc = accountsByEmail.get(key);
  if (acc) acc.lastSeenAt = now;
  const lastTouch = lastDbPresenceTouchByEmail.get(key) || 0;
  if (isSqlConfigured() && (wasOffline || now - lastTouch >= PRESENCE_DB_TOUCH_THROTTLE_MS)) {
    lastDbPresenceTouchByEmail.set(key, now);
    void touchDbUserLastSeen(key, now);
  }
}

async function markUserOnlineAsync(email: string): Promise<void> {
  const key = email.trim().toLowerCase();
  if (!key) return;
  const now = Date.now();
  onlinePresenceByEmail.set(key, now);
  const acc = accountsByEmail.get(key);
  if (acc) acc.lastSeenAt = now;
  if (isSqlConfigured()) {
    lastDbPresenceTouchByEmail.set(key, now);
    await touchDbUserLastSeen(key, now);
    invalidatePresenceCache();
  }
}

function markUserOffline(email: string): void {
  const key = email.trim().toLowerCase();
  if (!key) return;
  onlinePresenceByEmail.delete(key);
  lastDbPresenceTouchByEmail.delete(key);
  const acc = accountsByEmail.get(key);
  if (acc) acc.lastSeenAt = 0;
  if (isSqlConfigured()) {
    void touchDbUserLastSeen(key, 0);
  }
  invalidatePresenceCache();
}

async function markUserOfflineAsync(email: string): Promise<void> {
  const key = email.trim().toLowerCase();
  if (!key) return;
  onlinePresenceByEmail.delete(key);
  lastDbPresenceTouchByEmail.delete(key);
  const acc = accountsByEmail.get(key);
  if (acc) acc.lastSeenAt = 0;
  if (isSqlConfigured()) {
    await touchDbUserLastSeen(key, 0);
  }
  invalidatePresenceCache();
}

interface PresenceSnapshot {
  onlineCount: number;
  userCount: number;
  adminCount: number;
  totalRegistered: number;
  activeTabCount: number;
  updatedAt: number;
}

let lastVerifiedPresence: PresenceSnapshot | null = null;
let lastPresenceFetchMs = 0;
let presenceFetchPromise: Promise<PresenceSnapshot | null> | null = null;
const PRESENCE_DB_CACHE_TTL_MS = 2000;

function invalidatePresenceCache(): void {
  lastPresenceFetchMs = 0;
  lastVerifiedPresence = null;
}

function buildPresenceFromRows(
  rows: Array<{ email: string; isAdmin?: boolean; emailVerified?: boolean; lastSeenAt?: number }>,
  options?: { useMemory?: boolean; forceOnlineEmail?: string }
): PresenceSnapshot {
  const now = Date.now();
  const useMemory = options?.useMemory !== false;
  const forceCanonical = options?.forceOnlineEmail
    ? canonicalizeEmail(options.forceOnlineEmail)
    : '';
  // Deduplicate by canonical Gmail/email address so dot-aliases never double count
  const byCanonical = new Map<string, { isAdmin: boolean; lastSeenAt: number }>();
  for (const row of rows) {
    const rawEmail = String(row.email || '').trim().toLowerCase();
    if (!rawEmail) continue;
    const isAdmin = isAdminEmail(rawEmail) || Boolean(row.isAdmin);
    if (!isAdmin && row.emailVerified === false) continue;
    const key = canonicalizeEmail(rawEmail);
    const dbSeen = Number(row.lastSeenAt || 0);
    const memSeen = useMemory ? onlinePresenceByEmail.get(rawEmail) || 0 : 0;
    const accSeen = useMemory ? accountsByEmail.get(rawEmail)?.lastSeenAt || 0 : 0;
    const forcedSeen = forceCanonical && key === forceCanonical ? now : 0;
    const effectiveSeen = Math.max(dbSeen, memSeen, accSeen, forcedSeen);
    const prev = byCanonical.get(key);
    byCanonical.set(key, {
      isAdmin: Boolean(prev?.isAdmin || isAdmin),
      lastSeenAt: Math.max(prev?.lastSeenAt || 0, effectiveSeen),
    });
  }

  // Ensure the active authenticated caller is included even if DB row hasn't appeared yet
  if (forceCanonical && options?.forceOnlineEmail && !byCanonical.has(forceCanonical)) {
    byCanonical.set(forceCanonical, {
      isAdmin: isAdminEmail(options.forceOnlineEmail),
      lastSeenAt: now,
    });
  }

  let onlineAdminCount = 0;
  let onlineUserCount = 0;
  const totalRegistered = byCanonical.size;
  // Auto-detect ALL registered verified accounts (Admin + VIP & Non-VIP Users).
  // Accounts stay counted regardless of logout/inactivity until permanently deleted from DB.
  for (const entry of byCanonical.values()) {
    if (entry.isAdmin) onlineAdminCount += 1;
    else onlineUserCount += 1;
  }
  const onlineCount = onlineUserCount + onlineAdminCount;
  return {
    onlineCount,
    userCount: onlineUserCount,
    adminCount: onlineAdminCount,
    totalRegistered,
    activeTabCount: onlineCount,
    updatedAt: now,
  };
}

function getPresenceSnapshot(forceOnlineEmail?: string): PresenceSnapshot {
  const memRows = Array.from(accountsByEmail.values()).map((acc) => ({
    email: acc.email,
    isAdmin: Boolean(acc.isAdmin || isAdminEmail(acc.email)),
    emailVerified: Boolean(acc.emailVerified),
    lastSeenAt: Math.max(Number(acc.lastSeenAt || 0), onlinePresenceByEmail.get(acc.email.toLowerCase()) || 0),
  }));
  const adminEmail = getAdminEmail();
  const adminCanonical = canonicalizeEmail(adminEmail);
  const hasAdmin = memRows.some(
    (r) => canonicalizeEmail(r.email) === adminCanonical || r.isAdmin
  );
  if (!hasAdmin) {
    memRows.push({
      email: adminEmail,
      isAdmin: true,
      emailVerified: true,
      lastSeenAt: Date.now(),
    });
  }
  return buildPresenceFromRows(memRows, { useMemory: true, forceOnlineEmail });
}

async function computeExactPresenceSnapshot(
  force = false,
  forceOnlineEmail?: string
): Promise<PresenceSnapshot | null> {
  if (!isSqlConfigured()) {
    const snap = getPresenceSnapshot(forceOnlineEmail);
    lastVerifiedPresence = snap;
    return snap;
  }
  if (
    !force &&
    !forceOnlineEmail &&
    lastVerifiedPresence &&
    Date.now() - lastPresenceFetchMs < PRESENCE_DB_CACHE_TTL_MS
  ) {
    return lastVerifiedPresence;
  }
  if (!force && !forceOnlineEmail && presenceFetchPromise) return presenceFetchPromise;

  const p = (async (): Promise<PresenceSnapshot | null> => {
    try {
      const dbRows = await listDbUserAccountsSummary();
      const combinedRows: Array<{
        email: string;
        isAdmin?: boolean;
        emailVerified?: boolean;
        lastSeenAt?: number;
      }> = [...dbRows];
      // Always include canonical Admin/Owner account even if DB hasn't written a row yet
      const adminEmail = getAdminEmail();
      const adminCanonical = canonicalizeEmail(adminEmail);
      const hasAdminInDb = dbRows.some(
        (r) => canonicalizeEmail(r.email) === adminCanonical || isAdminEmail(r.email) || Boolean(r.isAdmin)
      );
      if (!hasAdminInDb) {
        const memAdmin = accountsByEmail.get(adminEmail);
        if (memAdmin) {
          combinedRows.push({
            email: memAdmin.email,
            isAdmin: true,
            emailVerified: true,
            lastSeenAt: Number(memAdmin.lastSeenAt || Date.now()),
          });
          syncAccountToDb(memAdmin);
        } else {
          combinedRows.push({
            email: adminEmail,
            isAdmin: true,
            emailVerified: true,
            lastSeenAt: Date.now(),
          });
        }
      }
      // Also include any verified memory account created in this container not yet visible in read
      const seenCanon = new Set(combinedRows.map((r) => canonicalizeEmail(r.email)));
      for (const acc of accountsByEmail.values()) {
        if (!acc.emailVerified || deletedEmails.has(acc.email.toLowerCase())) continue;
        const c = canonicalizeEmail(acc.email);
        if (!seenCanon.has(c)) {
          seenCanon.add(c);
          combinedRows.push({
            email: acc.email,
            isAdmin: Boolean(acc.isAdmin || isAdminEmail(acc.email)),
            emailVerified: true,
            lastSeenAt: Number(acc.lastSeenAt || Date.now()),
          });
        }
      }
      const snap = buildPresenceFromRows(combinedRows, {
        useMemory: false,
        forceOnlineEmail,
      });
      lastVerifiedPresence = snap;
      lastPresenceFetchMs = Date.now();
      return snap;
    } catch {
      // Never return a partial/unhydrated in-memory count on transient DB errors (prevents flickering)
      return lastVerifiedPresence;
    } finally {
      presenceFetchPromise = null;
    }
  })();

  if (!force && !forceOnlineEmail) {
    presenceFetchPromise = p;
  }
  return p;
}

let persistTimer: NodeJS.Timeout | null = null;

// Global shared config, chat messages, notifications, and TopUp orders (persisted atomically)
const globalConfig: GlobalConfig = {
  defaultSignupLimit: 0,
  maxRegisteredUsers: 0,
  adminOnline24h: true,
  aiAutoReplyEnabled: false,
  maintenanceMode: false,
  maintenanceUntil: null,
  maintenanceActivatedAt: null,
  updatedAt: new Date().toISOString(),
};
const chatMessages: ChatMessage[] = [];
const notifications: AppNotification[] = [];
const topupOrders: TopUpOrder[] = [];

type UserLimitRecord = { limitBalance: number; totalLimitUsed: number; version?: number; updatedAt?: number };

function applyLimitSnapshotIfNewer(
  acc: StoredAccount,
  incoming: { limitBalance: number; totalLimitUsed: number; version?: number; updatedAt?: number } | null | undefined,
  force = false
): void {
  if (!incoming || isAdminEmail(acc.email)) return;
  const email = acc.email.trim().toLowerCase();
  const knownVer = Math.max(limitVersionByEmail.get(email) ?? 0, acc.limitVersion ?? 0);
  const incVer = Math.max(0, Math.floor(Number(incoming.version ?? 0)));
  if (!force && incVer < knownVer) {
    return;
  }
  const safeBal = Math.max(0, Math.floor(Number(incoming.limitBalance ?? 0)));
  const safeUsed = Math.max(0, Math.floor(Number(incoming.totalLimitUsed ?? 0)));
  const nextVer = Math.max(knownVer, incVer);
  const nextUpd = Number.isFinite(Number(incoming.updatedAt)) ? Number(incoming.updatedAt) : Date.now();
  acc.limitBalance = safeBal;
  acc.totalLimitUsed = safeUsed;
  acc.limitVersion = nextVer;
  acc.limitUpdatedAt = nextUpd;
  limitVersionByEmail.set(email, nextVer);
}

async function readLimitsMapFromDb(): Promise<Record<string, UserLimitRecord>> {
  if (!isSqlConfigured()) return {};
  try {
    return await listAtomicUserLimits();
  } catch {
    return {};
  }
}

async function persistLimitsToDb(options?: {
  overrideEmails?: string[];
  deleteEmail?: string;
}): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    if (options?.deleteEmail) {
      const delEmail = options.deleteEmail.trim().toLowerCase();
      limitVersionByEmail.delete(delEmail);
      await deleteAtomicUserLimit(delEmail);
      const raw = await getAppSetting('user_limits_map');
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          if (parsed && typeof parsed === 'object' && delEmail in parsed) {
            delete parsed[delEmail];
            await setAppSetting('user_limits_map', JSON.stringify(parsed));
          }
        } catch {
          // Ignore malformed legacy map
        }
      }
      return;
    }

    const targets = options?.overrideEmails?.map((e) => e.trim().toLowerCase()).filter(Boolean) || [];
    for (const email of targets) {
      if (isAdminEmail(email)) continue;
      const acc = accountsByEmail.get(email);
      if (!acc) continue;
      const saved = await mutateAtomicUserLimit(email, () => ({
        limitBalance: Math.max(0, Math.floor(acc.limitBalance ?? 0)),
        totalLimitUsed: Math.max(0, Math.floor(acc.totalLimitUsed ?? 0)),
      }));
      if (saved) applyLimitSnapshotIfNewer(acc, saved, true);
    }
  } catch (err) {
    console.error('Failed to persist user limit:', err);
  }
}

async function mutateUserLimitAtomically(
  email: string,
  acc: StoredAccount | undefined,
  updater: (current: { limitBalance: number; totalLimitUsed: number }) => { limitBalance: number; totalLimitUsed: number } | null
): Promise<{ limitBalance: number; totalLimitUsed: number; version: number; updatedAt: number } | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || isAdminEmail(normalized)) return null;

  if (isSqlConfigured()) {
    const saved = await mutateAtomicUserLimit(normalized, (curr) => updater(curr));
    if (!saved) return null;
    if (acc) applyLimitSnapshotIfNewer(acc, saved, true);
    else limitVersionByEmail.set(normalized, saved.version);
    return saved;
  }

  const currentBal = Math.max(0, Math.floor(acc?.limitBalance ?? 0));
  const currentUsed = Math.max(0, Math.floor(acc?.totalLimitUsed ?? 0));
  const nextVals = updater({ limitBalance: currentBal, totalLimitUsed: currentUsed });
  if (!nextVals) return null;
  const nextVer = (limitVersionByEmail.get(normalized) ?? acc?.limitVersion ?? 0) + 1;
  const rec = {
    limitBalance: Math.max(0, Math.floor(nextVals.limitBalance)),
    totalLimitUsed: Math.max(0, Math.floor(nextVals.totalLimitUsed)),
    version: nextVer,
    updatedAt: Date.now(),
  };
  if (acc) applyLimitSnapshotIfNewer(acc, rec, true);
  else limitVersionByEmail.set(normalized, nextVer);
  return rec;
}

async function persistOrdersToDb(mergedOrder?: TopUpOrder): Promise<void> {
  if (!isSqlConfigured()) return;
  if (mergedOrder) {
    await upsertDbTopUpOrder(mergedOrder);
    const idx = topupOrders.findIndex((o) => o.id === mergedOrder.id);
    if (idx >= 0) {
      topupOrders[idx] = mergedOrder;
    } else {
      topupOrders.push(mergedOrder);
      if (topupOrders.length > 300) {
        topupOrders.splice(0, topupOrders.length - 300);
      }
    }
    return;
  }
  const latest = topupOrders.slice(-20);
  await Promise.all(latest.map((o) => upsertDbTopUpOrder(o)));
}

async function purgeUserTopUpOrders(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return;
  for (let i = topupOrders.length - 1; i >= 0; i -= 1) {
    if (String(topupOrders[i]?.email || '').trim().toLowerCase() === cleanEmail) {
      topupOrders.splice(i, 1);
    }
  }
  if (!isSqlConfigured()) return;
  await deleteDbTopUpOrdersByEmail(cleanEmail);
}

const VIP_MEMBERSHIPS_SETTING_KEY = 'vip_memberships';

interface VipRecord {
  alightMotionExpiresAt?: number | null;
  capcutExpiresAt?: number | null;
  activatedAt?: number;
  updatedAt: number;
}

export interface ComputedVipInfo {
  isVip: boolean;
  vipAlightMotion: boolean;
  vipCapcut: boolean;
  vipAlightMotionExpiresAt: number | null;
  vipCapcutExpiresAt: number | null;
  vipTier: 'none' | 'am-weekly' | 'capcut-weekly' | 'both' | 'owner';
  vipExpiresAt: number | null;
  vipStartedAt: number | null;
  vipLabel: string;
}

const VIP_MAP_CACHE_TTL_MS = 5000;
let memoryVipMap: Record<string, VipRecord> = {};
let vipMapCacheAt = 0;

function normalizeRawVipEntry(raw: unknown, now: number): { rec: VipRecord | null; changed: boolean } {
  if (!raw || typeof raw !== 'object') return { rec: null, changed: true };
  const obj = raw as Record<string, unknown>;
  let am: number | null | undefined;
  let cc: number | null | undefined;
  let changed = false;

  // Migrate legacy single-tier format cleanly if present
  if (typeof obj.tier === 'string') {
    changed = true;
    const legacyExp = typeof obj.expiresAt === 'number' ? obj.expiresAt : null;
    am = legacyExp;
    cc = legacyExp;
  } else {
    am =
      obj.alightMotionExpiresAt === null
        ? null
        : typeof obj.alightMotionExpiresAt === 'number'
          ? obj.alightMotionExpiresAt
          : undefined;
    cc =
      obj.capcutExpiresAt === null
        ? null
        : typeof obj.capcutExpiresAt === 'number'
          ? obj.capcutExpiresAt
          : undefined;
  }

  // Automatically remove any expired VIP entitlement when time runs out
  if (typeof am === 'number' && am <= now) {
    am = undefined;
    changed = true;
  }
  if (typeof cc === 'number' && cc <= now) {
    cc = undefined;
    changed = true;
  }

  const hasAm = am !== undefined;
  const hasCc = cc !== undefined;
  if (!hasAm && !hasCc) {
    return { rec: null, changed: true };
  }

  const updatedAt = typeof obj.updatedAt === 'number' ? obj.updatedAt : now;
  const activatedAt = typeof obj.activatedAt === 'number' ? obj.activatedAt : updatedAt;
  const nextRec: VipRecord = {
    ...(hasAm ? { alightMotionExpiresAt: am } : {}),
    ...(hasCc ? { capcutExpiresAt: cc } : {}),
    activatedAt,
    updatedAt,
  };
  return { rec: nextRec, changed };
}

async function readVipMap(): Promise<Record<string, VipRecord>> {
  const now = Date.now();
  // Serve fresh in-memory cache within TTL to keep tool API requests fast
  if (vipMapCacheAt > 0 && now - vipMapCacheAt < VIP_MAP_CACHE_TTL_MS) {
    let anyExpired = false;
    for (const rec of Object.values(memoryVipMap)) {
      if (
        (typeof rec.alightMotionExpiresAt === 'number' && rec.alightMotionExpiresAt <= now) ||
        (typeof rec.capcutExpiresAt === 'number' && rec.capcutExpiresAt <= now)
      ) {
        anyExpired = true;
        break;
      }
    }
    if (!anyExpired) {
      return memoryVipMap;
    }
  }

  let sourceMap: Record<string, unknown> = memoryVipMap;

  if (isSqlConfigured()) {
    try {
      const raw = await getAppSetting(VIP_MEMBERSHIPS_SETTING_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          sourceMap = parsed as Record<string, unknown>;
        }
      }
    } catch {
      // Fallback to in-memory cache
    }
  }

  const clean: Record<string, VipRecord> = {};
  let dirty = false;
  for (const [k, v] of Object.entries(sourceMap)) {
    const emailKey = k.trim().toLowerCase();
    if (!emailKey) {
      dirty = true;
      continue;
    }
    const { rec, changed } = normalizeRawVipEntry(v, now);
    if (changed) dirty = true;
    if (rec) {
      clean[emailKey] = rec;
    }
  }

  memoryVipMap = clean;
  vipMapCacheAt = now;
  if (dirty) {
    await writeVipMap(clean).catch(() => {});
  }
  return memoryVipMap;
}

async function writeVipMap(nextMap: Record<string, VipRecord>): Promise<void> {
  memoryVipMap = nextMap;
  vipMapCacheAt = Date.now();
  if (isSqlConfigured()) {
    await setAppSetting(VIP_MEMBERSHIPS_SETTING_KEY, JSON.stringify(nextMap));
  }
}

const USER_PROFILES_SETTING_KEY = 'user_profiles';
const USER_AVATAR_KEY_PREFIX = 'user_avatar:';

interface UserProfileRecord {
  username?: string;
  avatarUrl?: string;
  updatedAt: number;
}

let memoryProfileMap: Record<string, UserProfileRecord> = {};
const memoryAvatarMap = new Map<string, string>();

function normalizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^@+/, '');
}

function isValidUsernameFormat(username: string): boolean {
  return /^[A-Za-z0-9._]{3,24}$/.test(username);
}

function sanitizeAvatarDataUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/jpeg;base64,') || trimmed.startsWith('data:image/png;base64,') || trimmed.startsWith('data:image/webp;base64,')) {
    if (trimmed.length > 900_000) return '';
    return trimmed;
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString().slice(0, 500);
  } catch {
    return '';
  }
  return '';
}

async function readUserAvatar(email: string, legacyProfileMap?: Record<string, UserProfileRecord>): Promise<string | null> {
  const key = email.trim().toLowerCase();
  if (!key) return '';
  if (memoryAvatarMap.has(key)) {
    const cached = memoryAvatarMap.get(key) || '';
    if (cached) return cached;
  }
  if (isSqlConfigured()) {
    try {
      const raw = await getAppSetting(`${USER_AVATAR_KEY_PREFIX}${key}`);
      if (typeof raw === 'string') {
        const clean = sanitizeAvatarDataUrl(raw);
        if (clean) {
          memoryAvatarMap.set(key, clean);
          return clean;
        }
        // Explicit empty string stored in isolated avatar key means user deleted photo
        if (raw === '') {
          memoryAvatarMap.set(key, '');
          return '';
        }
      }
    } catch {
      // Transient DB error: return cached avatar if any, otherwise null so callers omit avatarUrl instead of wiping it
      if (memoryAvatarMap.has(key)) {
        return memoryAvatarMap.get(key) || '';
      }
      const legacyCached = legacyProfileMap?.[key]?.avatarUrl || memoryProfileMap[key]?.avatarUrl || '';
      return legacyCached ? legacyCached : null;
    }
  }
  const legacyAvatar = legacyProfileMap?.[key]?.avatarUrl || memoryProfileMap[key]?.avatarUrl || '';
  if (legacyAvatar) {
    memoryAvatarMap.set(key, legacyAvatar);
    return legacyAvatar;
  }
  return memoryAvatarMap.has(key) ? memoryAvatarMap.get(key) || '' : '';
}

async function writeUserAvatar(email: string, avatarUrl: string): Promise<void> {
  const key = email.trim().toLowerCase();
  if (!key) return;
  const clean = avatarUrl ? sanitizeAvatarDataUrl(avatarUrl) : '';
  memoryAvatarMap.set(key, clean);
  if (isSqlConfigured()) {
    await setAppSetting(`${USER_AVATAR_KEY_PREFIX}${key}`, clean);
  }
}

async function readProfileMap(): Promise<Record<string, UserProfileRecord>> {
  let dbReadSucceeded = false;
  let sourceMap: Record<string, unknown> = memoryProfileMap;
  if (isSqlConfigured()) {
    try {
      const raw = await getAppSetting(USER_PROFILES_SETTING_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          sourceMap = parsed as Record<string, unknown>;
          dbReadSucceeded = true;
        }
      }
    } catch {
      // Keep in-memory cache on transient DB error
      return memoryProfileMap;
    }
  }
  const merged: Record<string, UserProfileRecord> = { ...memoryProfileMap };
  for (const [k, v] of Object.entries(sourceMap)) {
    const emailKey = k.trim().toLowerCase();
    if (!emailKey || !v || typeof v !== 'object') continue;
    const obj = v as Record<string, unknown>;
    const username = normalizeUsername(obj.username);
    const parsedAvatar = sanitizeAvatarDataUrl(obj.avatarUrl);
    const prevRec = memoryProfileMap[emailKey];
    const hasExplicitAvatarKey = Object.prototype.hasOwnProperty.call(obj, 'avatarUrl');
    const avatarUrl = parsedAvatar
      ? parsedAvatar
      : dbReadSucceeded && hasExplicitAvatarKey && obj.avatarUrl === ''
      ? ''
      : prevRec?.avatarUrl || '';
    if (parsedAvatar && !memoryAvatarMap.has(emailKey)) {
      memoryAvatarMap.set(emailKey, parsedAvatar);
    }
    merged[emailKey] = {
      ...(isValidUsernameFormat(username) ? { username } : prevRec?.username ? { username: prevRec.username } : {}),
      ...(avatarUrl ? { avatarUrl } : {}),
      updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : prevRec?.updatedAt || Date.now(),
    };
  }
  memoryProfileMap = merged;
  return memoryProfileMap;
}

async function writeProfileMap(nextMap: Record<string, UserProfileRecord>): Promise<void> {
  memoryProfileMap = nextMap;
  if (isSqlConfigured()) {
    await setAppSetting(USER_PROFILES_SETTING_KEY, JSON.stringify(nextMap));
  }
}

function getProfileDecoration(
  email: string,
  isAdmin: boolean,
  profileMap: Record<string, UserProfileRecord>
): { username: string; avatarUrl: string } {
  const key = email.trim().toLowerCase();
  const rec = profileMap[key];
  const fallbackHandle = isAdmin
    ? 'wahyudev'
    : key.split('@')[0].replace(/[^a-z0-9._]/gi, '').toLowerCase().slice(0, 24) || 'user';
  const resolvedAvatar = memoryAvatarMap.has(key)
    ? memoryAvatarMap.get(key) || ''
    : rec?.avatarUrl || '';
  return {
    username: rec?.username && isValidUsernameFormat(rec.username) ? rec.username : fallbackHandle,
    avatarUrl: resolvedAvatar,
  };
}

function isUsernameTaken(
  username: string,
  profileMap: Record<string, UserProfileRecord>,
  excludeEmail?: string
): boolean {
  const target = username.trim().toLowerCase();
  const skip = (excludeEmail || '').trim().toLowerCase();
  if (target === 'wahyudev' && skip && !isAdminEmail(skip)) {
    return true;
  }
  for (const [emailKey, rec] of Object.entries(profileMap)) {
    if (skip && emailKey === skip) continue;
    if (rec?.username && rec.username.trim().toLowerCase() === target) return true;
  }
  return false;
}

const PASSWORD_HISTORY_SETTING_KEY = 'user_password_history';
let memoryPasswordHistoryMap: Record<string, string[]> = {};

async function readPasswordHistoryMap(): Promise<Record<string, string[]>> {
  const merged: Record<string, string[]> = {};
  for (const [k, list] of Object.entries(memoryPasswordHistoryMap)) {
    const canon = canonicalizeEmail(k);
    if (canon && Array.isArray(list)) {
      merged[canon] = Array.from(new Set(list.filter((h) => typeof h === 'string' && h.includes(':'))));
    }
  }
  if (isSqlConfigured()) {
    try {
      const raw = await getAppSetting(PASSWORD_HISTORY_SETTING_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [k, list] of Object.entries(parsed as Record<string, unknown>)) {
            const canon = canonicalizeEmail(k);
            if (!canon || !Array.isArray(list)) continue;
            const prev = merged[canon] || [];
            const incoming = list.filter((h): h is string => typeof h === 'string' && h.includes(':'));
            merged[canon] = Array.from(new Set([...prev, ...incoming])).slice(-30);
          }
        }
      }
    } catch {
      // Keep in-memory history cache on transient SQL error
    }
  }
  memoryPasswordHistoryMap = merged;
  return memoryPasswordHistoryMap;
}

async function writePasswordHistoryMap(nextMap: Record<string, string[]>): Promise<void> {
  memoryPasswordHistoryMap = nextMap;
  if (isSqlConfigured()) {
    await setAppSetting(PASSWORD_HISTORY_SETTING_KEY, JSON.stringify(nextMap));
  }
}

async function recordPasswordHashesInHistory(
  email: string,
  hashes: Array<string | null | undefined>
): Promise<void> {
  const canon = canonicalizeEmail(email);
  if (!canon) return;
  const valid = hashes.filter((h): h is string => typeof h === 'string' && h.includes(':'));
  if (valid.length === 0) return;
  const map = { ...(await readPasswordHistoryMap()) };
  const current = Array.isArray(map[canon]) ? [...map[canon]] : [];
  for (const h of valid) {
    if (!current.includes(h)) {
      current.push(h);
    }
  }
  map[canon] = current.slice(-30);
  await writePasswordHistoryMap(map).catch(() => {});
  schedulePersist();
}

async function isPasswordPreviouslyUsed(
  email: string,
  candidatePlaintext: string,
  extraHashes: Array<string | null | undefined> = []
): Promise<boolean> {
  const canon = canonicalizeEmail(email);
  const map = await readPasswordHistoryMap();
  const list = new Set<string>(canon && Array.isArray(map[canon]) ? map[canon] : []);
  for (const h of extraHashes) {
    if (typeof h === 'string' && h.includes(':')) {
      list.add(h);
    }
  }
  for (const storedHash of list) {
    try {
      if (verifyPassword(candidatePlaintext, storedHash)) {
        return true;
      }
    } catch {
      // Skip malformed hash entry
    }
  }
  return false;
}

async function deletePasswordHistoryForEmail(email: string): Promise<void> {
  const canon = canonicalizeEmail(email);
  if (!canon) return;
  const map = { ...(await readPasswordHistoryMap()) };
  if (canon in map) {
    delete map[canon];
    await writePasswordHistoryMap(map).catch(() => {});
  }
}

let memoryNexaAccountState: NexaAccountStoredState | null = null;
let nexaAccountSyncInFlight: Promise<NexaAccountStoredState> | null = null;
let lastBackgroundToolRefreshAt = 0;

async function readNexaAccountState(): Promise<NexaAccountStoredState | null> {
  if (memoryNexaAccountState) return memoryNexaAccountState;
  if (isSqlConfigured()) {
    try {
      const raw = await getAppSetting(NEXA_ACCOUNT_SETTING_KEY);
      if (raw) {
        const parsed = decryptNexaAccountState(raw, getSigningSecret());
        if (parsed) {
          memoryNexaAccountState = parsed;
          return parsed;
        }
      }
    } catch {
      // Fallback to in-memory cache
    }
  }
  return memoryNexaAccountState;
}

async function writeNexaAccountState(state: NexaAccountStoredState): Promise<NexaAccountStoredState> {
  memoryNexaAccountState = state;
  if (isSqlConfigured()) {
    const encrypted = encryptNexaAccountState(state, getSigningSecret());
    await setAppSetting(NEXA_ACCOUNT_SETTING_KEY, JSON.stringify(encrypted));
  }
  return state;
}

let memoryAiBotState: AiBotStoredState | null = null;
let memoryAiBotLoadedFromDisk = false;

async function readAiBotState(forceDb = false): Promise<AiBotStoredState | null> {
  if (isSqlConfigured() && (forceDb || !memoryAiBotState)) {
    try {
      const raw = await getAppSetting(AI_BOT_SETTING_KEY);
      if (raw) {
        const parsed = decryptAiBotState(raw, getSigningSecret());
        if (parsed) {
          memoryAiBotState = parsed;
          return parsed;
        }
      } else if (forceDb) {
        memoryAiBotState = null;
      }
    } catch {
      // Fallback to in-memory cache
    }
  }
  if (!memoryAiBotState && !memoryAiBotLoadedFromDisk) {
    memoryAiBotLoadedFromDisk = true;
    try {
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<PersistedDbSnapshot>;
        if (parsed.aiBotConfigEncrypted) {
          const decrypted = decryptAiBotState(
            JSON.stringify(parsed.aiBotConfigEncrypted),
            getSigningSecret()
          );
          if (decrypted) {
            memoryAiBotState = decrypted;
          }
        }
      }
    } catch {
      // Ignore missing/unreadable disk mirror
    }
  }
  return memoryAiBotState;
}

async function writeAiBotState(state: AiBotStoredState | null): Promise<AiBotStoredState | null> {
  memoryAiBotState = state;
  memoryAiBotLoadedFromDisk = true;
  if (isSqlConfigured()) {
    if (state) {
      const encrypted = encryptAiBotState(state, getSigningSecret());
      await setAppSetting(AI_BOT_SETTING_KEY, JSON.stringify(encrypted));
    } else {
      await setAppSetting(AI_BOT_SETTING_KEY, '');
    }
  }
  schedulePersist();
  return state;
}

async function syncNexaAccountSerialized(options: { forceLogin?: boolean } = {}): Promise<NexaAccountStoredState> {
  if (nexaAccountSyncInFlight && !options.forceLogin) {
    return nexaAccountSyncInFlight;
  }
  const run = (async () => {
    const current = await readNexaAccountState();
    if (!current || (!current.username && !current.cookieLogin)) {
      throw new Error('Kredensial auto-login NexaDev belum diatur di Panel Admin.');
    }
    try {
      const updated = await syncNexaAccountSession(current, options);
      await writeNexaAccountState(updated);
      return updated;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal sinkronisasi dashboard NexaDev.';
      const failedState: NexaAccountStoredState = {
        ...current,
        lastSyncAt: new Date().toISOString(),
        lastSyncOk: false,
        lastSyncError: msg,
      };
      await writeNexaAccountState(failedState).catch(() => {});
      throw err;
    }
  })();

  nexaAccountSyncInFlight = run;
  try {
    return await run;
  } finally {
    if (nexaAccountSyncInFlight === run) {
      nexaAccountSyncInFlight = null;
    }
  }
}

async function resolveEffectiveNexaApiKey(options: { forceRefresh?: boolean } = {}): Promise<{
  apiKey: string;
  source: 'dashboard-auto' | 'env-fallback' | 'none';
  hasAutoAccount: boolean;
}> {
  const envKey = (process.env.NEXA_API_KEY || '').trim();
  const state = await readNexaAccountState();
  const hasAutoAccount = Boolean(state && state.username && (state.password || state.cookieLogin));

  if (hasAutoAccount) {
    if (!options.forceRefresh && state?.profile?.apiKey?.trim()) {
      return {
        apiKey: state.profile.apiKey.trim(),
        source: 'dashboard-auto',
        hasAutoAccount: true,
      };
    }
    try {
      const synced = await syncNexaAccountSerialized({ forceLogin: Boolean(options.forceRefresh) });
      const syncedKey = synced.profile?.apiKey?.trim() || '';
      if (syncedKey) {
        return {
          apiKey: syncedKey,
          source: 'dashboard-auto',
          hasAutoAccount: true,
        };
      }
    } catch {
      // Fallback to envKey below if configured
    }
  }

  if (envKey) {
    return {
      apiKey: envKey,
      source: 'env-fallback',
      hasAutoAccount,
    };
  }

  return {
    apiKey: '',
    source: 'none',
    hasAutoAccount,
  };
}

function triggerBackgroundDashboardRefresh(): void {
  const now = Date.now();
  if (now - lastBackgroundToolRefreshAt < 12_000) return;
  lastBackgroundToolRefreshAt = now;
  void readNexaAccountState().then((state) => {
    if (state && state.username && (state.password || state.cookieLogin)) {
      return syncNexaAccountSerialized().catch(() => {});
    }
    return undefined;
  });
}

function getVipInfoFromMap(email: string, vipMap: Record<string, VipRecord>): ComputedVipInfo {
  const cleanEmail = email.trim().toLowerCase();
  if (isAdminEmail(cleanEmail)) {
    return {
      isVip: true,
      vipAlightMotion: true,
      vipCapcut: true,
      vipAlightMotionExpiresAt: null,
      vipCapcutExpiresAt: null,
      vipTier: 'owner',
      vipExpiresAt: null,
      vipStartedAt: null,
      vipLabel: 'VIP Owner',
    };
  }
  const now = Date.now();
  const rec = vipMap[cleanEmail];
  if (!rec) {
    return {
      isVip: false,
      vipAlightMotion: false,
      vipCapcut: false,
      vipAlightMotionExpiresAt: null,
      vipCapcutExpiresAt: null,
      vipTier: 'none',
      vipExpiresAt: null,
      vipStartedAt: null,
      vipLabel: '',
    };
  }

  const amExp = rec.alightMotionExpiresAt;
  const ccExp = rec.capcutExpiresAt;
  const amActive = amExp === null || (typeof amExp === 'number' && amExp > now);
  const ccActive = ccExp === null || (typeof ccExp === 'number' && ccExp > now);

  if (!amActive && !ccActive) {
    return {
      isVip: false,
      vipAlightMotion: false,
      vipCapcut: false,
      vipAlightMotionExpiresAt: null,
      vipCapcutExpiresAt: null,
      vipTier: 'none',
      vipExpiresAt: null,
      vipStartedAt: null,
      vipLabel: '',
    };
  }

  const isPermanent = (amActive && amExp === null) || (ccActive && ccExp === null);
  const vipTier: ComputedVipInfo['vipTier'] = isPermanent
    ? 'both'
    : amActive
      ? 'am-weekly'
      : 'capcut-weekly';
  const vipLabel = isPermanent ? 'Paket VIP Permanen' : 'Paket VIP Mingguan';
  const numericExps = [
    amActive && typeof amExp === 'number' ? amExp : null,
    ccActive && typeof ccExp === 'number' ? ccExp : null,
  ].filter((x): x is number => x !== null);
  const vipExpiresAt = isPermanent
    ? null
    : numericExps.length > 0
      ? Math.max(...numericExps)
      : null;

  return {
    isVip: true,
    vipAlightMotion: amActive,
    vipCapcut: ccActive,
    vipAlightMotionExpiresAt: amActive ? (amExp ?? null) : null,
    vipCapcutExpiresAt: ccActive ? (ccExp ?? null) : null,
    vipTier,
    vipExpiresAt,
    vipStartedAt: typeof rec.activatedAt === 'number' ? rec.activatedAt : rec.updatedAt,
    vipLabel,
  };
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

async function grantVipPackage(
  email: string,
  pkgOrMode: 'am-weekly' | 'capcut-weekly' | 'combo-weekly' | 'both' | 'plus' | 'pro' | 'max'
): Promise<VipRecord> {
  const cleanEmail = email.trim().toLowerCase();
  const map = { ...(await readVipMap()) };
  const now = Date.now();
  const existing = map[cleanEmail] || { updatedAt: now };

  let nextAm = existing.alightMotionExpiresAt;
  let nextCc = existing.capcutExpiresAt;
  const alreadyPermanent = nextAm === null || nextCc === null;

  if (pkgOrMode === 'am-weekly') {
    if (!alreadyPermanent) {
      const base = typeof nextAm === 'number' && nextAm > now ? nextAm : now;
      nextAm = base + SEVEN_DAYS_MS;
    }
  } else if (pkgOrMode === 'capcut-weekly') {
    if (!alreadyPermanent) {
      const base = typeof nextCc === 'number' && nextCc > now ? nextCc : now;
      nextCc = base + SEVEN_DAYS_MS;
    }
  } else if (pkgOrMode === 'combo-weekly' || pkgOrMode === 'both') {
    nextAm = null;
    nextCc = null;
  } else if (pkgOrMode === 'plus') {
    if (!alreadyPermanent) {
      const baseCc = typeof nextCc === 'number' && nextCc > now ? nextCc : now;
      nextCc = baseCc + SEVEN_DAYS_MS;
    }
  } else if (pkgOrMode === 'pro') {
    if (!alreadyPermanent) {
      const baseAm = typeof nextAm === 'number' && nextAm > now ? nextAm : now;
      const baseCc = typeof nextCc === 'number' && nextCc > now ? nextCc : now;
      nextAm = baseAm + 30 * 24 * 60 * 60 * 1000;
      nextCc = baseCc + 30 * 24 * 60 * 60 * 1000;
    }
  } else {
    nextAm = null;
    nextCc = null;
  }

  const prevActive =
    existing.alightMotionExpiresAt === null ||
    existing.capcutExpiresAt === null ||
    (typeof existing.alightMotionExpiresAt === 'number' && existing.alightMotionExpiresAt > now) ||
    (typeof existing.capcutExpiresAt === 'number' && existing.capcutExpiresAt > now);
  const nextActivatedAt =
    prevActive && typeof existing.activatedAt === 'number'
      ? existing.activatedAt
      : prevActive && typeof existing.updatedAt === 'number'
        ? existing.updatedAt
        : now;

  const nextRec: VipRecord = {
    ...(nextAm !== undefined ? { alightMotionExpiresAt: nextAm } : {}),
    ...(nextCc !== undefined ? { capcutExpiresAt: nextCc } : {}),
    activatedAt: nextActivatedAt,
    updatedAt: now,
  };
  map[cleanEmail] = nextRec;
  await writeVipMap(map);
  return nextRec;
}

async function setExactVipMode(
  email: string,
  mode: 'none' | 'am-weekly' | 'capcut-weekly' | 'combo-weekly' | 'both'
): Promise<VipRecord | null> {
  const cleanEmail = email.trim().toLowerCase();
  const map = { ...(await readVipMap()) };
  const now = Date.now();
  if (mode === 'none') {
    if (cleanEmail in map) {
      delete map[cleanEmail];
      await writeVipMap(map);
    }
    return null;
  }
  const grantBoth = mode === 'combo-weekly' || mode === 'both';
  const nextRec: VipRecord = grantBoth
    ? { alightMotionExpiresAt: null, capcutExpiresAt: null, activatedAt: now, updatedAt: now }
    : {
        ...(mode === 'am-weekly' ? { alightMotionExpiresAt: now + SEVEN_DAYS_MS } : {}),
        ...(mode === 'capcut-weekly' ? { capcutExpiresAt: now + SEVEN_DAYS_MS } : {}),
        activatedAt: now,
        updatedAt: now,
      };
  map[cleanEmail] = nextRec;
  await writeVipMap(map);
  return nextRec;
}

async function revokeVipForEmail(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return;
  const map = { ...(await readVipMap()) };
  if (cleanEmail in map) {
    delete map[cleanEmail];
    await writeVipMap(map);
  }
}

if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
  setInterval(() => {
    void readVipMap().catch(() => {});
  }, 60 * 1000).unref();
}

async function purgeAllUserData(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return;
  markUserOffline(cleanEmail);
  deletedEmails.add(cleanEmail);
  const acc = accountsByEmail.get(cleanEmail);
  if (acc) {
    if (acc.apiKey) {
      revokedApiKeys.add(acc.apiKey);
      apiKeysToEmail.delete(acc.apiKey);
    }
    accountsByEmail.delete(cleanEmail);
  }
  otpByEmail.delete(cleanEmail);
  limitVersionByEmail.delete(cleanEmail);
  for (let i = chatMessages.length - 1; i >= 0; i -= 1) {
    const m = chatMessages[i];
    if (
      String(m?.threadEmail || '').trim().toLowerCase() === cleanEmail ||
      String(m?.senderEmail || '').trim().toLowerCase() === cleanEmail
    ) {
      chatMessages.splice(i, 1);
    }
  }
  for (let i = notifications.length - 1; i >= 0; i -= 1) {
    if (String(notifications[i]?.recipient || '').trim().toLowerCase() === cleanEmail) {
      notifications.splice(i, 1);
    }
  }
  await revokeVipForEmail(cleanEmail).catch(() => {});
  await purgeUserTopUpOrders(cleanEmail);
  await deletePasswordHistoryForEmail(cleanEmail).catch(() => {});
  await persistLimitsToDb({ deleteEmail: cleanEmail });
  flushStoreSync();
  await deleteDbUserByEmail(cleanEmail).catch(() => {});
  invalidatePresenceCache();
}

function syncMaintenanceExpiry(): boolean {
  if (
    globalConfig.maintenanceMode &&
    typeof globalConfig.maintenanceUntil === 'number' &&
    Number.isFinite(globalConfig.maintenanceUntil) &&
    Date.now() >= globalConfig.maintenanceUntil
  ) {
    globalConfig.maintenanceMode = false;
    globalConfig.maintenanceUntil = null;
    globalConfig.updatedAt = new Date().toISOString();
    void persistAdminLiveConfigToDb().catch(() => {});
    return true;
  }
  return false;
}

async function persistAdminLiveConfigToDb(): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    await setAppSetting(
      'admin_live_config',
      JSON.stringify({
        adminOnline24h: globalConfig.adminOnline24h,
        aiAutoReplyEnabled: globalConfig.aiAutoReplyEnabled,
        maintenanceMode: Boolean(globalConfig.maintenanceMode),
        maintenanceUntil:
          globalConfig.maintenanceMode && typeof globalConfig.maintenanceUntil === 'number'
            ? globalConfig.maintenanceUntil
            : null,
        maintenanceActivatedAt:
          typeof globalConfig.maintenanceActivatedAt === 'number' &&
          Number.isFinite(globalConfig.maintenanceActivatedAt)
            ? globalConfig.maintenanceActivatedAt
            : null,
        maxRegisteredUsers: Math.max(0, Math.floor(Number(globalConfig.maxRegisteredUsers || 0))),
      })
    );
  } catch (err) {
    console.error('Failed to persist admin_live_config:', err);
  }
}

async function getRegistrationCapStatus(): Promise<{
  maxUsers: number;
  currentUsers: number;
  remaining: number | null;
  limitReached: boolean;
}> {
  const canonicalRegularEmails = new Set<string>();
  const addIfRegular = (rawEmail: string, isAdminFlag?: boolean, verifiedFlag?: boolean) => {
    const email = String(rawEmail || '').trim().toLowerCase();
    if (!email || deletedEmails.has(email)) return;
    if (isAdminEmail(email) || Boolean(isAdminFlag)) return;
    if (verifiedFlag === false) return;
    canonicalRegularEmails.add(canonicalizeEmail(email));
  };

  if (isSqlConfigured()) {
    try {
      const dbRows = await listDbUserAccountsSummary();
      for (const r of dbRows) {
        addIfRegular(r.email, r.isAdmin, r.emailVerified);
      }
    } catch {
      // Fallback to in-memory mirror below if DB query transiently fails
    }
  }
  for (const acc of accountsByEmail.values()) {
    addIfRegular(acc.email, acc.isAdmin, acc.emailVerified);
  }

  const maxUsers = Math.max(0, Math.floor(Number(globalConfig.maxRegisteredUsers || 0)));
  const currentUsers = canonicalRegularEmails.size;
  const limitReached = maxUsers > 0 && currentUsers >= maxUsers;
  const remaining = maxUsers > 0 ? Math.max(0, maxUsers - currentUsers) : null;
  return { maxUsers, currentUsers, remaining, limitReached };
}

const VALID_IMAGE_DATA_URL = /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i;
const CHAT_IMG_PREFIX = '[[GH_IMG:';
const CHAT_IMG_SUFFIX = ']]';

function sanitizeImageDataUrl(raw: unknown, maxLen = 1_600_000): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  if (!VALID_IMAGE_DATA_URL.test(trimmed)) return '';
  return trimmed;
}

// Allow original uncompressed HD proof screenshots up to ~8 MB binary (~10.8 MB base64)
function sanitizeProofImageDataUrl(raw: unknown): string {
  return sanitizeImageDataUrl(raw, 10_800_000);
}

function encodeChatTextWithImage(text: string, imageUrl: string): string {
  const cleanText = text.trim().slice(0, 1400);
  if (!imageUrl) return cleanText;
  return `${CHAT_IMG_PREFIX}${imageUrl}${CHAT_IMG_SUFFIX}${cleanText ? `\n${cleanText}` : ''}`;
}

function decodeChatMessageForClient(m: ChatMessage): ChatMessage & { imageUrl?: string } {
  const raw = m.text || '';
  if (raw.startsWith(CHAT_IMG_PREFIX)) {
    const endIdx = raw.indexOf(CHAT_IMG_SUFFIX);
    if (endIdx > CHAT_IMG_PREFIX.length) {
      const img = raw.slice(CHAT_IMG_PREFIX.length, endIdx);
      const caption = raw.slice(endIdx + CHAT_IMG_SUFFIX.length).replace(/^\n/, '');
      return { ...m, text: caption, imageUrl: VALID_IMAGE_DATA_URL.test(img) ? img : undefined };
    }
  }
  return m;
}

function addNotification(
  recipient: string,
  title: string,
  body: string,
  type: AppNotification['type'],
  customId?: string
): AppNotification {
  const notif: AppNotification = {
    id: customId || `ntf_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    recipient: recipient === 'admin' ? 'admin' : recipient.trim().toLowerCase(),
    title: title.slice(0, 120),
    body: body.slice(0, 500),
    type,
    read: false,
    createdAt: new Date().toISOString(),
  };
  notifications.push(notif);
  if (notifications.length > 600) {
    notifications.splice(0, notifications.length - 600);
  }
  schedulePersist();
  void insertDbNotification(notif).catch(() => {});
  return notif;
}

function addChatMessage(
  threadEmail: string,
  senderRole: 'admin' | 'user' | 'ai',
  senderEmail: string,
  senderName: string,
  text: string,
  imageUrl?: string
): ChatMessage {
  const storedText = imageUrl
    ? encodeChatTextWithImage(text, imageUrl)
    : text.trim().slice(0, 1600);
  const msg: ChatMessage = {
    id: `msg_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    threadEmail: threadEmail.trim().toLowerCase(),
    senderRole,
    senderEmail: senderEmail.trim().toLowerCase(),
    senderName: senderName.slice(0, 64),
    text: storedText,
    createdAt: new Date().toISOString(),
    readByAdmin: senderRole === 'admin' || senderRole === 'ai',
    readByUser: senderRole === 'user',
  };
  chatMessages.push(msg);
  if (chatMessages.length > 600) {
    chatMessages.splice(0, chatMessages.length - 600);
  }
  schedulePersist();
  void insertDbChatMessage(msg).catch(() => {});
  return msg;
}

function loadStoreFromDisk(): void {
  try {
    if (!fs.existsSync(STORE_PATH)) return;
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedDbSnapshot>;
    if (Array.isArray(parsed.revokedApiKeys)) {
      for (const k of parsed.revokedApiKeys) {
        if (typeof k === 'string') revokedApiKeys.add(k);
      }
    }
    if (parsed.globalConfig && typeof parsed.globalConfig === 'object') {
      const gc = parsed.globalConfig;
      globalConfig.defaultSignupLimit = 0;
      if (typeof gc.maxRegisteredUsers === 'number' && Number.isFinite(gc.maxRegisteredUsers)) {
        globalConfig.maxRegisteredUsers = Math.max(0, Math.floor(gc.maxRegisteredUsers));
      }
      if (typeof gc.adminOnline24h === 'boolean') {
        globalConfig.adminOnline24h = gc.adminOnline24h;
      }
      if (typeof gc.maintenanceMode === 'boolean') {
        globalConfig.maintenanceMode = gc.maintenanceMode;
      }
      if (typeof gc.maintenanceUntil === 'number' && Number.isFinite(gc.maintenanceUntil)) {
        globalConfig.maintenanceUntil = gc.maintenanceUntil;
      } else if (gc.maintenanceUntil === null || !globalConfig.maintenanceMode) {
        globalConfig.maintenanceUntil = null;
      }
      if (typeof gc.maintenanceActivatedAt === 'number' && Number.isFinite(gc.maintenanceActivatedAt)) {
        globalConfig.maintenanceActivatedAt = gc.maintenanceActivatedAt;
      }
      syncMaintenanceExpiry();
      globalConfig.aiAutoReplyEnabled = !globalConfig.adminOnline24h;
      if (typeof gc.updatedAt === 'string') {
        globalConfig.updatedAt = gc.updatedAt;
      }
    }
    if (Array.isArray(parsed.chatMessages)) {
      chatMessages.splice(0, chatMessages.length, ...parsed.chatMessages.slice(-600));
    }
    if (Array.isArray(parsed.notifications)) {
      notifications.splice(0, notifications.length, ...parsed.notifications.slice(-600));
    }
    if (Array.isArray(parsed.topupOrders)) {
      topupOrders.splice(0, topupOrders.length, ...parsed.topupOrders.slice(-300));
    }
    if (parsed.passwordHistoryByEmail && typeof parsed.passwordHistoryByEmail === 'object') {
      for (const [k, list] of Object.entries(parsed.passwordHistoryByEmail)) {
        const canon = canonicalizeEmail(k);
        if (!canon || !Array.isArray(list)) continue;
        memoryPasswordHistoryMap[canon] = Array.from(
          new Set(list.filter((h): h is string => typeof h === 'string' && h.includes(':')))
        ).slice(-30);
      }
    }
    if (parsed.aiBotConfigEncrypted) {
      const decrypted = decryptAiBotState(
        JSON.stringify(parsed.aiBotConfigEncrypted),
        getSigningSecret()
      );
      if (decrypted) {
        memoryAiBotState = decrypted;
        memoryAiBotLoadedFromDisk = true;
      }
    }
    if (Array.isArray(parsed.accounts)) {
      for (const acc of parsed.accounts) {
        if (acc && typeof acc.email === 'string' && isValidEmail(acc.email)) {
          const email = acc.email.toLowerCase();
          const admin = isAdminEmail(email);
          const hydrated: StoredAccount = {
            id: typeof acc.id === 'string' ? acc.id : `usr_${crypto.randomBytes(10).toString('hex')}`,
            email,
            name: typeof acc.name === 'string' ? acc.name.slice(0, 64) : email.split('@')[0],
            provider: acc.provider === 'google' ? 'google' : 'email-otp',
            emailVerified: Boolean(acc.emailVerified),
            role: admin ? 'admin' : 'user',
            isAdmin: admin,
            apiKey: typeof acc.apiKey === 'string' ? acc.apiKey : generateApiKey(email),
            channelJoined: admin ? true : Boolean(acc.channelJoined),
            limitBalance: admin
              ? 999999
              : Number.isFinite(acc.limitBalance)
              ? Math.max(0, Math.floor(Number(acc.limitBalance)))
              : globalConfig.defaultSignupLimit,
            totalLimitUsed: Number.isFinite(acc.totalLimitUsed)
              ? Math.max(0, Math.floor(Number(acc.totalLimitUsed)))
              : 0,
            createdAt: typeof acc.createdAt === 'string' ? acc.createdAt : new Date().toISOString(),
            totalRequests: Number.isFinite(acc.totalRequests) ? Number(acc.totalRequests) : 0,
            passwordHash: typeof acc.passwordHash === 'string' ? acc.passwordHash : undefined,
            lastSeenAt: typeof acc.lastSeenAt === 'number' ? acc.lastSeenAt : 0,
          };
          accountsByEmail.set(email, hydrated);
          if (hydrated.lastSeenAt && Date.now() - hydrated.lastSeenAt <= ONLINE_WINDOW_MS) {
            onlinePresenceByEmail.set(email, hydrated.lastSeenAt);
          }
          if (hydrated.apiKey && !revokedApiKeys.has(hydrated.apiKey)) {
            apiKeysToEmail.set(hydrated.apiKey, email);
          }
        }
      }
    }
  } catch {
    // Ignore corrupt/missing file on initial boot
  }
}

function flushStoreSync(): void {
  try {
    const dir = path.dirname(STORE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const payload: PersistedDbSnapshot = {
      version: 3,
      accounts: Array.from(accountsByEmail.values()),
      revokedApiKeys: Array.from(revokedApiKeys).slice(-500),
      globalConfig,
      chatMessages: chatMessages.slice(-600),
      notifications: notifications.slice(-600),
      topupOrders: topupOrders.slice(-300),
      passwordHistoryByEmail: memoryPasswordHistoryMap,
      aiBotConfigEncrypted: memoryAiBotState
        ? encryptAiBotState(memoryAiBotState, getSigningSecret())
        : null,
    };
    const tmpPath = `${STORE_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmpPath, STORE_PATH);
  } catch {
    // Read-only filesystem fallback — silently keep in-memory store
  }
}

function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    flushStoreSync();
  }, 1500);
}

// Hydrate local disk mirror immediately (zero network/DB calls on startup)
loadStoreFromDisk();

// Lazy Cloud SQL PostgreSQL hydration state (runs once on first incoming request)
let dbHydrated = false;
let dbHydrationPromise: Promise<void> | null = null;
let claimedAdminPasswordHash: string | null = null;

async function ensureDbHydrated(): Promise<void> {
  if (dbHydrated || !isSqlConfigured()) return;
  if (dbHydrationPromise) return dbHydrationPromise;
  dbHydrationPromise = (async () => {
    try {
      const [
        dbUsers,
        dbChats,
        dbNotifs,
        adminHash,
        dbLimitsRaw,
        dbOrdersRaw,
        dbLiveCfgRaw,
        dbSigningSecret,
      ] = await Promise.all([
        listDbUsers(),
        listDbChatMessages(),
        listDbNotifications(),
        getAppSetting('admin_password_hash'),
        listAtomicUserLimits(),
        listDbTopUpOrders<TopUpOrder>().catch(() => [] as TopUpOrder[]),
        getAppSetting('admin_live_config'),
        getAppSetting('server_signing_secret'),
      ]);

      if (!(process.env.SESSION_SECRET || '').trim()) {
        if (dbSigningSecret && dbSigningSecret.length >= 32) {
          sharedSigningSecret = dbSigningSecret.trim();
        } else {
          const generated = crypto.randomBytes(32).toString('hex');
          sharedSigningSecret = generated;
          await setAppSetting('server_signing_secret', generated).catch(() => {});
        }
      }

      const limitsMap = dbLimitsRaw || {};
      if (Array.isArray(dbOrdersRaw) && dbOrdersRaw.length > 0) {
        topupOrders.splice(0, topupOrders.length, ...dbOrdersRaw.slice(-300));
      }
      if (dbLiveCfgRaw) {
        try {
          const parsed = JSON.parse(dbLiveCfgRaw) as {
            adminOnline24h?: boolean;
            aiAutoReplyEnabled?: boolean;
            maintenanceMode?: boolean;
            maintenanceUntil?: number | null;
            maintenanceActivatedAt?: number | null;
            maxRegisteredUsers?: number;
          };
          if (typeof parsed.adminOnline24h === 'boolean') {
            globalConfig.adminOnline24h = parsed.adminOnline24h;
          }
          if (typeof parsed.maintenanceMode === 'boolean') {
            globalConfig.maintenanceMode = parsed.maintenanceMode;
          }
          if (typeof parsed.maintenanceUntil === 'number' && Number.isFinite(parsed.maintenanceUntil)) {
            globalConfig.maintenanceUntil = parsed.maintenanceUntil;
          } else if (parsed.maintenanceUntil === null || !globalConfig.maintenanceMode) {
            globalConfig.maintenanceUntil = null;
          }
          if (
            typeof parsed.maintenanceActivatedAt === 'number' &&
            Number.isFinite(parsed.maintenanceActivatedAt)
          ) {
            globalConfig.maintenanceActivatedAt = parsed.maintenanceActivatedAt;
          }
          syncMaintenanceExpiry();
          if (typeof parsed.maxRegisteredUsers === 'number' && Number.isFinite(parsed.maxRegisteredUsers)) {
            globalConfig.maxRegisteredUsers = Math.max(0, Math.floor(parsed.maxRegisteredUsers));
          }
          globalConfig.aiAutoReplyEnabled = !globalConfig.adminOnline24h;
        } catch {
          // Ignore malformed live config
        }
      }

      if (adminHash) {
        claimedAdminPasswordHash = adminHash;
      }

      for (const row of dbUsers) {
        const email = row.email.trim().toLowerCase();
        const admin = isAdminEmail(email);
        const existingLocal = accountsByEmail.get(email);
        const lim = limitsMap[email];
        const hydrated: StoredAccount = {
          id: row.userId,
          email,
          name: row.name,
          provider: row.provider === 'google' ? 'google' : 'email-otp',
          emailVerified: Boolean(row.emailVerified),
          role: admin ? 'admin' : 'user',
          isAdmin: admin,
          apiKey: row.apiKey,
          channelJoined: admin ? true : Boolean(row.channelJoined),
          limitBalance: admin
            ? 999999
            : lim
            ? lim.limitBalance
            : existingLocal
            ? existingLocal.limitBalance
            : globalConfig.defaultSignupLimit,
          totalLimitUsed: admin
            ? 0
            : lim
            ? lim.totalLimitUsed
            : existingLocal
            ? existingLocal.totalLimitUsed
            : 0,
          limitVersion: admin ? 0 : lim ? lim.version : existingLocal?.limitVersion ?? 0,
          limitUpdatedAt: admin ? 0 : lim ? lim.updatedAt : existingLocal?.limitUpdatedAt ?? 0,
          createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
          totalRequests: Number(row.totalRequests || 0),
          passwordHash: row.passwordHash || undefined,
          lastSeenAt: Number(row.lastSeenAt || 0),
        };
        if (!admin && lim) {
          applyLimitSnapshotIfNewer(hydrated, lim, false);
        }
        accountsByEmail.set(email, hydrated);
        if (hydrated.apiKey && !revokedApiKeys.has(hydrated.apiKey)) {
          apiKeysToEmail.set(hydrated.apiKey, email);
        }
        if (hydrated.lastSeenAt && Date.now() - hydrated.lastSeenAt <= ONLINE_WINDOW_MS) {
          onlinePresenceByEmail.set(email, hydrated.lastSeenAt);
        }
      }

      chatMessages.splice(
        0,
        chatMessages.length,
        ...dbChats.slice(-600).map((m) => ({
          id: m.id,
          threadEmail: m.threadEmail,
          senderRole:
            m.senderRole === 'admin'
              ? ('admin' as const)
              : m.senderRole === 'ai'
              ? ('ai' as const)
              : ('user' as const),
          senderEmail: m.senderEmail,
          senderName: m.senderName,
          text: m.text,
          createdAt: m.createdAt ? new Date(m.createdAt).toISOString() : new Date().toISOString(),
          readByAdmin: Boolean(m.readByAdmin),
          readByUser: Boolean(m.readByUser),
        }))
      );

      if (dbNotifs.length > 0) {
        notifications.splice(
          0,
          notifications.length,
          ...dbNotifs.slice(-600).map((n): AppNotification => ({
            id: n.id,
            recipient: n.recipient,
            title: n.title,
            body: n.body,
            type:
              n.type === 'chat' || n.type === 'topup' || n.type === 'purchase_request'
                ? n.type
                : 'system',
            read: Boolean(n.read),
            createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : new Date().toISOString(),
          }))
        );
      }
      dbHydrated = true;
      lastSharedConfigSyncMs = Date.now();
    } catch (err) {
      console.error('Lazy DB hydration skipped:', err);
    } finally {
      dbHydrationPromise = null;
    }
  })();
  return dbHydrationPromise;
}

// Keep global API key, Admin Online/AI status, limit tracker, and catalog synced across ALL serverless instances
const SHARED_CONFIG_SYNC_TTL_MS = 8000;
const USER_ROSTER_SYNC_TTL_MS = 10_000;
let lastSharedConfigSyncMs = 0;
let lastUserRosterSyncMs = 0;
let sharedConfigSyncPromise: Promise<void> | null = null;
let userRosterSyncPromise: Promise<void> | null = null;

async function refreshUserRosterIfStale(force = false): Promise<void> {
  if (!isSqlConfigured()) return;
  if (!force && Date.now() - lastUserRosterSyncMs < USER_ROSTER_SYNC_TTL_MS) return;
  if (userRosterSyncPromise) return userRosterSyncPromise;

  userRosterSyncPromise = (async () => {
    try {
      const [dbUsers, limitsMap] = await Promise.all([listDbUsers(), readLimitsMapFromDb()]);
      const dbEmailSet = new Set<string>();
      for (const row of dbUsers) {
        const email = row.email.trim().toLowerCase();
        if (!email) continue;
        dbEmailSet.add(email);
        deletedEmails.delete(email);
        const existing = accountsByEmail.get(email);
        const admin = isAdminEmail(email);
        const lim = limitsMap[email];
        if (!existing) {
          const hydrated: StoredAccount = {
            id: row.userId,
            email,
            name: row.name,
            provider: row.provider === 'google' ? 'google' : 'email-otp',
            emailVerified: Boolean(row.emailVerified),
            role: admin ? 'admin' : 'user',
            isAdmin: admin,
            apiKey: row.apiKey,
            channelJoined: admin ? true : Boolean(row.channelJoined),
            limitBalance: admin ? 999999 : lim ? lim.limitBalance : globalConfig.defaultSignupLimit,
            totalLimitUsed: admin ? 0 : lim ? lim.totalLimitUsed : 0,
            limitVersion: admin ? 0 : lim ? lim.version : 0,
            limitUpdatedAt: admin ? 0 : lim ? lim.updatedAt : 0,
            createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
            totalRequests: Number(row.totalRequests || 0),
            passwordHash: row.passwordHash || undefined,
            lastSeenAt: Number(row.lastSeenAt || 0),
          };
          if (!admin && lim) {
            limitVersionByEmail.set(email, lim.version ?? 0);
          }
          accountsByEmail.set(email, hydrated);
          if (hydrated.apiKey && !revokedApiKeys.has(hydrated.apiKey)) {
            apiKeysToEmail.set(hydrated.apiKey, email);
          }
        } else {
          existing.name = row.name || existing.name;
          existing.channelJoined = admin ? true : Boolean(row.channelJoined);
          existing.totalRequests = Math.max(existing.totalRequests || 0, Number(row.totalRequests || 0));
          if (row.passwordHash && row.passwordHash.trim()) {
            existing.passwordHash = row.passwordHash;
          }
          if (!admin && lim) {
            applyLimitSnapshotIfNewer(existing, lim, false);
          }
          if (row.apiKey && existing.apiKey !== row.apiKey) {
            apiKeysToEmail.delete(existing.apiKey);
            existing.apiKey = row.apiKey;
            apiKeysToEmail.set(row.apiKey, email);
          }
        }
      }
      // Remove accounts that were permanently deleted from PostgreSQL on another serverless instance
      for (const [email, acc] of Array.from(accountsByEmail.entries())) {
        if (!dbEmailSet.has(email) && !isAdminEmail(email)) {
          const ageMs = Date.now() - Date.parse(acc.createdAt || '');
          if (!Number.isFinite(ageMs) || ageMs > 5000) {
            onlinePresenceByEmail.delete(email);
            apiKeysToEmail.delete(acc.apiKey);
            accountsByEmail.delete(email);
          }
        }
      }
      lastUserRosterSyncMs = Date.now();
    } catch {
      // Keep cached user roster on transient DB errors
    } finally {
      userRosterSyncPromise = null;
    }
  })();

  return userRosterSyncPromise;
}

function setNoStoreHeaders(res: Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

async function refreshSharedServerConfigIfStale(force = false): Promise<void> {
  if (!isSqlConfigured()) return;
  if (!force && Date.now() - lastSharedConfigSyncMs < SHARED_CONFIG_SYNC_TTL_MS) return;
  if (sharedConfigSyncPromise) return sharedConfigSyncPromise;

  sharedConfigSyncPromise = (async () => {
    try {
      const [dbLiveCfgRaw, dbLimitsMap, dbOrdersRaw, dbAiBotRaw] = await Promise.all([
        getAppSetting('admin_live_config'),
        listAtomicUserLimits().catch(() => null),
        listDbTopUpOrders<TopUpOrder>().catch(() => null),
        getAppSetting(AI_BOT_SETTING_KEY).catch(() => null),
      ]);

      if (dbAiBotRaw !== null) {
        if (dbAiBotRaw === '') {
          memoryAiBotState = null;
        } else {
          const parsedAiBot = decryptAiBotState(dbAiBotRaw, getSigningSecret());
          if (parsedAiBot) {
            memoryAiBotState = parsedAiBot;
          }
        }
      }

      if (dbLimitsMap && typeof dbLimitsMap === 'object') {
        for (const [rawEmail, v] of Object.entries(dbLimitsMap)) {
          const email = rawEmail.trim().toLowerCase();
          if (!email || isAdminEmail(email) || !v || typeof v !== 'object') continue;
          const acc = accountsByEmail.get(email);
          if (acc) {
            applyLimitSnapshotIfNewer(acc, v, false);
          }
        }
      }

      if (Array.isArray(dbOrdersRaw)) {
        topupOrders.splice(0, topupOrders.length, ...dbOrdersRaw.slice(-300));
      }

      if (dbLiveCfgRaw) {
        try {
          const parsed = JSON.parse(dbLiveCfgRaw) as {
            adminOnline24h?: boolean;
            maintenanceMode?: boolean;
            maintenanceUntil?: number | null;
            maintenanceActivatedAt?: number | null;
            maxRegisteredUsers?: number;
          };
          if (typeof parsed.adminOnline24h === 'boolean') {
            globalConfig.adminOnline24h = parsed.adminOnline24h;
            globalConfig.aiAutoReplyEnabled = !parsed.adminOnline24h;
          }
          if (typeof parsed.maintenanceMode === 'boolean') {
            globalConfig.maintenanceMode = parsed.maintenanceMode;
          }
          if (typeof parsed.maintenanceUntil === 'number' && Number.isFinite(parsed.maintenanceUntil)) {
            globalConfig.maintenanceUntil = parsed.maintenanceUntil;
          } else if (parsed.maintenanceUntil === null || !globalConfig.maintenanceMode) {
            globalConfig.maintenanceUntil = null;
          }
          if (
            typeof parsed.maintenanceActivatedAt === 'number' &&
            Number.isFinite(parsed.maintenanceActivatedAt)
          ) {
            globalConfig.maintenanceActivatedAt = parsed.maintenanceActivatedAt;
          }
          syncMaintenanceExpiry();
          if (typeof parsed.maxRegisteredUsers === 'number' && Number.isFinite(parsed.maxRegisteredUsers)) {
            globalConfig.maxRegisteredUsers = Math.max(0, Math.floor(parsed.maxRegisteredUsers));
          }
        } catch {
          // Ignore malformed live config
        }
      }

      lastSharedConfigSyncMs = Date.now();
    } catch {
      // Keep last known good in-memory config on transient DB errors
    } finally {
      sharedConfigSyncPromise = null;
    }
  })();

  return sharedConfigSyncPromise;
}

const CHAT_NOTIF_SYNC_TTL_MS = 4000;
let lastChatNotifSyncMs = 0;
let chatNotifSyncPromise: Promise<void> | null = null;

async function refreshChatsAndNotifsIfStale(force = false): Promise<void> {
  if (!isSqlConfigured()) return;
  if (!force && Date.now() - lastChatNotifSyncMs < CHAT_NOTIF_SYNC_TTL_MS) return;
  if (chatNotifSyncPromise) return chatNotifSyncPromise;

  chatNotifSyncPromise = (async () => {
    try {
      const [dbChats, dbNotifs] = await Promise.all([listDbChatMessages(), listDbNotifications()]);
      chatMessages.splice(
        0,
        chatMessages.length,
        ...dbChats.slice(-600).map((m) => ({
          id: m.id,
          threadEmail: m.threadEmail,
          senderRole:
            m.senderRole === 'admin'
              ? ('admin' as const)
              : m.senderRole === 'ai'
              ? ('ai' as const)
              : ('user' as const),
          senderEmail: m.senderEmail,
          senderName: m.senderName,
          text: m.text,
          createdAt: m.createdAt ? new Date(m.createdAt).toISOString() : new Date().toISOString(),
          readByAdmin: Boolean(m.readByAdmin),
          readByUser: Boolean(m.readByUser),
        }))
      );
      notifications.splice(
        0,
        notifications.length,
        ...dbNotifs.slice(-600).map((n): AppNotification => ({
          id: n.id,
          recipient: n.recipient,
          title: n.title,
          body: n.body,
          type:
            n.type === 'chat' || n.type === 'topup' || n.type === 'purchase_request'
              ? n.type
              : 'system',
          read: Boolean(n.read),
          createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : new Date().toISOString(),
        }))
      );
      lastChatNotifSyncMs = Date.now();
    } catch {
      // Keep last cached chats/notifications on transient DB error
    } finally {
      chatNotifSyncPromise = null;
    }
  })();

  return chatNotifSyncPromise;
}

function syncAccountToDb(acc: StoredAccount): void {
  if (!isSqlConfigured()) return;
  void upsertDbUser({
    id: acc.id,
    email: acc.email,
    name: acc.name,
    provider: acc.provider,
    emailVerified: acc.emailVerified,
    role: acc.role,
    isAdmin: acc.isAdmin,
    apiKey: acc.apiKey,
    channelJoined: acc.channelJoined,
    totalRequests: acc.totalRequests,
    passwordHash: acc.passwordHash,
    lastSeenAt: acc.lastSeenAt,
  }).catch(() => {});
}

// Load Firebase web config public API key for stateless ID token verification (no IAM needed)
function getFirebaseWebApiKey(): string | null {
  const envKey = (
    process.env.FIREBASE_API_KEY ||
    process.env.VITE_FIREBASE_API_KEY ||
    ''
  ).trim();
  if (envKey) return envKey;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      if (parsed && typeof parsed.apiKey === 'string' && parsed.apiKey.trim()) {
        return parsed.apiKey.trim();
      }
    }
  } catch {
    // Ignore read error
  }
  return null;
}

function cleanEnvSecret(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .replace(/^(['"])(.*)\1$/, '$2')
    .trim();
}

function getGmailSmtpConfig(): {
  user: string;
  appPassword: string;
  senderName: string;
} | null {
  const rawUser = cleanEnvSecret(process.env.GMAIL_USER || process.env.ADMIN_EMAIL)
    .replace(/[\r\n]/g, '')
    .trim()
    .toLowerCase();
  // Strip spaces because Google displays 16-char App Passwords in groups of 4
  const appPassword = cleanEnvSecret(process.env.GMAIL_APP_PASSWORD).replace(/\s+/g, '');
  if (!rawUser || !isValidEmail(rawUser) || appPassword.length < 12) return null;
  const senderName = (cleanEnvSecret(process.env.GMAIL_SENDER_NAME) || 'WahyuDev Tools')
    .replace(/[\r\n<>"]/g, '')
    .trim()
    .slice(0, 60);
  return { user: rawUser, appPassword, senderName: senderName || 'WahyuDev Tools' };
}

// Email provider check (Gmail SMTP via Google App Password — no custom domain required)
function getEmailProvider(): 'gmail-smtp' | 'none' {
  return getGmailSmtpConfig() ? 'gmail-smtp' : 'none';
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

// Strict Gmail validation for new registrations: exact @gmail.com ASCII domain, no + aliases, valid Gmail username
function isStrictGmailEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  if (clean.length > 120) return false;
  const parts = clean.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (domain !== 'gmail.com') return false;
  if (local.includes('+') || local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return false;
  }
  if (!/^[a-z0-9.]+$/.test(local)) return false;
  const stripped = local.replace(/\./g, '');
  return stripped.length >= 6 && stripped.length <= 30;
}

function canonicalizeEmail(email: string): string {
  const clean = email.trim().toLowerCase();
  const parts = clean.split('@');
  if (parts.length !== 2) return clean;
  const [local, domain] = parts;
  if (domain === 'gmail.com') {
    const base = local.split('+')[0].replace(/\./g, '');
    return `${base}@gmail.com`;
  }
  return clean;
}

function generateApiKey(email?: string): string {
  if (!email) {
    return `glx_${crypto.randomBytes(18).toString('base64url')}`;
  }
  const normalized = email.trim().toLowerCase();
  const nonce = crypto.randomBytes(4).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ e: normalized, n: nonce })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`apikey:${payload}`)
    .digest('base64url')
    .slice(0, 22);
  return `glx_${payload}.${sig}`;
}

function verifySignedApiKey(apiKey: string): string | null {
  if (!apiKey.startsWith('glx_') || revokedApiKeys.has(apiKey)) return null;
  const raw = apiKey.slice(4);
  const dot = raw.indexOf('.');
  if (dot === -1) return null;
  const payload = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!payload || !sig) return null;
  try {
    const expected = crypto
      .createHmac('sha256', getSigningSecret())
      .update(`apikey:${payload}`)
      .digest('base64url')
      .slice(0, 22);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as { e?: string };
    if (!parsed?.e || !isValidEmail(parsed.e)) return null;
    return parsed.e.toLowerCase();
  } catch {
    return null;
  }
}

function hashOtp(email: string, code: string, jti = ''): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`otp:${email.toLowerCase()}:${jti}:${code}`)
    .digest('hex');
}

function signOtpChallengeToken(payload: OtpChallengePayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`otp-challenge:${encoded}`)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyOtpChallengeToken(token: string): OtpChallengePayload | null {
  try {
    const dot = token.indexOf('.');
    if (dot === -1) return null;
    const encoded = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', getSigningSecret())
      .update(`otp-challenge:${encoded}`)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as OtpChallengePayload;
    if (
      !parsed ||
      typeof parsed.jti !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.purpose !== 'string' ||
      typeof parsed.codeHash !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// (Visual OTP removed: all OTP verification codes are sent strictly via email)

function timingSafeHexEqual(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return timingSafeHexEqual(derived, expectedHex);
}

function signSessionToken(payload: VerifiedSession): string {
  const stamped: VerifiedSession = {
    ...payload,
    issuedAt: typeof payload.issuedAt === 'number' ? payload.issuedAt : Date.now(),
  };
  const encoded = Buffer.from(JSON.stringify(stamped)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): VerifiedSession | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', getSigningSecret())
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as VerifiedSession;
    if (!parsed || typeof parsed.expiresAt !== 'number' || Date.now() > parsed.expiresAt) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

const SESSION_COOKIE_NAME = 'gh_session';
const SESSION_MAX_AGE_SEC = 7 * 24 * 60 * 60;
const VAULT_COOKIE_NAME = 'gh_vault';
const VAULT_MAX_AGE_SEC = 365 * 24 * 60 * 60;

interface VaultEntry {
  id: string;
  email: string;
  name: string;
  ph: string; // scrypt passwordHash
  ak: string; // galaxyhub user key
  cj?: boolean; // channelJoined
  ca: string; // createdAt ISO
  tr: number; // totalRequests
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  const parts = header.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function setSessionCookie(res: Response, token: string): void {
  res.append(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_MAX_AGE_SEC}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function clearSessionCookie(res: Response): void {
  res.append(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
  res.append(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None`
  );
}

function readVaultEntries(req: Request): VaultEntry[] {
  try {
    const token = readCookie(req, VAULT_COOKIE_NAME);
    if (!token) return [];
    const dot = token.indexOf('.');
    if (dot === -1) return [];
    const encoded = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    const expectedSig = crypto
      .createHmac('sha256', getSigningSecret())
      .update(`vault:${encoded}`)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return [];
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is VaultEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as VaultEntry).email === 'string' &&
        typeof (item as VaultEntry).ph === 'string' &&
        isValidEmail((item as VaultEntry).email)
    );
  } catch {
    return [];
  }
}

function writeVaultEntries(res: Response, entries: VaultEntry[]): void {
  const trimmed = entries.slice(-5);
  if (trimmed.length === 0) {
    res.append(
      'Set-Cookie',
      `${VAULT_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
    );
    return;
  }
  const encoded = Buffer.from(JSON.stringify(trimmed)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`vault:${encoded}`)
    .digest('base64url');
  const value = `${encoded}.${sig}`;
  if (value.length > 3800) {
    // Keep only the most recent entries to stay safely under 4KB cookie limit
    writeVaultEntries(res, trimmed.slice(1));
    return;
  }
  res.append(
    'Set-Cookie',
    `${VAULT_COOKIE_NAME}=${encodeURIComponent(value)}; Path=/; Max-Age=${VAULT_MAX_AGE_SEC}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function hydrateAccountFromVault(req: Request, email: string): StoredAccount | undefined {
  const normalized = email.trim().toLowerCase();
  if (deletedEmails.has(normalized)) return undefined;
  const existing = accountsByEmail.get(normalized);
  if (existing) return existing;
  const entries = readVaultEntries(req);
  const found = entries.find((e) => e.email.toLowerCase() === normalized);
  if (!found) return undefined;
  const admin = isAdminEmail(normalized);
  const restored: StoredAccount = {
    id: found.id || `usr_${crypto.randomBytes(10).toString('hex')}`,
    email: normalized,
    name: (found.name || normalized.split('@')[0]).slice(0, 64),
    provider: 'email-otp',
    emailVerified: true,
    role: admin ? 'admin' : 'user',
    isAdmin: admin,
    apiKey: found.ak || generateApiKey(normalized),
    channelJoined: admin ? true : Boolean(found.cj),
    limitBalance: admin ? 999999 : globalConfig.defaultSignupLimit,
    totalLimitUsed: 0,
    createdAt: typeof found.ca === 'string' ? found.ca : new Date().toISOString(),
    totalRequests: Number.isFinite(found.tr) ? Number(found.tr) : 0,
    passwordHash: found.ph,
  };
  accountsByEmail.set(normalized, restored);
  if (restored.apiKey && !revokedApiKeys.has(restored.apiKey)) {
    apiKeysToEmail.set(restored.apiKey, normalized);
  }
  flushStoreSync();
  return restored;
}

function persistAccountToVault(req: Request, res: Response, acc: StoredAccount): void {
  if (acc.provider !== 'email-otp' || !acc.passwordHash) return;
  const current = readVaultEntries(req).filter((e) => e.email.toLowerCase() !== acc.email.toLowerCase());
  current.push({
    id: acc.id,
    email: acc.email.toLowerCase(),
    name: acc.name.slice(0, 64),
    ph: acc.passwordHash,
    ak: acc.apiKey,
    cj: Boolean(acc.channelJoined),
    ca: acc.createdAt,
    tr: acc.totalRequests || 0,
  });
  writeVaultEntries(res, current);
}

function removeAccountFromVault(req: Request, res: Response, email: string): void {
  const normalized = email.trim().toLowerCase();
  const next = readVaultEntries(req).filter((e) => e.email.toLowerCase() !== normalized);
  writeVaultEntries(res, next);
}

function isSafeCookieMutation(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with']) return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// Send real HTML OTP email strictly to the user's inbox via Gmail SMTP (App Password)
async function sendVerificationEmail(
  toEmail: string,
  code: string,
  name?: string,
  purpose: 'register' | 'reset' | 'change-password' = 'register'
): Promise<void> {
  const safeName = (name || 'Developer')
    .replace(/[\r\n]/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .slice(0, 60);
  const titleText =
    purpose === 'change-password'
      ? 'Konfirmasi Ubah Password WahyuDev Tools'
      : purpose === 'reset'
      ? 'Reset Password Akun WahyuDev Tools'
      : 'Kode Verifikasi WahyuDev Tools';
  const subject = `${code} — ${titleText}`;
  const intro =
    purpose === 'change-password'
      ? `Halo ${safeName}, masukkan kode 6 digit ini untuk mengonfirmasi perubahan password akun WahyuDev Tools Anda.`
      : purpose === 'reset'
      ? `Halo ${safeName}, masukkan kode 6 digit ini untuk membuat password baru akun WahyuDev Tools Anda.`
      : `Halo ${safeName}, masukkan kode 6 digit berikut untuk memverifikasi alamat email Anda.`;
  const textBody = `${intro}\n\nKode: ${code}\n\nBerlaku selama 10 menit. Jangan bagikan kode ini ke siapa pun.\n\nSalam hangat,\nWahyu Ramadhan — WahyuDev Tools`;
  const htmlBody = `
    <div style="background:#FAF8F3;color:#0A0A0A;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:36px 20px;">
      <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border:3px solid #0A0A0A;box-shadow:6px 6px 0 #0A0A0A;padding:32px;">
        <div style="display:inline-block;background:#0A0A0A;color:#FAF8F3;padding:6px 12px;font-size:16px;font-weight:800;margin-bottom:16px;">WAHYUDEV TOOLS</div>
        <h2 style="font-size:20px;margin:0 0 10px 0;">${titleText}</h2>
        <p style="font-size:14px;color:#35332E;margin:0 0 24px 0;">${intro}</p>
        <div style="background:#FAF8F3;border:2px solid #0A0A0A;padding:20px;text-align:center;margin-bottom:24px;">
          <span style="font-family:'Courier New',monospace;font-size:34px;font-weight:800;letter-spacing:0.28em;color:#D61F26;">${code}</span>
        </div>
        <p style="font-size:13px;color:#52504A;line-height:1.5;margin:0 0 20px 0;">
          Kode berlaku selama <strong>10 menit</strong>. Abaikan email ini jika Anda tidak merasa memintanya.
        </p>
        <div style="border-top:2px solid #0A0A0A;padding-top:16px;font-size:12px;color:#52504A;">
          Dikembangkan oleh Wahyu Ramadhan · wahyuramadhandev@gmail.com
        </div>
      </div>
    </div>
  `;

  const gmail = getGmailSmtpConfig();
  if (!gmail) {
    throw new Error('EMAIL_PROVIDER_NOT_CONFIGURED');
  }

  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: gmail.user,
      pass: gmail.appPassword,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 12000,
  });

  try {
    await transporter.sendMail({
      from: { name: gmail.senderName, address: gmail.user },
      to: toEmail,
      subject: subject.replace(/[\r\n]/g, ' '),
      text: textBody,
      html: htmlBody,
    });
  } catch (err) {
    const smtpErr = err as Error & { code?: string; responseCode?: number; response?: string };
    const rawMsg = String(smtpErr?.response || smtpErr?.message || 'Gmail SMTP error');
    const code = String(smtpErr?.code || '');
    const respCode = Number(smtpErr?.responseCode || 0);

    if (
      code === 'EAUTH' ||
      respCode === 535 ||
      respCode === 534 ||
      /invalid login|username and password not accepted|badcredentials|application-specific password/i.test(
        rawMsg
      )
    ) {
      throw new Error(
        'GMAIL_USER atau GMAIL_APP_PASSWORD tidak valid. Pastikan Verifikasi 2 Langkah aktif dan gunakan Sandi Aplikasi (App Password) 16 karakter dari myaccount.google.com/apppasswords, lalu Redeploy.'
      );
    }
    if (
      respCode === 454 ||
      respCode === 550 ||
      /daily user sending limit|sending limit exceeded|too many login attempts|try again later/i.test(
        rawMsg
      )
    ) {
      throw new Error(
        'Batas kirim harian Gmail SMTP (500 email/hari) sementara tercapai. Silakan coba lagi beberapa saat.'
      );
    }
    if (code === 'ETIMEDOUT' || code === 'ECONNECTION' || code === 'ESOCKET') {
      throw new Error('Koneksi ke server email Gmail SMTP timeout. Silakan coba kirim ulang.');
    }
    throw new Error(`Gagal mengirim email OTP via Gmail SMTP: ${rawMsg.slice(0, 150)}`);
  } finally {
    transporter.close();
  }
}

function publicAccount(acc: StoredAccount): SessionUser {
  const admin = isAdminEmail(acc.email);
  const adminEnvConfigured = (process.env.ADMIN_PASSWORD || '').trim().length >= 6;
  return {
    id: acc.id,
    email: acc.email,
    name: acc.name,
    provider: acc.provider,
    emailVerified: acc.emailVerified,
    role: admin ? 'admin' : 'user',
    isAdmin: admin,
    apiKey: acc.apiKey,
    channelJoined: admin ? true : Boolean(acc.channelJoined),
    limitBalance: admin ? 999999 : Math.max(0, Math.floor(acc.limitBalance ?? globalConfig.defaultSignupLimit)),
    totalLimitUsed: Math.max(0, Math.floor(acc.totalLimitUsed ?? 0)),
    limitVersion: admin ? 0 : Math.max(0, Math.floor(acc.limitVersion ?? limitVersionByEmail.get(acc.email.toLowerCase()) ?? 0)),
    limitUpdatedAt: admin ? 0 : Number(acc.limitUpdatedAt ?? 0),
    createdAt: acc.createdAt,
    totalRequests: acc.totalRequests,
    hasPassword: Boolean(acc.passwordHash) || (admin && (adminEnvConfigured || Boolean(claimedAdminPasswordHash))),
    lastSeenAt: Number(acc.lastSeenAt || 0) || Date.now(),
    adminOnline24h: globalConfig.adminOnline24h,
    aiAutoReplyEnabled: globalConfig.aiAutoReplyEnabled,
  };
}

function getOrCreateAccount(
  email: string,
  name: string,
  provider: 'email-otp' | 'google',
  persistNow = false,
  options?: { skipDbSync?: boolean; passwordHash?: string }
): StoredAccount {
  const key = email.toLowerCase();
  deletedEmails.delete(key);
  const admin = isAdminEmail(key);
  const existing = accountsByEmail.get(key);
  if (existing) {
    existing.emailVerified = true;
    existing.role = admin ? 'admin' : 'user';
    existing.isAdmin = admin;
    if (options?.passwordHash) {
      existing.passwordHash = options.passwordHash;
    }
    if (admin) {
      existing.channelJoined = true;
      existing.limitBalance = 999999;
    }
    if (name && (!existing.name || existing.name === key.split('@')[0])) {
      existing.name = name.slice(0, 64);
    }
    return existing;
  }
  const apiKey = generateApiKey(key);
  const created: StoredAccount = {
    id: `usr_${crypto.randomBytes(10).toString('hex')}`,
    email: key,
    name: (name || key.split('@')[0]).slice(0, 64),
    provider,
    emailVerified: true,
    role: admin ? 'admin' : 'user',
    isAdmin: admin,
    apiKey,
    channelJoined: admin,
    limitBalance: admin ? 999999 : globalConfig.defaultSignupLimit,
    totalLimitUsed: 0,
    createdAt: new Date().toISOString(),
    totalRequests: 0,
    passwordHash: options?.passwordHash,
  };
  accountsByEmail.set(key, created);
  apiKeysToEmail.set(apiKey, key);
  if (persistNow) flushStoreSync();
  else schedulePersist();
  if (!options?.skipDbSync) {
    syncAccountToDb(created);
  }
  return created;
}

// Verify Firebase ID token cryptographically via Node crypto RS256 (Google x509 certs) with Identity Toolkit REST fallback
async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ uid: string; email: string; name: string; emailVerified: boolean } | null> {
  if (!isJwtFormat(idToken)) return null;
  const tokenHash = crypto.createHash('sha256').update(idToken).digest('hex');
  const now = Date.now();
  const cached = firebaseTokenCache.get(tokenHash);
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }

  let verified = await verifyFirebaseIdTokenLocally(idToken);

  if (!verified) {
    const apiKey = getFirebaseWebApiKey();
    if (apiKey) {
      try {
        const lookupResp = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken }),
          }
        );
        if (lookupResp.ok) {
          const payload = (await lookupResp.json()) as {
            users?: Array<{
              localId?: string;
              email?: string;
              displayName?: string;
              emailVerified?: boolean;
              disabled?: boolean;
              providerUserInfo?: Array<{ providerId?: string }>;
            }>;
          };
          const fbRecord = payload.users?.[0];
          if (fbRecord && !fbRecord.disabled && fbRecord.localId && fbRecord.email) {
            const hasGoogle = Array.isArray(fbRecord.providerUserInfo)
              ? fbRecord.providerUserInfo.some((p) => p.providerId === 'google.com')
              : false;
            verified = {
              uid: fbRecord.localId,
              email: fbRecord.email.toLowerCase(),
              name: fbRecord.displayName || fbRecord.email.split('@')[0],
              emailVerified: Boolean(fbRecord.emailVerified || hasGoogle),
            };
          }
        }
      } catch (lookupErr) {
        console.error('Identity Toolkit lookup fallback failed:', lookupErr);
      }
    }
  }

  if (verified && verified.emailVerified) {
    if (firebaseTokenCache.size > 500) {
      const firstKey = firebaseTokenCache.keys().next().value;
      if (firstKey) firebaseTokenCache.delete(firstKey);
    }
    firebaseTokenCache.set(tokenHash, { user: verified, expiresAt: now + 5 * 60 * 1000 });
  }

  return verified;
}

interface AuthedRequest extends Request {
  authedUser?: SessionUser;
}

// Shared helper: find existing verified account across memory, vault cookie, and PostgreSQL (including atomic limits)
async function resolveExistingAccount(req: Request | undefined, email: string): Promise<StoredAccount | undefined> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || deletedEmails.has(normalized)) return undefined;
  const canonicalTarget = canonicalizeEmail(normalized);

  if (isSqlConfigured()) {
    let dbRow: Awaited<ReturnType<typeof getDbUserByEmail>> = null;
    try {
      dbRow = await getDbUserByEmail(normalized);
      // Fallback: detect dot-alias duplicates for Gmail accounts (e.g. b.u.d.i@gmail.com vs budi@gmail.com)
      if (!dbRow && normalized.endsWith('@gmail.com') && canonicalTarget !== normalized) {
        dbRow = await getDbUserByEmail(canonicalTarget);
      }
      if (!dbRow && normalized.endsWith('@gmail.com')) {
        const allUsers = await listDbUsers();
        dbRow = allUsers.find((u) => canonicalizeEmail(u.email) === canonicalTarget) || null;
      }
    } catch {
      // Transient DB error: preserve cached account if present, otherwise signal 503 instead of false 401 logout!
      const cached = accountsByEmail.get(normalized);
      if (cached) return cached;
      throw new DbUnavailableError();
    }

    if (dbRow) {
      const actualEmail = dbRow.email.trim().toLowerCase();
      const admin = isAdminEmail(actualEmail);
      const lim = admin ? null : await getAtomicUserLimit(actualEmail).catch(() => null);
      const existing = accountsByEmail.get(actualEmail);
      if (existing) {
        existing.name = dbRow.name || existing.name;
        existing.channelJoined = admin ? true : Boolean(dbRow.channelJoined || existing.channelJoined);
        existing.totalRequests = Math.max(existing.totalRequests || 0, Number(dbRow.totalRequests || 0));
        if (dbRow.passwordHash && dbRow.passwordHash.trim()) {
          existing.passwordHash = dbRow.passwordHash;
        }
        if (!admin && lim) {
          applyLimitSnapshotIfNewer(existing, lim, false);
        }
        return existing;
      }
      const restored: StoredAccount = {
        id: dbRow.userId,
        email: actualEmail,
        name: dbRow.name || actualEmail.split('@')[0],
        provider: dbRow.provider === 'google' ? 'google' : 'email-otp',
        emailVerified: Boolean(dbRow.emailVerified),
        role: admin ? 'admin' : 'user',
        isAdmin: admin,
        apiKey: dbRow.apiKey || generateApiKey(actualEmail),
        channelJoined: admin ? true : Boolean(dbRow.channelJoined),
        limitBalance: admin ? 999999 : lim ? lim.limitBalance : globalConfig.defaultSignupLimit,
        totalLimitUsed: admin ? 0 : lim ? lim.totalLimitUsed : 0,
        limitVersion: admin ? 0 : lim ? lim.version : 0,
        limitUpdatedAt: admin ? 0 : lim ? lim.updatedAt : 0,
        createdAt: dbRow.createdAt ? new Date(dbRow.createdAt).toISOString() : new Date().toISOString(),
        totalRequests: Number(dbRow.totalRequests || 0),
        passwordHash: dbRow.passwordHash || undefined,
        lastSeenAt: Number(dbRow.lastSeenAt || 0),
      };
      if (!admin && lim) {
        limitVersionByEmail.set(actualEmail, lim.version);
      }
      accountsByEmail.set(actualEmail, restored);
      if (restored.apiKey && !revokedApiKeys.has(restored.apiKey)) {
        apiKeysToEmail.set(restored.apiKey, actualEmail);
      }
      return restored;
    }
    return undefined;
  }

  for (const [k, v] of accountsByEmail.entries()) {
    if (canonicalizeEmail(k) === canonicalTarget) return v;
  }
  return req ? hydrateAccountFromVault(req, normalized) : undefined;
}

async function checkMaintenanceForceLogout(
  email: string,
  res: Response,
  tokenIssuedAt?: number
): Promise<boolean> {
  if (isAdminEmail((email || '').trim().toLowerCase())) {
    return false;
  }
  await refreshSharedServerConfigIfStale(false);
  syncMaintenanceExpiry();
  if (globalConfig.maintenanceMode) {
    clearSessionCookie(res);
    res.status(401).json({
      ok: false,
      code: 'MAINTENANCE_FORCE_LOGOUT',
      forceLogout: true,
      maintenanceMode: true,
      maintenanceUntil:
        typeof globalConfig.maintenanceUntil === 'number' ? globalConfig.maintenanceUntil : null,
      error: 'Website sedang dalam masa maintenance. Sesi Anda otomatis dikeluarkan.',
    });
    return true;
  }
  if (
    typeof tokenIssuedAt === 'number' &&
    typeof globalConfig.maintenanceActivatedAt === 'number' &&
    Number.isFinite(globalConfig.maintenanceActivatedAt) &&
    tokenIssuedAt < globalConfig.maintenanceActivatedAt
  ) {
    clearSessionCookie(res);
    res.status(401).json({
      ok: false,
      code: 'MAINTENANCE_FORCE_LOGOUT',
      forceLogout: true,
      maintenanceMode: false,
      maintenanceUntil: null,
      error: 'Sesi Anda diakhiri karena maintenance sistem. Silakan login kembali.',
    });
    return true;
  }
  return false;
}

// Middleware: requires valid personal API key, verified HttpOnly cookie, verified Bearer token, or short-lived raw media token
async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {

    // 1. Check personal API key (header x-api-key or query apikey for WhatsApp/Telegram bots)
    const queryApiKey = typeof req.query.apikey === 'string' ? req.query.apikey.trim() : '';
    const headerApiKey = typeof req.headers['x-api-key'] === 'string' ? req.headers['x-api-key'].trim() : '';
    const providedApiKey = headerApiKey || queryApiKey;
    if (providedApiKey && providedApiKey.length >= 8 && !revokedApiKeys.has(providedApiKey)) {
      const mappedEmail =
        apiKeysToEmail.get(providedApiKey) ||
        (providedApiKey.startsWith('glx_') ? verifySignedApiKey(providedApiKey) : null);
      if (mappedEmail && !deletedEmails.has(mappedEmail.toLowerCase())) {
        const existingAcc = await resolveExistingAccount(req, mappedEmail);
        if (existingAcc && existingAcc.emailVerified) {
          if (await checkMaintenanceForceLogout(existingAcc.email, res)) return;
          existingAcc.totalRequests += 1;
          schedulePersist();
          req.authedUser = publicAccount(existingAcc);
          next();
          return;
        }
        // Only recreate if key passed cryptographic HMAC verification AND PostgreSQL is not configured (or admin)
        if (!existingAcc && (!isSqlConfigured() || isAdminEmail(mappedEmail)) && verifySignedApiKey(providedApiKey)) {
          if (await checkMaintenanceForceLogout(mappedEmail, res)) return;
          const acc = getOrCreateAccount(mappedEmail, mappedEmail.split('@')[0], 'email-otp', true);
          acc.apiKey = providedApiKey;
          apiKeysToEmail.set(providedApiKey, mappedEmail);
          acc.totalRequests += 1;
          req.authedUser = publicAccount(acc);
          next();
          return;
        }
      }
    }

    // 2. Check explicit Authorization: Bearer <token> FIRST so an active user token is NEVER overridden by an old Admin cookie
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (bearerToken) {
      const otpSession = verifySessionToken(bearerToken);
      if (otpSession && otpSession.emailVerified) {
        const emailLower = otpSession.email.toLowerCase();
        const tokenIat =
          typeof otpSession.issuedAt === 'number'
            ? otpSession.issuedAt
            : otpSession.expiresAt - SESSION_MAX_AGE_SEC * 1000;
        if (await checkMaintenanceForceLogout(emailLower, res, tokenIat)) return;
        let acc = await resolveExistingAccount(req, emailLower);
        if (!acc && (isAdminEmail(emailLower) || !isSqlConfigured()) && !deletedEmails.has(emailLower)) {
          acc = getOrCreateAccount(otpSession.email, otpSession.name, otpSession.provider);
        }
        if (acc) {
          markUserOnline(acc.email);
          req.authedUser = publicAccount(acc);
          next();
          return;
        }
      }

      if (isJwtFormat(bearerToken)) {
        const fbUser = await verifyFirebaseIdToken(bearerToken);
        if (fbUser && fbUser.emailVerified) {
          const fbEmail = fbUser.email.toLowerCase();
          if (await checkMaintenanceForceLogout(fbEmail, res)) return;
          const acc = await resolveExistingAccount(req, fbEmail);
          if (acc && acc.emailVerified) {
            markUserOnline(acc.email);
            req.authedUser = publicAccount(acc);
            next();
            return;
          }
          // Block unverified direct-API Firebase logins until OTP registration completes via /api/auth/google
        }
      }
    }

    // 3. Fallback to HttpOnly signed session cookie when no valid Bearer token resolved
    const cookieToken = readCookie(req, SESSION_COOKIE_NAME);
    if (cookieToken) {
      const cookieSession = verifySessionToken(cookieToken);
      if (cookieSession && cookieSession.emailVerified && isSafeCookieMutation(req)) {
        const emailLower = cookieSession.email.toLowerCase();
        const tokenIat =
          typeof cookieSession.issuedAt === 'number'
            ? cookieSession.issuedAt
            : cookieSession.expiresAt - SESSION_MAX_AGE_SEC * 1000;
        if (await checkMaintenanceForceLogout(emailLower, res, tokenIat)) return;
        const acc = await resolveExistingAccount(req, emailLower);
        if (acc) {
          markUserOnline(acc.email);
          req.authedUser = publicAccount(acc);
          next();
          return;
        }
        // Admin or non-SQL fallback (never resurrect permanently deleted regular users when SQL is active)
        if ((isAdminEmail(emailLower) || (!isSqlConfigured() && cookieSession.provider === 'google')) && !deletedEmails.has(emailLower)) {
          const hydrated = getOrCreateAccount(cookieSession.email, cookieSession.name, cookieSession.provider);
          markUserOnline(hydrated.email);
          req.authedUser = publicAccount(hydrated);
          next();
          return;
        }
      }
    }

    if (!bearerToken && !cookieToken && !providedApiKey) {
      res.status(401).json({
        error: 'Autentikasi diperlukan. Silakan daftar atau login dengan email terverifikasi.',
      });
      return;
    }

    res.status(401).json({
      error: 'Sesi berakhir atau akun tidak ditemukan. Silakan login kembali.',
    });
  } catch (err) {
    if (err instanceof DbUnavailableError) {
      res.status(503).json({
        code: 'DB_UNAVAILABLE',
        error: 'Database sedang sibuk. Sesi Anda tetap aman, silakan coba lagi sebentar.',
      });
      return;
    }
    res.status(401).json({ error: 'Gagal memverifikasi sesi pengguna.' });
  }
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authedUser || !isAdminEmail(req.authedUser.email)) {
    res.status(403).json({ error: 'Akses ditolak. Khusus Admin/Pemilik website.' });
    return;
  }
  next();
}

async function requireVipAccess(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  if (!req.authedUser) {
    res.status(401).json({ ok: false, error: 'Silakan login terlebih dahulu.' });
    return;
  }
  if (isAdminEmail(req.authedUser.email)) {
    next();
    return;
  }
  const vipMap = await readVipMap();
  const vip = getVipInfoFromMap(req.authedUser.email, vipMap);
  if (!vip.isVip) {
    res.status(403).json({
      ok: false,
      code: 'VIP_REQUIRED',
      error: 'Fitur ini khusus akun Akses Vip / Centang Biru. Silakan upgrade di menu Akses Vip.',
    });
    return;
  }
  next();
}

export function createApp() {
  const app = express();
  app.set('trust proxy', true);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '12mb' }));

  // Minimal safe security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Lazily hydrate accounts, chats, notifications, and settings from PostgreSQL on first API hit
  app.use('/api', async (_req, _res, next) => {
    await ensureDbHydrated();
    next();
  });

  // Public status (reveals only boolean configuration flags, never secrets)
  app.get('/api/auth/status', async (_req, res) => {
    await refreshSharedServerConfigIfStale(true);
    setNoStoreHeaders(res);
    const emailProvider = getEmailProvider();
    const envAdminSet = (process.env.ADMIN_PASSWORD || '').trim().length >= 6;
    syncMaintenanceExpiry();
    const registrationLimit = await getRegistrationCapStatus();
    res.json({
      ok: true,
      emailProviderConfigured: emailProvider !== 'none',
      emailProvider,
      firebaseEnabled: Boolean(getFirebaseWebApiKey()),
      adminOnline24h: globalConfig.adminOnline24h,
      aiAutoReplyEnabled: globalConfig.aiAutoReplyEnabled,
      maintenanceMode: Boolean(globalConfig.maintenanceMode),
      maintenanceUntil:
        globalConfig.maintenanceMode && typeof globalConfig.maintenanceUntil === 'number'
          ? globalConfig.maintenanceUntil
          : null,
      adminEmail: getAdminEmail(),
      adminPasswordConfigured: envAdminSet || Boolean(claimedAdminPasswordHash),
      databaseConnected: isSqlConfigured(),
      databaseProvider: getDatabaseProvider(),
      registrationLimit,
    });
  });

  // Real-time Admin Online 24H, AI Auto-Reply & Maintenance Mode readiness
  app.get('/api/status/admin-live', async (_req, res) => {
    await refreshSharedServerConfigIfStale();
    syncMaintenanceExpiry();
    setNoStoreHeaders(res);
    res.json({
      ok: true,
      adminOnline24h: globalConfig.adminOnline24h,
      aiAutoReplyEnabled: globalConfig.aiAutoReplyEnabled,
      maintenanceMode: Boolean(globalConfig.maintenanceMode),
      maintenanceUntil:
        globalConfig.maintenanceMode && typeof globalConfig.maintenanceUntil === 'number'
          ? globalConfig.maintenanceUntil
          : null,
    });
  });

  // Edge geo city & timezone detection + authoritative server timestamp for accurate local clock
  app.get('/api/status/localtime', (req, res) => {
    setNoStoreHeaders(res);
    const readHeader = (name: string): string => {
      const val = req.headers[name];
      if (Array.isArray(val)) return String(val[0] || '').trim();
      return typeof val === 'string' ? val.trim() : '';
    };
    const decodeSafe = (raw: string): string => {
      if (!raw) return '';
      try {
        return decodeURIComponent(raw).replace(/\+/g, ' ').trim();
      } catch {
        return raw.replace(/\+/g, ' ').trim();
      }
    };
    const rawCity =
      readHeader('x-vercel-ip-city') ||
      readHeader('cf-ipcity') ||
      readHeader('x-nf-geo-city') ||
      '';
    const rawTz =
      readHeader('x-vercel-ip-timezone') ||
      readHeader('cf-timezone') ||
      '';
    const city = decodeSafe(rawCity).slice(0, 64);
    const timeZone = decodeSafe(rawTz).slice(0, 64);
    res.json({
      ok: true,
      city: city || null,
      timeZone: timeZone || null,
      serverNowMs: Date.now(),
    });
  });

  // Helper: find existing verified account across in-memory cache, vault cookie, and PostgreSQL (with saved limits)
  async function findExistingAccount(req: Request, email: string): Promise<StoredAccount | undefined> {
    return resolveExistingAccount(req, email);
  }

  function pruneOtpCaches(now: number): void {
    for (const [jti, exp] of consumedOtpJtis.entries()) {
      if (now > exp) {
        consumedOtpJtis.delete(jti);
        otpAttemptsByJti.delete(jti);
      }
    }
  }

  async function issueOtpChallenge(
    req: Request,
    normalizedEmail: string,
    otpPurpose: 'register' | 'reset' | 'google-register' | 'change-password',
    displayName?: string,
    allowReuseWithinCooldown = false
  ): Promise<
    | {
        ok: true;
        otpToken: string;
        message: string;
        expiresInSeconds: number;
        cooldownSeconds: number;
      }
    | { ok: false; status: number; error: string; code?: string; cooldownSeconds?: number }
  > {
    const now = Date.now();
    const hourMs = 60 * 60 * 1000;
    pruneOtpCaches(now);

    const prev = otpByEmail.get(normalizedEmail);
    if (prev) {
      const waitSec = Math.ceil((60_000 - (now - prev.lastSentAt)) / 1000);
      if (waitSec > 0) {
        if (
          allowReuseWithinCooldown &&
          prev.purpose === otpPurpose &&
          now < prev.expiresAt &&
          !consumedOtpJtis.has(prev.jti)
        ) {
          return {
            ok: true,
            otpToken: prev.otpToken,
            expiresInSeconds: Math.max(30, Math.ceil((prev.expiresAt - now) / 1000)),
            cooldownSeconds: waitSec,
            message: `Kode verifikasi 6 digit telah dikirim ke ${normalizedEmail}. Cek inbox atau folder spam.`,
          };
        }
        return {
          ok: false,
          status: 429,
          cooldownSeconds: waitSec,
          error: `Tunggu ${waitSec} detik sebelum mengirim ulang kode.`,
        };
      }
      if (now - prev.windowStart < hourMs && prev.sendCountHour >= 6) {
        return {
          ok: false,
          status: 429,
          error: 'Batas maksimal permintaan kode per jam tercapai demi keamanan akun. Silakan tunggu beberapa saat.',
        };
      }
    }

    const provider = getEmailProvider();
    if (provider === 'none') {
      return {
        ok: false,
        status: 503,
        code: 'EMAIL_NOT_CONFIGURED',
        error:
          'Server email OTP belum dikonfigurasi. Isi GMAIL_USER dan GMAIL_APP_PASSWORD (Sandi Aplikasi 16 karakter dari myaccount.google.com/apppasswords) di Environment Variables Vercel agar kode OTP dikirim ke semua user.',
      };
    }

    const clientIp = req.ip || 'unknown';
    const ipRec = ipSendRate.get(clientIp);
    if (ipRec && now - ipRec.windowStart < hourMs && ipRec.count >= 20) {
      return {
        ok: false,
        status: 429,
        error: 'Terlalu banyak permintaan kode dari jaringan ini. Coba lagi nanti.',
      };
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const jti = crypto.randomBytes(10).toString('hex');
    const exp = now + 10 * 60 * 1000;
    const codeHash = hashOtp(normalizedEmail, code, jti);
    const otpToken = signOtpChallengeToken({
      jti,
      email: normalizedEmail,
      purpose: otpPurpose,
      codeHash,
      exp,
    });

    try {
      await sendVerificationEmail(
        normalizedEmail,
        code,
        displayName,
        otpPurpose === 'change-password' ? 'change-password' : otpPurpose === 'reset' ? 'reset' : 'register'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      return {
        ok: false,
        status: 502,
        code: 'EMAIL_DELIVERY_FAILED',
        error: msg || 'Gagal mengirim kode OTP ke email. Periksa konfigurasi email server.',
      };
    }

    otpByEmail.set(normalizedEmail, {
      jti,
      email: normalizedEmail,
      purpose: otpPurpose,
      codeHash,
      otpToken,
      expiresAt: exp,
      attempts: 0,
      lastSentAt: now,
      sendCountHour: prev && now - prev.windowStart < hourMs ? prev.sendCountHour + 1 : 1,
      windowStart: prev && now - prev.windowStart < hourMs ? prev.windowStart : now,
    });

    ipSendRate.set(clientIp, {
      count: ipRec && now - ipRec.windowStart < hourMs ? ipRec.count + 1 : 1,
      windowStart: ipRec && now - ipRec.windowStart < hourMs ? ipRec.windowStart : now,
    });

    return {
      ok: true,
      otpToken,
      expiresInSeconds: 600,
      cooldownSeconds: 60,
      message: `Kode verifikasi 6 digit telah dikirim ke email ${normalizedEmail}. Cek inbox atau folder spam.`,
    };
  }

  function verifyOtpChallenge(params: {
    req: Request;
    email: string;
    code: string;
    otpToken?: string;
    expectedPurpose: 'register' | 'reset' | 'google-register' | 'change-password';
  }): { ok: true } | { ok: false; status: number; error: string } {
    const now = Date.now();
    pruneOtpCaches(now);

    const clientIp = params.req.ip || 'unknown';
    const verifyWindowMs = 15 * 60 * 1000;
    const ipRec = ipVerifyRate.get(clientIp);
    if (ipRec && now - ipRec.windowStart < verifyWindowMs && ipRec.count >= 25) {
      return {
        ok: false,
        status: 429,
        error: 'Terlalu banyak percobaan verifikasi dari jaringan ini. Tunggu beberapa menit.',
      };
    }

    const cleanCode = params.code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      return { ok: false, status: 400, error: 'Kode verifikasi harus berupa 6 digit angka.' };
    }

    const normalizedEmail = params.email.trim().toLowerCase();
    const rawToken = typeof params.otpToken === 'string' ? params.otpToken.trim() : '';

    if (rawToken) {
      const payload = verifyOtpChallengeToken(rawToken);
      if (!payload || payload.email !== normalizedEmail || payload.purpose !== params.expectedPurpose) {
        return { ok: false, status: 400, error: 'Token kode verifikasi tidak valid. Silakan kirim ulang kode baru.' };
      }
      if (now > payload.exp) {
        otpByEmail.delete(normalizedEmail);
        return { ok: false, status: 400, error: 'Kode verifikasi sudah kedaluwarsa. Silakan kirim ulang kode baru.' };
      }
      if (consumedOtpJtis.has(payload.jti)) {
        return { ok: false, status: 400, error: 'Kode verifikasi sudah pernah digunakan. Silakan minta kode baru.' };
      }
      const attempts = otpAttemptsByJti.get(payload.jti) || 0;
      if (attempts >= 5) {
        return { ok: false, status: 429, error: 'Terlalu banyak percobaan salah. Silakan kirim ulang kode baru.' };
      }

      const candidateHash = hashOtp(normalizedEmail, cleanCode, payload.jti);
      if (!timingSafeHexEqual(candidateHash, payload.codeHash)) {
        const nextAttempts = attempts + 1;
        otpAttemptsByJti.set(payload.jti, nextAttempts);
        ipVerifyRate.set(clientIp, {
          count: ipRec && now - ipRec.windowStart < verifyWindowMs ? ipRec.count + 1 : 1,
          windowStart: ipRec && now - ipRec.windowStart < verifyWindowMs ? ipRec.windowStart : now,
        });
        return {
          ok: false,
          status: 400,
          error: `Kode verifikasi salah. Sisa percobaan: ${Math.max(0, 5 - nextAttempts)}.`,
        };
      }

      consumedOtpJtis.set(payload.jti, payload.exp);
      otpAttemptsByJti.delete(payload.jti);
      otpByEmail.delete(normalizedEmail);
      return { ok: true };
    }

    // Legacy single-instance memory fallback
    const record = otpByEmail.get(normalizedEmail);
    if (!record || record.purpose !== params.expectedPurpose) {
      return { ok: false, status: 400, error: 'Kode belum diminta atau sudah kedaluwarsa. Kirim ulang kode baru.' };
    }
    if (now > record.expiresAt) {
      otpByEmail.delete(normalizedEmail);
      return { ok: false, status: 400, error: 'Kode verifikasi sudah kedaluwarsa. Silakan kirim ulang kode baru.' };
    }
    if (record.attempts >= 5) {
      otpByEmail.delete(normalizedEmail);
      return { ok: false, status: 429, error: 'Terlalu banyak percobaan salah. Silakan kirim ulang kode baru.' };
    }
    const candidateHash = hashOtp(normalizedEmail, cleanCode, record.jti);
    if (!timingSafeHexEqual(candidateHash, record.codeHash)) {
      record.attempts += 1;
      return {
        ok: false,
        status: 400,
        error: `Kode verifikasi salah. Sisa percobaan: ${Math.max(0, 5 - record.attempts)}.`,
      };
    }
    otpByEmail.delete(normalizedEmail);
    return { ok: true };
  }

  const MAINTENANCE_LOGIN_ERROR =
    'Website sedang dalam masa maintenance. Hanya Admin / Pemilik yang dapat login saat ini.';

  async function isMaintenanceBlockedForEmail(targetEmail: string): Promise<boolean> {
    await refreshSharedServerConfigIfStale(false);
    syncMaintenanceExpiry();
    return Boolean(globalConfig.maintenanceMode && !isAdminEmail((targetEmail || '').trim().toLowerCase()));
  }

  // Step 1: Send/Issue mandatory 6-digit OTP verification code (email or anti-bot visual fallback)
  app.post('/api/auth/send-otp', async (req: Request, res: Response) => {
    try {
      const { email, name, website, purpose, idToken } = req.body || {};
      const otpPurpose: 'register' | 'reset' | 'google-register' =
        purpose === 'reset'
          ? 'reset'
          : purpose === 'google-register'
          ? 'google-register'
          : 'register';

      if (typeof website === 'string' && website.trim().length > 0) {
        res.status(400).json({ error: 'Permintaan ditolak.' });
        return;
      }

      if (otpPurpose === 'google-register') {
        const rawToken = typeof idToken === 'string' ? idToken.trim() : '';
        if (!rawToken || !isJwtFormat(rawToken)) {
          res.status(400).json({ error: 'Sesi Google tidak valid. Silakan klik ulang tombol Google.' });
          return;
        }
        const fbUser = await verifyFirebaseIdToken(rawToken);
        if (!fbUser || !fbUser.email || !fbUser.emailVerified) {
          res.status(401).json({ error: 'Verifikasi akun Google gagal atau kedaluwarsa. Silakan ulangi login Google.' });
          return;
        }
        if (await isMaintenanceBlockedForEmail(fbUser.email)) {
          res.status(503).json({ code: 'MAINTENANCE_MODE', error: MAINTENANCE_LOGIN_ERROR });
          return;
        }
        if (!isStrictGmailEmail(fbUser.email)) {
          res.status(400).json({
            code: 'GMAIL_ONLY',
            error: 'Pendaftaran wajib menggunakan akun Google asli berdomain @gmail.com (tanpa alias +).',
          });
          return;
        }
        const existingGoogle = await findExistingAccount(req, fbUser.email);
        if (existingGoogle) {
          res.status(409).json({
            code: 'ACCOUNT_EXISTS',
            error: 'Akun Google ini sudah terdaftar. Silakan langsung masuk.',
          });
          return;
        }
        if (!isAdminEmail(fbUser.email)) {
          await refreshSharedServerConfigIfStale(true);
          const cap = await getRegistrationCapStatus();
          if (cap.limitReached) {
            res.status(403).json({
              code: 'REGISTRATION_LIMIT_REACHED',
              maxUsers: cap.maxUsers,
              currentUsers: cap.currentUsers,
              error: `Mohon maaf, kuota pendaftaran user baru telah dibatasi oleh Admin/Pemilik (maksimal ${cap.maxUsers.toLocaleString('id-ID')} user telah tercapai). Akun yang sudah terdaftar tetap dapat login seperti biasa.`,
            });
            return;
          }
        }
        const challenge = await issueOtpChallenge(req, fbUser.email.toLowerCase(), 'google-register', fbUser.name);
        if (!challenge.ok) {
          res.status(challenge.status).json({
            error: challenge.error,
            code: challenge.code,
            ...(challenge.cooldownSeconds ? { cooldownSeconds: challenge.cooldownSeconds } : {}),
          });
          return;
        }
        res.json({
          ok: true,
          purpose: 'google-register',
          email: fbUser.email.toLowerCase(),
          otpToken: challenge.otpToken,
          message: challenge.message,
          expiresInSeconds: challenge.expiresInSeconds,
          cooldownSeconds: challenge.cooldownSeconds,
        });
        return;
      }

      if (typeof email !== 'string' || !isValidEmail(email.trim())) {
        res.status(400).json({ error: 'Masukkan alamat email yang valid.' });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      if (await isMaintenanceBlockedForEmail(normalizedEmail)) {
        res.status(503).json({ code: 'MAINTENANCE_MODE', error: MAINTENANCE_LOGIN_ERROR });
        return;
      }
      if (otpPurpose === 'register') {
        const cleanRegUser = normalizeUsername((req.body || {}).username);
        if (!isValidUsernameFormat(cleanRegUser)) {
          res.status(400).json({
            error: 'Username wajib diisi (3–24 karakter: huruf besar/kecil, angka, titik, atau underscore).',
          });
          return;
        }
        const sendOtpProfiles = await readProfileMap();
        if (isUsernameTaken(cleanRegUser, sendOtpProfiles, normalizedEmail)) {
          res.status(409).json({
            error: `Username @${cleanRegUser} sudah terdaftar. Silakan ganti dengan username lain.`,
          });
          return;
        }
      }
      if (otpPurpose === 'register' && !isStrictGmailEmail(normalizedEmail)) {
        res.status(400).json({
          code: 'GMAIL_ONLY',
          error: 'Pendaftaran wajib menggunakan akun Google asli @gmail.com (bukan domain lain atau alias +).',
        });
        return;
      }
      if (otpPurpose === 'register' && isAdminEmail(normalizedEmail)) {
        res.status(403).json({
          code: 'ADMIN_EMAIL_RESERVED',
          error:
            'Email ini adalah email Admin/Pemilik. Silakan masuk lewat tombol Masuk Akun atau Lanjutkan dengan Google.',
        });
        return;
      }

      const existingAcc = await findExistingAccount(req, normalizedEmail);

      // Block duplicate re-registration when account already exists!
      if (otpPurpose === 'register' && existingAcc) {
        res.status(409).json({
          code: 'ACCOUNT_EXISTS',
          error: existingAcc.passwordHash
            ? 'Email ini sudah terdaftar dan data akun Anda aman. Silakan langsung masuk di halaman Login.'
            : 'Email ini sudah terdaftar lewat Google. Silakan gunakan tombol Lanjutkan dengan Google.',
        });
        return;
      }

      if (otpPurpose === 'register' && !existingAcc) {
        await refreshSharedServerConfigIfStale(true);
        const cap = await getRegistrationCapStatus();
        if (cap.limitReached) {
          res.status(403).json({
            code: 'REGISTRATION_LIMIT_REACHED',
            maxUsers: cap.maxUsers,
            currentUsers: cap.currentUsers,
            error: `Mohon maaf, kuota pendaftaran user baru telah dibatasi oleh Admin/Pemilik (maksimal ${cap.maxUsers.toLocaleString('id-ID')} user telah tercapai). Akun yang sudah terdaftar tetap dapat login seperti biasa.`,
          });
          return;
        }
      }

      if (otpPurpose === 'reset' && !existingAcc) {
        res.status(404).json({
          code: 'ACCOUNT_NOT_FOUND',
          error: 'Email ini belum terdaftar. Silakan daftar akun baru terlebih dahulu.',
        });
        return;
      }

      const challenge = await issueOtpChallenge(
        req,
        normalizedEmail,
        otpPurpose,
        typeof name === 'string' ? name : existingAcc?.name
      );
      if (!challenge.ok) {
        res.status(challenge.status).json({
          error: challenge.error,
          code: challenge.code,
          ...(challenge.cooldownSeconds ? { cooldownSeconds: challenge.cooldownSeconds } : {}),
        });
        return;
      }

      res.json({
        ok: true,
        purpose: otpPurpose,
        otpToken: challenge.otpToken,
        message: challenge.message,
        expiresInSeconds: challenge.expiresInSeconds,
        cooldownSeconds: challenge.cooldownSeconds,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Gagal menyiapkan kode verifikasi.',
      });
    }
  });

  // Step 2: Verify 6-digit OTP code, require password (>=6 chars), and persist account permanently
  app.post('/api/auth/verify-otp', async (req: Request, res: Response) => {
    try {
      if (!isSafeCookieMutation(req)) {
        res.status(403).json({ error: 'Permintaan lintas situs ditolak.' });
        return;
      }
      const { email, code, otpToken, name, username: rawUsername, password, website, purpose } = req.body || {};
      const expectedPurpose: 'register' | 'reset' = purpose === 'reset' ? 'reset' : 'register';
      if (typeof website === 'string' && website.trim().length > 0) {
        res.status(400).json({ error: 'Permintaan ditolak.' });
        return;
      }
      if (typeof email !== 'string' || !isValidEmail(email.trim())) {
        res.status(400).json({ error: 'Email tidak valid.' });
        return;
      }
      if (typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
        res.status(400).json({ error: 'Kode verifikasi harus berupa 6 digit angka.' });
        return;
      }
      if (typeof password !== 'string' || password.length < 6 || password.length > 200) {
        res.status(400).json({
          error: 'Password wajib diisi 6 sampai 200 karakter agar Anda bisa login kembali tanpa minta kode lagi.',
        });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      if (await isMaintenanceBlockedForEmail(normalizedEmail)) {
        res.status(503).json({ code: 'MAINTENANCE_MODE', error: MAINTENANCE_LOGIN_ERROR });
        return;
      }
      const normalizedUsername = normalizeUsername(rawUsername);
      if (expectedPurpose === 'register') {
        if (typeof name !== 'string' || name.trim().length < 2) {
          res.status(400).json({ error: 'Nama lengkap wajib diisi minimal 2 karakter.' });
          return;
        }
        if (!isValidUsernameFormat(normalizedUsername)) {
          res.status(400).json({
            error: 'Username wajib diisi (3–24 karakter: huruf besar/kecil, angka, titik, atau underscore).',
          });
          return;
        }
        const profileMapCheck = await readProfileMap();
        if (isUsernameTaken(normalizedUsername, profileMapCheck, normalizedEmail)) {
          res.status(409).json({
            error: `Username @${normalizedUsername} sudah terdaftar. Silakan ganti dengan username lain.`,
          });
          return;
        }
      }
      if (expectedPurpose === 'register' && !isStrictGmailEmail(normalizedEmail)) {
        res.status(400).json({
          code: 'GMAIL_ONLY',
          error: 'Pendaftaran wajib menggunakan akun Google asli @gmail.com (bukan domain lain atau alias +).',
        });
        return;
      }
      if (expectedPurpose === 'register' && isAdminEmail(normalizedEmail)) {
        res.status(403).json({
          error: 'Email ini adalah email Admin/Pemilik. Silakan masuk lewat Masuk Akun atau Google.',
        });
        return;
      }

      const existingAcc = await findExistingAccount(req, normalizedEmail);
      if (expectedPurpose === 'register' && existingAcc) {
        res.status(409).json({
          code: 'ACCOUNT_EXISTS',
          error: 'Email ini sudah terdaftar. Silakan masuk melalui halaman Login.',
        });
        return;
      }
      if (expectedPurpose === 'register' && !existingAcc) {
        await refreshSharedServerConfigIfStale(true);
        const cap = await getRegistrationCapStatus();
        if (cap.limitReached) {
          res.status(403).json({
            code: 'REGISTRATION_LIMIT_REACHED',
            maxUsers: cap.maxUsers,
            currentUsers: cap.currentUsers,
            error: `Mohon maaf, kuota pendaftaran user baru telah dibatasi oleh Admin/Pemilik (maksimal ${cap.maxUsers.toLocaleString('id-ID')} user telah tercapai). Akun yang sudah terdaftar tetap dapat login seperti biasa.`,
          });
          return;
        }
      }
      if (expectedPurpose === 'reset' && !existingAcc) {
        res.status(404).json({
          error: 'Akun tidak ditemukan.',
        });
        return;
      }
      if (expectedPurpose === 'reset' && existingAcc) {
        const reusedInReset = await isPasswordPreviouslyUsed(normalizedEmail, password, [
          existingAcc.passwordHash,
          isAdminEmail(normalizedEmail) ? claimedAdminPasswordHash : undefined,
        ]);
        if (reusedInReset) {
          res.status(400).json({
            code: 'PASSWORD_REUSED',
            error:
              'Password baru tidak boleh sama dengan password lama atau password yang sudah pernah digunakan sebelumnya.',
          });
          return;
        }
      }

      const check = verifyOtpChallenge({
        req,
        email: normalizedEmail,
        code,
        otpToken: typeof otpToken === 'string' ? otpToken : undefined,
        expectedPurpose,
      });
      if (!check.ok) {
        res.status(check.status).json({ error: check.error });
        return;
      }

      const cleanDisplayName =
        typeof name === 'string' && name.trim()
          ? name.trim().slice(0, 64)
          : normalizedEmail.split('@')[0];
      const hashedPassword = hashPassword(password);
      const account =
        existingAcc ||
        getOrCreateAccount(normalizedEmail, cleanDisplayName, 'email-otp', false, {
          skipDbSync: true,
          passwordHash: hashedPassword,
        });
      if (expectedPurpose === 'register') {
        account.name = cleanDisplayName;
      }

      const prevPasswordHash = account.passwordHash;
      try {
        if (isSqlConfigured()) {
          await upsertDbUser({
            id: account.id,
            email: account.email,
            name: account.name,
            provider: account.provider,
            emailVerified: true,
            role: account.role,
            isAdmin: account.isAdmin,
            apiKey: account.apiKey,
            channelJoined: account.channelJoined,
            totalRequests: account.totalRequests,
            passwordHash: hashedPassword,
            lastSeenAt: Date.now(),
          });
        }
      } catch {
        account.passwordHash = prevPasswordHash;
        res.status(503).json({
          error: 'Gagal menyimpan akun & password ke database. Silakan coba lagi sebentar.',
        });
        return;
      }
      account.passwordHash = hashedPassword;
      account.emailVerified = true;
      await recordPasswordHashesInHistory(normalizedEmail, [prevPasswordHash, hashedPassword]).catch(() => {});

      const latestProfileMap = { ...(await readProfileMap()) };
      if (expectedPurpose === 'register' && isValidUsernameFormat(normalizedUsername)) {
        latestProfileMap[normalizedEmail] = {
          ...(latestProfileMap[normalizedEmail] || {}),
          username: normalizedUsername,
          updatedAt: Date.now(),
        };
        await writeProfileMap(latestProfileMap).catch(() => {});
      }

      for (const k of Array.from(loginFailRate.keys())) {
        if (k.endsWith(`:${account.email.toLowerCase()}`)) {
          loginFailRate.delete(k);
        }
      }
      flushStoreSync();
      persistAccountToVault(req, res, account);
      invalidatePresenceCache();

      const sessionPayload: VerifiedSession = {
        userId: account.id,
        email: account.email,
        name: account.name,
        provider: account.provider,
        emailVerified: true,
        expiresAt: Date.now() + SESSION_MAX_AGE_SEC * 1000,
      };
      const token = signSessionToken(sessionPayload);
      markUserOnline(account.email);
      setSessionCookie(res, token);
      const profileDec = getProfileDecoration(account.email, account.isAdmin, latestProfileMap);

      res.json({
        ok: true,
        token,
        user: { ...publicAccount(account), ...profileDec },
      });
    } catch (err) {
      console.error('Verify OTP failed:', err);
      res.status(err instanceof DbUnavailableError ? 503 : 500).json({
        error: 'Gagal menyimpan akun ke database. Silakan coba lagi sebentar.',
      });
    }
  });

  // One-time Admin Owner password bootstrap (ONLY active if ADMIN_PASSWORD env is unset & not yet claimed)
  app.post('/api/auth/admin-claim', async (req: Request, res: Response) => {
    try {
      const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
      if (isSqlConfigured()) {
        const dbAdminHash = await getAppSetting('admin_password_hash').catch(() => null);
        if (dbAdminHash) claimedAdminPasswordHash = dbAdminHash;
      }
      if (envAdminPass.length >= 6 || claimedAdminPasswordHash) {
        res.status(409).json({
          error: 'Password Admin sudah dikonfigurasi dan terkunci. Silakan masuk melalui form Login.',
        });
        return;
      }
      const { email, password } = req.body || {};
      if (typeof email !== 'string' || !isAdminEmail(email)) {
        res.status(403).json({
          error: 'Aktivasi satu kali ini hanya berlaku untuk email pemilik website yang terdaftar.',
        });
        return;
      }
      if (typeof password !== 'string' || password.length < 6) {
        res.status(400).json({ error: 'Password Admin minimal 6 karakter.' });
        return;
      }
      const normalizedEmail = email.trim().toLowerCase();
      const hashed = hashPassword(password);
      claimedAdminPasswordHash = hashed;
      await setAppSetting('admin_password_hash', hashed);

      const adminAcc = getOrCreateAccount(normalizedEmail, 'Wahyu Ramadhan', 'email-otp', true, {
        skipDbSync: true,
        passwordHash: hashed,
      });
      adminAcc.role = 'admin';
      adminAcc.isAdmin = true;
      adminAcc.channelJoined = true;
      adminAcc.passwordHash = hashed;
      adminAcc.lastSeenAt = Date.now();
      await recordPasswordHashesInHistory(normalizedEmail, [hashed]).catch(() => {});
      flushStoreSync();
      await upsertDbUser({
        id: adminAcc.id,
        email: adminAcc.email,
        name: adminAcc.name,
        provider: adminAcc.provider,
        emailVerified: true,
        role: 'admin',
        isAdmin: true,
        apiKey: adminAcc.apiKey,
        channelJoined: true,
        totalRequests: adminAcc.totalRequests,
        passwordHash: hashed,
        lastSeenAt: Date.now(),
      });

      const token = signSessionToken({
        userId: adminAcc.id,
        email: adminAcc.email,
        name: adminAcc.name,
        provider: adminAcc.provider,
        emailVerified: true,
        expiresAt: Date.now() + SESSION_MAX_AGE_SEC * 1000,
      });
      markUserOnline(adminAcc.email);
      setSessionCookie(res, token);
      res.json({ ok: true, token, user: publicAccount(adminAcc) });
    } catch (err) {
      console.error('Admin claim failed:', err);
      res.status(500).json({ error: 'Gagal menyimpan konfigurasi Admin. Silakan coba lagi.' });
    }
  });

  // Registration endpoint: STRICTLY requires verified 6-digit OTP challenge (no unverified direct signup)
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    if (!isSafeCookieMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas situs ditolak.' });
      return;
    }
    const { email, name, password, code, otpToken, website } = req.body || {};

    if (typeof website === 'string' && website.trim().length > 0) {
      res.status(400).json({ error: 'Permintaan ditolak.' });
      return;
    }
    if (typeof email !== 'string' || !isValidEmail(email.trim())) {
      res.status(400).json({ error: 'Masukkan alamat email yang valid.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }
    if (typeof code !== 'string' || !/^\d{6}$/.test(code.trim()) || typeof otpToken !== 'string' || !otpToken.trim()) {
      res.status(403).json({
        code: 'OTP_REQUIRED',
        error: 'Pendaftaran wajib menggunakan verifikasi kode OTP 6 digit terlebih dahulu.',
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (await isMaintenanceBlockedForEmail(normalizedEmail)) {
      res.status(503).json({ code: 'MAINTENANCE_MODE', error: MAINTENANCE_LOGIN_ERROR });
      return;
    }
    if (!isStrictGmailEmail(normalizedEmail)) {
      res.status(400).json({
        code: 'GMAIL_ONLY',
        error: 'Pendaftaran wajib menggunakan akun Google asli @gmail.com (bukan domain lain atau alias +).',
      });
      return;
    }
    if (isAdminEmail(normalizedEmail)) {
      res.status(403).json({
        code: 'ADMIN_EMAIL_RESERVED',
        error:
          'Email ini adalah email Admin/Pemilik. Silakan masuk lewat halaman Login, tombol Aktivasi Admin Pertama Kali, atau Masuk dengan Google.',
      });
      return;
    }

    const existing = await findExistingAccount(req, normalizedEmail);
    if (existing) {
      if (existing.passwordHash) {
        res.status(409).json({
          code: 'ACCOUNT_EXISTS',
          error: 'Email ini sudah terdaftar. Silakan pindah ke halaman Login untuk masuk.',
        });
        return;
      }
      res.status(409).json({
        code: 'ACCOUNT_EXISTS_GOOGLE',
        error: 'Email ini sudah terdaftar lewat Google. Silakan gunakan tombol Lanjutkan dengan Google.',
      });
      return;
    }

    await refreshSharedServerConfigIfStale(true);
    const cap = await getRegistrationCapStatus();
    if (cap.limitReached) {
      res.status(403).json({
        code: 'REGISTRATION_LIMIT_REACHED',
        maxUsers: cap.maxUsers,
        currentUsers: cap.currentUsers,
        error: `Mohon maaf, kuota pendaftaran user baru telah dibatasi oleh Admin/Pemilik (maksimal ${cap.maxUsers.toLocaleString('id-ID')} user telah tercapai). Akun yang sudah terdaftar tetap dapat login seperti biasa.`,
      });
      return;
    }

    const otpCheck = verifyOtpChallenge({
      req,
      email: normalizedEmail,
      code,
      otpToken,
      expectedPurpose: 'register',
    });
    if (!otpCheck.ok) {
      res.status(otpCheck.status).json({ error: otpCheck.error });
      return;
    }

    const cleanName =
      typeof name === 'string' && name.trim().length > 0
        ? name.trim().slice(0, 64)
        : normalizedEmail.split('@')[0];

    const hashedPassword = hashPassword(password);
    const account = getOrCreateAccount(normalizedEmail, cleanName, 'email-otp', false, {
      skipDbSync: true,
      passwordHash: hashedPassword,
    });
    account.name = cleanName;
    account.passwordHash = hashedPassword;
    account.emailVerified = true;
    try {
      if (isSqlConfigured()) {
        await upsertDbUser({
          id: account.id,
          email: account.email,
          name: account.name,
          provider: account.provider,
          emailVerified: true,
          role: account.role,
          isAdmin: account.isAdmin,
          apiKey: account.apiKey,
          channelJoined: account.channelJoined,
          totalRequests: account.totalRequests,
          passwordHash: account.passwordHash,
          lastSeenAt: Date.now(),
        });
      }
    } catch {
      res.status(503).json({ error: 'Gagal menyimpan akun ke database. Silakan coba lagi.' });
      return;
    }
    await recordPasswordHashesInHistory(normalizedEmail, [hashedPassword]).catch(() => {});
    flushStoreSync();

    const token = signSessionToken({
      userId: account.id,
      email: account.email,
      name: account.name,
      provider: account.provider,
      emailVerified: true,
      expiresAt: Date.now() + SESSION_MAX_AGE_SEC * 1000,
    });
    markUserOnline(account.email);
    invalidatePresenceCache();
    persistAccountToVault(req, res, account);
    setSessionCookie(res, token);
    res.status(201).json({ ok: true, token, user: publicAccount(account) });
  });

  // Login with persisted verified email + password
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const { email, password, requireAdmin: requireAdminLogin } = req.body || {};
    if (typeof email !== 'string' || !isValidEmail(email.trim())) {
      res.status(400).json({ error: 'Masukkan alamat email yang valid.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 200) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (await isMaintenanceBlockedForEmail(normalizedEmail)) {
      res.status(503).json({ code: 'MAINTENANCE_MODE', error: MAINTENANCE_LOGIN_ERROR });
      return;
    }
    const loginKey = `${req.ip || 'unknown'}:${normalizedEmail}`;
    const loginWindowMs = 15 * 60 * 1000;
    const nowLogin = Date.now();
    const failRec = loginFailRate.get(loginKey);
    if (failRec && nowLogin - failRec.windowStart < loginWindowMs && failRec.count >= 12) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan login gagal. Tunggu 15 menit demi keamanan akun.',
      });
      return;
    }

    // Direct Admin/Owner login via ADMIN_PASSWORD env var OR one-time claimed scrypt hash (NEVER hardcoded!)
    if (isAdminEmail(normalizedEmail)) {
      const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
      const adminPasswordConfigured = envAdminPass.length >= 6 || Boolean(claimedAdminPasswordHash);
      let okAdmin = false;
      if (envAdminPass.length >= 6) {
        const a = Buffer.from(password);
        const b = Buffer.from(envAdminPass);
        okAdmin = a.length === b.length && crypto.timingSafeEqual(a, b);
      } else if (claimedAdminPasswordHash) {
        okAdmin = verifyPassword(password, claimedAdminPasswordHash);
      }
      if (adminPasswordConfigured && !okAdmin) {
        loginFailRate.set(loginKey, {
          count: failRec && nowLogin - failRec.windowStart < loginWindowMs ? failRec.count + 1 : 1,
          windowStart: failRec && nowLogin - failRec.windowStart < loginWindowMs ? failRec.windowStart : nowLogin,
        });
        res.status(401).json({
          error: 'Password Admin salah. Periksa kembali password Anda.',
        });
        return;
      }
      if (okAdmin) {
        loginFailRate.delete(loginKey);
        const adminAcc = getOrCreateAccount(normalizedEmail, 'Wahyu Ramadhan', 'email-otp', true, {
          skipDbSync: true,
        });
        adminAcc.role = 'admin';
        adminAcc.isAdmin = true;
        adminAcc.channelJoined = true;
        adminAcc.limitBalance = 999999;
        adminAcc.lastSeenAt = Date.now();
        try {
          await upsertDbUser({
            id: adminAcc.id,
            email: adminAcc.email,
            name: adminAcc.name,
            provider: adminAcc.provider,
            emailVerified: true,
            role: 'admin',
            isAdmin: true,
            apiKey: adminAcc.apiKey,
            channelJoined: true,
            totalRequests: adminAcc.totalRequests,
            passwordHash: adminAcc.passwordHash,
            lastSeenAt: adminAcc.lastSeenAt,
          });
        } catch {
          // Keep login working if DB is transiently unavailable; next presence query will retry sync
        }
        invalidatePresenceCache();
        const token = signSessionToken({
          userId: adminAcc.id,
          email: adminAcc.email,
          name: adminAcc.name,
          provider: adminAcc.provider,
          emailVerified: true,
          expiresAt: Date.now() + SESSION_MAX_AGE_SEC * 1000,
        });
        markUserOnline(adminAcc.email);
        setSessionCookie(res, token);
        const adminProfileMap = await readProfileMap();
        const adminProfileDec = getProfileDecoration(adminAcc.email, true, adminProfileMap);
        const adminAvatar = await readUserAvatar(adminAcc.email, adminProfileMap);
        const adminUserPayload = {
          ...publicAccount(adminAcc),
          username: adminProfileDec.username,
          ...(adminAvatar !== null ? { avatarUrl: adminAvatar } : {}),
        };
        res.json({ ok: true, token, user: adminUserPayload });
        return;
      }
    }

    if (requireAdminLogin === true) {
      res.status(403).json({
        error: 'Akses ditolak! Halaman ini khusus untuk Admin / Pemilik Website.',
      });
      return;
    }

    const account = await findExistingAccount(req, normalizedEmail);
    if (!account) {
      res.status(404).json({
        code: 'ACCOUNT_NOT_FOUND',
        error: isAdminEmail(normalizedEmail)
          ? 'Password Admin belum diaktifkan. Gunakan tombol Aktivasi Admin Pertama Kali atau masuk dengan Google.'
          : 'Akun dengan email ini belum terdaftar atau sudah dihapus permanen. Silakan daftar akun baru.',
      });
      return;
    }
    if (!account.passwordHash && account.provider === 'email-otp') {
      // Self-heal accounts whose DB password_hash was wiped by the old signup race condition
      const vaultMatch = readVaultEntries(req).find(
        (e) => e.email.toLowerCase() === account.email.toLowerCase() && Boolean(e.ph)
      );
      if (vaultMatch?.ph) {
        account.passwordHash = vaultMatch.ph;
        flushStoreSync();
        if (isSqlConfigured()) {
          await upsertDbUser({
            id: account.id,
            email: account.email,
            name: account.name,
            provider: account.provider,
            emailVerified: account.emailVerified,
            role: account.role,
            isAdmin: account.isAdmin,
            apiKey: account.apiKey,
            channelJoined: account.channelJoined,
            totalRequests: account.totalRequests,
            passwordHash: vaultMatch.ph,
            lastSeenAt: Date.now(),
          }).catch(() => {});
        }
      }
    }
    if (!account.passwordHash) {
      res.status(400).json({
        code: 'NO_PASSWORD',
        error:
          account.provider === 'google'
            ? 'Akun ini terdaftar lewat Google. Silakan gunakan tombol Masuk dengan Google.'
            : 'Akun ini belum mengatur password. Gunakan fitur Lupa Password untuk membuat password.',
      });
      return;
    }
    if (!verifyPassword(password, account.passwordHash)) {
      loginFailRate.set(loginKey, {
        count: failRec && nowLogin - failRec.windowStart < loginWindowMs ? failRec.count + 1 : 1,
        windowStart: failRec && nowLogin - failRec.windowStart < loginWindowMs ? failRec.windowStart : nowLogin,
      });
      res.status(401).json({
        error: 'Password salah. Periksa kembali password Anda atau gunakan Lupa Password.',
      });
      return;
    }
    loginFailRate.delete(loginKey);

    const token = signSessionToken({
      userId: account.id,
      email: account.email,
      name: account.name,
      provider: account.provider,
      emailVerified: true,
      expiresAt: Date.now() + SESSION_MAX_AGE_SEC * 1000,
    });
    markUserOnline(account.email);
    persistAccountToVault(req, res, account);
    setSessionCookie(res, token);
    const loginVipMap = await readVipMap();
    const loginVip = getVipInfoFromMap(account.email, loginVipMap);
    const loginProfileMap = await readProfileMap();
    const loginProfileDec = getProfileDecoration(account.email, account.isAdmin, loginProfileMap);
    const loginAvatar = await readUserAvatar(account.email, loginProfileMap);
    res.json({
      ok: true,
      token,
      user: {
        ...publicAccount(account),
        ...loginVip,
        username: loginProfileDec.username,
        ...(loginAvatar !== null ? { avatarUrl: loginAvatar } : {}),
      },
    });
  });

  // Google Sign-In / Sign-Up exchange: existing users sign in directly; ALL brand-new registrations require OTP verification
  app.post('/api/auth/google', async (req: Request, res: Response) => {
    if (!isSafeCookieMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas situs ditolak.' });
      return;
    }
    const rawToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    const otpCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const otpToken = typeof req.body?.otpToken === 'string' ? req.body.otpToken.trim() : '';
    const website = typeof req.body?.website === 'string' ? req.body.website.trim() : '';

    if (website.length > 0) {
      res.status(400).json({ error: 'Permintaan ditolak.' });
      return;
    }
    if (!rawToken || !isJwtFormat(rawToken)) {
      res.status(400).json({ error: 'Token login Google tidak valid atau tidak ditemukan. Silakan coba lagi.' });
      return;
    }

    const fbUser = await verifyFirebaseIdToken(rawToken);
    if (!fbUser || !fbUser.email) {
      res.status(401).json({
        error: 'Verifikasi akun Google gagal atau sesi Google kedaluwarsa. Silakan ulangi login Google.',
      });
      return;
    }
    if (!fbUser.emailVerified) {
      res.status(403).json({
        error: 'Alamat email Google Anda belum terverifikasi.',
      });
      return;
    }

    const normalizedEmail = fbUser.email.toLowerCase();
    if (await isMaintenanceBlockedForEmail(normalizedEmail)) {
      res.status(503).json({ code: 'MAINTENANCE_MODE', error: MAINTENANCE_LOGIN_ERROR });
      return;
    }
    const requireAdminLogin = req.body?.requireAdmin === true;
    if (requireAdminLogin && !isAdminEmail(normalizedEmail)) {
      res.status(403).json({
        error: 'Akun Google ini bukan akun Admin / Pemilik Website. Gunakan email pemilik resmi.',
      });
      return;
    }
    let existingAccount: StoredAccount | undefined;
    try {
      existingAccount = await findExistingAccount(req, normalizedEmail);
    } catch {
      res.status(503).json({ error: 'Database sedang sibuk. Silakan coba lagi sebentar.' });
      return;
    }

    // Brand-new (or unverified) Google registrations MUST be @gmail.com AND MUST complete 6-digit email OTP verification (no direct bypass)
    if (!existingAccount || !existingAccount.emailVerified) {
      if (!isStrictGmailEmail(normalizedEmail)) {
        res.status(400).json({
          code: 'GMAIL_ONLY',
          error: 'Pendaftaran wajib menggunakan akun Google asli berdomain @gmail.com (tanpa alias +).',
        });
        return;
      }
      if (!existingAccount && !isAdminEmail(normalizedEmail)) {
        await refreshSharedServerConfigIfStale(true);
        const cap = await getRegistrationCapStatus();
        if (cap.limitReached) {
          res.status(403).json({
            code: 'REGISTRATION_LIMIT_REACHED',
            maxUsers: cap.maxUsers,
            currentUsers: cap.currentUsers,
            error: `Mohon maaf, kuota pendaftaran user baru telah dibatasi oleh Admin/Pemilik (maksimal ${cap.maxUsers.toLocaleString('id-ID')} user telah tercapai). Akun yang sudah terdaftar tetap dapat login seperti biasa.`,
          });
          return;
        }
      }
      if (!otpCode || !otpToken) {
        const challenge = await issueOtpChallenge(
          req,
          normalizedEmail,
          'google-register',
          fbUser.name,
          true
        );
        if (!challenge.ok) {
          res.status(challenge.status).json({
            ok: false,
            requiresOtp: true,
            email: normalizedEmail,
            name: fbUser.name,
            code: challenge.code,
            ...(challenge.cooldownSeconds ? { cooldownSeconds: challenge.cooldownSeconds } : {}),
            error: challenge.error,
          });
          return;
        }
        res.status(200).json({
          ok: false,
          requiresOtp: true,
          code: 'OTP_REQUIRED',
          email: normalizedEmail,
          name: fbUser.name,
          otpToken: challenge.otpToken,
          cooldownSeconds: challenge.cooldownSeconds,
          expiresInSeconds: challenge.expiresInSeconds,
          message: challenge.message,
        });
        return;
      }

      const otpCheck = verifyOtpChallenge({
        req,
        email: normalizedEmail,
        code: otpCode,
        otpToken,
        expectedPurpose: 'google-register',
      });
      if (!otpCheck.ok) {
        res.status(otpCheck.status).json({
          ok: false,
          requiresOtp: true,
          code: 'OTP_INVALID',
          email: normalizedEmail,
          name: fbUser.name,
          error: otpCheck.error,
        });
        return;
      }
    }

    const account = existingAccount || getOrCreateAccount(normalizedEmail, fbUser.name, 'google', true);
    account.emailVerified = true;
    try {
      if (isSqlConfigured()) {
        await upsertDbUser({
          id: account.id,
          uid: fbUser.uid,
          email: account.email,
          name: account.name,
          provider: 'google',
          emailVerified: true,
          role: account.role,
          isAdmin: account.isAdmin,
          apiKey: account.apiKey,
          channelJoined: account.channelJoined,
          totalRequests: account.totalRequests,
          passwordHash: account.passwordHash,
          lastSeenAt: Date.now(),
        });
      }
    } catch {
      res.status(503).json({ error: 'Gagal menyimpan akun Google ke database. Silakan coba lagi.' });
      return;
    }

    const token = signSessionToken({
      userId: account.id,
      email: account.email,
      name: account.name,
      provider: 'google',
      emailVerified: true,
      expiresAt: Date.now() + SESSION_MAX_AGE_SEC * 1000,
    });
    markUserOnline(account.email);
    invalidatePresenceCache();
    persistAccountToVault(req, res, account);
    setSessionCookie(res, token);
    const gVipMap = await readVipMap();
    const gVip = getVipInfoFromMap(account.email, gVipMap);
    const gProfileMap = await readProfileMap();
    const gProfileDec = getProfileDecoration(account.email, account.isAdmin, gProfileMap);
    const gAvatar = await readUserAvatar(account.email, gProfileMap);
    res.json({
      ok: true,
      token,
      user: {
        ...publicAccount(account),
        ...gVip,
        username: gProfileDec.username,
        ...(gAvatar !== null ? { avatarUrl: gAvatar } : {}),
      },
    });
  });

  // Logout: ONLY clears session cookie. Registered accounts remain intact & detected in Online Vip until deleted!
  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    if (!isSafeCookieMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas situs ditolak.' });
      return;
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // Get current authenticated user info, live atomic limit balance, & personal API keys
  app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res: Response) => {
    setNoStoreHeaders(res);
    let currentUser = req.authedUser;
    if (currentUser?.email) {
      try {
        const freshAcc = await resolveExistingAccount(req, currentUser.email);
        if (freshAcc) {
          currentUser = publicAccount(freshAcc);
        }
      } catch {
        // Keep authenticated snapshot on transient DB error
      }
    }
    if (currentUser && currentUser.emailVerified) {
      await markUserOnlineAsync(currentUser.email);
      const token = signSessionToken({
        userId: currentUser.id,
        email: currentUser.email,
        name: currentUser.name,
        provider: currentUser.provider,
        emailVerified: true,
        expiresAt: Date.now() + SESSION_MAX_AGE_SEC * 1000,
      });
      setSessionCookie(res, token);
    }
    const presence = await computeExactPresenceSnapshot();
    const vipMap = await readVipMap();
    const vipInfo = currentUser?.email
      ? getVipInfoFromMap(currentUser.email, vipMap)
      : {
          isVip: false,
          vipAlightMotion: false,
          vipCapcut: false,
          vipAlightMotionExpiresAt: null,
          vipCapcutExpiresAt: null,
          vipTier: 'none' as const,
          vipExpiresAt: null,
          vipLabel: '',
        };
    const profileMap = await readProfileMap();
    const profileDec = currentUser?.email
      ? getProfileDecoration(currentUser.email, Boolean(currentUser.isAdmin), profileMap)
      : { username: '', avatarUrl: '' };
    const resolvedAvatar = currentUser?.email
      ? await readUserAvatar(currentUser.email, profileMap)
      : '';
    res.json({
      ok: true,
      user: currentUser
        ? {
            ...currentUser,
            ...vipInfo,
            username: profileDec.username,
            ...(resolvedAvatar !== null ? { avatarUrl: resolvedAvatar } : {}),
          }
        : currentUser,
      ...vipInfo,
      ...(presence ? { presence } : {}),
    });
  });

  app.post('/api/profile/update', requireAuth, async (req: AuthedRequest, res: Response) => {
    const email = req.authedUser?.email?.trim().toLowerCase();
    if (!email) {
      res.status(401).json({ ok: false, error: 'Sesi tidak valid.' });
      return;
    }

    const { name: rawName, username: rawUsername, avatarUrl: rawAvatarUrl } = req.body || {};
    const cleanName = typeof rawName === 'string' ? rawName.trim().slice(0, 64) : '';
    const cleanUsername = normalizeUsername(rawUsername);
    const hasAvatar = typeof rawAvatarUrl === 'string';
    const cleanAvatar = hasAvatar ? sanitizeAvatarDataUrl(rawAvatarUrl) : '';

    if (cleanName.length < 2) {
      res.status(400).json({ ok: false, error: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (!isValidUsernameFormat(cleanUsername)) {
      res.status(400).json({
        ok: false,
        error: 'Username 3–24 karakter: huruf besar/kecil, angka, titik (.), atau underscore (_).',
      });
      return;
    }
    if (hasAvatar && rawAvatarUrl.trim().length > 0 && !cleanAvatar) {
      res.status(400).json({
        ok: false,
        error: 'Foto profil tidak valid atau ukuran terlalu besar.',
      });
      return;
    }

    const profileMap = { ...(await readProfileMap()) };
    if (isUsernameTaken(cleanUsername, profileMap, email)) {
      res.status(409).json({
        ok: false,
        error: `Username @${cleanUsername} sudah terdaftar. Silakan ganti dengan username lain.`,
      });
      return;
    }

    const account = await resolveExistingAccount(req, email);
    if (!account) {
      res.status(404).json({ ok: false, error: 'Akun tidak ditemukan.' });
      return;
    }

    account.name = cleanName;
    if (isSqlConfigured()) {
      try {
        await upsertDbUser({
          id: account.id,
          email: account.email,
          name: cleanName,
          provider: account.provider,
          emailVerified: account.emailVerified,
          role: account.role,
          isAdmin: account.isAdmin,
          apiKey: account.apiKey,
          channelJoined: account.channelJoined,
          totalRequests: account.totalRequests,
          passwordHash: account.passwordHash,
          lastSeenAt: Date.now(),
        });
      } catch {
        res.status(503).json({ ok: false, error: 'Gagal menyimpan profil ke database.' });
        return;
      }
    }
    flushStoreSync();

    const existingAvatar = await readUserAvatar(email, profileMap);
    const nextAvatar = hasAvatar
      ? cleanAvatar
      : existingAvatar || profileMap[email]?.avatarUrl || '';
    if (hasAvatar) {
      await writeUserAvatar(email, cleanAvatar);
    }

    profileMap[email] = {
      username: cleanUsername,
      avatarUrl: nextAvatar,
      updatedAt: Date.now(),
    };
    await writeProfileMap(profileMap);

    const token = signSessionToken({
      userId: account.id,
      email: account.email,
      name: cleanName,
      provider: account.provider,
      emailVerified: account.emailVerified,
      expiresAt: Date.now() + SESSION_MAX_AGE_SEC * 1000,
    });
    persistAccountToVault(req, res, account);
    setSessionCookie(res, token);

    const vipMap = await readVipMap();
    const vipInfo = getVipInfoFromMap(email, vipMap);
    const profileDec = getProfileDecoration(email, account.isAdmin, profileMap);
    res.json({
      ok: true,
      token,
      user: { ...publicAccount(account), ...vipInfo, ...profileDec, avatarUrl: nextAvatar },
    });
  });

  // Authenticated password change: requires Old Password + New Password + 6-digit email OTP
  app.post('/api/profile/password/send-otp', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const email = req.authedUser?.email?.trim().toLowerCase();
      if (!email) {
        res.status(401).json({ ok: false, error: 'Sesi tidak valid.' });
        return;
      }
      const { oldPassword, newPassword } = req.body || {};
      if (typeof oldPassword !== 'string' || oldPassword.length < 6 || oldPassword.length > 200) {
        res.status(400).json({ ok: false, error: 'Masukkan password lama Anda minimal 6 karakter.' });
        return;
      }
      if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 200) {
        res.status(400).json({ ok: false, error: 'Password baru wajib 6 sampai 200 karakter.' });
        return;
      }
      if (oldPassword === newPassword) {
        res.status(400).json({ ok: false, error: 'Password baru harus berbeda dari password lama.' });
        return;
      }

      const account = await resolveExistingAccount(req, email);
      if (!account) {
        res.status(404).json({ ok: false, error: 'Akun tidak ditemukan.' });
        return;
      }

      const vaultMatch = readVaultEntries(req).find(
        (e) => e.email.toLowerCase() === email && Boolean(e.ph)
      );

      if (isAdminEmail(email)) {
        const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
        if (envAdminPass.length >= 6) {
          res.status(400).json({
            ok: false,
            error:
              'Password Admin dikunci melalui environment variable ADMIN_PASSWORD server. Ubah langsung di pengaturan Environment server.',
          });
          return;
        }
        const activeAdminHash = claimedAdminPasswordHash || account.passwordHash;
        if (!activeAdminHash) {
          res.status(400).json({
            ok: false,
            error: 'Password Admin belum diatur. Gunakan Lupa Password di tampilan awal Masuk/Daftar untuk mengatur password.',
          });
          return;
        }
        if (!verifyPassword(oldPassword, activeAdminHash)) {
          res.status(401).json({ ok: false, error: 'Password lama tidak sesuai.' });
          return;
        }
      } else {
        if (!account.passwordHash && account.provider === 'email-otp' && vaultMatch?.ph) {
          account.passwordHash = vaultMatch.ph;
        }
        if (!account.passwordHash) {
          res.status(400).json({
            ok: false,
            code: 'NO_PASSWORD',
            error:
              'Akun Anda belum memiliki password login (daftar lewat Google). Silakan keluar lalu gunakan fitur Lupa Password di tampilan awal Masuk/Daftar untuk membuat password pertama.',
          });
          return;
        }
        if (!verifyPassword(oldPassword, account.passwordHash)) {
          res.status(401).json({ ok: false, error: 'Password lama tidak sesuai.' });
          return;
        }
      }

      const reusedPassword = await isPasswordPreviouslyUsed(email, newPassword, [
        account.passwordHash,
        isAdminEmail(email) ? claimedAdminPasswordHash : undefined,
        vaultMatch?.ph,
      ]);
      if (reusedPassword) {
        res.status(400).json({
          ok: false,
          code: 'PASSWORD_REUSED',
          error:
            'Password baru sudah pernah digunakan sebelumnya. Harus menggunakan password baru yang belum pernah dipakai.',
        });
        return;
      }

      const challenge = await issueOtpChallenge(req, email, 'change-password', account.name);
      if (!challenge.ok) {
        res.status(challenge.status).json({
          ok: false,
          error: challenge.error,
          code: challenge.code,
          ...(challenge.cooldownSeconds ? { cooldownSeconds: challenge.cooldownSeconds } : {}),
        });
        return;
      }

      res.json({
        ok: true,
        otpToken: challenge.otpToken,
        message: challenge.message,
        expiresInSeconds: challenge.expiresInSeconds,
        cooldownSeconds: challenge.cooldownSeconds,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal mengirim kode OTP konfirmasi.',
      });
    }
  });

  app.post('/api/profile/password/confirm', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      if (!isSafeCookieMutation(req)) {
        res.status(403).json({ ok: false, error: 'Permintaan lintas situs ditolak.' });
        return;
      }
      const email = req.authedUser?.email?.trim().toLowerCase();
      if (!email) {
        res.status(401).json({ ok: false, error: 'Sesi tidak valid.' });
        return;
      }
      const { oldPassword, newPassword, code, otpToken } = req.body || {};
      if (typeof oldPassword !== 'string' || oldPassword.length < 6 || oldPassword.length > 200) {
        res.status(400).json({ ok: false, error: 'Password lama tidak valid.' });
        return;
      }
      if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 200) {
        res.status(400).json({ ok: false, error: 'Password baru wajib 6 sampai 200 karakter.' });
        return;
      }
      if (oldPassword === newPassword) {
        res.status(400).json({ ok: false, error: 'Password baru harus berbeda dari password lama.' });
        return;
      }
      if (typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
        res.status(400).json({ ok: false, error: 'Kode verifikasi OTP harus 6 digit angka.' });
        return;
      }

      const account = await resolveExistingAccount(req, email);
      if (!account) {
        res.status(404).json({ ok: false, error: 'Akun tidak ditemukan.' });
        return;
      }

      const adminAccount = isAdminEmail(email);
      const activeAdminBeforeChange = adminAccount ? claimedAdminPasswordHash || account.passwordHash : undefined;
      if (adminAccount) {
        const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
        if (envAdminPass.length >= 6) {
          res.status(400).json({
            ok: false,
            error: 'Password Admin dikunci melalui environment variable ADMIN_PASSWORD server.',
          });
          return;
        }
        if (!activeAdminBeforeChange || !verifyPassword(oldPassword, activeAdminBeforeChange)) {
          res.status(401).json({ ok: false, error: 'Password lama tidak sesuai.' });
          return;
        }
      } else {
        if (!account.passwordHash || !verifyPassword(oldPassword, account.passwordHash)) {
          res.status(401).json({ ok: false, error: 'Password lama tidak sesuai.' });
          return;
        }
      }

      const vaultConfirmMatch = readVaultEntries(req).find(
        (e) => e.email.toLowerCase() === email && Boolean(e.ph)
      );
      const reusedConfirm = await isPasswordPreviouslyUsed(email, newPassword, [
        account.passwordHash,
        activeAdminBeforeChange,
        vaultConfirmMatch?.ph,
      ]);
      if (reusedConfirm) {
        res.status(400).json({
          ok: false,
          code: 'PASSWORD_REUSED',
          error:
            'Password baru sudah pernah digunakan sebelumnya. Harus menggunakan password baru yang belum pernah dipakai.',
        });
        return;
      }

      const otpCheck = verifyOtpChallenge({
        req,
        email,
        code,
        otpToken: typeof otpToken === 'string' ? otpToken : undefined,
        expectedPurpose: 'change-password',
      });
      if (!otpCheck.ok) {
        res.status(otpCheck.status).json({ ok: false, error: otpCheck.error });
        return;
      }

      const hashed = hashPassword(newPassword);
      const prevHash = account.passwordHash;
      try {
        if (adminAccount) {
          claimedAdminPasswordHash = hashed;
          if (isSqlConfigured()) {
            await setAppSetting('admin_password_hash', hashed);
          }
        }
        if (isSqlConfigured()) {
          await upsertDbUser({
            id: account.id,
            email: account.email,
            name: account.name,
            provider: account.provider,
            emailVerified: account.emailVerified,
            role: account.role,
            isAdmin: account.isAdmin,
            apiKey: account.apiKey,
            channelJoined: account.channelJoined,
            totalRequests: account.totalRequests,
            passwordHash: hashed,
            lastSeenAt: Date.now(),
          });
        }
      } catch {
        account.passwordHash = prevHash;
        res.status(503).json({
          ok: false,
          error: 'Gagal menyimpan password baru ke database. Silakan coba lagi sebentar.',
        });
        return;
      }

      account.passwordHash = hashed;
      await recordPasswordHashesInHistory(email, [prevHash, activeAdminBeforeChange, vaultConfirmMatch?.ph, hashed]).catch(
        () => {}
      );
      for (const k of Array.from(loginFailRate.keys())) {
        if (k.endsWith(`:${email}`)) loginFailRate.delete(k);
      }
      flushStoreSync();
      persistAccountToVault(req, res, account);

      const token = signSessionToken({
        userId: account.id,
        email: account.email,
        name: account.name,
        provider: account.provider,
        emailVerified: account.emailVerified,
        expiresAt: Date.now() + SESSION_MAX_AGE_SEC * 1000,
      });
      setSessionCookie(res, token);

      addNotification(
        email,
        'Password Akun Berhasil Diubah',
        'Password akun WahyuDev Tools Anda berhasil diperbarui setelah verifikasi OTP email.',
        'system'
      );

      const vipMap = await readVipMap();
      const vipInfo = getVipInfoFromMap(email, vipMap);
      const profileMap = await readProfileMap();
      const profileDec = getProfileDecoration(email, account.isAdmin, profileMap);
      res.json({
        ok: true,
        token,
        user: { ...publicAccount(account), ...vipInfo, ...profileDec },
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal memperbarui password.',
      });
    }
  });

  // Accurate real-time online presence backed strictly by last_seen_at in DB
  app.post('/api/presence/heartbeat', requireAuth, async (req: AuthedRequest, res: Response) => {
    const callerEmail = req.authedUser?.email;
    if (callerEmail) {
      await markUserOnlineAsync(callerEmail);
    }
    setNoStoreHeaders(res);
    const presence = await computeExactPresenceSnapshot(true, callerEmail);
    if (!presence) {
      res.json({ ok: true, presenceUnavailable: true });
      return;
    }
    res.json({ ok: true, ...presence });
  });

  // Ignore passive unload beacons so tab switches, reloads, and phone locks never flap the online count.
  // Explicit logout (/api/auth/logout) handles immediate offline removal.
  app.post('/api/presence/offline', async (_req: Request, res: Response) => {
    setNoStoreHeaders(res);
    res.json({ ok: true });
  });

  app.get('/api/presence/stats', requireAuth, async (req: AuthedRequest, res: Response) => {
    setNoStoreHeaders(res);
    const presence = await computeExactPresenceSnapshot(false, req.authedUser?.email);
    if (!presence) {
      res.json({ ok: true, presenceUnavailable: true });
      return;
    }
    res.json({ ok: true, ...presence });
  });

  // Persist WhatsApp Channel Join confirmation
  app.post('/api/auth/channel-joined', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!req.authedUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const { joined } = req.body || {};
    if (joined !== true) {
      res.status(400).json({ error: 'Konfirmasi bergabung ke saluran WhatsApp diperlukan.' });
      return;
    }
    const acc =
      (await resolveExistingAccount(req, req.authedUser.email)) ||
      getOrCreateAccount(req.authedUser.email, req.authedUser.name, req.authedUser.provider);
    acc.channelJoined = true;
    try {
      if (isSqlConfigured()) {
        await upsertDbUser({
          id: acc.id,
          email: acc.email,
          name: acc.name,
          provider: acc.provider,
          emailVerified: acc.emailVerified,
          role: acc.role,
          isAdmin: acc.isAdmin,
          apiKey: acc.apiKey,
          channelJoined: true,
          totalRequests: acc.totalRequests,
          passwordHash: acc.passwordHash,
          lastSeenAt: Date.now(),
        });
      }
    } catch {
      res.status(503).json({ error: 'Gagal menyimpan konfirmasi saluran ke database. Silakan coba lagi.' });
      return;
    }
    flushStoreSync();
    persistAccountToVault(req, res, acc);
    res.json({ ok: true, user: publicAccount(acc) });
  });

  // Regenerate personal Vortex Motion API key (for WhatsApp/Telegram bots)
  app.post('/api/auth/regenerate-key', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!req.authedUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const acc =
      (await resolveExistingAccount(req, req.authedUser.email)) ||
      getOrCreateAccount(req.authedUser.email, req.authedUser.name, req.authedUser.provider);
    revokedApiKeys.add(acc.apiKey);
    apiKeysToEmail.delete(acc.apiKey);
    acc.apiKey = generateApiKey(acc.email);
    apiKeysToEmail.set(acc.apiKey, acc.email);
    flushStoreSync();
    if (isSqlConfigured()) {
      await upsertDbUser({
        id: acc.id,
        email: acc.email,
        name: acc.name,
        provider: acc.provider,
        emailVerified: acc.emailVerified,
        role: acc.role,
        isAdmin: acc.isAdmin,
        apiKey: acc.apiKey,
        channelJoined: acc.channelJoined,
        totalRequests: acc.totalRequests,
        passwordHash: acc.passwordHash,
        lastSeenAt: acc.lastSeenAt,
      }).catch(() => {});
    }
    persistAccountToVault(req, res, acc);
    res.json({ ok: true, user: publicAccount(acc) });
  });

  // Permanently delete account down to the root ("Hapus Akun Permanen")
  app.delete('/api/auth/account', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!req.authedUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const { confirm } = req.body || {};
    if (confirm !== 'HAPUS') {
      res.status(400).json({ error: 'Ketik HAPUS untuk mengonfirmasi penghapusan akun permanen.' });
      return;
    }
    const email = req.authedUser.email.toLowerCase();
    await purgeAllUserData(email);
    removeAccountFromVault(req, res, email);
    clearSessionCookie(res);
    res.json({ ok: true, deleted: true });
  });

  // =========================================================================
  // LIVE CHAT (User <-> Admin)
  // =========================================================================
  // Compute FIFO Live Chat queue: threads where user sent message(s) after the last admin reply
  function computeChatQueueInfo() {
    const grouped = new Map<string, ChatMessage[]>();
    for (const m of chatMessages) {
      if (isAdminEmail(m.threadEmail)) continue;
      const key = m.threadEmail.toLowerCase();
      let arr = grouped.get(key);
      if (!arr) {
        arr = [];
        grouped.set(key, arr);
      }
      arr.push(m);
    }

    const metaByEmail = new Map<
      string,
      {
        email: string;
        name: string;
        lastText: string;
        lastAt: string;
        lastSenderRole: 'admin' | 'user' | 'ai';
        unreadCount: number;
        limitBalance: number;
        waitingReply: boolean;
        waitingSince: string | null;
        queueNumber: number | null;
      }
    >();

    const waitingEntries: Array<{ email: string; waitingSince: string }> = [];

    for (const [email, list] of grouped.entries()) {
      const sorted = list.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const last = sorted[sorted.length - 1];
      if (!last) continue;
      const acc = accountsByEmail.get(email);
      const decodedLast = decodeChatMessageForClient(last);
      const preview = decodedLast.imageUrl
        ? decodedLast.text
          ? `[Foto] ${decodedLast.text}`
          : '[Foto Bukti]'
        : decodedLast.text;
      const unreadCount = sorted.filter((m) => !m.readByAdmin && m.senderRole === 'user').length;

      // Find the earliest user message AFTER the last admin message
      let lastAdminIdx = -1;
      for (let i = sorted.length - 1; i >= 0; i -= 1) {
        if (sorted[i].senderRole === 'admin') {
          lastAdminIdx = i;
          break;
        }
      }
      const firstUnansweredUser = sorted
        .slice(lastAdminIdx + 1)
        .find((m) => m.senderRole === 'user');
      const waitingReply = Boolean(firstUnansweredUser);
      const waitingSince = firstUnansweredUser ? firstUnansweredUser.createdAt : null;

      metaByEmail.set(email, {
        email,
        name: acc?.name || last.senderName || email.split('@')[0],
        lastText: preview,
        lastAt: last.createdAt,
        lastSenderRole: last.senderRole,
        unreadCount,
        limitBalance: acc?.limitBalance ?? 0,
        waitingReply,
        waitingSince,
        queueNumber: null,
      });

      if (waitingReply && waitingSince) {
        waitingEntries.push({ email, waitingSince });
      }
    }

    // Strict FIFO order: oldest unanswered message gets Queue #1
    waitingEntries.sort((a, b) => a.waitingSince.localeCompare(b.waitingSince));
    waitingEntries.forEach((entry, idx) => {
      const row = metaByEmail.get(entry.email);
      if (row) row.queueNumber = idx + 1;
    });

    const threads = Array.from(metaByEmail.values()).sort((a, b) => {
      if (a.waitingReply && b.waitingReply) {
        return (a.queueNumber || 999999) - (b.queueNumber || 999999);
      }
      if (a.waitingReply !== b.waitingReply) {
        return a.waitingReply ? -1 : 1;
      }
      return b.lastAt.localeCompare(a.lastAt);
    });

    return {
      threads,
      metaByEmail,
      totalQueue: waitingEntries.length,
    };
  }

  app.get('/api/chat/threads', requireAuth, requireAdmin, async (_req: AuthedRequest, res: Response) => {
    await Promise.all([refreshChatsAndNotifsIfStale(), refreshUserRosterIfStale()]);
    const { threads, totalQueue } = computeChatQueueInfo();
    res.json({ ok: true, threads, totalQueue });
  });

  app.get('/api/chat/messages', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!req.authedUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    await refreshChatsAndNotifsIfStale();
    const requestedEmail = typeof req.query.userEmail === 'string' ? req.query.userEmail.trim().toLowerCase() : '';
    if (req.authedUser.isAdmin && (!requestedEmail || isAdminEmail(requestedEmail))) {
      res.json({ ok: true, threadEmail: '', messages: [], queueNumber: null, totalQueue: 0 });
      return;
    }
    const threadEmail = req.authedUser.isAdmin ? requestedEmail : req.authedUser.email.toLowerCase();
    let changed = false;
    const items = chatMessages.filter((m) => m.threadEmail === threadEmail);
    for (const m of items) {
      if (req.authedUser.isAdmin && !m.readByAdmin) {
        m.readByAdmin = true;
        changed = true;
      } else if (!req.authedUser.isAdmin && !m.readByUser) {
        m.readByUser = true;
        changed = true;
      }
    }
    if (changed) {
      schedulePersist();
      void markDbChatThreadRead(threadEmail, req.authedUser.isAdmin).catch(() => {});
    }
    const queueInfo = computeChatQueueInfo();
    const threadMeta = queueInfo.metaByEmail.get(threadEmail);
    res.json({
      ok: true,
      threadEmail,
      messages: items.map(decodeChatMessageForClient),
      queueNumber: threadMeta?.queueNumber ?? null,
      totalQueue: queueInfo.totalQueue,
    });
  });

  app.post('/api/chat/messages', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!req.authedUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const imageUrl = sanitizeImageDataUrl(req.body?.imageUrl);
    if (!text && !imageUrl) {
      res.status(400).json({ error: 'Pesan atau foto lampiran tidak boleh kosong.' });
      return;
    }
    const targetEmail =
      req.authedUser.isAdmin && typeof req.body?.targetEmail === 'string'
        ? req.body.targetEmail.trim().toLowerCase()
        : req.authedUser.email.toLowerCase();

    if (req.authedUser.isAdmin && !targetEmail) {
      res.status(400).json({ error: 'Pilih user tujuan balasan chat.' });
      return;
    }
    if (
      req.authedUser.isAdmin &&
      (isAdminEmail(targetEmail) || targetEmail === req.authedUser.email.toLowerCase())
    ) {
      res.status(400).json({
        error: 'Admin/Pemilik tidak dapat mengirim pesan ke diri sendiri. Pilih akun user tujuan.',
      });
      return;
    }

    const senderRole: 'admin' | 'user' = req.authedUser.isAdmin ? 'admin' : 'user';
    const msg = addChatMessage(
      targetEmail,
      senderRole,
      req.authedUser.email,
      req.authedUser.name,
      text,
      imageUrl || undefined
    );

    // Live Chat messages stay strictly inside Live Chat (never pushed into Notification Bell)
    let shouldBotReply = false;
    let immediateAiReply: ChatMessage | null = null;
    if (senderRole === 'user') {
      // Strictly reply with Assistant bot ONLY when Admin is OFF and auto-reply is enabled
      const botActive = !globalConfig.adminOnline24h && globalConfig.aiAutoReplyEnabled;
      if (botActive) {
        if (text) {
          // Return immediately; client triggers /api/chat/ai-reply in background so sending is instant
          shouldBotReply = true;
        } else if (imageUrl) {
          immediateAiReply = addChatMessage(
            targetEmail,
            'ai',
            'assistant@wahyudevtools.local',
            'Assistant WahyuDev Tools',
            'Terima kasih, foto lampiran Anda sudah diterima dan tersimpan di antrian Live Chat Admin Wahyudev Tools. Admin akan segera mengeceknya sesuai urutan antrian.'
          );
        }
      }
    }
    // Non-blocking persist so chat sending responds in milliseconds (even with base64 images)
    schedulePersist();
    const queueInfo = computeChatQueueInfo();
    const threadMeta = queueInfo.metaByEmail.get(targetEmail);
    res.json({
      ok: true,
      message: decodeChatMessageForClient(msg),
      aiReply: immediateAiReply ? decodeChatMessageForClient(immediateAiReply) : null,
      aiPending: shouldBotReply,
      queueNumber: threadMeta?.queueNumber ?? null,
      totalQueue: queueInfo.totalQueue,
    });
  });

  // Delete entire chat thread for EVERYONE (Admin + User) permanently
  app.delete('/api/chat/messages', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const rawEmail =
      (typeof req.query.threadEmail === 'string' && req.query.threadEmail) ||
      (typeof req.query.userEmail === 'string' && req.query.userEmail) ||
      (typeof req.body?.threadEmail === 'string' && req.body.threadEmail) ||
      '';
    const targetEmail = rawEmail.trim().toLowerCase();
    if (!targetEmail) {
      res.status(400).json({ error: 'Pilih akun user yang ingin dihapus riwayat chat-nya.' });
      return;
    }

    let deletedCount = 0;
    for (let i = chatMessages.length - 1; i >= 0; i -= 1) {
      if (String(chatMessages[i]?.threadEmail || '').trim().toLowerCase() === targetEmail) {
        chatMessages.splice(i, 1);
        deletedCount += 1;
      }
    }

    try {
      await deleteDbChatThread(targetEmail);
    } catch {
      res.status(503).json({ error: 'Gagal menghapus riwayat chat dari database. Coba lagi.' });
      return;
    }
    lastChatNotifSyncMs = Date.now();
    schedulePersist();
    const queueInfo = computeChatQueueInfo();
    res.json({
      ok: true,
      threadEmail: targetEmail,
      deletedCount,
      totalQueue: queueInfo.totalQueue,
    });
  });

  // Delete a single chat message for EVERYONE (Admin + User) permanently
  app.delete('/api/chat/messages/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const messageId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!messageId) {
      res.status(400).json({ error: 'ID pesan tidak valid.' });
      return;
    }

    let deletedThreadEmail = '';
    for (let i = chatMessages.length - 1; i >= 0; i -= 1) {
      if (chatMessages[i]?.id === messageId) {
        deletedThreadEmail = chatMessages[i].threadEmail;
        chatMessages.splice(i, 1);
      }
    }

    try {
      await deleteDbChatMessageById(messageId);
    } catch {
      res.status(503).json({ error: 'Gagal menghapus pesan dari database. Coba lagi.' });
      return;
    }
    lastChatNotifSyncMs = Date.now();
    schedulePersist();
    const queueInfo = computeChatQueueInfo();
    res.json({
      ok: true,
      deletedId: messageId,
      threadEmail: deletedThreadEmail,
      totalQueue: queueInfo.totalQueue,
    });
  });

  // Separate async AI reply endpoint so POST /api/chat/messages finishes instantaneously on both Express & Vercel
  app.post('/api/chat/ai-reply', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!req.authedUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (req.authedUser.isAdmin) {
      res.json({ ok: true, aiReply: null });
      return;
    }
    if (globalConfig.adminOnline24h || !globalConfig.aiAutoReplyEnabled) {
      res.json({ ok: true, aiReply: null });
      return;
    }
    const targetEmail = req.authedUser.email.toLowerCase();
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const threadMsgs = chatMessages.filter((m) => m.threadEmail === targetEmail);
    const lastUserMsg =
      rawText ||
      [...threadMsgs].reverse().find((m) => m.senderRole === 'user')?.text ||
      '';
    if (!lastUserMsg) {
      res.json({ ok: true, aiReply: null });
      return;
    }
    // Exclude the very last user message from history so it isn't duplicated
    const historySource = threadMsgs.slice(-13);
    if (
      historySource.length > 0 &&
      historySource[historySource.length - 1].senderRole === 'user'
    ) {
      historySource.pop();
    }
    const threadHistory = historySource.map((m) => ({
      senderRole: m.senderRole,
      text: decodeChatMessageForClient(m).text,
    }));

    const storedBotState = await readAiBotState(false).catch(() => null);
    const botCreds = resolveEffectiveAiBotCredentials(storedBotState);
    const replyText = await generateDeepSeekBotReply({
      userMessage: lastUserMsg,
      userName: req.authedUser.name,
      adminOnline: false,
      history: threadHistory,
      credentials: botCreds,
    });

    if (!replyText) {
      res.json({ ok: true, aiReply: null });
      return;
    }

    const aiReply = addChatMessage(
      targetEmail,
      'ai',
      'assistant@wahyudevtools.local',
      'Assistant WahyuDev Tools',
      replyText
    );
    schedulePersist();
    res.json({
      ok: true,
      aiReply: decodeChatMessageForClient(aiReply),
    });
  });

  // Real Android APK status & download (only serves a genuine signed .apk if placed in public/wahyudev-tools.apk)
  const REAL_APK_PATH = path.resolve(process.cwd(), 'public', 'wahyudev-tools.apk');
  app.get('/api/app/apk-status', (_req: Request, res: Response) => {
    const exists = fs.existsSync(REAL_APK_PATH);
    let sizeBytes = 0;
    if (exists) {
      try {
        sizeBytes = fs.statSync(REAL_APK_PATH).size;
      } catch {
        sizeBytes = 0;
      }
    }
    res.json({
      ok: true,
      available: exists && sizeBytes > 50_000,
      downloadUrl: exists && sizeBytes > 50_000 ? '/download/wahyudev-tools.apk' : null,
      sizeBytes,
    });
  });

  app.get('/download/wahyudev-tools.apk', (_req: Request, res: Response) => {
    if (!fs.existsSync(REAL_APK_PATH)) {
      res.status(404).json({
        ok: false,
        error: 'File APK resmi belum diunggah. Gunakan Instal Web App (PWA) atau build APK via PWABuilder.',
      });
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="wahyudev-tools.apk"');
    res.sendFile(REAL_APK_PATH);
  });

  // =========================================================================
  // TOPUP LIMIT PACKAGES & ORDERS (Manual SeaBank + QRIS Maintenance)
  // =========================================================================
  const TOPUP_ORDER_COOLDOWN_MS = 24 * 60 * 60 * 1000;
  function getUserTopUpCooldown(email: string): {
    blocked: boolean;
    cooldownUntil: number | null;
    remainingMs: number;
  } {
    const cleanEmail = email.trim().toLowerCase();
    const now = Date.now();
    let latestMs = 0;
    for (const o of topupOrders) {
      if (String(o.email || '').trim().toLowerCase() !== cleanEmail) continue;
      if (o.status === 'rejected') continue;
      const ts = new Date(o.createdAt).getTime();
      if (Number.isFinite(ts) && ts > latestMs) latestMs = ts;
    }
    if (!latestMs) return { blocked: false, cooldownUntil: null, remainingMs: 0 };
    const nextAllowed = latestMs + TOPUP_ORDER_COOLDOWN_MS;
    const remainingMs = Math.max(0, nextAllowed - now);
    return {
      blocked: remainingMs > 0,
      cooldownUntil: remainingMs > 0 ? nextAllowed : null,
      remainingMs,
    };
  }
  function formatCooldownText(ms: number): string {
    const totalMin = Math.max(1, Math.ceil(ms / 60_000));
    const hours = Math.floor(totalMin / 60);
    const mins = totalMin % 60;
    if (hours > 0 && mins > 0) return `${hours} jam ${mins} menit`;
    if (hours > 0) return `${hours} jam`;
    return `${mins} menit`;
  }

  // FIFO queue map for pending VIP confirmation orders (oldest pending = #1)
  function computePendingTopUpQueueMap(): Map<string, number> {
    const pending = topupOrders
      .filter((o) => o.status === 'pending')
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const map = new Map<string, number>();
    pending.forEach((o, idx) => {
      map.set(o.id, idx + 1);
    });
    return map;
  }

  app.get('/api/topup/orders', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!req.authedUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    await refreshSharedServerConfigIfStale(false);
    const queueMap = computePendingTopUpQueueMap();
    const rawList = req.authedUser.isAdmin
      ? topupOrders.slice().reverse().slice(0, 150)
      : topupOrders
          .filter((o) => o.email === req.authedUser!.email.toLowerCase())
          .slice()
          .reverse()
          .slice(0, 40);
    const list = rawList.map((o) => ({
      ...o,
      queueNumber: queueMap.get(o.id) ?? null,
    }));
    const cd = req.authedUser.isAdmin
      ? { blocked: false, cooldownUntil: null, remainingMs: 0 }
      : getUserTopUpCooldown(req.authedUser.email);
    const etagRaw =
      list
        .map(
          (o) =>
            `${o.id}:${o.status}:${o.queueNumber ?? ''}:${o.processedAt || ''}:${
              o.proofImage ? o.proofImage.length : 0
            }`
        )
        .join('|') + `|cd:${cd.cooldownUntil || ''}|q:${queueMap.size}`;
    const etag = `"orders-${crypto.createHash('sha1').update(etagRaw).digest('hex').slice(0, 16)}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'private, no-cache');
    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }
    res.json({
      ok: true,
      orders: list,
      packages: TOPUP_PACKAGES,
      totalPendingQueue: queueMap.size,
      cooldownUntil: cd.cooldownUntil,
      remainingCooldownMs: cd.remainingMs,
    });
  });

  app.post('/api/topup/orders', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!req.authedUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    await refreshSharedServerConfigIfStale(true);
    const callerEmail = req.authedUser.email.toLowerCase();
    if (!req.authedUser.isAdmin) {
      const cd = getUserTopUpCooldown(callerEmail);
      if (cd.blocked) {
        res.status(429).json({
          code: 'TOPUP_COOLDOWN',
          cooldownUntil: cd.cooldownUntil,
          remainingCooldownMs: cd.remainingMs,
          error: `Anda sudah mengirim konfirmasi pembayaran. Harap tunggu ${formatCooldownText(cd.remainingMs)} lagi sebelum mengirim ulang.`,
        });
        return;
      }
    }
    const packageId = String(req.body?.packageId || '').trim();
    const senderName = typeof req.body?.senderName === 'string' ? req.body.senderName.trim().slice(0, 80) : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 200) : '';
    const paymentMethod: 'seabank' | 'qris' = req.body?.paymentMethod === 'qris' ? 'qris' : 'seabank';
    const proofImage = sanitizeProofImageDataUrl(req.body?.proofImage);
    const pkg = TOPUP_PACKAGES.find((p) => p.id === packageId);
    if (!pkg) {
      res.status(400).json({ error: 'Pilih paket VIP yang valid (Paket VIP Mingguan atau Paket VIP Permanen).' });
      return;
    }
    if (!senderName) {
      res.status(400).json({ error: 'Masukkan nama pemilik rekening pengirim agar Admin mudah memverifikasi.' });
      return;
    }
    if (!proofImage) {
      res.status(400).json({ error: 'Wajib unggah foto/screenshot bukti transaksi pembelian berhasil (JPG/PNG/WebP).' });
      return;
    }
    const buyerProfileMap = await readProfileMap();
    const buyerAcc = await resolveExistingAccount(req, callerEmail).catch(() => undefined);
    const buyerName = (buyerAcc?.name || req.authedUser.name || callerEmail.split('@')[0]).trim();
    const buyerUsername = getProfileDecoration(
      callerEmail,
      Boolean(buyerAcc?.isAdmin || req.authedUser.isAdmin),
      buyerProfileMap
    ).username;

    const nowIso = new Date().toISOString();
    const order: TopUpOrder = {
      id: `ord_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      email: callerEmail,
      name: buyerName,
      ...(buyerUsername ? { username: buyerUsername } : {}),
      packageId: pkg.id,
      packageName: pkg.name,
      limitAmount: pkg.limitAmount,
      priceIdr: pkg.priceIdr,
      paymentMethod,
      senderName,
      note,
      proofImage,
      status: 'pending',
      createdAt: nowIso,
    };
    try {
      await persistOrdersToDb(order);
    } catch (err) {
      console.error('[vip-order] DB persist failed:', err);
      res.status(503).json({
        error: 'Gagal menyimpan konfirmasi Upgrade VIP ke database. Silakan coba kirim ulang.',
      });
      return;
    }
    const existingOrderIdx = topupOrders.findIndex((o) => o.id === order.id);
    if (existingOrderIdx >= 0) {
      topupOrders[existingOrderIdx] = order;
    } else {
      topupOrders.push(order);
      if (topupOrders.length > 300) {
        topupOrders.splice(0, topupOrders.length - 300);
      }
    }
    const queueMap = computePendingTopUpQueueMap();
    const queueNumber = queueMap.get(order.id) ?? queueMap.size;
    const totalPendingQueue = queueMap.size;
    const buyerIdentityLabel = buyerUsername
      ? `${buyerName} (@${buyerUsername} · ${callerEmail})`
      : `${buyerName} (${callerEmail})`;
    const adminNotif = addNotification(
      'admin',
      `Order ${pkg.name} · Antrian #${queueNumber} — ${buyerName}`,
      `${buyerIdentityLabel} mengirim bukti transfer ${paymentMethod === 'qris' ? 'QRIS' : 'SeaBank'} a.n. ${senderName} (${pkg.priceLabel}). Nomor Antrian #${queueNumber}.`,
      'purchase_request'
    );
    const userNotif = addNotification(
      callerEmail,
      `Pesanan ${pkg.name} Diterima · Antrian #${queueNumber}`,
      `Halo ${buyerName}, konfirmasi transfer ${paymentMethod === 'qris' ? 'QRIS' : 'SeaBank'} a.n. ${senderName} sedang diverifikasi Admin. Nomor Antrian Anda: #${queueNumber} dari ${totalPendingQueue}.`,
      'topup'
    );
    if (isSqlConfigured()) {
      await Promise.allSettled([
        insertDbNotification(adminNotif),
        insertDbNotification(userNotif),
      ]);
    }
    flushStoreSync();
    const cooldownUntil = Date.now() + TOPUP_ORDER_COOLDOWN_MS;
    res.status(201).json({
      ok: true,
      order: { ...order, queueNumber },
      queueNumber,
      totalPendingQueue,
      cooldownUntil: req.authedUser.isAdmin ? null : cooldownUntil,
      remainingCooldownMs: req.authedUser.isAdmin ? 0 : TOPUP_ORDER_COOLDOWN_MS,
    });
  });

  const processingTopUpIds = new Set<string>();
  app.post('/api/admin/topup/:id/approve', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const orderId = String(req.params.id || '').trim();
    if (!orderId) {
      res.status(400).json({ error: 'ID pesanan tidak valid.' });
      return;
    }
    if (processingTopUpIds.has(orderId)) {
      res.status(409).json({ error: 'Pesanan VIP ini sedang diproses. Tunggu sebentar.' });
      return;
    }
    processingTopUpIds.add(orderId);
    try {
      await refreshSharedServerConfigIfStale(true);
      const order = topupOrders.find((o) => o.id === orderId);
      if (!order) {
        res.status(404).json({ error: 'Pesanan VIP tidak ditemukan.' });
        return;
      }
      if (order.status !== 'pending') {
        res.status(400).json({ error: `Pesanan ini sudah diproses (${order.status}).` });
        return;
      }
      const targetEmail = order.email.trim().toLowerCase();
      order.status = 'approved';
      order.processedAt = new Date().toISOString();
      await persistOrdersToDb(order);

      const pkgId: 'am-weekly' | 'capcut-weekly' | 'combo-weekly' | 'plus' | 'pro' | 'max' =
        order.packageId === 'am-weekly' ||
        order.packageId === 'capcut-weekly' ||
        order.packageId === 'combo-weekly' ||
        order.packageId === 'plus' ||
        order.packageId === 'pro' ||
        order.packageId === 'max'
          ? order.packageId
          : 'capcut-weekly';
      let vipRecord: VipRecord | null = null;
      if (!isAdminEmail(targetEmail)) {
        try {
          vipRecord = await grantVipPackage(targetEmail, pkgId);
        } catch (vipErr) {
          order.status = 'pending';
          order.processedAt = undefined;
          await persistOrdersToDb(order).catch(() => {});
          console.error('[vip-approve] VIP activation failed, rolled back to pending:', vipErr);
          res.status(503).json({
            error: 'Gagal mengaktifkan VIP ke database. Status pesanan dikembalikan ke Pending, silakan coba lagi.',
          });
          return;
        }
      }
      lastSharedConfigSyncMs = Date.now();
      const isPermanentPkg = pkgId === 'combo-weekly' || pkgId === 'max';
      const pkgLabel =
        pkgId === 'am-weekly'
          ? 'Paket VIP Mingguan'
          : isPermanentPkg
            ? 'Paket VIP Permanen'
            : order.packageName || 'Paket VIP';
      const platformScopeText =
        pkgId === 'am-weekly' ? 'tools Generator & Media' : 'seluruh 96 tools';
      const buyerAcc = await resolveExistingAccount(req, targetEmail).catch(() => undefined);
      const targetUserName = (buyerAcc?.name || order.name || targetEmail.split('@')[0]).trim();
      addNotification(
        targetEmail,
        `${pkgLabel} Aktif untuk ${targetUserName}!`,
        isPermanentPkg
          ? `Halo ${targetUserName}, ${pkgLabel} (Aktif Selamanya) pada akun Anda telah disetujui Admin. Akses prioritas ${platformScopeText} kini aktif permanen.`
          : `Halo ${targetUserName}, ${pkgLabel} (7 Hari Aktif Real-Time) pada akun Anda telah disetujui Admin. Akses prioritas ${platformScopeText} kini aktif dan otomatis berakhir saat masa 7 hari habis.`,
        'topup'
      );
      flushStoreSync();
      res.json({ ok: true, order, vip: vipRecord });
    } finally {
      processingTopUpIds.delete(orderId);
    }
  });

  app.post('/api/admin/topup/:id/reject', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    await refreshSharedServerConfigIfStale(true);
    const orderId = String(req.params.id || '').trim();
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 160) : '';
    const order = topupOrders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: 'Pesanan VIP tidak ditemukan.' });
      return;
    }
    if (order.status !== 'pending') {
      res.status(400).json({ error: `Pesanan ini sudah diproses (${order.status}).` });
      return;
    }
    order.status = 'rejected';
    order.processedAt = new Date().toISOString();
    await persistOrdersToDb(order);
    addNotification(
      order.email,
      `Konfirmasi ${order.packageName} Ditolak`,
      reason ||
        'Bukti pembayaran Anda belum sesuai. Silakan lakukan konfirmasi pembelian ulang sekarang (tidak kena batas tunggu 24 jam). Jika butuh bantuan, hubungi Admin via Live Chat atau Telegram @WahyuDevWeb.',
      'system'
    );
    flushStoreSync();
    res.json({ ok: true, order });
  });

  // Admin toggle/grant/revoke VIP per user directly (split Alight Motion vs CapCut)
  app.post('/api/admin/users/vip', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const mode = String(req.body?.mode ?? req.body?.tier ?? 'none').trim();
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Email user tidak valid.' });
      return;
    }
    if (isAdminEmail(email)) {
      res.status(400).json({ error: 'Akun Owner selalu berstatus VIP permanen.' });
      return;
    }
    if (
      mode !== 'none' &&
      mode !== 'am-weekly' &&
      mode !== 'capcut-weekly' &&
      mode !== 'combo-weekly' &&
      mode !== 'both'
    ) {
      res.status(400).json({ error: 'Pilihan VIP tidak valid (none, am-weekly, capcut-weekly, combo-weekly, atau both).' });
      return;
    }
    await setExactVipMode(email, mode);
    const vipMap = await readVipMap();
    const vip = getVipInfoFromMap(email, vipMap);

    if (mode === 'none') {
      addNotification(
        email,
        'Status VIP Dinonaktifkan',
        'Status VIP pada akun WahyuDev Tools Anda telah diubah kembali ke akun Standar (Non-VIP) oleh Admin.',
        'system'
      );
    } else {
      const isPerm = mode === 'combo-weekly' || mode === 'both';
      const targetAcc = await resolveExistingAccount(req, email).catch(() => undefined);
      const targetUserName = (targetAcc?.name || email.split('@')[0]).trim();
      addNotification(
        email,
        `${vip.vipLabel} Diaktifkan Admin`,
        isPerm
          ? `Halo ${targetUserName}, akun Anda kini aktif ${vip.vipLabel} (Aktif Selamanya). Akses prioritas seluruh fitur siap digunakan.`
          : `Halo ${targetUserName}, akun Anda kini aktif ${vip.vipLabel} (7 Hari). Akses prioritas seluruh fitur siap digunakan.`,
        'topup'
      );
    }
    flushStoreSync();
    res.json({
      ok: true,
      email,
      ...vip,
    });
  });

  // =========================================================================
  // NOTIFICATIONS (User + Admin Real-Time Inbox + Admin Global Delete)
  // =========================================================================
  app.get('/api/notifications', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!req.authedUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    await refreshChatsAndNotifsIfStale();
    const myEmail = req.authedUser.email.toLowerCase();
    const isAdmin = req.authedUser.isAdmin;
    // Notifications strictly exclude Live Chat ('chat') — only Transactions & Announcements
    const list = notifications
      .filter((n) => n.type !== 'chat' && (n.recipient === myEmail || (isAdmin && n.recipient === 'admin')))
      .slice()
      .reverse()
      .slice(0, 60);
    const unreadCount = list.filter((n) => !n.read).length;
    const unreadChatCount = chatMessages.filter((m) =>
      isAdmin ? !m.readByAdmin && m.senderRole === 'user' : m.threadEmail === myEmail && !m.readByUser && m.senderRole === 'admin'
    ).length;
    res.json({ ok: true, notifications: list, unreadCount, unreadChatCount });
  });

  app.post('/api/notifications/read', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!req.authedUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    await refreshChatsAndNotifsIfStale();
    const myEmail = req.authedUser.email.toLowerCase();
    const isAdmin = req.authedUser.isAdmin;
    const targetId = typeof req.body?.id === 'string' ? req.body.id : '';
    const markAll = req.body?.all === true;
    for (const n of notifications) {
      if (n.type === 'chat') continue;
      const owned = n.recipient === myEmail || (isAdmin && n.recipient === 'admin');
      if (!owned) continue;
      if (markAll || n.id === targetId) {
        n.read = true;
        void markDbNotificationRead(n.id).catch(() => {});
      }
    }
    flushStoreSync();
    res.json({ ok: true });
  });

  // Admin-only: Delete a single notification (or full broadcast group) across ALL users & admin
  app.delete('/api/admin/notifications/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const targetId = String(req.params.id || '').trim();
    if (!targetId) {
      res.status(400).json({ error: 'ID notifikasi tidak valid.' });
      return;
    }
    const bcMatch = targetId.match(/^(ntf_bc_[a-f0-9]+)_/);
    const removedIds: string[] = [];
    for (let i = notifications.length - 1; i >= 0; i -= 1) {
      const item = notifications[i];
      if (item.id === targetId || (bcMatch && item.id.startsWith(`${bcMatch[1]}_`))) {
        removedIds.push(item.id);
        notifications.splice(i, 1);
      }
    }
    flushStoreSync();
    await Promise.all(removedIds.map((id) => deleteDbNotificationById(id).catch(() => {})));
    res.json({ ok: true, deletedCount: removedIds.length });
  });

  // Admin-only: Wipe ALL notifications globally across every user and admin
  app.delete('/api/admin/notifications', requireAuth, requireAdmin, async (_req: AuthedRequest, res: Response) => {
    const deletedCount = notifications.length;
    notifications.splice(0, notifications.length);
    flushStoreSync();
    await deleteAllDbNotifications().catch(() => {});
    res.json({ ok: true, deletedCount });
  });

  // Admin-only: Single unified toggle (Admin ON => AI OFF, Admin OFF => AI ON) + Maintenance Mode with duration
  app.post('/api/admin/live-status', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    if (typeof req.body?.adminOnline24h === 'boolean') {
      globalConfig.adminOnline24h = req.body.adminOnline24h;
    } else if (typeof req.body?.aiAutoReplyEnabled === 'boolean') {
      globalConfig.adminOnline24h = !req.body.aiAutoReplyEnabled;
    }
    if (typeof req.body?.maintenanceMode === 'boolean') {
      globalConfig.maintenanceMode = req.body.maintenanceMode;
      if (!req.body.maintenanceMode) {
        globalConfig.maintenanceUntil = null;
      } else {
        globalConfig.maintenanceActivatedAt = Date.now();
        const rawDays = Number(req.body?.maintenanceDays);
        const rawUntil = Number(req.body?.maintenanceUntil);
        if (Number.isFinite(rawDays) && rawDays >= 1) {
          const clampedDays = Math.max(1, Math.min(365, Math.floor(rawDays)));
          globalConfig.maintenanceUntil = Date.now() + clampedDays * 86_400_000;
        } else if (Number.isFinite(rawUntil) && rawUntil > Date.now()) {
          globalConfig.maintenanceUntil = Math.floor(rawUntil);
        } else {
          globalConfig.maintenanceUntil = Date.now() + 86_400_000;
        }
      }
    }
    globalConfig.aiAutoReplyEnabled = !globalConfig.adminOnline24h;
    globalConfig.updatedAt = new Date().toISOString();
    await persistAdminLiveConfigToDb();
    lastSharedConfigSyncMs = Date.now();
    flushStoreSync();
    res.json({
      ok: true,
      adminOnline24h: globalConfig.adminOnline24h,
      aiAutoReplyEnabled: globalConfig.aiAutoReplyEnabled,
      maintenanceMode: Boolean(globalConfig.maintenanceMode),
      maintenanceUntil:
        globalConfig.maintenanceMode && typeof globalConfig.maintenanceUntil === 'number'
          ? globalConfig.maintenanceUntil
          : null,
    });
  });

  // =========================================================================
  // ADMIN OWNER FULL CONTROL PANEL ROUTES
  // =========================================================================
  app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req: AuthedRequest, res: Response) => {
    await Promise.all([
      refreshSharedServerConfigIfStale(false),
      refreshChatsAndNotifsIfStale(false),
      refreshUserRosterIfStale(false),
    ]);
    syncMaintenanceExpiry();
    setNoStoreHeaders(res);
    const dedupedByCanonical = new Map<string, StoredAccount>();
    for (const u of accountsByEmail.values()) {
      const key = canonicalizeEmail(u.email);
      const prev = dedupedByCanonical.get(key);
      if (!prev) {
        dedupedByCanonical.set(key, u);
      } else if (isAdminEmail(u.email) && !isAdminEmail(prev.email)) {
        dedupedByCanonical.set(key, u);
      } else if (!isAdminEmail(prev.email) && u.createdAt.localeCompare(prev.createdAt) < 0) {
        dedupedByCanonical.set(key, u);
      }
    }
    const adminPasswordConfigured =
      (process.env.ADMIN_PASSWORD || '').trim().length >= 6 || Boolean(claimedAdminPasswordHash);
    const vipMap = await readVipMap();
    const users = Array.from(dedupedByCanonical.values())
      .map((u) => {
        const adminRow = isAdminEmail(u.email) || Boolean(u.isAdmin);
        const vip = getVipInfoFromMap(u.email, vipMap);
        return {
          id: u.id,
          email: u.email,
          name: u.name,
          provider: u.provider,
          isAdmin: adminRow,
          isVip: vip.isVip,
          vipAlightMotion: vip.vipAlightMotion,
          vipCapcut: vip.vipCapcut,
          vipAlightMotionExpiresAt: vip.vipAlightMotionExpiresAt,
          vipCapcutExpiresAt: vip.vipCapcutExpiresAt,
          vipTier: vip.vipTier,
          vipExpiresAt: vip.vipExpiresAt,
          vipStartedAt: vip.vipStartedAt,
          vipLabel: vip.vipLabel,
          passwordStatus:
            u.passwordHash || (adminRow && adminPasswordConfigured)
              ? 'protected'
              : u.provider === 'google'
              ? 'google'
              : 'unset',
          limitBalance: adminRow ? 999999 : Math.max(0, Math.floor(u.limitBalance ?? globalConfig.defaultSignupLimit)),
          totalLimitUsed: Math.max(0, Math.floor(u.totalLimitUsed ?? 0)),
          totalRequests: u.totalRequests || 0,
          channelJoined: adminRow ? true : Boolean(u.channelJoined),
          apiKey: u.apiKey,
          // All active accounts (Users + Admin combined) remain Online until permanent deletion
          online: true,
          createdAt: u.createdAt,
        };
      })
      .sort((a, b) => Number(b.isAdmin) - Number(a.isAdmin) || b.createdAt.localeCompare(a.createdAt));

    const exactPresence =
      (await computeExactPresenceSnapshot(true)) ||
      buildPresenceFromRows(users.map((u) => ({ email: u.email, isAdmin: u.isAdmin, emailVerified: true })));
    const adminCount = exactPresence.adminCount;
    const regularUsers = exactPresence.userCount;
    const combinedOnline = exactPresence.onlineCount;

    const totalUserLimitsDistributed = users
      .filter((u) => !u.isAdmin)
      .reduce((sum, u) => sum + u.limitBalance, 0);
    const totalUserLimitsUsed = users.reduce((sum, u) => sum + u.totalLimitUsed, 0);
    const unreadAdminChats = chatMessages.filter((m) => !m.readByAdmin && m.senderRole === 'user').length;
    const unreadAdminNotifs = notifications.filter((n) => n.type !== 'chat' && n.recipient === 'admin' && !n.read).length;
    const pendingTopUpQueueMap = computePendingTopUpQueueMap();
    const pendingTopUps = pendingTopUpQueueMap.size;

    // Group recent non-chat broadcasts for clean Admin notification deletion
    const notifGroups = new Map<string, AppNotification>();
    for (let i = notifications.length - 1; i >= 0; i -= 1) {
      const n = notifications[i];
      if (n.type === 'chat') continue;
      const bc = n.id.match(/^(ntf_bc_[a-f0-9]+)_/);
      const gKey = bc ? bc[1] : n.id;
      if (!notifGroups.has(gKey)) {
        notifGroups.set(gKey, n);
      }
      if (notifGroups.size >= 40) break;
    }

    const registrationCap = await getRegistrationCapStatus();

    res.json({
      ok: true,
      stats: {
        totalUsers: combinedOnline,
        onlineUsers: combinedOnline,
        regularUsers,
        adminCount,
        activeTabUsers: combinedOnline,
        maxRegisteredUsers: registrationCap.maxUsers,
        registeredRegularUsers: registrationCap.currentUsers,
        registrationRemaining: registrationCap.remaining,
        registrationLimitReached: registrationCap.limitReached,
        adminOnline24h: globalConfig.adminOnline24h,
        aiAutoReplyEnabled: globalConfig.aiAutoReplyEnabled,
        maintenanceMode: Boolean(globalConfig.maintenanceMode),
        maintenanceUntil:
          globalConfig.maintenanceMode && typeof globalConfig.maintenanceUntil === 'number'
            ? globalConfig.maintenanceUntil
            : null,
        databaseConnected: isSqlConfigured(),
        totalUserLimitsDistributed,
        totalUserLimitsUsed,
        defaultSignupLimit: globalConfig.defaultSignupLimit,
        unreadAdminChats,
        unreadAdminNotifs,
        pendingTopUps,
        updatedAt: globalConfig.updatedAt,
      },
      users,
      // Omit heavy base64 proofImage blobs from periodic overview polling; full HD proofs load via /api/topup/orders with ETag
      topupOrders: topupOrders
        .slice()
        .reverse()
        .slice(0, 150)
        .map(({ proofImage: _proofImage, ...meta }) => ({
          ...meta,
          queueNumber: pendingTopUpQueueMap.get(meta.id) ?? null,
        })),
      recentNotifications: Array.from(notifGroups.values()),
    });
  });

  // Admin: Set maximum registered non-admin user cap (0 = unlimited)
  app.post('/api/admin/registration-limit', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const rawMax = Number(req.body?.maxRegisteredUsers);
    if (!Number.isFinite(rawMax) || rawMax < 0 || rawMax > 1_000_000) {
      res.status(400).json({
        error: 'Masukkan angka batas pendaftaran antara 0 (Tanpa Batas) sampai 1.000.000 user.',
      });
      return;
    }
    const nextMax = Math.floor(rawMax);
    globalConfig.maxRegisteredUsers = nextMax;
    globalConfig.updatedAt = new Date().toISOString();
    await persistAdminLiveConfigToDb();
    lastSharedConfigSyncMs = Date.now();
    flushStoreSync();
    const cap = await getRegistrationCapStatus();
    res.json({
      ok: true,
      maxRegisteredUsers: cap.maxUsers,
      registeredRegularUsers: cap.currentUsers,
      registrationRemaining: cap.remaining,
      registrationLimitReached: cap.limitReached,
    });
  });

  // Admin: Add / Subtract / Set / Reset User Limit
  app.post('/api/admin/users/limit', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    await refreshSharedServerConfigIfStale(true);
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const action = String(req.body?.action || 'add').trim();
    const rawAmount = Number(req.body?.amount ?? 0);
    const amount = Number.isFinite(rawAmount) ? Math.max(0, Math.floor(rawAmount)) : 0;

    if (!email || isAdminEmail(email)) {
      res.status(400).json({ error: 'Pilih akun user biasa yang valid (kuota Admin diatur melalui Sinkron Kuota Server).' });
      return;
    }
    const acc = await resolveExistingAccount(req, email);
    if (!acc) {
      res.status(404).json({ error: 'Akun user tidak ditemukan.' });
      return;
    }

    if (!['add', 'subtract', 'set', 'reset'].includes(action)) {
      res.status(400).json({ error: 'Aksi limit tidak valid.' });
      return;
    }

    let prev = Math.max(0, Math.floor(acc.limitBalance ?? 0));
    const saved = await mutateUserLimitAtomically(email, acc, (curr) => {
      prev = curr.limitBalance;
      let nextBal = curr.limitBalance;
      if (action === 'add') nextBal = curr.limitBalance + amount;
      else if (action === 'subtract') nextBal = Math.max(0, curr.limitBalance - amount);
      else if (action === 'set') nextBal = amount;
      else if (action === 'reset') nextBal = 0;
      return { limitBalance: nextBal, totalLimitUsed: curr.totalLimitUsed };
    });
    const next = saved ? saved.limitBalance : Math.max(0, Math.floor(acc.limitBalance ?? 0));
    lastSharedConfigSyncMs = Date.now();
    flushStoreSync();

    const deltaLabel =
      action === 'reset'
        ? 'Limit akun Anda telah di-reset menjadi 0 oleh Admin.'
        : action === 'add'
        ? `Admin menambahkan +${amount.toLocaleString('id-ID')} Limit. Saldo limit Anda sekarang ${next.toLocaleString('id-ID')}.`
        : action === 'subtract'
        ? `Admin mengurangi ${amount.toLocaleString('id-ID')} Limit. Saldo limit Anda sekarang ${next.toLocaleString('id-ID')}.`
        : `Admin mengatur saldo Limit Anda menjadi ${next.toLocaleString('id-ID')}.`;
    addNotification(email, 'Perubahan Saldo Limit', deltaLabel, 'topup');
    flushStoreSync();

    res.json({
      ok: true,
      email,
      previousBalance: prev,
      limitBalance: next,
      limitVersion: saved?.version ?? acc.limitVersion ?? 0,
      persistedToDb: isSqlConfigured(),
    });
  });

  app.post('/api/admin/users/notify', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    await refreshUserRosterIfStale();
    const target = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const type: AppNotification['type'] = req.body?.type === 'topup' ? 'topup' : 'system';
    if (!target || !title || !body) {
      res.status(400).json({ error: 'Target, judul, dan isi notifikasi wajib diisi.' });
      return;
    }
    if (target === 'all') {
      const groupId = crypto.randomBytes(4).toString('hex');
      let sent = 0;
      let idx = 0;
      // Broadcast strictly to all registered user accounts (never to Admin/Owner inbox)
      for (const acc of accountsByEmail.values()) {
        if (!isAdminEmail(acc.email)) {
          addNotification(acc.email, title, body, type, `ntf_bc_${groupId}_${idx}`);
          sent += 1;
          idx += 1;
        }
      }
      if (sent === 0) {
        res.status(400).json({
          error: 'Belum ada akun user pengguna terdaftar selain Admin/Pemilik untuk dikirimi broadcast.',
        });
        return;
      }
      flushStoreSync();
      res.json({ ok: true, sent, groupId });
      return;
    }
    if (
      target === 'admin' ||
      isAdminEmail(target) ||
      (req.authedUser && target === req.authedUser.email.toLowerCase())
    ) {
      res.status(400).json({
        error: 'Admin/Pemilik tidak dapat mengirim notifikasi ke diri sendiri. Pilih akun user atau Broadcast Semua User.',
      });
      return;
    }
    addNotification(target, title, body, type);
    flushStoreSync();
    res.json({ ok: true, sent: 1 });
  });

  app.post('/api/admin/users/password', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';
    if (!rawEmail || !isValidEmail(rawEmail)) {
      res.status(400).json({ error: 'Alamat email user tidak valid.' });
      return;
    }
    if (isAdminEmail(rawEmail)) {
      res.status(400).json({
        error: 'Password Admin utama diatur lewat environment variable ADMIN_PASSWORD di Vercel.',
      });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 200) {
      res.status(400).json({ error: 'Password baru wajib 6 sampai 200 karakter.' });
      return;
    }
    const acc = await resolveExistingAccount(req, rawEmail);
    if (!acc) {
      res.status(404).json({ error: 'Akun user tidak ditemukan.' });
      return;
    }
    const hashed = hashPassword(newPassword);
    try {
      if (isSqlConfigured()) {
        await upsertDbUser({
          id: acc.id,
          email: acc.email,
          name: acc.name,
          provider: acc.provider,
          emailVerified: acc.emailVerified,
          role: acc.role,
          isAdmin: acc.isAdmin,
          apiKey: acc.apiKey,
          channelJoined: acc.channelJoined,
          totalRequests: acc.totalRequests,
          passwordHash: hashed,
          lastSeenAt: acc.lastSeenAt || Date.now(),
        });
      }
    } catch {
      res.status(503).json({ error: 'Gagal menyimpan password baru ke database. Silakan coba lagi.' });
      return;
    }
    acc.passwordHash = hashed;
    accountsByEmail.set(acc.email.toLowerCase(), acc);
    for (const k of Array.from(loginFailRate.keys())) {
      if (k.endsWith(`:${acc.email.toLowerCase()}`)) {
        loginFailRate.delete(k);
      }
    }
    addNotification(
      acc.email,
      'Password Akun Diperbarui Admin',
      'Password login akun WahyuDev Tools Anda telah diperbarui oleh Admin/Pemilik. Gunakan password baru tersebut saat login berikutnya.',
      'system'
    );
    flushStoreSync();
    res.json({
      ok: true,
      email: acc.email,
      passwordStatus: 'protected',
      persistedToDb: isSqlConfigured(),
    });
  });

  app.delete('/api/admin/users/:email', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const email = String(req.params.email || '').trim().toLowerCase();
    if (!email || isAdminEmail(email)) {
      res.status(400).json({ error: 'Akun Admin utama tidak dapat dihapus.' });
      return;
    }
    const acc = await resolveExistingAccount(req, email);
    if (!acc) {
      res.status(404).json({ error: 'Akun user tidak ditemukan.' });
      return;
    }
    await purgeAllUserData(acc.email);
    const presence = await computeExactPresenceSnapshot(true);
    res.json({ ok: true, deleted: acc.email, ...(presence ? { presence } : {}) });
  });

  // =========================================================================
  // Vortex Motion — Custom Viral Templates (CapCut & Alight Motion) + Link Resolver
  // =========================================================================
  const CUSTOM_TEMPLATES_SETTING_KEY = 'custom_video_templates';
  const ALLOWED_TEMPLATE_PLATFORMS = new Set(['capcut', 'alight-motion']);
  const ALLOWED_TEMPLATE_CATEGORIES = new Set([
    'Jedag-Jedug',
    'Velocity',
    'Aesthetic',
    'Sinematik',
    'Phonk',
    'Retro VHS',
    'Transisi',
  ]);
  const ALLOWED_MOTION_STYLES = new Set([
    'jedag-jedug',
    'velocity-drift',
    'aesthetic-film',
    'phonk-impact',
    'retro-vhs',
    'cinematic-story',
    'zoom-burst',
    'manga-flash',
  ]);
  const ALLOWED_VIDEO_FILTERS = new Set([
    'none',
    'manga-bw',
    'fuji-film',
    'warm-gold',
    'cool-night',
    'high-contrast',
    'vintage-vhs',
    'crimson-punch',
  ]);

  type ClipMotionPreset =
    | 'zoom-burst'
    | 'whip-left'
    | 'whip-right'
    | 'swing-3d'
    | 'drop-slam'
    | 'beat-pulse'
    | 'pan-ken'
    | 'tiles-bounce';
  type ClipTransitionIn = 'flash' | 'shake' | 'whip' | 'zoom' | 'crossfade' | 'none';

  interface TemplateClipSpec {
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

  interface StoredCustomTemplate {
    id: string;
    title: string;
    platform: 'capcut' | 'alight-motion' | 'tiktok' | 'youtube';
    category: string;
    description: string;
    author: string;
    bpm: number;
    durationSec: number;
    slotCount: number;
    aspectRatio: '9:16' | '1:1' | '16:9';
    motionStyle: string;
    defaultFilter: string;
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
    clipSpecs?: TemplateClipSpec[];
    creatorId?: string;
    creatorUsername?: string;
    isCustom: true;
    trending?: boolean;
    createdAt: number;
  }

  let memoryCustomTemplates: StoredCustomTemplate[] = [];

  async function readCustomTemplates(): Promise<StoredCustomTemplate[]> {
    if (isSqlConfigured()) {
      try {
        const raw = await getAppSetting(CUSTOM_TEMPLATES_SETTING_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            memoryCustomTemplates = parsed.filter(
              (item): item is StoredCustomTemplate =>
                item && typeof item === 'object' && typeof item.id === 'string' && typeof item.title === 'string'
            );
          }
        }
      } catch {
        // fallback to in-memory cache
      }
    }
    return memoryCustomTemplates;
  }

  async function writeCustomTemplates(list: StoredCustomTemplate[]): Promise<void> {
    const trimmed = list.slice(0, 300);
    memoryCustomTemplates = trimmed;
    if (isSqlConfigured()) {
      await setAppSetting(CUSTOM_TEMPLATES_SETTING_KEY, JSON.stringify(trimmed));
    }
  }

  function sanitizeHttpsUrl(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') return '';
      return parsed.toString();
    } catch {
      return '';
    }
  }

  app.get('/api/templates/custom', async (req: Request, res: Response) => {
    const realtimeRequested = req.query?.realtime === '1';
    if (realtimeRequested && Date.now() - lastAutoCreatorSyncMs > 45_000) {
      try {
        const tracked = await readTrackedCreators();
        if (tracked.length > 0) {
          lastAutoCreatorSyncMs = Date.now();
          await syncAllCreatorsProjects({ applyUpdates: true }).catch(() => {});
        }
      } catch {
        // Keep fast catalog read on transient network error
      }
    }
    const list = await readCustomTemplates();
    res.json({ ok: true, templates: list, lastSyncAt: lastAutoCreatorSyncMs || null });
  });

  app.post('/api/admin/templates', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const body = req.body || {};
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 80) : '';
    if (title.length < 3) {
      res.status(400).json({ error: 'Judul template minimal 3 karakter.' });
      return;
    }
    const platform = ALLOWED_TEMPLATE_PLATFORMS.has(body.platform) ? body.platform : 'capcut';
    const category = ALLOWED_TEMPLATE_CATEGORIES.has(body.category) ? body.category : 'Jedag-Jedug';
    const motionStyle = ALLOWED_MOTION_STYLES.has(body.motionStyle) ? body.motionStyle : 'jedag-jedug';
    const defaultFilter = ALLOWED_VIDEO_FILTERS.has(body.defaultFilter)
      ? body.defaultFilter
      : ALLOWED_VIDEO_FILTERS.has(body.filter)
      ? body.filter
      : 'none';
    const aspectRatio =
      body.aspectRatio === '1:1' || body.aspectRatio === '16:9' ? body.aspectRatio : '9:16';
    const slotCount = Math.min(8, Math.max(2, Math.round(Number(body.slotCount ?? body.photoSlots) || 4)));
    const durationSec = Math.min(24, Math.max(6, Math.round(Number(body.durationSec) || 12)));
    const bpm = Math.min(180, Math.max(70, Math.round(Number(body.bpm) || 128)));
    const description =
      typeof body.description === 'string' && body.description.trim()
        ? body.description.trim().slice(0, 220)
        : 'Template viral siap pakai — tinggal ganti pakai fotomu sendiri lalu simpan ke MP4.';
    const author =
      typeof body.author === 'string' && body.author.trim()
        ? body.author.trim().slice(0, 40)
        : 'Admin WahyuDev Tools';
    const sourceUrl = sanitizeHttpsUrl(body.sourceUrl);
    const previewRaw = typeof body.previewImage === 'string' ? body.previewImage.trim() : '';
    const previewImage = previewRaw.startsWith('/src/assets/images/')
      ? previewRaw
      : sanitizeHttpsUrl(previewRaw);
    const defaultOverlayTitle =
      typeof body.defaultOverlayTitle === 'string'
        ? body.defaultOverlayTitle.trim().slice(0, 48)
        : typeof body.defaultTopText === 'string'
        ? body.defaultTopText.trim().slice(0, 48)
        : title.toUpperCase().slice(0, 24);
    const defaultOverlaySubtitle =
      typeof body.defaultOverlaySubtitle === 'string' && body.defaultOverlaySubtitle.trim()
        ? body.defaultOverlaySubtitle.trim().slice(0, 48)
        : 'WAHYUDEV TOOLS';

    const item: StoredCustomTemplate = {
      id: `tpl_custom_${crypto.randomBytes(6).toString('hex')}`,
      title,
      platform,
      category,
      description,
      author,
      bpm,
      durationSec,
      slotCount,
      aspectRatio,
      motionStyle,
      defaultFilter,
      defaultOverlayTitle,
      defaultOverlaySubtitle,
      accentColor: platform === 'alight-motion' ? '#D61F26' : '#0F7B53',
      usesLabel: 'Baru ditambahkan',
      previewImage,
      ...(sourceUrl ? { sourceUrl } : {}),
      isCustom: true,
      trending: true,
      createdAt: Date.now(),
    };

    try {
      const current = await readCustomTemplates();
      const updated = [item, ...current];
      await writeCustomTemplates(updated);
      res.status(201).json({ ok: true, template: item, total: updated.length });
    } catch {
      res.status(503).json({ error: 'Gagal menyimpan template ke database. Coba lagi.' });
    }
  });

  app.delete('/api/admin/templates/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    if (!id || !id.startsWith('tpl_custom_')) {
      res.status(400).json({ error: 'ID template kustom tidak valid.' });
      return;
    }
    try {
      const current = await readCustomTemplates();
      const next = current.filter((t) => t.id !== id);
      if (next.length === current.length) {
        res.status(404).json({ error: 'Template tidak ditemukan.' });
        return;
      }
      await writeCustomTemplates(next);
      res.json({ ok: true, deletedId: id, total: next.length });
    } catch {
      res.status(503).json({ error: 'Gagal menghapus template dari database.' });
    }
  });

  // SSRF-safe allowlist for TikTok / YouTube / CapCut / Alight Motion links & CDNs
  const TIKTOK_HOSTS = new Set([
    'tiktok.com',
    'www.tiktok.com',
    'vm.tiktok.com',
    'vt.tiktok.com',
    'm.tiktok.com',
  ]);
  const YOUTUBE_HOSTS = new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'youtu.be',
  ]);
  const CAPCUT_HOSTS = new Set([
    'capcut.com',
    'www.capcut.com',
    'm.capcut.com',
    'capcut.onelink.me',
  ]);
  const ALIGHT_HOSTS = new Set([
    'alight.link',
    'alightcreative.com',
    'www.alightcreative.com',
    'alightmotion.com',
    'www.alightmotion.com',
  ]);

  const MEDIA_CDN_SUFFIXES = [
    'tiktokcdn.com',
    'tiktokcdn-us.com',
    'tiktokcdn-eu.com',
    'tiktokv.com',
    'tiktok.com',
    'tikwm.com',
    'capcut.com',
    'capcutcdn.com',
    'capcutvod.com',
    'capcutstatic.com',
    'byteoversea.com',
    'ibytedtos.com',
    'ibyteimg.com',
    'ytimg.com',
    'ggpht.com',
    'googleusercontent.com',
    'alightcreative.com',
    'alight.link',
    'alightmotion.com',
  ];

  const BROWSER_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

  function isBlockedPrivateHostname(hostname: string): boolean {
    const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      !h ||
      h === 'localhost' ||
      h.endsWith('.localhost') ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      h === '::1' ||
      h.startsWith('fc') ||
      h.startsWith('fd') ||
      h.startsWith('fe80')
    ) {
      return true;
    }
    const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
    if (ipv4) {
      const a = Number(ipv4[1]);
      const b = Number(ipv4[2]);
      if (
        a === 0 ||
        a === 10 ||
        a === 127 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168)
      ) {
        return true;
      }
    }
    return false;
  }

  function isAllowedPlatformHost(hostname: string): boolean {
    const h = hostname.toLowerCase();
    if (isBlockedPrivateHostname(h)) return false;
    return (
      TIKTOK_HOSTS.has(h) ||
      YOUTUBE_HOSTS.has(h) ||
      CAPCUT_HOSTS.has(h) ||
      ALIGHT_HOSTS.has(h) ||
      h.endsWith('.tiktok.com') ||
      h.endsWith('.capcut.com') ||
      h.endsWith('.alightcreative.com') ||
      h.endsWith('.alight.link')
    );
  }

  function isAllowedMediaHost(hostname: string): boolean {
    const h = hostname.toLowerCase();
    if (isBlockedPrivateHostname(h)) return false;
    return MEDIA_CDN_SUFFIXES.some((s) => h === s || h.endsWith(`.${s}`));
  }

  function computeMediaProxySig(targetUrl: string): string {
    return crypto
      .createHmac('sha256', getSigningSecret())
      .update(`ghm-media:${targetUrl}`)
      .digest('hex')
      .slice(0, 32);
  }

  function signMediaProxyUrl(rawTargetUrl: string): string {
    const cleaned = sanitizeHttpsUrl(rawTargetUrl);
    if (!cleaned) return '';
    try {
      const parsed = new URL(cleaned);
      if (!isAllowedMediaHost(parsed.hostname)) return '';
      const sig = computeMediaProxySig(parsed.toString());
      return `/api/templates/media-proxy?url=${encodeURIComponent(parsed.toString())}&sig=${sig}`;
    } catch {
      return '';
    }
  }

  const ALLOWED_PROXY_CONTENT_TYPES = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
    'audio/mpeg',
    'audio/mp3',
    'audio/mp4',
    'audio/aac',
    'audio/ogg',
    'audio/webm',
    'video/mp4',
    'video/webm',
    'application/octet-stream',
  ];

  app.get('/api/templates/media-proxy', async (req: Request, res: Response) => {
    const rawTarget = typeof req.query?.url === 'string' ? req.query.url : '';
    const sig = typeof req.query?.sig === 'string' ? req.query.sig : '';
    if (!rawTarget || !sig || !/^[a-f0-9]{32}$/i.test(sig)) {
      res.status(400).json({ error: 'Permintaan media tidak valid.' });
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(rawTarget);
    } catch {
      res.status(400).json({ error: 'URL media tidak valid.' });
      return;
    }

    if (parsed.protocol !== 'https:' || !isAllowedMediaHost(parsed.hostname)) {
      res.status(403).json({ error: 'Host media tidak diizinkan.' });
      return;
    }

    const expectedSig = computeMediaProxySig(parsed.toString());
    const sigBuf = Buffer.from(sig.toLowerCase(), 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(403).json({ error: 'Tanda tangan media tidak valid.' });
      return;
    }

    try {
      let currentUrl = parsed.toString();
      let upstream: globalThis.Response | null = null;
      const forwardHeaders: Record<string, string> = {
        'User-Agent': BROWSER_UA,
        Accept: 'image/*,audio/*,video/*;q=0.9,*/*;q=0.5',
      };
      if (typeof req.headers.range === 'string' && /^bytes=\d+-\d*$/.test(req.headers.range)) {
        forwardHeaders.Range = req.headers.range;
      }

      for (let hop = 0; hop < 4; hop += 1) {
        const resp = await fetch(currentUrl, {
          redirect: 'manual',
          signal: AbortSignal.timeout(12000),
          headers: forwardHeaders,
        });
        if (resp.status >= 300 && resp.status < 400) {
          const loc = resp.headers.get('location');
          if (!loc) break;
          const nextParsed = new URL(loc, currentUrl);
          if (nextParsed.protocol !== 'https:' || !isAllowedMediaHost(nextParsed.hostname)) {
            res.status(403).json({ error: 'Redirect media ke host tidak diizinkan.' });
            return;
          }
          currentUrl = nextParsed.toString();
          continue;
        }
        upstream = resp;
        break;
      }

      if (!upstream || !upstream.ok) {
        res.status(upstream?.status || 502).end();
        return;
      }

      const rawType = (upstream.headers.get('content-type') || 'application/octet-stream')
        .split(';')[0]
        .trim()
        .toLowerCase();
      if (!ALLOWED_PROXY_CONTENT_TYPES.includes(rawType)) {
        res.status(415).json({ error: 'Tipe file media tidak didukung.' });
        return;
      }

      const maxBytes = rawType.startsWith('image/') ? 10 * 1024 * 1024 : 25 * 1024 * 1024;
      const declaredLen = Number(upstream.headers.get('content-length') || 0);
      if (declaredLen > maxBytes) {
        res.status(413).json({ error: 'Ukuran media melebihi batas.' });
        return;
      }

      const arrBuf = await upstream.arrayBuffer();
      if (arrBuf.byteLength > maxBytes) {
        res.status(413).json({ error: 'Ukuran media melebihi batas.' });
        return;
      }

      res.status(upstream.status === 206 ? 206 : 200);
      res.setHeader('Content-Type', rawType);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', 'public, max-age=1800');
      const acceptRanges = upstream.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      res.send(Buffer.from(arrBuf));
    } catch {
      res.status(502).end();
    }
  });

  function decodeHtmlEntities(input: string): string {
    return input
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
        const cp = parseInt(hex, 16);
        return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
      })
      .replace(/&#(\d+);/g, (_m, dec) => {
        const cp = parseInt(dec, 10);
        return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
      });
  }

  function extractMetaContent(html: string, keys: string[]): string {
    for (const key of keys) {
      const esc = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re1 = new RegExp(
        `<meta[^>]+(?:property|name)=["']${esc}["'][^>]+content=["']([^"']+)["']`,
        'i'
      );
      const m1 = re1.exec(html);
      if (m1?.[1]) return decodeHtmlEntities(m1[1].trim());
      const re2 = new RegExp(
        `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${esc}["']`,
        'i'
      );
      const m2 = re2.exec(html);
      if (m2?.[1]) return decodeHtmlEntities(m2[1].trim());
    }
    return '';
  }

  async function expandAllowedUrl(
    startUrl: string,
    maxHops = 5
  ): Promise<{ finalUrl: string; htmlSnippet: string; httpStatus: number }> {
    let current = startUrl;
    let htmlSnippet = '';
    let httpStatus = 0;
    for (let i = 0; i < maxHops; i += 1) {
      let parsed: URL;
      try {
        parsed = new URL(current);
      } catch {
        break;
      }
      if (parsed.protocol !== 'https:' || !isAllowedPlatformHost(parsed.hostname)) {
        break;
      }
      try {
        const resp = await fetch(current, {
          redirect: 'manual',
          signal: AbortSignal.timeout(7000),
          headers: {
            'User-Agent': BROWSER_UA,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
          },
        });
        httpStatus = resp.status;
        if (resp.status >= 300 && resp.status < 400) {
          const loc = resp.headers.get('location');
          if (!loc) break;
          const nextUrl = new URL(loc, current);
          if (nextParsedIsGenericMarketingRoot(nextUrl)) {
            break;
          }
          if (nextUrl.protocol === 'https:' && isAllowedPlatformHost(nextUrl.hostname)) {
            current = nextUrl.toString();
            continue;
          }
          break;
        }
        if (resp.ok) {
          const ctype = (resp.headers.get('content-type') || '').toLowerCase();
          if (ctype.includes('text/html') || ctype.includes('xhtml')) {
            htmlSnippet = (await resp.text()).slice(0, 650_000);
          }
        }
        break;
      } catch {
        break;
      }
    }
    return { finalUrl: current, htmlSnippet, httpStatus };
  }

  function nextParsedIsGenericMarketingRoot(u: URL): boolean {
    return (
      u.hostname.toLowerCase().endsWith('tiktok.com') &&
      u.pathname === '/' &&
      u.searchParams.has('gd_label')
    );
  }

  function buildPlatformEffectTags(
    platform: 'tiktok' | 'youtube' | 'capcut' | 'alight-motion',
    motionStyle: string,
    contextText: string,
    capabilities?: string[]
  ): string[] {
    const low = contextText.toLowerCase();
    const tags: string[] = [];

    if (capabilities && capabilities.length > 0) {
      const capMap: Record<string, string> = {
        speed: 'Speed Ramp',
        keyframe: 'Keyframe Motion',
        animation: 'Auto Animasi',
        effect: 'Visual Effect',
        mask: 'Masking Layer',
        pip: 'Overlay / PIP',
        clipping: 'Smart Beat Cut',
      };
      for (const c of capabilities) {
        const mapped = capMap[c.toLowerCase()];
        if (mapped && !tags.includes(mapped)) tags.push(mapped);
      }
    }

    if (tags.length === 0) {
      if (platform === 'capcut') {
        tags.push('Auto Beat Cut', 'Zoom Bounce');
      } else if (platform === 'alight-motion') {
        tags.push('Tile Mirror', 'Cubic Bezier Curve');
      } else if (platform === 'tiktok') {
        tags.push('Sinkron Beat TikTok', 'Auto Cut Transisi');
      } else {
        tags.push('Shorts / YouTube Sync', 'Dynamic Crop');
      }
    }

    if (motionStyle === 'jedag-jedug') tags.push('Jedag-Jedug Flash', 'Bass Punch Shake');
    else if (motionStyle === 'velocity-drift') tags.push('Velocity Time-Remap', '3D Swing Tilt');
    else if (motionStyle === 'phonk-impact') tags.push('Chromatic RGB Split', 'Hard Bass Shake');
    else if (motionStyle === 'aesthetic-film') tags.push('Warm Light Leak', 'Ken Burns Pan');
    else if (motionStyle === 'retro-vhs') tags.push('Scanline VHS', 'Tape Glitch');
    else if (motionStyle === 'cinematic-story') tags.push('Letterbox 2.39:1', 'Soft Crossfade');
    else if (motionStyle === 'zoom-burst') tags.push('Zoom Burst Transisi', 'Motion Snap');
    else if (motionStyle === 'manga-flash') tags.push('Impact Speedline', 'Flash Strobe');

    if (/5mb|xml/i.test(low) && !tags.includes('XML Preset Shake')) {
      tags.push('XML Preset Shake');
    }
    if ((motionStyle === 'jedag-jedug' || motionStyle === 'phonk-impact') && /glow|jj/i.test(low) && !tags.includes('Glow Pulse')) {
      tags.push('Glow Pulse');
    }
    return tags.slice(0, 5);
  }

  function inferAspectRatioFromDims(w?: number, h?: number, ratioStr?: string): '9:16' | '1:1' | '16:9' | undefined {
    const r = (ratioStr || '').trim();
    if (r === '9:16' || r === '1:1' || r === '16:9') return r;
    if (w && h && w > 0 && h > 0) {
      if (Math.abs(w - h) <= Math.min(w, h) * 0.16) return '1:1';
      if (w > h * 1.2) return '16:9';
      return '9:16';
    }
    return undefined;
  }

  function buildTemplateClipSpecs(
    slotCount: number,
    durationSec: number,
    motionStyle: string,
    platform: 'tiktok' | 'youtube' | 'capcut' | 'alight-motion',
    fragmentDurationsSec?: number[]
  ): TemplateClipSpec[] {
    const count = Math.max(2, Math.min(8, Math.round(slotCount)));
    const isAm = platform === 'alight-motion';
    const isCalm = motionStyle === 'aesthetic-film' || motionStyle === 'cinematic-story';
    const isPhonk = motionStyle === 'phonk-impact' || motionStyle === 'jedag-jedug';

    const dynamicPresets: ClipMotionPreset[] = isAm
      ? ['tiles-bounce', 'whip-left', 'swing-3d', 'drop-slam', 'whip-right', 'zoom-burst', 'beat-pulse', 'tiles-bounce']
      : isCalm
        ? ['pan-ken', 'beat-pulse', 'pan-ken', 'swing-3d', 'pan-ken', 'beat-pulse', 'pan-ken', 'swing-3d']
        : ['zoom-burst', 'beat-pulse', 'whip-left', 'drop-slam', 'whip-right', 'tiles-bounce', 'swing-3d', 'zoom-burst'];

    const dynamicTransitions: ClipTransitionIn[] = isCalm
      ? ['crossfade', 'crossfade', 'crossfade', 'crossfade']
      : isAm
        ? ['flash', 'whip', 'shake', 'zoom']
        : ['flash', 'zoom', 'whip', 'shake'];

    // Normalize fragment durations if present from CapCut SSR, else vary realistically (opener -> fast drops -> hold)
    let durations: number[] = [];
    if (fragmentDurationsSec && fragmentDurationsSec.length >= count) {
      const sliced = fragmentDurationsSec.slice(0, count).map((d) => Math.max(0.4, Math.min(8, d)));
      const sum = sliced.reduce((a, b) => a + b, 0) || durationSec;
      const scale = durationSec / sum;
      durations = sliced.map((d) => Math.max(0.4, Math.round(d * scale * 10) / 10));
    } else {
      const rawWeights = Array.from({ length: count }, (_, idx) => {
        if (idx === 0) return isCalm ? 1.15 : 0.72; // punchy opener
        if (idx === count - 1) return 1.25; // outro hold
        return idx % 2 === 1 ? 0.88 : 1.08;
      });
      const totalW = rawWeights.reduce((a, b) => a + b, 0) || count;
      durations = rawWeights.map((w) => Math.max(0.5, Math.round(((durationSec * w) / totalW) * 10) / 10));
    }

    return Array.from({ length: count }, (_, idx) => {
      const motionPreset = dynamicPresets[idx % dynamicPresets.length];
      const transitionIn = dynamicTransitions[idx % dynamicTransitions.length];
      return {
        durationSec: durations[idx] || Math.round((durationSec / count) * 10) / 10,
        motionPreset,
        transitionIn,
        hasMirrorTiles: isCalm ? false : isAm || motionPreset === 'tiles-bounce' || motionPreset === 'whip-left' || motionPreset === 'whip-right',
        hasMotionBlur: !isCalm && (isAm || motionPreset === 'whip-left' || motionPreset === 'whip-right' || motionPreset === 'zoom-burst'),
        hasShake: !isCalm && (isPhonk || transitionIn === 'shake' || motionPreset === 'drop-slam'),
        hasFlash: !isCalm && (transitionIn === 'flash' || idx === 0 || isPhonk),
        hasRgbSplit: !isCalm && (motionStyle === 'phonk-impact' || motionStyle === 'retro-vhs' || (isPhonk && idx % 2 === 0)),
        speedCurve: isCalm ? 'linear' : isAm ? 'velocity' : idx % 2 === 0 ? 'snap' : 'bounce',
      };
    });
  }

  function pickPresetFromTitle(
    title: string,
    platform: 'tiktok' | 'youtube' | 'capcut' | 'alight-motion',
    hints?: {
      durationSec?: number;
      slotCount?: number;
      aspectRatio?: '9:16' | '1:1' | '16:9';
      capabilities?: string[];
      fragmentDurationsSec?: number[];
    }
  ) {
    const low = title.toLowerCase();
    const isWide = platform === 'youtube' && !/short/i.test(low);
    const aspectRatio: '9:16' | '16:9' | '1:1' = hints?.aspectRatio || (isWide ? '16:9' : '9:16');
    const clampDur = (fallback: number) =>
      hints?.durationSec && hints.durationSec >= 4 && hints.durationSec <= 24
        ? Math.round(hints.durationSec)
        : fallback;
    const clampSlots = (fallback: number) =>
      hints?.slotCount && hints.slotCount >= 2 && hints.slotCount <= 8
        ? Math.round(hints.slotCount)
        : fallback;

    let base: {
      category: string;
      motionStyle: string;
      defaultFilter: string;
      bpm: number;
      slotCount: number;
      durationSec: number;
      aspectRatio: '9:16' | '1:1' | '16:9';
      defaultOverlayTitle: string;
      defaultOverlaySubtitle: string;
      beatIntensity: number;
    };

    if (/phonk|sigma|brazil|drift|dark|hard|bass/.test(low)) {
      base = {
        category: 'Phonk',
        motionStyle: 'phonk-impact',
        defaultFilter: 'high-contrast',
        bpm: 138,
        slotCount: clampSlots(4),
        durationSec: clampDur(12),
        aspectRatio,
        defaultOverlayTitle: 'NO MERCY',
        defaultOverlaySubtitle: platform === 'capcut' ? 'CAPCUT PHONK' : 'PHONK EDIT',
        beatIntensity: 1.25,
      };
    } else if (/vhs|retro|90s|analog|vintage|lawas/.test(low)) {
      base = {
        category: 'Retro VHS',
        motionStyle: 'retro-vhs',
        defaultFilter: 'vintage-vhs',
        bpm: 108,
        slotCount: clampSlots(4),
        durationSec: clampDur(12),
        aspectRatio,
        defaultOverlayTitle: 'MIXTAPE ’96',
        defaultOverlaySubtitle: 'REC ● PLAY',
        beatIntensity: 0.85,
      };
    } else if (/aesthetic|film|chill|lofi|senja|mood|kopi|calm|soft/.test(low)) {
      base = {
        category: 'Aesthetic',
        motionStyle: 'aesthetic-film',
        defaultFilter: 'fuji-film',
        bpm: 92,
        slotCount: clampSlots(4),
        durationSec: clampDur(14),
        aspectRatio,
        defaultOverlayTitle: 'Golden Hour',
        defaultOverlaySubtitle: 'Daily Memories',
        beatIntensity: 0.7,
      };
    } else if (/couple|pacar|story|galau|cinta|romantis|bestie|kenangan|cinematic|sinematik|sad/.test(low)) {
      base = {
        category: 'Sinematik',
        motionStyle: 'cinematic-story',
        defaultFilter: 'warm-gold',
        bpm: 88,
        slotCount: clampSlots(4),
        durationSec: clampDur(14),
        aspectRatio,
        defaultOverlayTitle: 'Cerita Kita',
        defaultOverlaySubtitle: 'WAHYUDEV TOOLS',
        beatIntensity: 0.75,
      };
    } else if (/transisi|zoom|swipe|glitch/.test(low)) {
      base = {
        category: 'Transisi',
        motionStyle: 'zoom-burst',
        defaultFilter: 'high-contrast',
        bpm: 126,
        slotCount: clampSlots(5),
        durationSec: clampDur(12),
        aspectRatio,
        defaultOverlayTitle: 'TRANSITION',
        defaultOverlaySubtitle: platform === 'capcut' ? 'CAPCUT SYNC' : 'AUTO BEAT',
        beatIntensity: 1.05,
      };
    } else if (/velocity|smooth|slowmo|5mb|xml|alight|shake|preset|prst|kane/.test(low) || platform === 'alight-motion') {
      base = {
        category: 'Velocity',
        motionStyle: platform === 'alight-motion' && /kane|jj|jedag|jedug|beat/.test(low) ? 'jedag-jedug' : 'velocity-drift',
        defaultFilter: 'none',
        bpm: 128,
        slotCount: clampSlots(4),
        durationSec: clampDur(12),
        aspectRatio,
        defaultOverlayTitle: platform === 'alight-motion' ? 'ALIGHT MOTION' : 'VELOCITY',
        defaultOverlaySubtitle: platform === 'alight-motion' ? 'ALIGHT MOTION' : 'CAPCUT SYNC',
        beatIntensity: 1.0,
      };
    } else {
      base = {
        category: 'Jedag-Jedug',
        motionStyle: 'jedag-jedug',
        defaultFilter: 'none',
        bpm: 130,
        slotCount: clampSlots(4),
        durationSec: clampDur(12),
        aspectRatio,
        defaultOverlayTitle: 'DROP BEAT',
        defaultOverlaySubtitle: platform === 'capcut' ? 'TEMPLATE CAPCUT' : 'VIRAL EDITION',
        beatIntensity: 1.1,
      };
    }

    return {
      ...base,
      effectTags: buildPlatformEffectTags(platform, base.motionStyle, title, hints?.capabilities),
      clipSpecs: buildTemplateClipSpecs(
        base.slotCount,
        base.durationSec,
        base.motionStyle,
        platform,
        hints?.fragmentDurationsSec
      ),
    };
  }

  function extractYouTubeId(parsed: URL): string | null {
    if (parsed.hostname === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const v = parsed.searchParams.get('v') || '';
    if (/^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    const parts = parsed.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
      return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
    }
    return null;
  }

  // =========================================================================
  // Vortex Motion — Strict Link Detection (CapCut Templates & Alight Motion Presets Only)
  // =========================================================================
  const publicSubmitRate = new Map<string, number[]>();

  async function resolvePublicTemplateMeta(
    rawUrl: string,
    preferredPlatform: 'auto' | 'capcut' | 'alight-motion' = 'auto',
    allowEmbeddedFollow = true
  ): Promise<
    | {
        ok: true;
        platform: 'capcut' | 'alight-motion';
        title: string;
        author: string;
        thumbnailUrl: string;
        originalUrl: string;
        musicTitle?: string;
        previewAudioUrl?: string;
        referenceVideoUrl?: string;
        usesLabel?: string;
        engineBadge: string;
        detectedReason: string;
        suggestedPreset: ReturnType<typeof pickPresetFromTitle>;
      }
    | { ok: false; error: string }
  > {
    const trimmed = rawUrl.trim();
    if (!trimmed || trimmed.length > 500) {
      return { ok: false, error: 'Tempel tautan Template CapCut atau Preset Alight Motion yang valid.' };
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return { ok: false, error: 'Format tautan tidak valid. Pastikan diawali https://.' };
    }
    if (parsed.protocol !== 'https:' || !isAllowedPlatformHost(parsed.hostname)) {
      return {
        ok: false,
        error: 'Link tidak terdeteksi Preset Alight Motion ataupun Template CapCut sehingga tidak dapat digunakan.',
      };
    }

    const host = parsed.hostname.toLowerCase();
    const isTikTok = TIKTOK_HOSTS.has(host) || host.endsWith('.tiktok.com');
    const isYouTube = YOUTUBE_HOSTS.has(host);
    const isCapCut = CAPCUT_HOSTS.has(host) || host.endsWith('.capcut.com');
    const isAlight =
      ALIGHT_HOSTS.has(host) ||
      host.endsWith('.alightcreative.com') ||
      host.endsWith('.alight.link');

    // Step 1: Expand short redirect URLs safely (vt.tiktok.com, capcut.com/t, alight.link, etc.)
    const { finalUrl, htmlSnippet, httpStatus } = await expandAllowedUrl(parsed.toString());
    let canonicalParsed = parsed;
    try {
      const candidate = new URL(finalUrl);
      if (candidate.protocol === 'https:' && isAllowedPlatformHost(candidate.hostname)) {
        canonicalParsed = candidate;
      }
    } catch {
      // Keep original parsed URL
    }

    const canonicalCleanUrl = (() => {
      if (isYouTube) return canonicalParsed.toString();
      if (canonicalParsed.hostname.includes('tiktok.com') && canonicalParsed.pathname.includes('/video/')) {
        return `${canonicalParsed.origin}${canonicalParsed.pathname}`;
      }
      if (canonicalParsed.hostname.includes('capcut.com') && canonicalParsed.pathname.includes('/template-detail/')) {
        return `${canonicalParsed.origin}${canonicalParsed.pathname}`;
      }
      return canonicalParsed.toString();
    })();

    const finalHost = canonicalParsed.hostname.toLowerCase();
    let effectivePlatform: 'capcut' | 'alight-motion' | 'tiktok' | 'youtube' =
      isCapCut || finalHost.includes('capcut.com')
        ? 'capcut'
        : isAlight || finalHost.includes('alight')
          ? 'alight-motion'
          : isYouTube
            ? 'youtube'
            : 'tiktok';

    let title = '';
    let author = '';
    let rawCoverUrl = '';
    let rawAudioUrl = '';
    let rawVideoUrl = '';
    let musicTitle = '';
    let usesLabel = '';
    let detectedDuration: number | undefined;
    let detectedSlots: number | undefined;
    let detectedAspectRatio: '9:16' | '1:1' | '16:9' | undefined;
    let detectedCapabilities: string[] | undefined;
    let fragmentDurationsSec: number[] | undefined;
    let contextSignals = '';
    let detectedReason = '';

    const extractEmbeddedCapCutOrAmUrl = (textBlob: string): string => {
      if (!textBlob) return '';
      const unescaped = textBlob.replace(/\\u002F/gi, '/').replace(/\\\//g, '/');
      if (preferredPlatform !== 'alight-motion') {
        const ccMatch = /https:\/\/(?:www\.)?capcut\.com\/(?:t|template-detail)\/[a-zA-Z0-9_-]{4,}(?:\/[a-zA-Z0-9_-]+)?/i.exec(unescaped);
        if (ccMatch?.[0]) return ccMatch[0];
      }
      if (preferredPlatform !== 'capcut') {
        const amMatch = /https:\/\/(?:alight\.link|alightcreative\.com\/am\/share)\/[a-zA-Z0-9_-]{4,}/i.exec(unescaped);
        if (amMatch?.[0]) return amMatch[0];
      }
      return '';
    };

    if (effectivePlatform === 'tiktok') {
      const [tikwmRes, oembedRes] = await Promise.allSettled([
        fetch(`https://www.tikwm.com/api/?url=${encodeURIComponent(canonicalCleanUrl)}`, {
          signal: AbortSignal.timeout(7500),
          headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
        }).then((r) => (r.ok ? r.json() : null)),
        fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(canonicalCleanUrl)}`, {
          signal: AbortSignal.timeout(6500),
          headers: { Accept: 'application/json' },
        }).then((r) => (r.ok ? r.json() : null)),
      ]);

      if (tikwmRes.status === 'fulfilled' && tikwmRes.value && typeof tikwmRes.value === 'object') {
        const tw = tikwmRes.value as { code?: number; data?: Record<string, unknown> };
        if (tw.code === 0 && tw.data) {
          const d = tw.data;
          if (typeof d.title === 'string' && d.title.trim()) {
            title = d.title.trim().slice(0, 140);
          }
          const authorObj = (d.author || {}) as Record<string, unknown>;
          const uniqueId = typeof authorObj.unique_id === 'string' ? authorObj.unique_id.trim() : '';
          const nick = typeof authorObj.nickname === 'string' ? authorObj.nickname.trim() : '';
          if (uniqueId) {
            author = nick && nick.toLowerCase() !== uniqueId.toLowerCase()
              ? `${nick} (@${uniqueId})`.slice(0, 56)
              : `@${uniqueId}`.slice(0, 56);
          } else if (nick) {
            author = nick.slice(0, 50);
          }

          if (typeof d.cover === 'string') rawCoverUrl = sanitizeHttpsUrl(d.cover);
          if (!rawCoverUrl && typeof d.origin_cover === 'string') rawCoverUrl = sanitizeHttpsUrl(d.origin_cover);
          if (!rawCoverUrl && typeof d.ai_dynamic_cover === 'string') rawCoverUrl = sanitizeHttpsUrl(d.ai_dynamic_cover);

          if (typeof d.duration === 'number' && d.duration >= 4) {
            detectedDuration = Math.min(24, Math.max(6, Math.round(d.duration)));
          }
          if (Array.isArray(d.images) && d.images.length >= 2) {
            detectedSlots = Math.min(8, d.images.length);
          }
          const w = typeof d.width === 'number' ? d.width : 0;
          const h = typeof d.height === 'number' ? d.height : 0;
          detectedAspectRatio = inferAspectRatioFromDims(w, h);

          const musicInfo = (d.music_info || {}) as Record<string, unknown>;
          const mTitle = typeof musicInfo.title === 'string' ? musicInfo.title.trim() : '';
          const mAuthor = typeof musicInfo.author === 'string' ? musicInfo.author.trim() : '';
          if (mTitle) {
            musicTitle = mAuthor && !mTitle.toLowerCase().includes(mAuthor.toLowerCase())
              ? `${mTitle} · ${mAuthor}`.slice(0, 72)
              : mTitle.slice(0, 72);
          }
          if (typeof d.music === 'string') rawAudioUrl = sanitizeHttpsUrl(d.music);
          if (!rawAudioUrl && typeof musicInfo.play === 'string') rawAudioUrl = sanitizeHttpsUrl(musicInfo.play);
          if (typeof d.play === 'string') rawVideoUrl = sanitizeHttpsUrl(d.play);

          const anchorText = [
            typeof d.anchors === 'string' ? d.anchors : JSON.stringify(d.anchors || ''),
            typeof d.anchors_extras === 'string' ? d.anchors_extras : JSON.stringify(d.anchors_extras || ''),
          ].join(' ');
          contextSignals = `${title} ${musicTitle} ${anchorText}`;
        }
      }

      if (oembedRes.status === 'fulfilled' && oembedRes.value && typeof oembedRes.value === 'object') {
        const oe = oembedRes.value as Record<string, unknown>;
        if (!title && typeof oe.title === 'string' && oe.title.trim()) {
          title = oe.title.trim().slice(0, 140);
        }
        if (!author) {
          const aName = typeof oe.author_name === 'string' ? oe.author_name.trim() : '';
          const aUnique = typeof oe.author_unique_id === 'string' ? oe.author_unique_id.trim() : '';
          if (aUnique) author = aName ? `${aName} (@${aUnique})`.slice(0, 56) : `@${aUnique}`;
          else if (aName) author = aName.slice(0, 50);
        }
        if (!rawCoverUrl && typeof oe.thumbnail_url === 'string') {
          rawCoverUrl = sanitizeHttpsUrl(oe.thumbnail_url);
        }
        if (!detectedAspectRatio && typeof oe.thumbnail_width === 'number' && typeof oe.thumbnail_height === 'number') {
          detectedAspectRatio = inferAspectRatioFromDims(oe.thumbnail_width, oe.thumbnail_height);
        }
      }

      if ((!title || !rawCoverUrl) && htmlSnippet) {
        if (!title) {
          const ogTitle = extractMetaContent(htmlSnippet, ['og:title', 'twitter:title', 'description']);
          if (ogTitle && !/^tiktok/i.test(ogTitle)) title = ogTitle.slice(0, 140);
        }
        if (!rawCoverUrl) {
          const ogImg = extractMetaContent(htmlSnippet, ['og:image', 'twitter:image']);
          if (ogImg) rawCoverUrl = sanitizeHttpsUrl(ogImg);
        }
        const descJson = /"desc"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(htmlSnippet)?.[1];
        if (!title && descJson) {
          try {
            title = JSON.parse(`"${descJson}"`).slice(0, 140);
          } catch {
            title = descJson.slice(0, 140);
          }
        }
        const coverJson = /"cover"\s*:\s*"((?:https?:\\\/\\\/|https?:\/\/)[^"]+)"/.exec(htmlSnippet)?.[1];
        if (!rawCoverUrl && coverJson) {
          rawCoverUrl = sanitizeHttpsUrl(coverJson.replace(/\\u002F/gi, '/').replace(/\\\//g, '/'));
        }
      }

      // If TikTok post embeds an actual CapCut or Alight Motion share URL, follow it once for authentic clip timings!
      const embeddedUrl = allowEmbeddedFollow
        ? extractEmbeddedCapCutOrAmUrl(`${contextSignals} ${htmlSnippet.slice(0, 24000)}`)
        : '';
      if (embeddedUrl) {
        const deep = await resolvePublicTemplateMeta(embeddedUrl, preferredPlatform, false);
        if (deep.ok) {
          const fallbackThumb = signMediaProxyUrl(rawCoverUrl) || rawCoverUrl;
          const fallbackAudio = signMediaProxyUrl(rawAudioUrl);
          return {
            ...deep,
            thumbnailUrl: deep.thumbnailUrl || fallbackThumb,
            previewAudioUrl: deep.previewAudioUrl || fallbackAudio || undefined,
            musicTitle: deep.musicTitle || musicTitle || undefined,
            detectedReason: `${deep.detectedReason} (Tautan asli terdeteksi otomatis dari video TikTok)`,
          };
        }
      }

      // Strict classification: MUST detect CapCut Template OR Alight Motion Preset
      const combinedLower = `${title} ${contextSignals} ${htmlSnippet.slice(0, 12000)}`.toLowerCase();
      const hasCapCutSignal =
        /capcut\.com|capcut\s*·\s*try this template|capcut_template|#capcut|#templatecapcut|template\s+capcut|pakai\s+template\s+capcut|template\s*cc/.test(
          combinedLower
        );
      const hasAlightSignal =
        /alight\.link|alightcreative\.com|alight\s*motion|alightmotion|#5mbpreset|#xmlpreset|5mbpreset|xmlpreset|#presetam|preset\s*5mb|preset\s*xml|preset\s*am|\bam\s*preset\b|\b\w*prst\b|#\w*preset/.test(
          combinedLower
        );

      if (preferredPlatform === 'capcut' && !hasCapCutSignal) {
        return {
          ok: false,
          error:
            'Link tidak terdeteksi mengandung Template CapCut sehingga tidak dapat digunakan.',
        };
      }
      if (preferredPlatform === 'alight-motion' && !hasAlightSignal) {
        return {
          ok: false,
          error:
            'Link tidak terdeteksi mengandung Preset Alight Motion sehingga tidak dapat digunakan.',
        };
      }

      if (hasCapCutSignal && preferredPlatform !== 'alight-motion') {
        effectivePlatform = 'capcut';
        detectedReason = 'Template CapCut terdeteksi — slot foto, rasio, durasi & audio otomatis ikut.';
      } else if (hasAlightSignal && preferredPlatform !== 'capcut') {
        effectivePlatform = 'alight-motion';
        detectedReason =
          'Preset Alight Motion terdeteksi — slot foto, rasio, kurva gerak & audio otomatis ikut.';
      } else {
        return {
          ok: false,
          error:
            'Link tidak terdeteksi mengandung Preset Alight Motion ataupun Template CapCut, sehingga tidak dapat digunakan.',
        };
      }

      if (!author) {
        const handleMatch = /\/@([a-zA-Z0-9._]{2,32})/.exec(canonicalParsed.pathname);
        if (handleMatch) author = `@${handleMatch[1]}`;
      }
      if (!title) {
        title =
          effectivePlatform === 'alight-motion'
            ? `Preset Alight Motion ${author || 'Viral'}`
            : `Template CapCut ${author || 'Viral'}`;
      }
      if (!author) author = 'Kreator Preset';
    } else if (effectivePlatform === 'youtube') {
      const ytId = extractYouTubeId(canonicalParsed);
      if (!ytId) {
        return {
          ok: false,
          error: 'Link YouTube tidak valid atau tidak terdeteksi mengandung Preset Alight Motion / Template CapCut.',
        };
      }
      rawCoverUrl = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
      try {
        const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalCleanUrl)}&format=json`;
        const upstream = await fetch(oembedUrl, {
          signal: AbortSignal.timeout(7000),
          headers: { Accept: 'application/json' },
        });
        if (upstream.ok) {
          const data = (await upstream.json()) as Record<string, unknown>;
          if (typeof data.title === 'string') title = data.title.trim().slice(0, 120);
          if (typeof data.author_name === 'string') author = data.author_name.trim().slice(0, 50);
          if (typeof data.thumbnail_url === 'string') {
            const thumb = sanitizeHttpsUrl(data.thumbnail_url);
            if (thumb) rawCoverUrl = thumb;
          }
          if (typeof data.width === 'number' && typeof data.height === 'number') {
            detectedAspectRatio = inferAspectRatioFromDims(data.width, data.height);
          }
        }
      } catch {
        // Fallback to ytId thumbnail + HTML meta
      }
      if (!title && htmlSnippet) {
        title = extractMetaContent(htmlSnippet, ['og:title', 'twitter:title']).slice(0, 120);
      }
      const ytDescMeta = htmlSnippet ? extractMetaContent(htmlSnippet, ['og:description', 'description']) : '';
      const ytShortDesc = /"shortDescription"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(htmlSnippet)?.[1] || '';

      const embeddedUrl = allowEmbeddedFollow
        ? extractEmbeddedCapCutOrAmUrl(`${ytDescMeta} ${ytShortDesc} ${htmlSnippet.slice(0, 24000)}`)
        : '';
      if (embeddedUrl) {
        const deep = await resolvePublicTemplateMeta(embeddedUrl, preferredPlatform, false);
        if (deep.ok) {
          const fallbackThumb = signMediaProxyUrl(rawCoverUrl) || rawCoverUrl;
          return {
            ...deep,
            thumbnailUrl: deep.thumbnailUrl || fallbackThumb,
            detectedReason: `${deep.detectedReason} (Tautan asli terdeteksi dari deskripsi YouTube)`,
          };
        }
      }

      const ytLow = `${title} ${ytDescMeta} ${ytShortDesc}`.toLowerCase();
      const ytHasAm = /alight\.link|alightcreative\.com|alight\s*motion|alightmotion|5mb\s*preset|xml\s*preset|preset\s*am|\bam\s*preset\b|\b\w*prst\b/i.test(ytLow);
      const ytHasCapCut = /capcut\.com|template\s*capcut|capcut\s*template|template\s*cc/i.test(ytLow);

      if (preferredPlatform === 'capcut' && !ytHasCapCut) {
        return {
          ok: false,
          error: 'Link tidak terdeteksi mengandung Template CapCut sehingga tidak dapat digunakan.',
        };
      }
      if (preferredPlatform === 'alight-motion' && !ytHasAm) {
        return {
          ok: false,
          error: 'Link tidak terdeteksi mengandung Preset Alight Motion sehingga tidak dapat digunakan.',
        };
      }

      if (ytHasAm && preferredPlatform !== 'capcut') {
        effectivePlatform = 'alight-motion';
        detectedReason = 'Preset Alight Motion terdeteksi — rasio & kurva gerak otomatis disesuaikan.';
      } else if (ytHasCapCut && preferredPlatform !== 'alight-motion') {
        effectivePlatform = 'capcut';
        detectedReason = 'Template CapCut terdeteksi — rasio & gaya gerak otomatis disesuaikan.';
      } else {
        return {
          ok: false,
          error:
            'Link tidak terdeteksi mengandung Preset Alight Motion ataupun Template CapCut, sehingga tidak dapat digunakan.',
        };
      }
      if (!title) {
        title = effectivePlatform === 'alight-motion' ? 'Preset Alight Motion' : 'Template CapCut';
      }
      if (!author) author = 'Creator Preset';
    } else if (effectivePlatform === 'capcut') {
      if (preferredPlatform === 'alight-motion') {
        return {
          ok: false,
          error: 'Tautan ini adalah Template CapCut, bukan Preset Alight Motion.',
        };
      }
      const pathLower = canonicalParsed.pathname.toLowerCase();
      const hasTemplatePath =
        pathLower.includes('/template-detail/') ||
        pathLower.includes('/t/') ||
        canonicalParsed.searchParams.has('template_id');
      const hasTemplateDetailJson = htmlSnippet.includes('"templateDetail":');

      if ((!hasTemplatePath && !hasTemplateDetailJson) || (httpStatus >= 400 && !hasTemplateDetailJson)) {
        return {
          ok: false,
          error: 'Link CapCut ini bukan tautan Template CapCut yang aktif sehingga tidak dapat digunakan.',
        };
      }

      if (htmlSnippet) {
        const unescapeCapCutUrl = (u: string) =>
          sanitizeHttpsUrl(u.replace(/\\u002F/gi, '/').replace(/\\\//g, '/').replace(/&amp;/gi, '&'));

        const decodeJsonText = (raw: string) => {
          try {
            return decodeHtmlEntities(JSON.parse(`"${raw.replace(/"/g, '\\"')}"`));
          } catch {
            return decodeHtmlEntities(raw.replace(/\\u002F/gi, '/').replace(/\\\//g, '/'));
          }
        };

        const templateIdMatch = /(\d{15,22})/.exec(canonicalParsed.pathname);
        const targetId = templateIdMatch?.[1] || '';
        const tdPos = htmlSnippet.indexOf('"templateDetail":');
        const tdTail = tdPos >= 0 ? htmlSnippet.slice(tdPos) : htmlSnippet;
        const idPos = targetId ? tdTail.indexOf(`"${targetId}"`) : -1;
        const detailSlice =
          idPos >= 0
            ? tdTail.slice(Math.max(0, idPos - 400), idPos + 4500)
            : tdTail.slice(0, 7500);

        const ogTitle = extractMetaContent(htmlSnippet, ['og:title', 'twitter:title']);
        const ogDesc = extractMetaContent(htmlSnippet, ['og:description', 'description']);
        const ogImg = extractMetaContent(htmlSnippet, ['og:image', 'twitter:image']);
        const jsonTitle = /"title"\s*:\s*"([^"]{2,120})"/i.exec(detailSlice)?.[1]
          || /"structuredData"\s*:\s*\{"name"\s*:\s*"([^"]{2,120})"/i.exec(htmlSnippet)?.[1];
        if (jsonTitle) {
          title = decodeJsonText(jsonTitle.trim()).slice(0, 120);
        } else if (ogTitle) {
          title = decodeJsonText(
            ogTitle
              .replace(/^CapCut\s*template:\s*/i, '')
              .replace(/\s*\|\s*CapCut.*$/i, '')
              .trim()
          ).slice(0, 120);
        }

        const coverMatch = /"(?:coverUrl|cover_url|thumbnailUrl)"\s*:\s*"(https?:[^"]+)"/.exec(detailSlice);
        if (coverMatch?.[1]) {
          rawCoverUrl = unescapeCapCutUrl(coverMatch[1]);
        }
        if (!rawCoverUrl && ogImg) rawCoverUrl = sanitizeHttpsUrl(ogImg);

        const videoMatch = /"(?:videoUrl|video_url|contentUrl|play_url)"\s*:\s*"(https?:[^"]+)"/.exec(detailSlice);
        if (videoMatch?.[1]) {
          rawVideoUrl = unescapeCapCutUrl(videoMatch[1]);
        }
        const musicMatch = /"(?:musicUrl|music_url|audioUrl)"\s*:\s*"(https?:[^"]+)"/.exec(detailSlice);
        if (musicMatch?.[1]) {
          rawAudioUrl = unescapeCapCutUrl(musicMatch[1]);
        } else if (rawVideoUrl) {
          rawAudioUrl = rawVideoUrl;
        }

        const authorObjMatch =
          /"(?:author|creator)"\s*:\s*\{"name"\s*:\s*"([^"]{1,56})"/i.exec(detailSlice) ||
          /"(?:nick_name|author_name|creator_name)"\s*:\s*"([^"]{1,48})"/i.exec(detailSlice);
        if (authorObjMatch?.[1]) author = decodeJsonText(authorObjMatch[1].trim());

        const clipMatch = /"(?:segmentAmount|clip_count|fragment_count|slot_count)"\s*:\s*([1-9]\d*)/.exec(detailSlice);
        if (clipMatch?.[1]) {
          const c = Number(clipMatch[1]);
          if (c >= 2 && c <= 8) detectedSlots = c;
        }
        // Parse authentic per-fragment durations (ms) if present in CapCut SSR fragment list
        const fragSection = /"(?:fragments|segments|clipInfo)"\s*:\s*\[([^\]]{10,2400})\]/.exec(detailSlice)?.[1] || '';
        if (fragSection) {
          const fragDurs = Array.from(fragSection.matchAll(/"duration"\s*:\s*(\d{2,6})/g))
            .map((m) => {
              const raw = Number(m[1]);
              return raw > 100 ? raw / 1000 : raw;
            })
            .filter((sec) => sec >= 0.25 && sec <= 12);
          if (fragDurs.length >= 2) {
            fragmentDurationsSec = fragDurs.slice(0, 8);
            if (!detectedSlots) detectedSlots = fragmentDurationsSec.length;
          }
        }

        const durMatch = /"(?:templateDuration|duration|video_duration)"\s*:\s*([1-9]\d*)/.exec(detailSlice);
        if (durMatch?.[1]) {
          let d = Number(durMatch[1]);
          if (d > 1000) d = Math.round(d / 1000);
          if (d >= 4 && d <= 24) detectedDuration = d;
        }
        const wMatch = /"videoWidth"\s*:\s*(\d+)/.exec(detailSlice);
        const hMatch = /"videoHeight"\s*:\s*(\d+)/.exec(detailSlice);
        const ratioMatch = /"videoRatio"\s*:\s*"([^"]+)"/.exec(detailSlice);
        detectedAspectRatio = inferAspectRatioFromDims(
          wMatch?.[1] ? Number(wMatch[1]) : undefined,
          hMatch?.[1] ? Number(hMatch[1]) : undefined,
          ratioMatch?.[1]
        );

        const capMatch = /"capabilityName"\s*:\s*\[([^\]]*)\]/.exec(detailSlice);
        if (capMatch?.[1]) {
          const caps = Array.from(capMatch[1].matchAll(/"([a-zA-Z0-9_-]+)"/g)).map((x) => x[1]);
          if (caps.length > 0) detectedCapabilities = caps;
        }

        const usageMatch = /"(?:usageAmount|useCount|usage_amount)"\s*:\s*(\d+)/.exec(detailSlice);
        if (usageMatch?.[1]) {
          const u = Number(usageMatch[1]);
          if (u >= 1000) usesLabel = `${(u / 1000).toFixed(1).replace(/\.0$/, '')}K dipakai`;
          else if (u > 0) usesLabel = `${u} dipakai`;
        }

        if (title) musicTitle = `Audio Template · ${title.slice(0, 40)}`;
        const descJson = /"desc"\s*:\s*"([^"]{0,160})"/.exec(detailSlice)?.[1] || '';
        contextSignals = `${title} ${ogDesc} ${decodeJsonText(descJson)}`;
      }
      if (!title) {
        const segments = canonicalParsed.pathname.split('/').filter(Boolean);
        const maybeSlug = segments.find((s) => !/^\d+$/.test(s) && s !== 'template-detail' && s !== 't') || '';
        title = maybeSlug
          ? `CapCut · ${decodeURIComponent(maybeSlug).replace(/[-_]+/g, ' ').slice(0, 60)}`
          : 'Template CapCut';
      }
      if (!author) author = 'Creator CapCut';
      detectedReason = `Template CapCut asli (${detectedSlots || 4} slot foto · ${detectedDuration || 12}s · ${detectedAspectRatio || '9:16'})`;
    } else {
      // Alight Motion
      if (preferredPlatform === 'capcut') {
        return {
          ok: false,
          error: 'Tautan ini adalah Preset Alight Motion, bukan Template CapCut.',
        };
      }
      const amSegments = canonicalParsed.pathname.split('/').filter(Boolean);
      const genericAmPages = new Set(['pricing', 'download', 'faq', 'about', 'blog', 'terms', 'privacy', 'support', 'features']);
      const isGenericAmHome =
        amSegments.length === 0 || (amSegments.length === 1 && genericAmPages.has(amSegments[0].toLowerCase()));
      if (isGenericAmHome || (httpStatus >= 400 && !htmlSnippet.includes('<scene'))) {
        return {
          ok: false,
          error: 'Link Alight Motion ini bukan tautan Preset / Proyek AM yang valid sehingga tidak dapat digunakan.',
        };
      }

      if (htmlSnippet) {
        const ogTitle = extractMetaContent(htmlSnippet, ['og:title', 'twitter:title']);
        const ogDesc = extractMetaContent(htmlSnippet, ['og:description', 'description']);
        const ogImg = extractMetaContent(htmlSnippet, ['og:image', 'twitter:image']);
        if (ogTitle && !/^alight motion$/i.test(ogTitle)) {
          title = ogTitle.replace(/\s*\|\s*Alight.*$/i, '').trim().slice(0, 120);
        }
        if (ogImg) rawCoverUrl = sanitizeHttpsUrl(ogImg);
        const authorMatch = /"(?:author|creator|username)"\s*:\s*"([^"]{2,48})"/.exec(htmlSnippet);
        if (authorMatch?.[1]) author = authorMatch[1].trim();
        const sceneMatch = /<scene\b([^>]{0,500})>/i.exec(htmlSnippet);
        if (sceneMatch?.[1]) {
          const totalTimeMs = Number(/totalTime=["'](\d+)["']/i.exec(sceneMatch[1])?.[1] || 0);
          const sw = Number(/width=["'](\d+)["']/i.exec(sceneMatch[1])?.[1] || 0);
          const sh = Number(/height=["'](\d+)["']/i.exec(sceneMatch[1])?.[1] || 0);
          if (totalTimeMs >= 3000) {
            detectedDuration = Math.min(24, Math.max(6, Math.round(totalTimeMs / 1000)));
          }
          if (sw > 0 && sh > 0) {
            detectedAspectRatio = inferAspectRatioFromDims(sw, sh);
          }
        }
        contextSignals = `${title} ${ogDesc}`;
      }
      if (!title) {
        const slug = amSegments[amSegments.length - 1] || '';
        title = slug ? `Alight Motion · ${slug.slice(0, 24)}` : 'Alight Motion';
      }
      if (!author) author = 'Creator Alight Motion';
      detectedReason =
        `Alight Motion asli (${detectedSlots || 4} slot · ${detectedAspectRatio || '9:16'}) — tinggal masukkan fotomu.`;
    }

    const proxiedCover = signMediaProxyUrl(rawCoverUrl) || rawCoverUrl;
    const proxiedAudio = signMediaProxyUrl(rawAudioUrl);
    const proxiedVideo = signMediaProxyUrl(rawVideoUrl);

    const suggestedPreset = pickPresetFromTitle(
      `${title} ${contextSignals}`,
      effectivePlatform,
      {
        durationSec: detectedDuration,
        slotCount: detectedSlots,
        aspectRatio: detectedAspectRatio,
        capabilities: detectedCapabilities,
        fragmentDurationsSec,
      }
    );

    const engineBadge =
      effectivePlatform === 'capcut' ? 'CapCut Engine' : 'Alight Motion Engine';

    return {
      ok: true,
      platform: effectivePlatform,
      title: title.slice(0, 80),
      author: author.slice(0, 56),
      thumbnailUrl: proxiedCover,
      originalUrl: canonicalCleanUrl,
      ...(musicTitle ? { musicTitle } : {}),
      ...(proxiedAudio ? { previewAudioUrl: proxiedAudio } : {}),
      ...(proxiedVideo ? { referenceVideoUrl: proxiedVideo } : {}),
      ...(usesLabel ? { usesLabel } : {}),
      engineBadge,
      detectedReason,
      suggestedPreset,
    };
  }

  app.post('/api/templates/resolve-link', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const prefRaw = typeof req.body?.preferredPlatform === 'string' ? req.body.preferredPlatform : 'auto';
    const preferredPlatform: 'auto' | 'capcut' | 'alight-motion' =
      prefRaw === 'capcut' || prefRaw === 'alight-motion' ? prefRaw : 'auto';
    const resolved = await resolvePublicTemplateMeta(rawUrl, preferredPlatform);
    if (!resolved.ok) {
      res.status(400).json({ error: resolved.error });
      return;
    }
    res.json(resolved);
  });

  app.post('/api/templates/search-presets', async (req: Request, res: Response) => {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 80) : '';
    const platformRaw = typeof req.body?.platform === 'string' ? req.body.platform : 'capcut';
    const targetPlatform: 'capcut' | 'alight-motion' =
      platformRaw === 'alight-motion' ? 'alight-motion' : 'capcut';
    const qLow = query.toLowerCase();

    const results: Array<{
      id: string;
      title: string;
      platform: 'capcut' | 'alight-motion';
      category: string;
      description: string;
      author: string;
      bpm: number;
      durationSec: number;
      slotCount: number;
      aspectRatio: '9:16' | '1:1' | '16:9';
      motionStyle: string;
      defaultFilter: string;
      defaultOverlayTitle: string;
      defaultOverlaySubtitle: string;
      accentColor: string;
      usesLabel: string;
      previewImage: string;
      sourceUrl: string;
      musicTitle?: string;
      previewAudioUrl?: string;
      effectTags?: string[];
      engineBadge?: string;
      detectedReason?: string;
      defaultBeatIntensity?: number;
      clipSpecs?: TemplateClipSpec[];
    }> = [];

    const seenUrls = new Set<string>();

    // 1. Real templates/presets already synced by Creator or Public Editors
    try {
      const catalog = await readCustomTemplates();
      const filtered = catalog.filter((item) => {
        if (item.platform !== targetPlatform) return false;
        if (!qLow) return true;
        return `${item.title} ${item.author} ${item.category} ${item.description}`.toLowerCase().includes(qLow);
      });
      for (const item of filtered.slice(0, 8)) {
        const key = (item.sourceUrl || item.id).toLowerCase();
        if (seenUrls.has(key)) continue;
        seenUrls.add(key);
        results.push({
          id: item.id,
          title: item.title,
          platform: targetPlatform,
          category: item.category,
          description: item.description,
          author: item.author,
          bpm: item.bpm,
          durationSec: item.durationSec,
          slotCount: item.slotCount,
          aspectRatio: item.aspectRatio,
          motionStyle: item.motionStyle,
          defaultFilter: item.defaultFilter,
          defaultOverlayTitle: item.defaultOverlayTitle,
          defaultOverlaySubtitle: item.defaultOverlaySubtitle,
          accentColor: item.accentColor,
          usesLabel: item.usesLabel,
          previewImage: item.previewImage,
          sourceUrl: item.sourceUrl || '',
          musicTitle: item.musicTitle,
          previewAudioUrl: item.previewAudioUrl,
          effectTags: item.effectTags,
          engineBadge: item.engineBadge,
          detectedReason: item.detectedReason,
          clipSpecs: item.clipSpecs,
        });
      }
    } catch {
      // Ignore transient catalog read errors
    }

    // 2. Real live CapCut template discovery from capcut.com/templates & explore pages (strict CapCut only)
    if (targetPlatform === 'capcut' && results.length < 6) {
      const words: string[] = qLow ? String(qLow).split(/\s+/).filter(Boolean) : [];
      const candidatePages: string[] = [];
      if (qLow) {
        const slug = qLow.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        if (slug) candidatePages.push(`https://www.capcut.com/explore/${encodeURIComponent(slug)}`);
      } else {
        candidatePages.push('https://www.capcut.com/templates');
      }

      const discoveredUrls: string[] = [];
      for (const pageUrl of candidatePages) {
        if (discoveredUrls.length >= 12) break;
        try {
          const resp = await fetch(pageUrl, {
            signal: AbortSignal.timeout(6500),
            headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html' },
          });
          if (!resp.ok) continue;
          const html = (await resp.text()).slice(0, 900_000);
          const re = /(?:https?:\/\/(?:www\.)?capcut\.com)?(\/template-detail\/[^"'?&\s\\]+\/\d{15,22})/g;
          let m: RegExpExecArray | null;
          while ((m = re.exec(html)) !== null && discoveredUrls.length < 18) {
            const fullUrl = `https://www.capcut.com${m[1]}`;
            if (!seenUrls.has(fullUrl.toLowerCase()) && !discoveredUrls.includes(fullUrl)) {
              discoveredUrls.push(fullUrl);
            }
          }
        } catch {
          // Try next page
        }
      }

      // If /explore/<slug> gave links, check also /templates ONLY to find slug-matching links when needed
      if (words.length > 0 && discoveredUrls.length === 0) {
        try {
          const resp = await fetch('https://www.capcut.com/templates', {
            signal: AbortSignal.timeout(5500),
            headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html' },
          });
          if (resp.ok) {
            const html = (await resp.text()).slice(0, 900_000);
            const re = /(?:https?:\/\/(?:www\.)?capcut\.com)?(\/template-detail\/[^"'?&\s\\]+\/\d{15,22})/g;
            let m: RegExpExecArray | null;
            while ((m = re.exec(html)) !== null && discoveredUrls.length < 18) {
              const fullUrl = `https://www.capcut.com${m[1]}`;
              if (words.some((w: string) => fullUrl.toLowerCase().includes(w)) && !discoveredUrls.includes(fullUrl)) {
                discoveredUrls.push(fullUrl);
              }
            }
          }
        } catch {
          // ignore
        }
      }

      const resolvedBatch = await Promise.all(
        discoveredUrls.slice(0, 6).map((u) => resolvePublicTemplateMeta(u, 'capcut').catch(() => null))
      );
      for (const meta of resolvedBatch) {
        if (!meta || !meta.ok || meta.platform !== 'capcut') continue;
        if (words.length > 0) {
          const hay = `${meta.title} ${meta.detectedReason} ${meta.originalUrl}`.toLowerCase();
          if (!words.some((w: string) => hay.includes(w))) continue;
        }
        const key = meta.originalUrl.toLowerCase();
        if (seenUrls.has(key)) continue;
        seenUrls.add(key);
        const preset = meta.suggestedPreset;
        results.push({
          id: `cc_search_${crypto.randomBytes(4).toString('hex')}`,
          title: meta.title,
          platform: 'capcut',
          category: preset.category,
          description: meta.detectedReason,
          author: meta.author,
          bpm: preset.bpm,
          durationSec: preset.durationSec,
          slotCount: preset.slotCount,
          aspectRatio: preset.aspectRatio,
          motionStyle: preset.motionStyle,
          defaultFilter: preset.defaultFilter,
          defaultOverlayTitle: preset.defaultOverlayTitle,
          defaultOverlaySubtitle: preset.defaultOverlaySubtitle,
          accentColor: '#0F7B53',
          usesLabel: meta.usesLabel || 'CapCut',
          previewImage: meta.thumbnailUrl,
          sourceUrl: meta.originalUrl,
          musicTitle: meta.musicTitle,
          previewAudioUrl: meta.previewAudioUrl,
          effectTags: preset.effectTags,
          engineBadge: meta.engineBadge,
          detectedReason: meta.detectedReason,
          defaultBeatIntensity: preset.beatIntensity,
          clipSpecs: preset.clipSpecs,
        });
        if (results.length >= 6) break;
      }
    }

    // 3. Real live Alight Motion preset discovery (strict AM only)
    if (targetPlatform === 'alight-motion' && results.length < 6) {
      try {
        const words: string[] = qLow ? String(qLow).split(/\s+/).filter(Boolean) : [];
        const searchTerm = query ? `preset alight motion ${query}` : 'preset alight motion 5mb xml';
        const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchTerm)}`;
        const resp = await fetch(ytSearchUrl, {
          signal: AbortSignal.timeout(5500),
          headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html' },
        });
        if (resp.ok) {
          const html = (await resp.text()).slice(0, 2_200_000);
          const ytIds: string[] = [];
          const idRe = /"videoId":"([a-zA-Z0-9_-]{11})"/g;
          let m: RegExpExecArray | null;
          while ((m = idRe.exec(html)) !== null && ytIds.length < 8) {
            if (!ytIds.includes(m[1])) ytIds.push(m[1]);
          }
          const oembedBatch = await Promise.all(
            ytIds.slice(0, 6).map(async (vid) => {
              const watchUrl = `https://www.youtube.com/watch?v=${vid}`;
              try {
                const oe = await fetch(
                  `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
                  { signal: AbortSignal.timeout(4000), headers: { Accept: 'application/json' } }
                );
                if (!oe.ok) return null;
                const d = (await oe.json()) as { title?: string; author_name?: string; thumbnail_url?: string; width?: number; height?: number };
                const cleanTitle = typeof d.title === 'string' ? d.title.trim().slice(0, 80) : '';
                if (!cleanTitle) return null;
                // Strict AM check: must actually mention Alight Motion / AM / XML / 5MB / preset
                if (!/(?:alight\s*motion|alightmotion|\bpreset\b|\bam\b|\b5mb\b|\bxml\b|\bprst\b)/i.test(cleanTitle)) {
                  return null;
                }
                if (words.length > 0 && !words.some((w: string) => cleanTitle.toLowerCase().includes(w))) {
                  return null;
                }
                const thumbRaw =
                  typeof d.thumbnail_url === 'string'
                    ? sanitizeHttpsUrl(d.thumbnail_url)
                    : `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
                return {
                  watchUrl,
                  title: cleanTitle,
                  author: (typeof d.author_name === 'string' ? d.author_name.trim() : 'Creator AM').slice(0, 48),
                  thumbnailUrl: signMediaProxyUrl(thumbRaw) || thumbRaw,
                };
              } catch {
                return null;
              }
            })
          );
          for (const meta of oembedBatch) {
            if (!meta) continue;
            const key = meta.watchUrl.toLowerCase();
            if (seenUrls.has(key)) continue;
            seenUrls.add(key);
            const preset = pickPresetFromTitle(meta.title, 'alight-motion', { aspectRatio: '9:16' });
            results.push({
              id: `am_search_${crypto.randomBytes(4).toString('hex')}`,
              title: meta.title,
              platform: 'alight-motion',
              category: preset.category,
              description: 'Alight Motion — tinggal masukkan fotomu lalu simpan MP4.',
              author: meta.author,
              bpm: preset.bpm,
              durationSec: preset.durationSec,
              slotCount: preset.slotCount,
              aspectRatio: '9:16',
              motionStyle: preset.motionStyle,
              defaultFilter: preset.defaultFilter,
              defaultOverlayTitle: preset.defaultOverlayTitle,
              defaultOverlaySubtitle: preset.defaultOverlaySubtitle,
              accentColor: '#D61F26',
              usesLabel: 'Alight Motion',
              previewImage: meta.thumbnailUrl,
              sourceUrl: meta.watchUrl,
              effectTags: preset.effectTags,
              engineBadge: 'Alight Motion Engine',
              detectedReason: 'Alight Motion — kurva motion blur & shake ikut otomatis.',
              defaultBeatIntensity: preset.beatIntensity,
              clipSpecs: preset.clipSpecs,
            });
            if (results.length >= 6) break;
          }
        }
      } catch {
        // Ignore transient search failures
      }
    }

    res.json({
      ok: true,
      platform: targetPlatform,
      query,
      results,
    });
  });

  app.post('/api/templates/submit-public', requireAuth, async (req: AuthedRequest, res: Response) => {
    const userKey = String(req.authedUser?.email || req.ip || 'anon').toLowerCase();
    const now = Date.now();
    const windowMs = 10 * 60 * 1000;
    const recent = (publicSubmitRate.get(userKey) || []).filter((t) => now - t < windowMs);
    if (recent.length >= 8) {
      res.status(429).json({
        error: 'Terlalu sering membagikan template. Tunggu beberapa menit sebelum mengirim lagi.',
      });
      return;
    }

    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const customEditorName =
      typeof req.body?.editorName === 'string' ? req.body.editorName.trim().slice(0, 40) : '';
    const customTitle =
      typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 80) : '';

    const resolved = await resolvePublicTemplateMeta(rawUrl);
    if (!resolved.ok) {
      res.status(400).json({ error: resolved.error });
      return;
    }

    try {
      const current = await readCustomTemplates();
      const duplicate = current.find(
        (t) => t.sourceUrl && t.sourceUrl.toLowerCase() === resolved.originalUrl.toLowerCase()
      );
      if (duplicate) {
        res.json({
          ok: true,
          alreadyExists: true,
          template: duplicate,
          total: current.length,
        });
        return;
      }

      const preset = resolved.suggestedPreset;
      const authorLabel = customEditorName || resolved.author;
      const platformDesc =
        resolved.platform === 'alight-motion'
          ? 'Preset Alight Motion'
          : 'Template CapCut';

      const item: StoredCustomTemplate = {
        id: `tpl_custom_${crypto.randomBytes(6).toString('hex')}`,
        title: (customTitle || resolved.title).slice(0, 80),
        platform: resolved.platform,
        category: preset.category,
        description: `${platformDesc} dari editor ${authorLabel}. Langsung ganti pakai fotomu sendiri lalu simpan ke MP4.`,
        author: authorLabel,
        bpm: preset.bpm,
        durationSec: preset.durationSec,
        slotCount: preset.slotCount,
        aspectRatio: preset.aspectRatio,
        motionStyle: preset.motionStyle,
        defaultFilter: preset.defaultFilter,
        defaultOverlayTitle: preset.defaultOverlayTitle,
        defaultOverlaySubtitle: preset.defaultOverlaySubtitle,
        accentColor: resolved.platform === 'alight-motion' ? '#D61F26' : '#0F7B53',
        usesLabel: 'Editor Publik',
        previewImage: resolved.thumbnailUrl,
        sourceUrl: resolved.originalUrl,
        ...(resolved.musicTitle ? { musicTitle: resolved.musicTitle } : {}),
        ...(resolved.previewAudioUrl ? { previewAudioUrl: resolved.previewAudioUrl } : {}),
        ...(resolved.referenceVideoUrl ? { referenceVideoUrl: resolved.referenceVideoUrl } : {}),
        effectTags: preset.effectTags,
        engineBadge: resolved.engineBadge,
        detectedReason: resolved.detectedReason,
        clipSpecs: preset.clipSpecs,
        isCustom: true,
        trending: true,
        createdAt: now,
      };

      recent.push(now);
      publicSubmitRate.set(userKey, recent);

      const updated = [item, ...current];
      await writeCustomTemplates(updated);
      res.status(201).json({
        ok: true,
        alreadyExists: false,
        template: item,
        total: updated.length,
      });
    } catch {
      res.status(503).json({
        error: 'Gagal menambahkan template ke katalog publik. Silakan coba lagi.',
      });
    }
  });

  // =========================================================================
  // Vortex Motion — Admin-Managed TikTok Creators (CapCut & Alight Motion)
  // =========================================================================
  const CREATORS_SETTING_KEY = 'tracked_tiktok_creators';

  interface TrackedCreator {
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

  let memoryCreators: TrackedCreator[] = [];

  async function readTrackedCreators(): Promise<TrackedCreator[]> {
    if (isSqlConfigured()) {
      try {
        const raw = await getAppSetting(CREATORS_SETTING_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            memoryCreators = parsed.filter(
              (item): item is TrackedCreator =>
                item && typeof item === 'object' && typeof item.id === 'string' && typeof item.username === 'string'
            );
          }
        }
      } catch {
        // Fallback to in-memory cache
      }
    }
    return memoryCreators;
  }

  async function writeTrackedCreators(list: TrackedCreator[]): Promise<void> {
    const trimmed = list.slice(0, 60);
    memoryCreators = trimmed;
    if (isSqlConfigured()) {
      await setAppSetting(CREATORS_SETTING_KEY, JSON.stringify(trimmed));
    }
  }

  function normalizeTikTokUsername(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    let s = raw.trim();
    if (!s) return '';
    if (s.startsWith('http://') || s.startsWith('https://')) {
      try {
        const parsed = new URL(s);
        if (!TIKTOK_HOSTS.has(parsed.hostname.toLowerCase())) return '';
        const match = /\/@([a-zA-Z0-9._]{2,32})/.exec(parsed.pathname);
        if (!match) return '';
        s = match[1];
      } catch {
        return '';
      }
    } else {
      s = s.replace(/^@+/, '').split(/[/?#\s]/)[0] || '';
    }
    if (!/^[a-zA-Z0-9._]{2,32}$/.test(s)) return '';
    return s.toLowerCase();
  }

  function extractUrlsFromText(text: string): string[] {
    if (!text) return [];
    const matches = text.match(/https:\/\/[^\s<>"')]+/gi) || [];
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const m of matches) {
      const cleaned = m.replace(/[.,;]+$/, '');
      if (!seen.has(cleaned)) {
        seen.add(cleaned);
        unique.push(cleaned);
      }
      if (unique.length >= 25) break;
    }
    return unique;
  }

  async function importCreatorLinksIntoCatalog(
    creator: TrackedCreator,
    urls: string[]
  ): Promise<{ imported: StoredCustomTemplate[]; skipped: number; failed: number }> {
    const current = await readCustomTemplates();
    const existingUrls = new Set(
      current.map((t) => (t.sourceUrl || '').toLowerCase()).filter(Boolean)
    );
    const imported: StoredCustomTemplate[] = [];
    let skipped = 0;
    let failed = 0;

    for (const rawUrl of urls) {
      const lower = rawUrl.toLowerCase();
      if (existingUrls.has(lower)) {
        skipped += 1;
        continue;
      }
      const resolved = await resolvePublicTemplateMeta(rawUrl);
      if (!resolved.ok) {
        failed += 1;
        continue;
      }
      if (existingUrls.has(resolved.originalUrl.toLowerCase())) {
        skipped += 1;
        continue;
      }
      existingUrls.add(resolved.originalUrl.toLowerCase());
      const preset = resolved.suggestedPreset;
      const item: StoredCustomTemplate = {
        id: `tpl_custom_${crypto.randomBytes(6).toString('hex')}`,
        title: resolved.title.slice(0, 80),
        platform: creator.platform,
        category: preset.category,
        description: `${
          creator.platform === 'alight-motion' ? 'Preset Alight Motion' : 'Template CapCut'
        } dari creator ${creator.displayName}. Langsung ganti pakai fotomu lalu simpan jadi MP4.`,
        author: creator.displayName,
        bpm: preset.bpm,
        durationSec: preset.durationSec,
        slotCount: preset.slotCount,
        aspectRatio: preset.aspectRatio,
        motionStyle: preset.motionStyle,
        defaultFilter: preset.defaultFilter,
        defaultOverlayTitle: preset.defaultOverlayTitle,
        defaultOverlaySubtitle: preset.defaultOverlaySubtitle,
        accentColor: creator.platform === 'alight-motion' ? '#D61F26' : '#0F7B53',
        usesLabel: creator.platform === 'alight-motion' ? 'Preset AM' : 'Template CapCut',
        previewImage: resolved.thumbnailUrl,
        sourceUrl: resolved.originalUrl,
        ...(resolved.musicTitle ? { musicTitle: resolved.musicTitle } : {}),
        ...(resolved.previewAudioUrl ? { previewAudioUrl: resolved.previewAudioUrl } : {}),
        ...(resolved.referenceVideoUrl ? { referenceVideoUrl: resolved.referenceVideoUrl } : {}),
        effectTags: preset.effectTags,
        engineBadge: creator.platform === 'alight-motion' ? 'Alight Motion Engine' : 'CapCut Engine',
        detectedReason: resolved.detectedReason,
        clipSpecs: preset.clipSpecs,
        creatorId: creator.id,
        creatorUsername: creator.username,
        isCustom: true,
        trending: true,
        createdAt: Date.now(),
      };
      imported.push(item);
    }

    if (imported.length > 0) {
      await writeCustomTemplates([...imported, ...current]);
    }
    return { imported, skipped, failed };
  }

  let lastAutoCreatorSyncMs = 0;

  async function bestEffortDiscoverTikTokProfileUrls(username: string): Promise<{
    urls: string[];
    blocked: boolean;
  }> {
    const profileUrl = `https://www.tiktok.com/@${encodeURIComponent(username)}`;
    try {
      const resp = await fetch(profileUrl, {
        signal: AbortSignal.timeout(7000),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      if (!resp.ok) {
        return { urls: [], blocked: true };
      }
      const html = (await resp.text()).slice(0, 1_500_000);
      const found = new Set<string>();
      const escapedUser = username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const vidRe = new RegExp(`https:\\/\\/(?:www\\.)?tiktok\\.com\\/@${escapedUser}\\/video\\/\\d+`, 'gi');
      let m: RegExpExecArray | null;
      while ((m = vidRe.exec(html)) !== null && found.size < 30) {
        found.add(m[0]);
      }

      // Also extract video IDs embedded inside TikTok hydration JSON state (old & new posts)
      const jsonIdRe = /"(?:aweme_id|itemId|videoId)"\s*:\s*"(\d{15,22})"/g;
      while ((m = jsonIdRe.exec(html)) !== null && found.size < 36) {
        found.add(`https://www.tiktok.com/@${username}/video/${m[1]}`);
      }
      const itemModuleRe = /"id"\s*:\s*"(\d{18,21})"\s*,\s*"desc"/g;
      while ((m = itemModuleRe.exec(html)) !== null && found.size < 40) {
        found.add(`https://www.tiktok.com/@${username}/video/${m[1]}`);
      }

      const ccRe = /https:\/\/(?:www\.)?capcut\.com\/(?:t|template-detail)\/[a-zA-Z0-9_-]+/gi;
      while ((m = ccRe.exec(html)) !== null && found.size < 48) {
        found.add(m[0]);
      }
      const amRe = /https:\/\/(?:alight\.link|alightcreative\.com\/am\/share)\/[a-zA-Z0-9_-]+/gi;
      while ((m = amRe.exec(html)) !== null && found.size < 55) {
        found.add(m[0]);
      }

      return { urls: Array.from(found), blocked: found.size === 0 };
    } catch {
      return { urls: [], blocked: true };
    }
  }

  interface DetectedCreatorUpdateItem {
    creatorId: string;
    creatorName: string;
    platform: 'capcut' | 'alight-motion';
    url: string;
    title: string;
  }

  async function syncAllCreatorsProjects(options: { applyUpdates: boolean }): Promise<{
    ok: boolean;
    checkedAt: string;
    creatorCount: number;
    hasUpdates: boolean;
    pendingCount: number;
    pendingItems: DetectedCreatorUpdateItem[];
    importedCount: number;
    totalTemplates: number;
    blockedCreators: string[];
  }> {
    const [creators, existingTemplates] = await Promise.all([
      readTrackedCreators(),
      readCustomTemplates(),
    ]);
    const existingUrls = new Set(
      existingTemplates.map((t) => (t.sourceUrl || '').toLowerCase()).filter(Boolean)
    );
    const pendingItems: DetectedCreatorUpdateItem[] = [];
    const blockedCreators: string[] = [];
    let importedCount = 0;

    for (const creator of creators) {
      const discovery = await bestEffortDiscoverTikTokProfileUrls(creator.username);
      if (discovery.blocked && discovery.urls.length === 0) {
        blockedCreators.push(creator.displayName);
        continue;
      }
      const unseenUrls = discovery.urls.filter((u) => !existingUrls.has(u.toLowerCase()));
      if (unseenUrls.length === 0) continue;

      if (options.applyUpdates) {
        const res = await importCreatorLinksIntoCatalog(creator, unseenUrls);
        importedCount += res.imported.length;
        for (const imp of res.imported) {
          if (imp.sourceUrl) existingUrls.add(imp.sourceUrl.toLowerCase());
        }
      } else {
        for (const url of unseenUrls.slice(0, 12)) {
          const meta = await resolvePublicTemplateMeta(url);
          pendingItems.push({
            creatorId: creator.id,
            creatorName: creator.displayName,
            platform: creator.platform,
            url: meta.ok ? meta.originalUrl : url,
            title: meta.ok
              ? meta.title
              : `${creator.platform === 'alight-motion' ? 'Preset AM' : 'Template CapCut'} · ${creator.displayName}`,
          });
        }
      }
    }

    const templatesAfter = await readCustomTemplates();
    if (options.applyUpdates && creators.length > 0) {
      const now = Date.now();
      const updatedCreators = creators.map((c) => ({
        ...c,
        itemCount: templatesAfter.filter((t) => t.creatorId === c.id).length,
        lastSyncedAt: now,
      }));
      await writeTrackedCreators(updatedCreators);
      lastAutoCreatorSyncMs = now;
    }

    return {
      ok: true,
      checkedAt: new Date().toISOString(),
      creatorCount: creators.length,
      hasUpdates: options.applyUpdates ? importedCount > 0 : pendingItems.length > 0,
      pendingCount: options.applyUpdates ? 0 : pendingItems.length,
      pendingItems,
      importedCount,
      totalTemplates: templatesAfter.length,
      blockedCreators,
    };
  }

  app.get('/api/creators', async (_req: Request, res: Response) => {
    const [creators, templates] = await Promise.all([readTrackedCreators(), readCustomTemplates()]);
    const counts = new Map<string, number>();
    for (const t of templates) {
      if (t.creatorId) {
        counts.set(t.creatorId, (counts.get(t.creatorId) || 0) + 1);
      }
    }
    const enriched = creators.map((c) => ({
      ...c,
      itemCount: counts.get(c.id) ?? c.itemCount ?? 0,
    }));
    res.json({ ok: true, creators: enriched });
  });

  // Real-time check for new & historical creator CapCut / Alight Motion projects
  app.get('/api/creators/check-updates', requireAuth, async (req: AuthedRequest, res: Response) => {
    const autoImport = req.query?.auto === '1';
    try {
      const report = await syncAllCreatorsProjects({ applyUpdates: autoImport });
      res.json(report);
    } catch {
      res.status(503).json({ ok: false, error: 'Gagal memeriksa pembaruan creator secara real-time.' });
    }
  });

  // Apply Update Sekarang — pull all detected CapCut templates & Alight Motion presets into catalog
  app.post('/api/creators/sync-updates', requireAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      const report = await syncAllCreatorsProjects({ applyUpdates: true });
      res.json(report);
    } catch {
      res.status(503).json({ ok: false, error: 'Gagal menyinkronkan template & preset creator.' });
    }
  });

  app.post('/api/admin/creators', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const body = req.body || {};
    const username = normalizeTikTokUsername(body.username);
    if (!username) {
      res.status(400).json({
        error: 'Masukkan username TikTok yang valid (contoh: @namaeditor atau https://www.tiktok.com/@namaeditor).',
      });
      return;
    }
    const platform: 'capcut' | 'alight-motion' =
      body.platform === 'alight-motion' ? 'alight-motion' : 'capcut';
    const rawLinksText = typeof body.linksText === 'string' ? body.linksText : '';
    const manualUrls = extractUrlsFromText(rawLinksText);

    const creators = await readTrackedCreators();
    const existing = creators.find((c) => c.username === username && c.platform === platform);
    const creator: TrackedCreator = existing || {
      id: `cr_${crypto.randomBytes(6).toString('hex')}`,
      username,
      displayName: `@${username}`,
      platform,
      profileUrl: `https://www.tiktok.com/@${username}`,
      addedAt: Date.now(),
      lastSyncedAt: Date.now(),
      itemCount: 0,
      status: 'active',
    };

    const discovery = await bestEffortDiscoverTikTokProfileUrls(username);
    const combinedUrls = Array.from(new Set([...manualUrls, ...discovery.urls]));
    const { imported, skipped, failed } = await importCreatorLinksIntoCatalog(creator, combinedUrls);

    const templatesAfter = await readCustomTemplates();
    const actualCount = templatesAfter.filter((t) => t.creatorId === creator.id).length;
    creator.itemCount = actualCount;
    creator.lastSyncedAt = Date.now();

    const nextCreators = existing
      ? creators.map((c) => (c.id === creator.id ? creator : c))
      : [creator, ...creators];
    await writeTrackedCreators(nextCreators);

    res.status(existing ? 200 : 201).json({
      ok: true,
      creator,
      alreadyExists: Boolean(existing),
      importedCount: imported.length,
      skippedCount: skipped,
      failedCount: failed,
      discoveryBlocked: discovery.blocked && manualUrls.length === 0,
      totalCreators: nextCreators.length,
    });
  });

  app.post(
    '/api/admin/creators/:id/sync-links',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const id = String(req.params.id || '').trim();
      const creators = await readTrackedCreators();
      const creator = creators.find((c) => c.id === id);
      if (!creator) {
        res.status(404).json({ error: 'Creator tidak ditemukan.' });
        return;
      }

      const rawLinksText = typeof req.body?.linksText === 'string' ? req.body.linksText : '';
      const manualUrls = extractUrlsFromText(rawLinksText);
      let discoveryBlocked = false;
      let targetUrls = manualUrls;

      if (targetUrls.length === 0) {
        const discovery = await bestEffortDiscoverTikTokProfileUrls(creator.username);
        targetUrls = discovery.urls;
        discoveryBlocked = discovery.blocked;
      }

      const { imported, skipped, failed } = await importCreatorLinksIntoCatalog(creator, targetUrls);
      const templatesAfter = await readCustomTemplates();
      creator.itemCount = templatesAfter.filter((t) => t.creatorId === creator.id).length;
      creator.lastSyncedAt = Date.now();
      await writeTrackedCreators(creators.map((c) => (c.id === creator.id ? creator : c)));

      res.json({
        ok: true,
        creator,
        importedCount: imported.length,
        skippedCount: skipped,
        failedCount: failed,
        discoveryBlocked,
      });
    }
  );

  app.delete(
    '/api/admin/creators/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const id = String(req.params.id || '').trim();
      const creators = await readTrackedCreators();
      const target = creators.find((c) => c.id === id);
      if (!target) {
        res.status(404).json({ error: 'Creator tidak ditemukan.' });
        return;
      }

      const nextCreators = creators.filter((c) => c.id !== id);
      await writeTrackedCreators(nextCreators);

      const templates = await readCustomTemplates();
      const nextTemplates = templates.filter((t) => t.creatorId !== id);
      const removedTemplates = templates.length - nextTemplates.length;
      if (removedTemplates > 0) {
        await writeCustomTemplates(nextTemplates);
      }

      res.json({
        ok: true,
        deletedId: id,
        removedTemplates,
        totalCreators: nextCreators.length,
      });
    }
  );

  // ---------------------------------------------------------------------------
  // WahyuDev Tools — Server-side NexaDev REST API Proxy
  // ---------------------------------------------------------------------------
  const NEXA_ORIGIN = 'https://api.nexadev.my.id';
  const NEXA_KEYED_PATHS = new Set<string>();

  const NEXA_ALLOWED_PATHS = new Set<string>([
    // Generator (17)
    '/fakeffduo',
    '/fakeff',
    '/api/fakeffold/',
    '/api/fakeff4/',
    '/api/fakeff5/',
    '/api/fakeml/',
    '/api/musiccard/',
    '/wmp1',
    '/wmp2',
    '/nokia',
    '/api/canvas/iqc',
    '/iqc-dark',
    '/ttqc',
    '/qcwa',
    '/igstory-img',
    '/fakecall',
    '/tools/toqr',
    // Downloader (8)
    '/api/snaptik/',
    '/api/sanapsave',
    '/api/capcut',
    '/api/spotify',
    '/api/applemusic',
    '/api/soundcloud/',
    '/api/mediafire',
    '/api/pin',
    // Stalker (4)
    '/api/ff',
    '/api/roblox',
    '/api/instagramstalker',
    '/api/coc/',
    // Islami (2 + sub-endpoints)
    '/api/quranaudio/',
    '/jadwalsholat/provinsi',
    '/jadwalsholat/kabkota',
    '/jadwalsholat/jadwal',
    // Bot (2 + endpoints)
    '/bot/pair',
    '/bot/status',
    '/bot/sticker/send',
    '/bot/sticker/brat',
    '/bot/sticker/brathd',
    '/bot/sticker/bratvid',
    '/bot/sticker/bratvid1',
    '/bot/sticker/drakememe',
    // Komik (1 + sub-endpoints)
    '/komiku/home',
    '/komiku/latest',
    '/komiku/search',
    '/komiku/details',
    '/komiku/chapter',
    // AI (1+)
    '/ai/chatgptpro',
    '/ai/deepsek',
    '/ai/gpt4',
    // Tools (11)
    '/tools/remove/',
    '/api/removebgv2/',
    '/api/autotrace/',
    '/api/pngtojpg/',
    '/api/toascli/',
    '/api/pngtoascli/',
    '/api/fotolive/',
    '/api/ampreset',
    '/api/wink',
    '/tools/nglspam/',
    // Anime (2)
    '/animasu',
    '/api/random/anime',
    // Info (4)
    '/tools/infogempa/',
    '/api/detiknews',
    '/api/detik',
    '/berita/ffnews/',
    // Hiburan (3 + sub-endpoints)
    '/api/lahelu',
    '/api/soundeffect',
    '/api/soundeffect/detail',
    '/api/random/pap',
  ]);

  const resolveAllowedNexaPath = (rawPath: string): string | null => {
    const trimmed = rawPath.trim();
    if (
      !trimmed ||
      !trimmed.startsWith('/') ||
      trimmed.startsWith('//') ||
      trimmed.includes('..') ||
      trimmed.includes('\\') ||
      trimmed.includes('?') ||
      trimmed.includes('#')
    ) {
      return null;
    }
    if (NEXA_ALLOWED_PATHS.has(trimmed)) return trimmed;
    const withSlash = trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
    if (NEXA_ALLOWED_PATHS.has(withSlash)) return withSlash;
    const withoutSlash = trimmed.length > 1 && trimmed.endsWith('/') ? trimmed.slice(0, -1) : trimmed;
    if (NEXA_ALLOWED_PATHS.has(withoutSlash)) return withoutSlash;
    return null;
  };

  app.get('/api/nexa/health', async (_req: Request, res: Response) => {
    const keyInfo = await resolveEffectiveNexaApiKey().catch(() => ({
      apiKey: (process.env.NEXA_API_KEY || '').trim(),
      source: 'none' as const,
      hasAutoAccount: false,
    }));
    const apiKeyConfigured = Boolean(keyInfo.apiKey);
    let upstreamReachable = false;
    try {
      const probe = await fetch(`${NEXA_ORIGIN}/tools/infogempa/`, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(8000),
      });
      upstreamReachable = probe.ok;
    } catch {
      upstreamReachable = false;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      upstream: NEXA_ORIGIN,
      upstreamReachable,
      apiKeyConfigured,
      autoLoginConfigured: keyInfo.hasAutoAccount,
    });
  });

  const isPrivateOrUnsafeHost = (hostname: string): boolean => {
    const h = hostname.toLowerCase().trim().replace(/^\[|\]$/g, '');
    if (!h || h === 'localhost' || h === '::1' || h.endsWith('.local') || h.endsWith('.internal')) {
      return true;
    }
    const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
      if (a === 10 || a === 127 || a === 0) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a >= 224) return true;
    }
    if (h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) return true;
    return false;
  };

  const sniffBufferMime = (buf: Buffer): string => {
    if (!buf || buf.length < 4) return '';
    const head12 = buf.subarray(0, Math.min(16, buf.length)).toString('latin1');
    if (head12.startsWith('GIF8')) return 'image/gif';
    if (head12.startsWith('RIFF') && head12.slice(8, 12) === 'WEBP') return 'image/webp';
    if (buf[0] === 0x89 && head12.slice(1, 4) === 'PNG') return 'image/png';
    if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
    if (head12.slice(4, 8) === 'ftyp') {
      return /ftyp(heic|heix|mif1|avif)/i.test(head12)
        ? `image/${head12.toLowerCase().includes('avif') ? 'avif' : 'heic'}`
        : 'video/mp4';
    }
    if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'video/webm';
    if (head12.startsWith('ID3') || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return 'audio/mpeg';
    if (head12.startsWith('OggS')) return 'audio/ogg';
    return '';
  };

  interface ClooudFileInfo {
    url: string;
    name?: string;
    sizeHuman?: string;
    extension?: string;
    mime?: string;
    expiresIn?: string;
    expiresAt?: string;
    expiresAtUnix?: number;
    remainingSeconds?: number;
    remaining?: string;
    autoDelete?: boolean;
    permanent?: boolean;
    infoUrl?: string;
  }

  const uploadBufferToClooud = async (
    buffer: Buffer,
    mime: string,
    filename: string
  ): Promise<ClooudFileInfo> => {
    const fd = new FormData();
    fd.append('files[]', new Blob([new Uint8Array(buffer)], { type: mime }), filename);
    const upRes = await fetch('https://clooud.my.id/uploder/', {
      method: 'POST',
      body: fd,
      signal: AbortSignal.timeout(9000),
      headers: {
        'User-Agent': 'WahyuDevTools/1.0 (+https://clooud.my.id/uploder/)',
      },
    });
    const payload = (await upRes.json().catch(() => null)) as {
      success?: boolean;
      error?: string;
      message?: string;
      files?: ClooudFileInfo[];
    } | null;
    const fileObj = payload?.files?.[0];
    if (!upRes.ok || !payload?.success || !fileObj?.url) {
      throw new Error(payload?.error || payload?.message || `Upload clooud gagal (${upRes.status}).`);
    }
    return fileObj;
  };

  const uploadBufferToTmpfiles = async (
    buffer: Buffer,
    mime: string,
    filename: string
  ): Promise<ClooudFileInfo> => {
    const fd = new FormData();
    fd.append('file', new Blob([new Uint8Array(buffer)], { type: mime }), filename);
    const uploadRes = await fetch('https://tmpfiles.org/api/v1/upload', {
      method: 'POST',
      body: fd,
      signal: AbortSignal.timeout(25000),
    });
    if (!uploadRes.ok) {
      throw new Error(`Upload tmpfiles gagal (${uploadRes.status}).`);
    }
    const payload = (await uploadRes.json().catch(() => null)) as { status?: string; data?: { url?: string } } | null;
    const pageUrl = typeof payload?.data?.url === 'string' ? payload.data.url.trim() : '';
    if (!pageUrl) {
      throw new Error('Gagal mendapatkan tautan tmpfiles.');
    }
    const directUrl = pageUrl.replace(/^https?:\/\/tmpfiles\.org\/(?!dl\/)/i, 'https://tmpfiles.org/dl/');
    return {
      url: directUrl,
      name: filename,
      mime,
    };
  };

  const uploadBufferToUguu = async (
    buffer: Buffer,
    mime: string,
    filename: string
  ): Promise<ClooudFileInfo> => {
    const fd = new FormData();
    fd.append('files[]', new Blob([new Uint8Array(buffer)], { type: mime }), filename);
    const uploadRes = await fetch('https://uguu.se/upload?output=json', {
      method: 'POST',
      body: fd,
      signal: AbortSignal.timeout(20000),
    });
    if (!uploadRes.ok) {
      throw new Error(`Upload uguu gagal (${uploadRes.status}).`);
    }
    const payload = (await uploadRes.json().catch(() => null)) as {
      success?: boolean;
      files?: Array<{ url?: string; name?: string }>;
    } | null;
    const url = typeof payload?.files?.[0]?.url === 'string' ? payload.files[0].url.trim() : '';
    if (!url) {
      throw new Error('Gagal mendapatkan tautan uguu.');
    }
    return {
      url,
      name: payload?.files?.[0]?.name || filename,
      mime,
    };
  };

  const uploadBufferToCatbox = async (
    buffer: Buffer,
    mime: string,
    filename: string
  ): Promise<ClooudFileInfo> => {
    const fd = new FormData();
    fd.append('reqtype', 'fileupload');
    fd.append('fileToUpload', new Blob([new Uint8Array(buffer)], { type: mime }), filename);
    const uploadRes = await fetch('https://catbox.moe/user/api.php', {
      method: 'POST',
      body: fd,
      signal: AbortSignal.timeout(20000),
    });
    const text = (await uploadRes.text().catch(() => '')).trim();
    if (!uploadRes.ok || !/^https?:\/\//i.test(text)) {
      throw new Error(`Upload catbox gagal (${uploadRes.status}).`);
    }
    return {
      url: text,
      name: filename,
      mime,
    };
  };

  const uploadMediaBufferWithFallback = async (
    buffer: Buffer,
    mime: string,
    finalName: string
  ): Promise<ClooudFileInfo> => {
    const uploaders = [
      () => uploadBufferToClooud(buffer, mime, finalName),
      () => uploadBufferToTmpfiles(buffer, mime, finalName),
      () => uploadBufferToUguu(buffer, mime, finalName),
      () => uploadBufferToCatbox(buffer, mime, finalName),
    ];
    let lastErr: unknown = null;
    for (const attempt of uploaders) {
      try {
        return await attempt();
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('Semua server upload sedang sibuk.');
  };

  app.post(
    '/api/nexa/upload-media',
    requireAuth,
    requireVipAccess,
    express.raw({
      type: ['image/*', 'video/*', 'audio/*', 'application/octet-stream'],
      limit: '100mb',
    }),
    async (req: Request, res: Response) => {
      try {
        const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (buffer.length === 0) {
          res.status(400).json({ ok: false, error: 'Berkas kosong atau gagal dibaca.' });
          return;
        }
        if (buffer.length > 100 * 1024 * 1024) {
          res.status(400).json({ ok: false, error: 'Ukuran berkas maksimal 100 MB.' });
          return;
        }

        const headerCt = String(req.headers['content-type'] || '')
          .split(';')[0]
          .trim()
          .toLowerCase();
        const sniffed = sniffBufferMime(buffer);
        const mime =
          /^(image|video|audio)\//.test(headerCt)
            ? headerCt === 'image/jpg'
              ? 'image/jpeg'
              : headerCt
            : sniffed || 'application/octet-stream';

        if (!/^(image|video|audio)\//.test(mime) && !sniffed) {
          res.status(400).json({
            ok: false,
            error: 'Format berkas harus gambar, video, atau audio yang didukung.',
          });
          return;
        }

        const rawNameHeader = typeof req.headers['x-upload-filename'] === 'string'
          ? req.headers['x-upload-filename']
          : 'berkas';
        let decodedName = rawNameHeader;
        try {
          decodedName = decodeURIComponent(rawNameHeader);
        } catch {
          // Keep raw name
        }

        const fallbackExt =
          mime === 'image/png'
            ? 'png'
            : mime === 'image/webp'
            ? 'webp'
            : mime === 'image/gif'
            ? 'gif'
            : mime.startsWith('image/')
            ? 'jpg'
            : mime === 'video/webm'
            ? 'webm'
            : mime.startsWith('video/')
            ? 'mp4'
            : mime === 'audio/ogg'
            ? 'ogg'
            : mime === 'audio/mp4'
            ? 'm4a'
            : 'mp3';

        const origExtMatch = decodedName.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
        const ext = origExtMatch ? origExtMatch[1] : fallbackExt;
        const safeBase =
          decodedName
            .replace(/\.[^.]+$/, '')
            .replace(/[^a-z0-9._-]+/gi, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 40) || 'berkas';
        const finalName = `${safeBase}.${ext}`;

        const fileInfo = await uploadMediaBufferWithFallback(buffer, mime, finalName);

        res.setHeader('Cache-Control', 'no-store');
        res.json({
          ok: true,
          url: fileInfo.url,
          filename: fileInfo.name || finalName,
          file: fileInfo,
        });
      } catch (err) {
        const msg = err instanceof Error && err.message ? err.message : 'Gagal mengunggah berkas.';
        res.status(502).json({
          ok: false,
          error: msg,
        });
      }
    }
  );

  app.post('/api/nexa/upload-image', requireAuth, requireVipAccess, async (req: Request, res: Response) => {
    try {
      const body = req.body as { dataUrl?: unknown; filename?: unknown };
      const dataUrl = typeof body?.dataUrl === 'string' ? body.dataUrl.trim() : '';
      const rawName = typeof body?.filename === 'string' ? body.filename.trim() : 'foto.png';

      const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i);
      if (!match) {
        res.status(400).json({
          ok: false,
          error: 'Format foto harus PNG, JPG, WebP, atau GIF.',
        });
        return;
      }

      const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > 6 * 1024 * 1024) {
        res.status(400).json({
          ok: false,
          error: 'Ukuran foto maksimal 6 MB.',
        });
        return;
      }

      const ext =
        mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : mime === 'image/gif' ? 'gif' : 'jpg';
      const safeBase =
        rawName
          .replace(/\.[^.]+$/, '')
          .replace(/[^a-z0-9_-]+/gi, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 32) || 'foto';
      const finalName = `${safeBase}.${ext}`;

      const fileInfo = await uploadMediaBufferWithFallback(buffer, mime, finalName);

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        url: fileInfo.url,
        filename: finalName,
        file: fileInfo,
      });
    } catch {
      res.status(502).json({
        ok: false,
        error: 'Tidak dapat mengunggah foto saat ini. Coba gunakan URL gambar atau coba lagi.',
      });
    }
  });

  app.get('/api/nexa/download', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const rawName = typeof req.query.name === 'string' ? req.query.name.trim() : '';
    const isInline = req.query.inline === '1' || req.query.inline === 'true';
    if (!rawUrl) {
      res.status(400).json({ ok: false, error: 'URL unduhan kosong.' });
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).json({ ok: false, error: 'URL unduhan tidak valid.' });
      return;
    }

    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || isPrivateOrUnsafeHost(parsed.hostname)) {
      res.status(403).json({ ok: false, error: 'Alamat unduhan tidak diizinkan.' });
      return;
    }

    const reqHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      Accept: '*/*',
    };
    const rangeHeader = req.headers.range;
    if (typeof rangeHeader === 'string' && rangeHeader.trim()) {
      reqHeaders.Range = rangeHeader;
    }
    const hostLower = parsed.hostname.toLowerCase();
    if (hostLower.includes('tiktok')) {
      reqHeaders.Referer = 'https://www.tiktok.com/';
    } else if (hostLower.includes('instagram') || hostLower.includes('cdninstagram')) {
      reqHeaders.Referer = 'https://www.instagram.com/';
    } else if (hostLower.includes('pinimg') || hostLower.includes('pinterest')) {
      reqHeaders.Referer = 'https://www.pinterest.com/';
    } else if (hostLower.includes('sndcdn') || hostLower.includes('soundcloud')) {
      reqHeaders.Referer = 'https://soundcloud.com/';
    }

    try {
      const upstream = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(120000),
        headers: reqHeaders,
      });

      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).json({
          ok: false,
          error: `Gagal mengunduh file (status ${upstream.status}).`,
        });
        return;
      }

      const rawCt = (upstream.headers.get('content-type') || 'application/octet-stream').toLowerCase();
      if (rawCt.includes('text/html')) {
        res.status(422).json({
          ok: false,
          error: 'Tautan ini mengarah ke halaman web, bukan file media langsung.',
        });
        return;
      }

      const extHintMatch = rawName.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
      const extHint = extHintMatch ? extHintMatch[1] : '';
      let ct = rawCt;
      if (rawCt.includes('application/octet-stream') || !rawCt) {
        if (extHint === 'mp4' || extHint === 'm4v') ct = 'video/mp4';
        else if (extHint === 'webm') ct = 'video/webm';
        else if (extHint === 'mov') ct = 'video/quicktime';
        else if (extHint === 'mp3') ct = 'audio/mpeg';
        else if (extHint === 'm4a') ct = 'audio/mp4';
        else if (extHint === 'wav') ct = 'audio/wav';
        else if (extHint === 'ogg') ct = 'audio/ogg';
        else if (extHint === 'png') ct = 'image/png';
        else if (extHint === 'jpg' || extHint === 'jpeg') ct = 'image/jpeg';
        else if (extHint === 'webp') ct = 'image/webp';
        else if (extHint === 'gif') ct = 'image/gif';
        else if (extHint === 'xml') ct = 'application/xml';
      }

      const extFromCt = ct.includes('video/mp4') || ct.includes('video/')
        ? 'mp4'
        : ct.includes('audio/mpeg') || ct.includes('audio/mp3') || ct.includes('audio/')
          ? 'mp3'
          : ct.includes('image/png')
            ? 'png'
            : ct.includes('image/webp')
              ? 'webp'
              : ct.includes('image/gif')
                ? 'gif'
                : ct.includes('image/jpeg') || ct.includes('image/jpg')
                  ? 'jpg'
                  : ct.includes('xml')
                    ? 'xml'
                    : 'bin';

      const cleanedName =
        rawName
          .replace(/[^a-z0-9._-]+/gi, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 72) || `wahyudev-media-${Date.now().toString().slice(-5)}.${extFromCt}`;
      const finalFile = /\.[a-z0-9]{2,5}$/i.test(cleanedName) ? cleanedName : `${cleanedName}.${extFromCt}`;

      res.status(upstream.status === 206 ? 206 : 200);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', isInline ? 'private, max-age=300' : 'no-store');
      res.setHeader('Content-Type', ct);
      res.setHeader(
        'Content-Disposition',
        `${isInline ? 'inline' : 'attachment'}; filename="${finalFile}"`
      );
      const acceptRanges = upstream.headers.get('accept-ranges') || 'bytes';
      res.setHeader('Accept-Ranges', acceptRanges);
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);

      if (upstream.body) {
        const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream);
        req.on('close', () => {
          nodeStream.destroy();
        });
        nodeStream.on('error', () => {
          if (!res.headersSent) {
            res.status(502).json({ ok: false, error: 'Stream media terputus.' });
          } else {
            res.end();
          }
        });
        nodeStream.pipe(res);
      } else {
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.setHeader('Content-Length', String(buf.length));
        res.send(buf);
      }
    } catch {
      if (!res.headersSent) {
        res.status(502).json({
          ok: false,
          error: 'Gagal mengambil file unduhan dari server sumber.',
        });
      }
    }
  });

  const BOT_POST_PATHS = new Set<string>([
    '/bot/sticker/send',
    '/bot/sticker',
    '/bot/tochannel',
  ]);

  app.post(
    '/api/nexa/bot',
    requireAuth,
    requireVipAccess,
    express.raw({
      type: '*/*',
      limit: '25mb',
    }),
    async (req: Request, res: Response) => {
      const rawTarget = typeof req.query.target === 'string' ? req.query.target.trim() : '';
      if (!BOT_POST_PATHS.has(rawTarget)) {
        res.status(400).json({ ok: false, error: 'Endpoint Bot WA tidak valid.' });
        return;
      }

      const mode = typeof req.query.mode === 'string' ? req.query.mode.trim().toLowerCase() : 'multipart';
      const upstreamUrl = new URL(`${NEXA_ORIGIN}${rawTarget}`);
      const formFields: Record<string, string> = {};
      for (const [k, v] of Object.entries(req.query)) {
        if (k === 'target' || k === 'mode') continue;
        const val = typeof v === 'string' ? v : Array.isArray(v) && typeof v[0] === 'string' ? v[0] : '';
        if (val !== '') {
          formFields[k] = val;
          // /bot/tochannel multipart sends session, channel, ptt cleanly in FormData only;
          // /bot/sticker/send, /bot/sticker, raw & json modes use URL searchParams.
          if (!(mode === 'multipart' && rawTarget === '/bot/tochannel')) {
            upstreamUrl.searchParams.set(k, val);
          }
        }
      }

      const rawFilenameHeader = typeof req.headers['x-bot-filename'] === 'string'
        ? req.headers['x-bot-filename']
        : 'file.bin';
      let filename = rawFilenameHeader;
      try {
        filename = decodeURIComponent(rawFilenameHeader);
      } catch {
        // ignore decode error
      }
      const headerCt = String(req.headers['x-bot-mime'] || req.headers['content-type'] || 'application/octet-stream')
        .split(';')[0]
        .trim() || 'application/octet-stream';

      const bodyBuffer = Buffer.isBuffer(req.body)
        ? req.body
        : typeof req.body === 'string'
        ? Buffer.from(req.body, 'utf8')
        : req.body && typeof req.body === 'object'
        ? Buffer.from(JSON.stringify(req.body), 'utf8')
        : Buffer.alloc(0);

      if (bodyBuffer.length === 0) {
        res.status(400).json({ ok: false, error: 'Data unggahan Bot WA kosong.' });
        return;
      }

      try {
        let fetchBody: BodyInit;
        const headers: Record<string, string> = {
          Accept: 'application/json, text/plain, */*',
          'User-Agent': 'WahyuDevTools/1.0 (+https://api.nexadev.my.id)',
        };

        if (mode === 'json') {
          headers['Content-Type'] = 'application/json';
          fetchBody = bodyBuffer.toString('utf8');
        } else if (mode === 'raw') {
          headers['Content-Type'] = headerCt;
          fetchBody = new Uint8Array(bodyBuffer);
        } else {
          const fd = new FormData();
          if (rawTarget === '/bot/tochannel') {
            for (const [fk, fv] of Object.entries(formFields)) {
              fd.append(fk, fv);
            }
          }
          fd.append('file', new Blob([new Uint8Array(bodyBuffer)], { type: headerCt }), filename || 'file');
          fetchBody = fd;
        }

        const upstreamRes = await fetch(upstreamUrl.toString(), {
          method: 'POST',
          body: fetchBody,
          headers,
          redirect: 'follow',
          signal: AbortSignal.timeout(120000),
        });

        const ct = (upstreamRes.headers.get('content-type') || '').toLowerCase();
        const rawText = await upstreamRes.text();
        res.setHeader('Cache-Control', 'no-store');

        if (ct.includes('application/json') || rawText.trim().startsWith('{') || rawText.trim().startsWith('[')) {
          try {
            const parsed = JSON.parse(rawText);
            res.status(upstreamRes.status).json(parsed);
            return;
          } catch {
            // fallback
          }
        }

        if (!upstreamRes.ok) {
          res.status(upstreamRes.status).json({
            ok: false,
            error: rawText.slice(0, 300) || `Server layanan mengembalikan status ${upstreamRes.status}.`,
          });
          return;
        }

        res.status(upstreamRes.status).json({ ok: true, raw: rawText });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        const isTimeout = msg.toLowerCase().includes('timeout') || msg.toLowerCase().includes('abort');
        res.status(isTimeout ? 504 : 502).json({
          ok: false,
          error: isTimeout
            ? 'Permintaan Bot WA melebihi batas 2 menit. Coba lagi.'
            : 'Gagal terhubung ke layanan Bot WhatsApp.',
        });
      }
    }
  );

  app.get('/api/nexa', requireAuth, requireVipAccess, async (req: Request, res: Response) => {
    const rawPath = typeof req.query.path === 'string' ? req.query.path : '';
    const allowedPath = resolveAllowedNexaPath(rawPath);
    if (!allowedPath) {
      res.status(400).json({
        ok: false,
        error: 'Endpoint tools tidak valid atau tidak diizinkan.',
      });
      return;
    }

    const isKeyed = NEXA_KEYED_PATHS.has(allowedPath);
    const resolvedKey = isKeyed ? await resolveEffectiveNexaApiKey() : null;
    let nexaKey = resolvedKey?.apiKey || '';

    if (isKeyed && !nexaKey) {
      res.status(401).json({
        ok: false,
        error: 'Fitur ini memerlukan konfigurasi API Key di Panel Admin.',
      });
      return;
    }

    const buildTargetUrl = (keyToUse: string): URL => {
      const url = new URL(`${NEXA_ORIGIN}${allowedPath}`);
      for (const [k, v] of Object.entries(req.query)) {
        if (k === 'path' || k === 'key' || k === 'apikey') continue;
        if (typeof v === 'string' && v.trim() !== '') {
          url.searchParams.set(k, v);
        } else if (Array.isArray(v) && typeof v[0] === 'string' && v[0].trim() !== '') {
          url.searchParams.set(k, v[0]);
        }
      }
      if (isKeyed && keyToUse) {
        url.searchParams.set('key', keyToUse);
      }
      return url;
    };

    const initialTargetUrl = buildTargetUrl(nexaKey);
    if (initialTargetUrl.origin !== NEXA_ORIGIN) {
      res.status(400).json({ ok: false, error: 'Origin tujuan tidak diizinkan.' });
      return;
    }

    const runUpstreamRequest = async (urlStr: string) =>
      fetch(urlStr, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(120000),
        headers: {
          Accept: 'application/json, image/*, video/*, audio/*, text/plain, */*',
          'User-Agent': 'WahyuDevTools/1.0 (+https://api.nexadev.my.id)',
        },
      });

    try {
      let upstreamRes = await runUpstreamRequest(initialTargetUrl.toString());
      let contentType = (upstreamRes.headers.get('content-type') || '').toLowerCase();

      // Auto-fallback for removebgv2 when upstream Cloudflare returns 502/503/504
      if (allowedPath === '/api/removebgv2/' && upstreamRes.status >= 502) {
        const fbUrl = new URL(`${NEXA_ORIGIN}/tools/remove/`);
        for (const [k, v] of initialTargetUrl.searchParams.entries()) {
          fbUrl.searchParams.set(k, v);
        }
        const fbRes = await runUpstreamRequest(fbUrl.toString());
        if (fbRes.ok || fbRes.status < 500) {
          upstreamRes = fbRes;
          contentType = (upstreamRes.headers.get('content-type') || '').toLowerCase();
        }
      }

      // If keyed tool gets rejected (401/403 or invalid key JSON) and auto-login is configured, refresh session + key once
      const shouldInspectKeyRetry =
        isKeyed &&
        resolvedKey?.hasAutoAccount &&
        (upstreamRes.status === 401 || upstreamRes.status === 403 || !upstreamRes.ok);

      let prefetchedBuf: Buffer | null = null;
      if (shouldInspectKeyRetry) {
        const refreshed = await resolveEffectiveNexaApiKey({ forceRefresh: true });
        if (refreshed.apiKey && refreshed.apiKey !== nexaKey) {
          nexaKey = refreshed.apiKey;
          upstreamRes = await runUpstreamRequest(buildTargetUrl(nexaKey).toString());
          contentType = (upstreamRes.headers.get('content-type') || '').toLowerCase();
        }
      } else if (isKeyed && resolvedKey?.hasAutoAccount && contentType.includes('application/json')) {
        prefetchedBuf = Buffer.from(await upstreamRes.arrayBuffer());
        const prefetchedText = prefetchedBuf.toString('utf8');
        if (
          /"(status|success|ok)"\s*:\s*false/i.test(prefetchedText) &&
          /key|limit|expired|invalid/i.test(prefetchedText)
        ) {
          const refreshed = await resolveEffectiveNexaApiKey({ forceRefresh: true });
          if (refreshed.apiKey && refreshed.apiKey !== nexaKey) {
            nexaKey = refreshed.apiKey;
            upstreamRes = await runUpstreamRequest(buildTargetUrl(nexaKey).toString());
            contentType = (upstreamRes.headers.get('content-type') || '').toLowerCase();
            prefetchedBuf = null;
          }
        }
      }

      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');

      const buf = prefetchedBuf !== null ? prefetchedBuf : Buffer.from(await upstreamRes.arrayBuffer());
      const cleanCt = contentType.split(';')[0].trim();
      const sniffedMime =
        !cleanCt.includes('json') && !cleanCt.startsWith('text/')
          ? sniffBufferMime(buf)
          : '';
      const resolvedMime =
        /^(image|video|audio)\//.test(cleanCt)
          ? cleanCt
          : sniffedMime || (cleanCt.includes('application/octet-stream') ? 'application/octet-stream' : '');

      const isBinary =
        upstreamRes.ok &&
        Boolean(resolvedMime) &&
        !cleanCt.includes('application/json') &&
        !cleanCt.startsWith('text/');

      if (isBinary) {
        res.status(upstreamRes.status);
        res.setHeader('Content-Type', resolvedMime);
        res.setHeader('Content-Length', String(buf.length));
        res.send(buf);
        if (isKeyed) triggerBackgroundDashboardRefresh();
        return;
      }

      const rawText = buf.toString('utf8');
      const trimmedText = rawText.trim();
      if (contentType.includes('application/json') || trimmedText.startsWith('{') || trimmedText.startsWith('[')) {
        try {
          const parsed = JSON.parse(rawText);
          res.status(upstreamRes.status).json(parsed);
          if (isKeyed && upstreamRes.ok) triggerBackgroundDashboardRefresh();
          return;
        } catch {
          // Fall through to text handling
        }
      }

      if (!upstreamRes.ok) {
        res.status(upstreamRes.status).json({
          ok: false,
          error: `Server layanan mengembalikan status ${upstreamRes.status}. Coba beberapa saat lagi.`,
        });
        return;
      }

      res.status(upstreamRes.status).json({
        ok: true,
        raw: rawText,
      });
      if (isKeyed) triggerBackgroundDashboardRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const isTimeout = msg.toLowerCase().includes('timeout') || msg.toLowerCase().includes('abort');
      res.status(isTimeout ? 504 : 502).json({
        ok: false,
        error: isTimeout
          ? 'Permintaan ke layanan tools melebihi batas 2 menit. Coba lagi sebentar.'
          : 'Tidak dapat terhubung ke layanan tools saat ini. Coba lagi nanti.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // Admin NexaDev Auto-Login, Cookie Session & Real-Time Dashboard Monitor
  // ---------------------------------------------------------------------------
  app.get(
    '/api/admin/nexa-account/status',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const envKey = (process.env.NEXA_API_KEY || '').trim();
        let state = await readNexaAccountState();
        const wantLive = req.query.live === '1' || req.query.live === 'true';

        if (wantLive && state && state.username && (state.password || state.cookieLogin)) {
          const lastSyncMs = state.lastSyncAt ? Date.parse(state.lastSyncAt) : 0;
          if (!lastSyncMs || Date.now() - lastSyncMs > 3000) {
            try {
              state = await syncNexaAccountSerialized();
            } catch {
              state = await readNexaAccountState();
            }
          }
        }

        res.setHeader('Cache-Control', 'no-store');
        res.json({
          ok: true,
          account: buildAdminNexaAccountView(state, envKey),
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Gagal memuat status akun NexaDev.';
        res.status(500).json({ ok: false, error: message });
      }
    }
  );

  app.post(
    '/api/admin/nexa-account/config',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const existing = await readNexaAccountState();
        const envKey = (process.env.NEXA_API_KEY || '').trim();
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
          string,
          unknown
        >;

        const username =
          typeof body.username === 'string' ? body.username.trim().slice(0, 120) : '';
        const inputPassword =
          typeof body.password === 'string' ? body.password.slice(0, 200) : '';
        const inputCookieRaw =
          typeof body.cookieLogin === 'string' ? body.cookieLogin.slice(0, 4096) : '';
        const sanitizedCookie = sanitizeCookieInput(inputCookieRaw);

        const effectivePassword = inputPassword || existing?.password || '';
        const effectiveCookie = sanitizedCookie || existing?.cookieLogin || '';

        if (!username) {
          res.status(400).json({
            ok: false,
            error: 'Username NexaDev wajib diisi.',
          });
          return;
        }
        if (!effectivePassword) {
          res.status(400).json({
            ok: false,
            error: 'Password NexaDev wajib diisi.',
          });
          return;
        }
        if (!effectiveCookie) {
          res.status(400).json({
            ok: false,
            error: 'Cookie Login NexaDev wajib diisi (contoh: PHPSESSID=...).',
          });
          return;
        }

        const candidateState: NexaAccountStoredState = {
          version: 1,
          username,
          password: effectivePassword,
          cookieLogin: effectiveCookie,
          activeCookie: sanitizedCookie ? effectiveCookie : existing?.activeCookie || effectiveCookie,
          updatedAt: new Date().toISOString(),
          lastLoginAt: existing?.lastLoginAt || null,
          lastLoginMethod: existing?.lastLoginMethod || null,
          lastSyncAt: existing?.lastSyncAt || null,
          lastSyncOk: existing?.lastSyncOk || false,
          lastSyncError: null,
          lastChangedAt: existing?.lastChangedAt || null,
          recentChanges: existing?.recentChanges || [],
          limitHistory: existing?.limitHistory || [],
          requestHistory: existing?.requestHistory || [],
          profile: existing?.profile || null,
        };

        // Strict order on save: login.php (username + password + cookie/cache) first -> dashboard.php second
        const synced = await syncNexaAccountSession(candidateState, {
          forceLogin: body.forceLogin !== false,
        });
        await writeNexaAccountState(synced);

        res.setHeader('Cache-Control', 'no-store');
        res.json({
          ok: true,
          account: buildAdminNexaAccountView(synced, envKey),
        });
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Gagal melakukan auto-login atau sinkronisasi ke dashboard NexaDev.';
        res.status(400).json({
          ok: false,
          error: message,
        });
      }
    }
  );

  app.post(
    '/api/admin/nexa-account/reveal-key',
    requireAuth,
    requireAdmin,
    async (_req: AuthedRequest, res: Response) => {
      try {
        const keyInfo = await resolveEffectiveNexaApiKey();
        if (!keyInfo.apiKey) {
          res.status(404).json({
            ok: false,
            error: 'API Key belum terdeteksi dari dashboard NexaDev.',
          });
          return;
        }
        res.setHeader('Cache-Control', 'no-store');
        res.json({
          ok: true,
          apiKey: keyInfo.apiKey,
          source: keyInfo.source,
        });
      } catch {
        res.status(500).json({
          ok: false,
          error: 'Gagal mengambil API Key.',
        });
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Admin Assistant WahyuDev Tools — Conversational AI API Key / Token Config
  // ---------------------------------------------------------------------------
  app.get(
    '/api/admin/ai-bot-config',
    requireAuth,
    requireAdmin,
    async (_req: AuthedRequest, res: Response) => {
      try {
        const stored = await readAiBotState(true);
        setNoStoreHeaders(res);
        res.json({
          ok: true,
          config: buildAiBotAdminView(stored),
        });
      } catch {
        res.status(500).json({
          ok: false,
          error: 'Gagal memuat konfigurasi token Assistant AI.',
        });
      }
    }
  );

  app.post(
    '/api/admin/ai-bot-config',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
          string,
          unknown
        >;
        const existing = await readAiBotState(true);

        if (body.clearKey === true) {
          await writeAiBotState(null);
          flushStoreSync();
          setNoStoreHeaders(res);
          res.json({
            ok: true,
            config: buildAiBotAdminView(null),
          });
          return;
        }

        const provider = sanitizeProviderOption(body.provider ?? 'gemini');
        const model = '';
        const rawInputKey =
          typeof body.apiKey === 'string' ? body.apiKey.trim().slice(0, 512) : '';
        const effectiveKey = rawInputKey || existing?.apiKey || '';

        if (!effectiveKey) {
          res.status(400).json({
            ok: false,
            error: 'Masukkan API Key / Token Assistant AI terlebih dahulu.',
          });
          return;
        }

        if (/\s/.test(effectiveKey) || effectiveKey.length < 10) {
          res.status(400).json({
            ok: false,
            error: 'Format API Key / Token tidak valid (pastikan tidak ada spasi dan panjangnya lengkap).',
          });
          return;
        }

        const nextState: AiBotStoredState = {
          version: 1,
          provider,
          model,
          apiKey: effectiveKey,
          updatedAt: new Date().toISOString(),
          lastTestAt: existing?.lastTestAt || null,
          lastTestOk: existing?.lastTestOk ?? null,
          lastTestError: existing?.lastTestError || null,
          lastTestModel: existing?.lastTestModel || null,
        };

        const resolved = resolveEffectiveAiBotCredentials(nextState);
        if (resolved && body.runTest !== false) {
          const testRes = await testAssistantBotConnection(resolved);
          nextState.lastTestAt = new Date().toISOString();
          nextState.lastTestOk = testRes.ok;
          nextState.lastTestError = testRes.ok ? null : testRes.error || 'Tes koneksi gagal.';
          nextState.lastTestModel = testRes.modelUsed;
        }

        await writeAiBotState(nextState);
        flushStoreSync();
        setNoStoreHeaders(res);
        res.json({
          ok: true,
          config: buildAiBotAdminView(nextState),
          testOk: nextState.lastTestOk,
          testError: nextState.lastTestError,
          testModel: nextState.lastTestModel,
        });
      } catch {
        res.status(500).json({
          ok: false,
          error: 'Gagal menyimpan konfigurasi token Assistant AI.',
        });
      }
    }
  );

  app.post(
    '/api/admin/ai-bot-config/test',
    requireAuth,
    requireAdmin,
    async (_req: AuthedRequest, res: Response) => {
      try {
        const stored = await readAiBotState(true);
        const resolved = resolveEffectiveAiBotCredentials(stored);
        const testRes = await testAssistantBotConnection(resolved);
        if (stored) {
          const updated: AiBotStoredState = {
            ...stored,
            lastTestAt: new Date().toISOString(),
            lastTestOk: testRes.ok,
            lastTestError: testRes.ok ? null : testRes.error || 'Tes koneksi gagal.',
            lastTestModel: testRes.modelUsed,
          };
          await writeAiBotState(updated).catch(() => {});
          schedulePersist();
        }
        setNoStoreHeaders(res);
        res.json({
          ok: testRes.ok,
          model: testRes.modelUsed,
          latencyMs: testRes.latencyMs,
          replyPreview: testRes.text,
          error: testRes.ok ? undefined : testRes.error || 'Gagal menghubungi Google Gemini.',
        });
      } catch {
        res.status(500).json({
          ok: false,
          error: 'Gagal menguji respons Assistant AI.',
        });
      }
    }
  );

  return app;
}

