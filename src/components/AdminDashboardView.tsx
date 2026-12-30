import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Gauge,
  KeyRound,
  Loader2,
  Lock,
  MessageSquare,
  Radar,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Timer,
  Trash2,
  Users,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { TOOL_CATEGORIES, TOOLS } from '../data/toolsCatalog';
import { AutoDismissAlert } from './AutoDismissAlert';
import type { TopUpOrderItem } from './TopUpView';

const PERMANENT_BROADCAST_TITLE = 'Pengumuman WahyuDev Tools';

function formatElapsedParts(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days} hr ${hours} jam ${mins} mnt`;
  if (hours > 0) return `${hours} jam ${mins} mnt ${secs} dtk`;
  return `${mins} mnt ${secs} dtk`;
}

function formatLiveVipDuration(
  nowMs: number,
  startedAt: number | null | undefined,
  expiresAt: number | null | undefined,
  isPermanent: boolean
): { elapsed: string; remaining: string; expired: boolean } {
  const elapsed = startedAt ? `Aktif ${formatElapsedParts(nowMs - startedAt)}` : 'Aktif';
  if (isPermanent) {
    return { elapsed, remaining: 'Permanen (Selamanya)', expired: false };
  }
  if (typeof expiresAt === 'number') {
    const remMs = expiresAt - nowMs;
    if (remMs <= 0) {
      return { elapsed, remaining: 'Masa habis · Auto-hapus', expired: true };
    }
    return { elapsed, remaining: `Sisa ${formatElapsedParts(remMs)}`, expired: false };
  }
  return { elapsed, remaining: 'Aktif', expired: false };
}

interface AdminStats {
  totalUsers: number;
  onlineUsers: number;
  regularUsers?: number;
  adminCount?: number;
  maxRegisteredUsers?: number;
  registeredRegularUsers?: number;
  registrationRemaining?: number | null;
  registrationLimitReached?: boolean;
  adminOnline24h?: boolean;
  aiAutoReplyEnabled?: boolean;
  databaseConnected?: boolean;
  unreadAdminChats: number;
  unreadAdminNotifs: number;
}

interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  provider: 'email-otp' | 'google';
  isAdmin: boolean;
  isVip?: boolean;
  vipAlightMotion?: boolean;
  vipCapcut?: boolean;
  vipAlightMotionExpiresAt?: number | null;
  vipCapcutExpiresAt?: number | null;
  vipTier?: 'none' | 'am-weekly' | 'capcut-weekly' | 'combo-weekly' | 'both' | 'plus' | 'pro' | 'max';
  vipExpiresAt?: number | null;
  vipStartedAt?: number | null;
  vipLabel?: string;
  passwordStatus: 'protected' | 'google' | 'unset';
  channelJoined: boolean;
  online: boolean;
  createdAt: string;
}

interface AdminNotificationRow {
  id: string;
  recipient: string;
  title: string;
  body: string;
  type: 'system' | 'topup' | 'chat' | 'purchase_request';
  createdAt: string;
}

interface NexaParamSpec {
  n: string;
  t: string;
  r: number;
  d: string;
}

interface NexaFieldDiff {
  field: string;
  before: string;
  after: string;
}

interface NexaEndpointChange {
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

interface NexaCategoryChange {
  type: 'added' | 'modified' | 'removed';
  key: string;
  label: string;
  detail: string;
}

interface NexaLocalKeyMismatch {
  path: string;
  name: string;
  remoteNeedKey: boolean;
  localNeedKey: boolean;
}

interface NexaUpdateScanResult {
  ok: boolean;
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
  copyPayload: string;
}

interface NexaHistoryPoint {
  ts: number;
  value: number;
}

interface NexaAccountStatusView {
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
  } | null;
}

interface AiBotConfigView {
  configured: boolean;
  provider: 'auto' | 'deepseek' | 'openrouter' | 'groq' | 'gemini';
  detectedProvider: 'deepseek' | 'openrouter' | 'groq' | 'gemini' | null;
  model: string;
  defaultModel: string;
  keyMasked: string;
  keyLength: number;
  source: 'admin-panel' | 'env' | 'none';
  updatedAt: string | null;
  lastTestAt: string | null;
  lastTestOk: boolean | null;
  lastTestError: string | null;
  lastTestModel: string | null;
}

function getWibResetClock(
  nowMs: number,
  resetTargetMs?: number | null,
  _resetElapsedPercent?: number | null
): {
  countdown: string;
  elapsedPct: number;
} {
  const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
  const MS_IN_DAY = 86_400_000;

  // Always compute progress % from true WIB clock (UTC+7):
  // e.g. 15:46 WIB -> 66%, 16:27 WIB -> 69%, 16:36 WIB -> 69% (never raw UTC 40%).
  const wibMs = nowMs + WIB_OFFSET_MS;
  const elapsedMs = ((wibMs % MS_IN_DAY) + MS_IN_DAY) % MS_IN_DAY;
  const elapsedPct = Math.min(100, Math.max(0, Math.round((elapsedMs / MS_IN_DAY) * 100)));

  // Exact NexaDev anchor (10:00:00.000 UTC / 17:00:00.000 WIB)
  const anchorDate = new Date(nowMs);
  anchorDate.setUTCHours(10, 0, 0, 0);
  if (anchorDate.getTime() <= nowMs) {
    anchorDate.setUTCDate(anchorDate.getUTCDate() + 1);
  }
  const anchorMs = anchorDate.getTime();

  let targetMs = anchorMs;
  if (typeof resetTargetMs === 'number' && Number.isFinite(resetTargetMs) && resetTargetMs > 0) {
    let diff = resetTargetMs - nowMs;
    while (diff < 0) diff += MS_IN_DAY;
    const candidateMs = nowMs + (diff % MS_IN_DAY);
    // Snap to exact anchor when within +/-30s so latency/stale DB records never drift 1-3s ahead.
    const wrappedDelta =
      ((((candidateMs - anchorMs + MS_IN_DAY / 2) % MS_IN_DAY) + MS_IN_DAY) % MS_IN_DAY) -
      MS_IN_DAY / 2;
    targetMs = Math.abs(wrappedDelta) <= 30_000 ? anchorMs : Math.round(candidateMs / 60_000) * 60_000;
  }

  const remainingMs = Math.max(0, targetMs - nowMs);
  const totalSec = Math.ceil(remainingMs / 1000);
  const clampedSec = totalSec >= 86_400 ? 0 : totalSec;
  const hh = String(Math.floor(clampedSec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((clampedSec % 3600) / 60)).padStart(2, '0');
  const ss = String(clampedSec % 60).padStart(2, '0');

  return { countdown: `${hh}:${mm}:${ss}`, elapsedPct };
}

interface AdminDashboardViewProps {
  authHeader: string;
  onOpenChatWithUser: (email: string) => void;
  onTemplatesChanged?: () => void;
  onLiveStatusChanged?: (status: { adminOnline24h: boolean; aiAutoReplyEnabled: boolean }) => void;
  onNotificationsChanged?: () => void;
  onPresenceChanged?: (presence: {
    onlineCount: number;
    userCount?: number;
    adminCount?: number;
    totalRegistered: number;
    updatedAt?: number;
  }) => void;
}

export function AdminDashboardView({
  authHeader,
  onOpenChatWithUser,
  onTemplatesChanged: _onTemplatesChanged,
  onLiveStatusChanged,
  onNotificationsChanged,
  onPresenceChanged,
}: AdminDashboardViewProps) {
  type AdminTabId = 'overview' | 'api' | 'updates' | 'users' | 'vip' | 'notifications';
  const [adminTab, setAdminTab] = useState<AdminTabId>(() => {
    try {
      const saved = sessionStorage.getItem('wd_admin_tab');
      if (
        saved === 'overview' ||
        saved === 'api' ||
        saved === 'updates' ||
        saved === 'users' ||
        saved === 'vip' ||
        saved === 'notifications'
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'overview';
  });
  const handleSelectAdminTab = useCallback((tab: AdminTabId) => {
    setAdminTab(tab);
    try {
      sessionStorage.setItem('wd_admin_tab', tab);
    } catch {
      // ignore storage errors
    }
  }, []);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [recentNotifications, setRecentNotifications] = useState<AdminNotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [vipOrders, setVipOrders] = useState<TopUpOrderItem[]>([]);
  const [processingOrderId, setProcessingOrderId] = useState<string | null>(null);
  const [proofLightbox, setProofLightbox] = useState<string | null>(null);
  const [confirmedBoxTab, setConfirmedBoxTab] = useState<'approved' | 'rejected'>('approved');

  const [nexaScan, setNexaScan] = useState<NexaUpdateScanResult | null>(null);
  const [nexaScanning, setNexaScanning] = useState(false);
  const [nexaScanError, setNexaScanError] = useState('');
  const [nexaSyncingBaseline, setNexaSyncingBaseline] = useState(false);
  const [nexaCopied, setNexaCopied] = useState(false);
  const [nexaDetailsExpanded, setNexaDetailsExpanded] = useState(true);
  const nexaScanInFlightRef = useRef(false);

  // NexaDev Auto-Login (login.php) & Real-Time Dashboard (dashboard.php)
  const [nexaAccount, setNexaAccount] = useState<NexaAccountStatusView | null>(null);
  const [nexaCredUsername, setNexaCredUsername] = useState('');
  const [nexaCredPassword, setNexaCredPassword] = useState('');
  const [nexaShowPassword, setNexaShowPassword] = useState(false);
  const [nexaCredCookie, setNexaCredCookie] = useState('');
  const [nexaAccountSaving, setNexaAccountSaving] = useState(false);
  const [nexaAccountError, setNexaAccountError] = useState('');
  const [nexaRevealedApiKey, setNexaRevealedApiKey] = useState('');
  const [nexaRevealingKey, setNexaRevealingKey] = useState(false);
  const [nexaCopiedApiKey, setNexaCopiedApiKey] = useState(false);
  const [wibNowMs, setWibNowMs] = useState(() => Date.now());
  const nexaAccountInFlightRef = useRef(false);
  const [updatingVipEmail, setUpdatingVipEmail] = useState<string | null>(null);

  // Assistant WahyuDev Tools — Conversational AI API Key / Token Config
  const [aiBotConfig, setAiBotConfig] = useState<AiBotConfigView | null>(null);
  const [aiBotProvider, setAiBotProvider] = useState<'auto' | 'deepseek' | 'openrouter' | 'groq' | 'gemini'>('auto');
  const [aiBotModel, setAiBotModel] = useState('');
  const [aiBotApiKey, setAiBotApiKey] = useState('');
  const [aiBotShowKey, setAiBotShowKey] = useState(false);
  const [aiBotSaving, setAiBotSaving] = useState(false);
  const [aiBotTesting, setAiBotTesting] = useState(false);
  const [aiBotError, setAiBotError] = useState('');
  const [aiBotPreview, setAiBotPreview] = useState('');
  const [aiBotGuideOpen, setAiBotGuideOpen] = useState(false);

  // Live Status toggles
  const [togglingStatus, setTogglingStatus] = useState(false);

  // Notification Modal
  const [notifTarget, setNotifTarget] = useState<string>('all');
  const [notifTitle, setNotifTitle] = useState(PERMANENT_BROADCAST_TITLE);
  const [notifBody, setNotifBody] = useState('');
  const [sendingNotif, setSendingNotif] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  // Global Notification Delete
  const [deletingNotifId, setDeletingNotifId] = useState<string | null>(null);
  const [clearingAllNotifs, setClearingAllNotifs] = useState(false);

  // Delete Confirm Modal
  const [deleteTargetEmail, setDeleteTargetEmail] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Registration Limit Cap (0 = unlimited)
  const [maxUsersInput, setMaxUsersInput] = useState('0');
  const [savingMaxUsers, setSavingMaxUsers] = useState(false);
  const maxUsersInputSyncedRef = useRef(false);

  // Password Editor Modal
  const [passwordTarget, setPasswordTarget] = useState<AdminUserRow | null>(null);
  const [newUserPassword, setNewUserPassword] = useState('');
  const [showNewUserPassword, setShowNewUserPassword] = useState(true);
  const [savingPassword, setSavingPassword] = useState(false);
  const [savedPasswordValue, setSavedPasswordValue] = useState('');
  const [copiedNewPass, setCopiedNewPass] = useState(false);

  const onLiveStatusChangedRef = useRef(onLiveStatusChanged);
  onLiveStatusChangedRef.current = onLiveStatusChanged;
  const onPresenceChangedRef = useRef(onPresenceChanged);
  onPresenceChangedRef.current = onPresenceChanged;
  const hasLoadedOverviewRef = useRef(false);
  const overviewInFlightRef = useRef(false);
  const overviewSeqRef = useRef(0);

  const buildHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { 'X-Requested-With': 'GalaxyHub' };
    if (authHeader) h.Authorization = authHeader;
    return h;
  }, [authHeader]);

  const loadVipOrders = useCallback(async () => {
    try {
      const resp = await fetch('/api/topup/orders', {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && Array.isArray(data.orders)) {
        setVipOrders(data.orders as TopUpOrderItem[]);
      }
    } catch {
      // Ignore transient error
    }
  }, [buildHeaders]);

  const handleSetUserVip = async (
    email: string,
    mode: 'none' | 'am-weekly' | 'capcut-weekly' | 'both'
  ) => {
    setUpdatingVipEmail(email);
    setBanner(null);
    try {
      const resp = await fetch('/api/admin/users/vip', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          ...buildHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, mode }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        setBanner({ type: 'err', text: data.error || 'Gagal memperbarui status VIP user.' });
        return;
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.email.toLowerCase() === email.toLowerCase()
            ? {
                ...u,
                isVip: Boolean(data.isVip),
                vipAlightMotion: Boolean(data.vipAlightMotion),
                vipCapcut: Boolean(data.vipCapcut),
                vipAlightMotionExpiresAt: data.vipAlightMotionExpiresAt ?? null,
                vipCapcutExpiresAt: data.vipCapcutExpiresAt ?? null,
                vipTier: data.vipTier,
                vipExpiresAt: data.vipExpiresAt ?? null,
                vipStartedAt: data.vipStartedAt ?? null,
                vipLabel: data.vipLabel || '',
              }
            : u
        )
      );
      setBanner({
        type: 'ok',
        text: data.isVip
          ? `Status ${data.vipLabel} berhasil diaktifkan untuk ${email} (perhitungan hari berjalan real-time).`
          : `Status VIP untuk ${email} dinonaktifkan (kembali ke akun Standar / Non-VIP).`,
      });
      onNotificationsChanged?.();
    } catch {
      setBanner({ type: 'err', text: 'Gagal terhubung ke server saat mengubah VIP.' });
    } finally {
      setUpdatingVipEmail(null);
    }
  };

  const handleVipOrderAction = async (orderId: string, action: 'approve' | 'reject') => {
    setProcessingOrderId(orderId);
    setBanner(null);
    try {
      const resp = await fetch(`/api/admin/topup/${encodeURIComponent(orderId)}/${action}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          ...buildHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        setBanner({ type: 'err', text: data.error || 'Gagal memproses pesanan VIP.' });
        return;
      }
      setBanner({
        type: 'ok',
        text:
          action === 'approve'
            ? 'Pesanan VIP disetujui dan langsung aktif pada akun user!'
            : 'Pesanan VIP berhasil ditolak.',
      });
      await Promise.all([loadVipOrders(), loadOverview(true, true)]);
      onNotificationsChanged?.();
    } catch {
      setBanner({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setProcessingOrderId(null);
    }
  };

  const loadOverview = useCallback(
    async (silent = false, force = false): Promise<boolean> => {
      if (overviewInFlightRef.current && !force) return true;
      overviewInFlightRef.current = true;
      const reqSeq = ++overviewSeqRef.current;
      if (!silent && !hasLoadedOverviewRef.current) setLoading(true);
      try {
        const resp = await fetch('/api/admin/overview', {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: buildHeaders(),
        });
        const data = await resp.json().catch(() => ({}));
        if (reqSeq !== overviewSeqRef.current) return true;
        if (!resp.ok) {
          setError(data.error || 'Gagal memuat dashboard Admin.');
          return false;
        }
        hasLoadedOverviewRef.current = true;
        setError('');
        const nextStats = data.stats as AdminStats;
        setStats(nextStats);
        if (!maxUsersInputSyncedRef.current && typeof nextStats?.maxRegisteredUsers === 'number') {
          setMaxUsersInput(String(Math.max(0, Math.floor(nextStats.maxRegisteredUsers))));
          maxUsersInputSyncedRef.current = true;
        }
        setUsers((data.users || []) as AdminUserRow[]);
        setRecentNotifications((data.recentNotifications || []) as AdminNotificationRow[]);
        if (typeof nextStats?.onlineUsers === 'number') {
          onPresenceChangedRef.current?.({
            onlineCount: nextStats.onlineUsers,
            userCount: nextStats.regularUsers,
            adminCount: nextStats.adminCount,
            totalRegistered: nextStats.totalUsers,
            updatedAt: Date.now(),
          });
        }
        if (typeof nextStats?.adminOnline24h === 'boolean') {
          onLiveStatusChangedRef.current?.({
            adminOnline24h: nextStats.adminOnline24h,
            aiAutoReplyEnabled: !nextStats.adminOnline24h,
          });
        }
        return true;
      } catch {
        if (reqSeq === overviewSeqRef.current) {
          setError('Gagal terhubung ke server Admin.');
        }
        return false;
      } finally {
        if (reqSeq === overviewSeqRef.current) {
          overviewInFlightRef.current = false;
          if (!silent) setLoading(false);
        }
      }
    },
    [buildHeaders]
  );

  const handleCheckNexaUpdates = useCallback(
    async (silent = false) => {
      if (nexaScanInFlightRef.current) return;
      nexaScanInFlightRef.current = true;
      if (!silent) {
        setNexaScanning(true);
        setNexaScanError('');
      }
      try {
        const resp = await fetch('/api/admin/nexa-updates/check', {
          method: 'POST',
          credentials: 'same-origin',
          headers: buildHeaders(),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.ok) {
          if (!silent || !nexaScan) {
            setNexaScanError(
              data.error || 'Gagal memindai pembaruan dari https://api.nexadev.my.id.'
            );
          }
          return;
        }
        const parsed = data as NexaUpdateScanResult;
        setNexaScan(parsed);
        setNexaScanError('');
        if (parsed.hasUpdates) {
          setNexaDetailsExpanded(true);
        }
      } catch {
        if (!silent || !nexaScan) {
          setNexaScanError('Koneksi gagal saat memindai https://api.nexadev.my.id.');
        }
      } finally {
        nexaScanInFlightRef.current = false;
        if (!silent) setNexaScanning(false);
      }
    },
    [buildHeaders, nexaScan]
  );

  const handleCopyNexaUpdates = async () => {
    if (!nexaScan?.hasUpdates || !nexaScan.copyPayload) return;
    const text = nexaScan.copyPayload;
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setNexaCopied(true);
      setBanner({
        type: 'ok',
        text: 'Semua detail update berhasil disalin! Tinggal tempel ke chat agar langsung diupdate, lalu kamu tinggal push ke GitHub.',
      });
      window.setTimeout(() => setNexaCopied(false), 2600);
    } else {
      setBanner({
        type: 'err',
        text: 'Browser memblokir salin otomatis. Salin manual teks detail update di bawah.',
      });
    }
  };

  const handleAcknowledgeNexaUpdates = async () => {
    setNexaSyncingBaseline(true);
    setNexaScanError('');
    try {
      const resp = await fetch('/api/admin/nexa-updates/acknowledge', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        setNexaScanError(data.error || 'Gagal menandai baseline sudah sinkron.');
        return;
      }
      setNexaScan(data as NexaUpdateScanResult);
      setNexaCopied(false);
      setBanner({
        type: 'ok',
        text: 'Baseline scanner berhasil disinkronkan ke kondisi terbaru https://api.nexadev.my.id.',
      });
    } catch {
      setNexaScanError('Koneksi gagal saat menyinkronkan baseline scanner.');
    } finally {
      setNexaSyncingBaseline(false);
    }
  };

  const loadNexaAccountStatus = useCallback(
    async (live = true, _silent = false) => {
      if (nexaAccountInFlightRef.current) return;
      nexaAccountInFlightRef.current = true;
      try {
        const resp = await fetch(`/api/admin/nexa-account/status?live=${live ? '1' : '0'}`, {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: buildHeaders(),
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data.account) {
          const acc = data.account as NexaAccountStatusView;
          setNexaAccount(acc);
          setNexaCredUsername((prev) => prev || acc.username || '');
          if (acc.lastSyncError) {
            setNexaAccountError(acc.lastSyncError);
          } else {
            setNexaAccountError('');
          }
        }
      } catch {
        // Ignore silent polling failure
      } finally {
        nexaAccountInFlightRef.current = false;
      }
    },
    [buildHeaders]
  );

  const handleSaveNexaAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const username = nexaCredUsername.trim();
    const password = nexaCredPassword;
    const cookieLogin = nexaCredCookie.trim();

    if (!username) {
      setNexaAccountError('Username NexaDev wajib diisi.');
      return;
    }
    if (!password && !nexaAccount?.hasPassword) {
      setNexaAccountError('Password NexaDev wajib diisi.');
      return;
    }
    if (!cookieLogin && !nexaAccount?.hasCookieLogin) {
      setNexaAccountError('Cookie / Cache Login wajib diisi (contoh: PHPSESSID=...).');
      return;
    }

    setNexaAccountSaving(true);
    setNexaAccountError('');
    setBanner(null);

    try {
      const resp = await fetch('/api/admin/nexa-account/config', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          ...buildHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username,
          password,
          cookieLogin,
          forceLogin: true,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        setNexaAccountError(
          data.error || 'Gagal login ke https://api.nexadev.my.id/home/login.php.'
        );
        return;
      }
      const acc = data.account as NexaAccountStatusView;
      setNexaAccount(acc);
      setNexaCredPassword('');
      setNexaCredCookie('');
      setNexaRevealedApiKey('');
      setBanner({
        type: 'ok',
        text: acc.apiKeyConfigured
          ? `Auto-login login.php berhasil! API Key & detail limit dari dashboard.php sudah aktif otomatis (${acc.profile?.limitText || 'Terhubung'}).`
          : 'Auto-login ke login.php dan sinkronisasi dashboard.php berhasil.',
      });
    } catch {
      setNexaAccountError('Koneksi gagal saat menghubungi server auto-login NexaDev.');
    } finally {
      setNexaAccountSaving(false);
    }
  };

  const handleRevealOrCopyNexaKey = async (copyAlso: boolean) => {
    let key = nexaRevealedApiKey;
    if (!key) {
      setNexaRevealingKey(true);
      try {
        const resp = await fetch('/api/admin/nexa-account/reveal-key', {
          method: 'POST',
          credentials: 'same-origin',
          headers: buildHeaders(),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.apiKey) {
          setNexaAccountError(data.error || 'API Key belum terdeteksi.');
          return;
        }
        key = String(data.apiKey);
        setNexaRevealedApiKey(key);
      } catch {
        setNexaAccountError('Gagal mengambil API Key dari server.');
        return;
      } finally {
        setNexaRevealingKey(false);
      }
    }
    if (copyAlso && key) {
      try {
        await navigator.clipboard.writeText(key);
        setNexaCopiedApiKey(true);
        window.setTimeout(() => setNexaCopiedApiKey(false), 2000);
      } catch {
        // Ignore clipboard errors
      }
    }
  };

  const loadAiBotConfig = useCallback(async () => {
    try {
      const resp = await fetch('/api/admin/ai-bot-config', {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.config) {
        const cfg = data.config as AiBotConfigView;
        setAiBotConfig(cfg);
        setAiBotProvider(cfg.provider || 'auto');
        setAiBotModel(cfg.model || '');
      }
    } catch {
      // Ignore silent load error
    }
  }, [buildHeaders]);

  const handleSaveAiBotConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const keyTrim = aiBotApiKey.trim();
    if (!keyTrim && aiBotConfig?.source !== 'admin-panel') {
      setAiBotError('Masukkan API Key / Token terlebih dahulu (lihat panduan link gratis di bawah jika belum punya).');
      return;
    }
    setAiBotSaving(true);
    setAiBotError('');
    setAiBotPreview('');
    try {
      const resp = await fetch('/api/admin/ai-bot-config', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          ...buildHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          provider: aiBotProvider,
          model: aiBotModel.trim(),
          apiKey: keyTrim || undefined,
          runTest: true,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        setAiBotError(data.error || 'Gagal menyimpan token Assistant AI.');
        return;
      }
      const cfg = data.config as AiBotConfigView;
      setAiBotConfig(cfg);
      setAiBotApiKey('');
      if (data.testOk === false && data.testError) {
        setAiBotError(`Token tersimpan, namun tes koneksi gagal: ${data.testError}`);
      } else {
        setBanner({
          type: 'ok',
          text: `Token Assistant WahyuDev Tools aktif (${cfg.detectedProvider?.toUpperCase() || 'AI'}) dan siap diajak ngobrol di Live Chat.`,
        });
      }
    } catch {
      setAiBotError('Gagal menghubungi server saat menyimpan token Assistant AI.');
    } finally {
      setAiBotSaving(false);
    }
  };

  const handleTestAiBotConnection = async () => {
    setAiBotTesting(true);
    setAiBotError('');
    setAiBotPreview('');
    try {
      const resp = await fetch('/api/admin/ai-bot-config/test', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      const data = await resp.json().catch(() => ({}));
      if (data.config) setAiBotConfig(data.config as AiBotConfigView);
      if (!resp.ok || !data.ok) {
        setAiBotError(data.error || 'Tes koneksi token gagal. Periksa token atau kuota provider.');
        return;
      }
      setAiBotPreview(String(data.replyPreview || 'Assistant siap diajak ngobrol!'));
    } catch {
      setAiBotError('Koneksi gagal saat mengetes Assistant AI.');
    } finally {
      setAiBotTesting(false);
    }
  };

  const handleClearAiBotToken = async () => {
    setAiBotSaving(true);
    setAiBotError('');
    setAiBotPreview('');
    try {
      const resp = await fetch('/api/admin/ai-bot-config', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          ...buildHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ clearKey: true }),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.ok) {
        setAiBotConfig(data.config as AiBotConfigView);
        setAiBotApiKey('');
        setAiBotModel('');
        setBanner({
          type: 'ok',
          text: 'Token Assistant tersimpan di Admin Panel berhasil dihapus.',
        });
      }
    } catch {
      setAiBotError('Gagal menghapus token Assistant AI.');
    } finally {
      setAiBotSaving(false);
    }
  };

  useEffect(() => {
    loadOverview(false);
    loadVipOrders();
    void loadNexaAccountStatus(true, true);
    void loadAiBotConfig();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadOverview(true);
        loadVipOrders();
      }
    }, 25_000);
    const nexaAccountTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadNexaAccountStatus(true, true);
      }
    }, 5_000);
    // Wall-clock aligned ticker so seconds count down smoothly (05 -> 04 -> 03...) without skipping
    let wibTimer = 0;
    let clockActive = true;
    const scheduleNextTick = () => {
      if (!clockActive) return;
      const now = Date.now();
      setWibNowMs(now);
      const delay = Math.max(50, 1000 - (now % 1000) + 10);
      wibTimer = window.setTimeout(scheduleNextTick, delay);
    };
    scheduleNextTick();
    return () => {
      clockActive = false;
      window.clearInterval(timer);
      window.clearInterval(nexaAccountTimer);
      window.clearTimeout(wibTimer);
    };
  }, [loadOverview, loadVipOrders, loadNexaAccountStatus, loadAiBotConfig]);

  const handleToggleAdminOnline = async (nextAdminOnline: boolean) => {
    setTogglingStatus(true);
    setBanner(null);
    try {
      const resp = await fetch('/api/admin/live-status', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          ...buildHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          adminOnline24h: nextAdminOnline,
          aiAutoReplyEnabled: !nextAdminOnline,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        setBanner({ type: 'err', text: data.error || 'Gagal mengubah status live Admin.' });
        return;
      }
      const nextOnline = Boolean(data.adminOnline24h);
      const nextAi = !nextOnline;
      setStats((prev) =>
        prev
          ? {
              ...prev,
              adminOnline24h: nextOnline,
              aiAutoReplyEnabled: nextAi,
            }
          : prev
      );
      onLiveStatusChanged?.({
        adminOnline24h: nextOnline,
        aiAutoReplyEnabled: nextAi,
      });
      setBanner({
        type: 'ok',
        text: `Status diperbarui: Admin ${nextOnline ? 'ON (AI Auto-Reply otomatis OFF)' : 'OFF (AI Auto-Reply otomatis ON)'}.`,
      });
    } catch {
      setBanner({ type: 'err', text: 'Koneksi gagal saat mengubah status live.' });
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveTitle =
      notifTarget === 'all' ? PERMANENT_BROADCAST_TITLE : notifTitle.trim();
    if (!effectiveTitle || !notifBody.trim()) return;
    setSendingNotif(true);
    setBanner(null);
    try {
      const resp = await fetch('/api/admin/users/notify', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          ...buildHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: notifTarget,
          title: effectiveTitle,
          body: notifBody.trim(),
          type: 'system',
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setBanner({ type: 'err', text: data.error || 'Gagal mengirim notifikasi.' });
        return;
      }
      setBanner({
        type: 'ok',
        text:
          notifTarget === 'all'
            ? `Broadcast terkirim ke ${data.sent ?? 0} user terdaftar.`
            : `Notifikasi terkirim ke ${notifTarget}.`,
      });
      setNotifOpen(false);
      setNotifTitle(PERMANENT_BROADCAST_TITLE);
      setNotifBody('');
      await loadOverview(true, true);
      onNotificationsChanged?.();
    } catch {
      setBanner({ type: 'err', text: 'Koneksi gagal saat mengirim notifikasi.' });
    } finally {
      setSendingNotif(false);
    }
  };

  const handleDeleteNotificationGlobal = async (id: string) => {
    setDeletingNotifId(id);
    setBanner(null);
    try {
      const resp = await fetch(`/api/admin/notifications/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setBanner({ type: 'err', text: data.error || 'Gagal menghapus notifikasi.' });
        return;
      }
      setBanner({
        type: 'ok',
        text: `Notifikasi berhasil dihapus (${data.deletedCount ?? 1} item dibersihkan).`,
      });
      await loadOverview(true, true);
      onNotificationsChanged?.();
    } catch {
      setBanner({ type: 'err', text: 'Koneksi gagal saat menghapus notifikasi.' });
    } finally {
      setDeletingNotifId(null);
    }
  };

  const handleClearAllNotificationsGlobal = async () => {
    setClearingAllNotifs(true);
    setBanner(null);
    try {
      const resp = await fetch('/api/admin/notifications', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setBanner({ type: 'err', text: data.error || 'Gagal membersihkan notifikasi.' });
        return;
      }
      setBanner({
        type: 'ok',
        text: `Seluruh notifikasi dibersihkan dari semua akun (${data.deletedCount ?? 0} dihapus).`,
      });
      await loadOverview(true, true);
      onNotificationsChanged?.();
    } catch {
      setBanner({ type: 'err', text: 'Koneksi gagal saat membersihkan notifikasi.' });
    } finally {
      setClearingAllNotifs(false);
    }
  };

  const handleDeleteUser = async (email: string) => {
    setDeleting(true);
    setBanner(null);
    try {
      const resp = await fetch(`/api/admin/users/${encodeURIComponent(email)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setBanner({ type: 'err', text: data.error || 'Gagal menghapus akun user.' });
        return;
      }
      if (data?.presence) {
        onPresenceChangedRef.current?.(data.presence);
      }
      setBanner({ type: 'ok', text: `Akun ${email} berhasil dihapus permanen.` });
      setDeleteTargetEmail(null);
      await loadOverview(true, true);
    } catch {
      setBanner({ type: 'err', text: 'Koneksi gagal saat menghapus user.' });
    } finally {
      setDeleting(false);
    }
  };

  const generateRandomPassword = () => {
    const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
    const values = new Uint32Array(12);
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      window.crypto.getRandomValues(values);
    } else {
      for (let i = 0; i < values.length; i += 1) {
        values[i] = Math.floor(Math.random() * 0xffffffff);
      }
    }
    let result = '';
    for (let i = 0; i < values.length; i += 1) {
      result += charset[values[i] % charset.length];
    }
    setNewUserPassword(result);
    setShowNewUserPassword(true);
    setSavedPasswordValue('');
    setCopiedNewPass(false);
  };

  const handleCopyPassword = async (value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedNewPass(true);
      window.setTimeout(() => setCopiedNewPass(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const closePasswordModal = () => {
    setPasswordTarget(null);
    setNewUserPassword('');
    setShowNewUserPassword(true);
    setSavedPasswordValue('');
    setCopiedNewPass(false);
  };

  const handleAdminSetUserPassword = async () => {
    if (!passwordTarget) return;
    const trimmed = newUserPassword.trim();
    if (trimmed.length < 6) {
      setBanner({ type: 'err', text: 'Password baru minimal 6 karakter.' });
      return;
    }
    if (trimmed.length > 200) {
      setBanner({ type: 'err', text: 'Password baru maksimal 200 karakter.' });
      return;
    }

    setSavingPassword(true);
    setBanner(null);
    try {
      const resp = await fetch('/api/admin/users/password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...buildHeaders(),
        },
        body: JSON.stringify({
          email: passwordTarget.email,
          newPassword: trimmed,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setBanner({ type: 'err', text: data.error || 'Gagal mengganti password user.' });
        return;
      }
      setUsers((prev) =>
        prev.map((row) =>
          row.email === passwordTarget.email
            ? { ...row, passwordStatus: 'protected' }
            : row
        )
      );
      setSavedPasswordValue(trimmed);
      setCopiedNewPass(false);
      setBanner({
        type: 'ok',
        text: `Password untuk ${passwordTarget.email} berhasil diperbarui.`,
      });
    } catch {
      setBanner({ type: 'err', text: 'Koneksi gagal saat mengganti password user.' });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSaveRegistrationLimit = async (overrideLimit?: number) => {
    const rawNum =
      typeof overrideLimit === 'number'
        ? overrideLimit
        : Number(String(maxUsersInput || '0').replace(/[^\d]/g, '') || 0);
    if (!Number.isFinite(rawNum) || rawNum < 0 || rawNum > 1_000_000) {
      setBanner({
        type: 'err',
        text: 'Batas user maksimal harus antara 0 (Tanpa Batas) sampai 1.000.000.',
      });
      return;
    }
    const cleanLimit = Math.floor(rawNum);
    setMaxUsersInput(String(cleanLimit));
    setSavingMaxUsers(true);
    setBanner(null);
    try {
      const resp = await fetch('/api/admin/registration-limit', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...buildHeaders(),
        },
        body: JSON.stringify({ maxRegisteredUsers: cleanLimit }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        setBanner({ type: 'err', text: data.error || 'Gagal menyimpan batas pendaftaran user.' });
        return;
      }
      setStats((prev) =>
        prev
          ? {
              ...prev,
              maxRegisteredUsers: data.maxRegisteredUsers,
              registeredRegularUsers: data.registeredRegularUsers,
              registrationRemaining: data.registrationRemaining,
              registrationLimitReached: data.registrationLimitReached,
            }
          : prev
      );
      setBanner({
        type: 'ok',
        text:
          cleanLimit === 0
            ? 'Batas pendaftaran dibuka (Tanpa Batas user baru).'
            : `Batas pendaftaran user baru berhasil diatur maksimal ${cleanLimit.toLocaleString('id-ID')} user.`,
      });
    } catch {
      setBanner({ type: 'err', text: 'Gagal terhubung ke server saat menyimpan batas pendaftaran.' });
    } finally {
      setSavingMaxUsers(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.provider.toLowerCase().includes(q)
    );
  });

  if (loading && !stats) {
    return (
      <div className="manga-panel p-12 text-center font-mono text-sm font-bold text-[#0A0A0A] dark:text-[#E6E9EF] flex items-center justify-center gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-[#0077FF] dark:text-[#38BDF8]" />
        <span>Memuat Panel Admin...</span>
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div className="manga-panel p-8 bg-[#0077FF] text-white space-y-3">
        <div className="font-display text-lg">Akses Admin Gagal Dimuat</div>
        <p className="text-sm">{error}</p>
        <button
          type="button"
          onClick={() => loadOverview(false)}
          className="bg-white dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF] border-2 border-[#0A0A0A] dark:border-[#2E3646] px-4 py-2 text-xs font-bold cursor-pointer"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  const adminOnline = Boolean(stats?.adminOnline24h ?? true);
  const aiAutoReply = !adminOnline;
  const pendingVipCount = vipOrders.filter((o) => o.status === 'pending').length;

  const adminNavItems: Array<{
    id: AdminTabId;
    label: string;
    icon: typeof Activity;
    meta?: string;
    metaHighlight?: boolean;
  }> = [
    { id: 'overview', label: 'Ringkasan', icon: Activity },
    {
      id: 'api',
      label: 'Login & API',
      icon: KeyRound,
      meta: nexaAccount?.configured ? (nexaAccount.lastSyncOk ? 'Aktif' : 'Cek') : 'Set',
      metaHighlight: Boolean(nexaAccount?.configured && !nexaAccount.lastSyncOk),
    },
    {
      id: 'updates',
      label: 'Update Tools',
      icon: Radar,
      meta: nexaScan?.hasUpdates ? 'Baru' : undefined,
      metaHighlight: Boolean(nexaScan?.hasUpdates),
    },
    {
      id: 'users',
      label: 'User & Sandi',
      icon: Users,
      meta: String(users.length),
    },
    {
      id: 'vip',
      label: 'Order VIP',
      icon: Crown,
      meta: pendingVipCount > 0 ? String(pendingVipCount) : String(vipOrders.length),
      metaHighlight: pendingVipCount > 0,
    },
    {
      id: 'notifications',
      label: 'Notifikasi',
      icon: Bell,
      meta: String(recentNotifications.length),
    },
  ];

  return (
    <div className="relative min-w-0">
      {/* Header */}
      <div className="border-b-[3px] border-[#0A0A0A] dark:border-[#2E3646] pb-5">
        <div className="space-y-1.5">
          <div className="font-mono text-xs font-semibold text-[#52504A] dark:text-[#8B95A7]">
            Panel Pemilik · WahyuDev Tools
          </div>
          <h1 className="font-display text-3xl sm:text-4xl text-[#0A0A0A] dark:text-[#E6E9EF]">
            Manajemen User, VIP &amp; Notif
          </h1>
          <p className="text-sm text-[#52504A] dark:text-[#8B95A7] font-medium max-w-2xl">
            Pilih menu pengaturan di bawah untuk mengelola login NexaDev, API key, cek update, daftar user, order VIP, dan notifikasi tanpa scroll panjang.
          </p>
        </div>
      </div>

      {/* Horizontal Admin Settings Navigation Strip */}
      <div className="pt-5 pb-6">
        <nav
          aria-label="Menu Pengaturan Panel Admin"
          className="overflow-x-auto pb-2.5 -mx-1 px-1"
        >
          <div className="flex items-center gap-2.5 min-w-max">
            {adminNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = adminTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectAdminTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`px-3.5 py-2.5 text-xs font-mono font-bold border-2 whitespace-nowrap shrink-0 inline-flex items-center gap-2 cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-[#0A0A0A] dark:bg-[#1E2430] text-[#FAF8F3] dark:text-[#E6E9EF] border-[#0A0A0A] dark:border-[#2E3646] shadow-[3px_3px_0px_#0077FF]'
                      : 'bg-[#FFFFFF] dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF] border-[#0A0A0A] dark:border-[#2E3646] shadow-[2px_2px_0px_#0A0A0A] dark:shadow-[2px_2px_0px_#05070A] hover:bg-[#ECEAE3] dark:hover:bg-[#1A1F28]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive
                        ? 'text-[#38BDF8]'
                        : 'text-[#52504A] dark:text-[#8B95A7]'
                    }`}
                  />
                  <span>{item.label}</span>
                  {item.meta !== undefined && (
                    <>
                      <span
                        aria-hidden="true"
                        className={isActive ? 'text-[#FAF8F3]/40' : 'text-[#52504A]/50 dark:text-[#8B95A7]/50'}
                      >
                        ·
                      </span>
                      <span
                        className={`tabular-nums text-[11px] ${
                          item.metaHighlight
                            ? isActive
                              ? 'text-[#38BDF8]'
                              : 'text-[#0077FF] dark:text-[#38BDF8]'
                            : isActive
                              ? 'text-[#FAF8F3]/85 dark:text-[#C2C8D4]'
                              : 'text-[#52504A] dark:text-[#8B95A7]'
                        }`}
                      >
                        {item.meta}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      <AutoDismissAlert
        show={Boolean(banner)}
        messageKey={banner?.text}
        variant={banner?.type === 'ok' ? 'ok' : 'err'}
        prominent
        onDismiss={() => setBanner(null)}
      >
        {banner?.text}
      </AutoDismissAlert>

      <div className="space-y-6 mt-2 pb-16">
        {adminTab === 'overview' && (
          <div className="space-y-6">
        {/* Unified Admin Online + AI Auto-Reply Single Toggle Panel */}
        <section>
          <div className="manga-panel manga-crop-panel screentone-light p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FFFFFF] dark:bg-[#12151B]">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-[#52504A] dark:text-[#8B95A7]">
                <Radio className={`w-3.5 h-3.5 ${adminOnline ? 'text-[#0F7B53] dark:text-[#34D399]' : 'text-[#0077FF] dark:text-[#38BDF8]'}`} />
                <span>Assistant WahyuDev Tools · Auto-Reply (Admin ON / OFF)</span>
              </div>
              <div className="font-display text-xl sm:text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                {adminOnline
                  ? 'Admin Online · Assistant Siaga'
                  : 'Admin Offline · Assistant Auto-Reply Aktif'}
              </div>
              <p className="text-xs text-[#52504A] dark:text-[#8B95A7] font-medium max-w-2xl leading-relaxed">
                {adminOnline
                  ? 'Admin sedang aktif di Live Chat — user tetap bisa mengobrol langsung dengan Assistant WahyuDev Tools lewat tombol Tanya Assistant. Matikan ke OFF agar Assistant otomatis membalas semua pesan user.'
                  : 'Admin sedang offline — Assistant WahyuDev Tools otomatis menemani dan membalas obrolan user secara real-time 24 jam.'}
              </p>
              <div className="font-mono text-xs font-semibold text-[#52504A] dark:text-[#8B95A7]">
                Admin: <strong className={adminOnline ? 'text-[#0F7B53] dark:text-[#34D399]' : 'text-[#0077FF] dark:text-[#38BDF8]'}>{adminOnline ? 'Online' : 'Offline'}</strong>
                <span aria-hidden="true" className="mx-2 text-[#52504A] dark:text-[#8B95A7]/60">·</span>
                Assistant: <strong className="text-[#0F7B53] dark:text-[#34D399]">{aiAutoReply ? 'Auto-Reply Aktif' : 'Mode Siaga'}</strong>
              </div>
            </div>

            <motion.button
              type="button"
              disabled={togglingStatus}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => handleToggleAdminOnline(!adminOnline)}
              className={`w-full sm:w-auto px-6 py-3.5 text-xs sm:text-sm font-mono font-bold border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 transition-colors ${
                adminOnline ? 'bg-[#0F7B53] text-white' : 'bg-[#0077FF] text-white'
              }`}
            >
              {adminOnline ? 'ADMIN ON' : 'ADMIN OFF'}
            </motion.button>
          </div>
        </section>

        {/* 3 Compact Real-Time Metrics: LIMIT TERSISA, REQUESTS, RESET TIMER */}
        {(nexaAccount?.profile || nexaAccount?.configured) && (() => {
          const p = nexaAccount?.profile;
          const limitRem = p?.limitRemaining ?? null;
          const limitTot = p?.limitTotal ?? null;
          const computedPct =
            p?.limitPercent !== null && p?.limitPercent !== undefined
              ? p.limitPercent
              : limitRem !== null && limitTot !== null && limitTot > 0
                ? Math.round((limitRem / limitTot) * 100)
                : null;
          const limitBarWidth =
            computedPct !== null ? Math.min(100, Math.max(0, computedPct)) : 0;

          const todayNum =
            p?.todayRequestsCount ??
            (p?.todayRequests ? Number.parseInt(p.todayRequests.replace(/[^\d]/g, ''), 10) : NaN);
          const totalNum =
            p?.totalRequestsCount ??
            (p?.totalRequests ? Number.parseInt(p.totalRequests.replace(/[^\d]/g, ''), 10) : NaN);
          const successNum = p?.successRequestsCount ?? null;
          const hasToday = Number.isFinite(todayNum);
          const hasTotal = Number.isFinite(totalNum);

          const { countdown, elapsedPct } = getWibResetClock(
            wibNowMs,
            p?.resetTargetMs ?? null,
            p?.resetElapsedPercent ?? null
          );

          return (
            <section className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {/* LIMIT TERSISA */}
              <div className="manga-panel bg-[#FFFFFF] dark:bg-[#12151B] px-4 py-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#0A0A0A] dark:text-[#E6E9EF]">
                    <Gauge className="w-3.5 h-3.5 text-[#52504A] dark:text-[#8B95A7]" />
                    Limit Tersisa
                  </span>
                  {computedPct !== null && (
                    <span className="font-mono text-[11px] font-semibold text-[#52504A] dark:text-[#8B95A7] tabular-nums">
                      {computedPct.toLocaleString('id-ID')}%
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-1 font-mono tabular-nums">
                  <span className="text-xl leading-none font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                    {limitRem !== null ? limitRem.toLocaleString('id-ID') : '—'}
                  </span>
                  {limitTot !== null && (
                    <span className="text-xs font-semibold text-[#52504A] dark:text-[#8B95A7]">
                      / {limitTot.toLocaleString('id-ID')}
                    </span>
                  )}
                </div>
                <div className="w-full h-1.5 bg-[#ECEAE3] dark:bg-[#181C24] border border-[#0A0A0A] dark:border-[#2E3646] overflow-hidden">
                  <div
                    className="h-full bg-[#0A0A0A] dark:bg-[#E6E9EF] transition-all duration-300"
                    style={{ width: `${limitBarWidth}%` }}
                  />
                </div>
              </div>

              {/* REQUESTS */}
              <div className="manga-panel bg-[#FFFFFF] dark:bg-[#12151B] px-4 py-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#0A0A0A] dark:text-[#E6E9EF]">
                    <Activity className="w-3.5 h-3.5 text-[#0F7B53] dark:text-[#34D399]" />
                    Requests
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-[#0F7B53] dark:text-[#34D399]">
                    Live · 5d
                  </span>
                </div>
                <div className="flex items-baseline gap-2 font-mono tabular-nums">
                  <span className="text-xl leading-none font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                    {hasToday ? todayNum.toLocaleString('id-ID') : '—'}
                  </span>
                  <span className="text-[11px] text-[#52504A] dark:text-[#8B95A7]">
                    hari ini
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#0A0A0A]/15 dark:border-[#2E3646]/15 font-mono text-[10px] tabular-nums text-[#52504A] dark:text-[#8B95A7]">
                  <span>
                    Hari ini <strong className="text-[#0F7B53] dark:text-[#34D399]">{hasToday ? todayNum.toLocaleString('id-ID') : '—'}</strong>
                  </span>
                  <span>
                    Total <strong className="text-[#0A0A0A] dark:text-[#E6E9EF]">{hasTotal ? totalNum.toLocaleString('id-ID') : '—'}</strong>
                  </span>
                  <span>
                    Sukses <strong className="text-[#0F7B53] dark:text-[#34D399]">{successNum !== null ? successNum.toLocaleString('id-ID') : '—'}</strong>
                  </span>
                </div>
              </div>

              {/* RESET TIMER */}
              <div className="manga-panel bg-[#FFFFFF] dark:bg-[#12151B] px-4 py-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#0A0A0A] dark:text-[#E6E9EF]">
                    <Timer className="w-3.5 h-3.5 text-[#B45309] dark:text-[#FBBF24]" />
                    Reset Timer
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[#B45309] dark:text-[#FBBF24] tabular-nums">
                    {elapsedPct}%
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                  <span className="text-xl leading-none font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                    {countdown}
                  </span>
                  <span className="text-[11px] text-[#52504A] dark:text-[#8B95A7] shrink-0">
                    00:00 WIB
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#ECEAE3] dark:bg-[#181C24] border border-[#0A0A0A] dark:border-[#2E3646] overflow-hidden">
                  <div
                    className="h-full bg-[#B45309] transition-all duration-300"
                    style={{ width: `${elapsedPct}%` }}
                  />
                </div>
              </div>
            </section>
          );
        })()}

        {/* Clean KPI Strip */}
        {stats && (
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Total Terdaftar',
                value: String(stats.onlineUsers),
                sub: `${stats.regularUsers ?? Math.max(0, stats.onlineUsers - (stats.adminCount ?? 0))} User · ${stats.adminCount ?? 0} Admin`,
                color: 'text-[#0F7B53] dark:text-[#34D399]',
              },
              {
                label: 'Tools Aktif',
                value: String(TOOLS.length),
                sub: `${TOOL_CATEGORIES.length} Chapter Siap Pakai`,
                color: 'text-[#0077FF] dark:text-[#38BDF8]',
              },
              {
                label: 'Chat Belum Dibaca',
                value: String(stats.unreadAdminChats),
                sub: 'Pesan masuk dari user',
                color: stats.unreadAdminChats > 0 ? 'text-[#0077FF] dark:text-[#38BDF8]' : 'text-[#0A0A0A] dark:text-[#E6E9EF]',
              },
              {
                label: 'Batas Daftar User',
                value:
                  (stats.maxRegisteredUsers ?? 0) > 0
                    ? `${stats.registeredRegularUsers ?? stats.regularUsers ?? 0}/${stats.maxRegisteredUsers}`
                    : 'Tanpa Batas',
                sub:
                  (stats.maxRegisteredUsers ?? 0) > 0
                    ? stats.registrationLimitReached
                      ? 'Kuota penuh · Akun lama aman'
                      : `Sisa ${(stats.registrationRemaining ?? 0).toLocaleString('id-ID')} slot · ${stats.databaseConnected ? 'DB Aktif' : 'Lokal'}`
                    : stats.databaseConnected
                      ? 'DB Terhubung'
                      : 'Mode Lokal',
                color:
                  stats.registrationLimitReached
                    ? 'text-[#0077FF] dark:text-[#38BDF8]'
                    : 'text-[#0A0A0A] dark:text-[#E6E9EF]',
              },
            ].map((item) => (
              <div key={item.label} className="manga-panel p-5 flex flex-col justify-between gap-1.5">
                <span className="font-mono text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7] uppercase">{item.label}</span>
                <span className={`font-mono text-2xl sm:text-3xl font-bold tabular-nums ${item.color}`}>
                  {item.value}
                </span>
                <span className="font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7]">{item.sub}</span>
              </div>
            ))}
          </section>
        )}

          </div>
        )}

        {/* Real-Time Update Scanner for https://api.nexadev.my.id */}
        {adminTab === 'updates' && (
        <section>
          <div className="manga-panel bg-[#FFFFFF] dark:bg-[#12151B] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b-2 border-[#0A0A0A] dark:border-[#2E3646] pb-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs text-[#52504A] dark:text-[#8B95A7]">
                  <span className="font-semibold text-[#0077FF] dark:text-[#38BDF8]">Pemantau Pembaruan</span>
                  <span aria-hidden="true">·</span>
                  <span className="break-all">https://api.nexadev.my.id</span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                  Cek Update &amp; Penambahan Tools NexaDev
                </h2>
                <p className="text-xs text-[#52504A] dark:text-[#8B95A7] font-medium max-w-2xl leading-relaxed">
                  Cek secara manual saat dibutuhkan (klik tombol <span className="font-mono font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">Chek Update</span>) untuk mendeteksi tools baru, fix/perbaikan endpoint, perubahan parameter, status API key, kategori, hingga pembaruan skrip di{' '}
                  <span className="font-mono font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">api.nexadev.my.id</span>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <motion.button
                  type="button"
                  disabled={nexaScanning}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => void handleCheckNexaUpdates(false)}
                  className="manga-btn-ink px-4 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className={`w-4 h-4 ${nexaScanning ? 'animate-spin' : ''}`} />
                  <span>{nexaScanning ? 'Memindai...' : 'Chek Update'}</span>
                </motion.button>

                {nexaScan?.hasUpdates && Boolean(nexaScan.copyPayload) && (
                  <motion.button
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={handleCopyNexaUpdates}
                    className={`px-4 py-2.5 text-xs font-display border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors ${
                      nexaCopied
                        ? 'bg-[#0F7B53] text-white'
                        : 'bg-[#0077FF] text-white hover:bg-[#005CE6]'
                    }`}
                  >
                    {nexaCopied ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Tersalin!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Salin Update</span>
                      </>
                    )}
                  </motion.button>
                )}

                {nexaScan?.hasUpdates && (
                  <button
                    type="button"
                    disabled={nexaSyncingBaseline}
                    onClick={handleAcknowledgeNexaUpdates}
                    className="manga-btn-paper px-3.5 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    {nexaSyncingBaseline ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7B53] dark:text-[#34D399]" />
                    )}
                    <span>Tandai Sudah Sinkron</span>
                  </button>
                )}
              </div>
            </div>

            {nexaScanError && (
              <div className="bg-[#0077FF] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] p-3 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{nexaScanError}</span>
              </div>
            )}

            {nexaScan && (
              <div className="space-y-4">
                {/* Live status strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FAF8F3] dark:bg-[#0B0D10] border-2 border-[#0A0A0A] dark:border-[#2E3646] px-3.5 py-2.5 font-mono text-[11px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 border border-[#0A0A0A] dark:border-[#2E3646] font-bold ${
                        nexaScan.hasUpdates
                          ? 'bg-[#0077FF] text-white'
                          : 'bg-[#0F7B53] text-white'
                      }`}
                    >
                      {nexaScan.hasUpdates
                        ? 'UPDATE TERDETEKSI'
                        : 'SUDAH TERBARU · TANPA PERUBAHAN'}
                    </span>
                    <span className="font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                      {nexaScan.summary.totalRemoteEndpoints} Endpoint Remote ({nexaScan.summary.totalRemoteBuiltin} Built-in · {nexaScan.summary.totalRemoteCustom} Custom)
                    </span>
                    <span className="text-[#52504A] dark:text-[#8B95A7]">
                      · {nexaScan.latencyMs} ms
                    </span>
                  </div>
                  <div className="text-[#52504A] dark:text-[#8B95A7] text-[10px]">
                    Scan real-time: {new Date(nexaScan.checkedAt).toLocaleTimeString('id-ID')} · Hash{' '}
                    {nexaScan.remoteCatalogHash.slice(0, 8)} / {nexaScan.remotePageHash.slice(0, 8)}
                  </div>
                </div>

                {!nexaScan.hasUpdates ? (
                  <div className="p-3.5 bg-[#FAF8F3] dark:bg-[#0B0D10] border-2 border-[#0A0A0A] dark:border-[#2E3646] text-xs font-semibold text-[#0F7B53] dark:text-[#34D399] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      Belum ada penambahan tools, fix, atau perubahan baru di https://api.nexadev.my.id. Tombol Salin Update akan muncul otomatis bila sistem mendeteksi pembaruan.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono tabular-nums">
                      <div className="border-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] p-2.5">
                        <div className="text-[11px] font-semibold text-[#0F7B53] dark:text-[#34D399]">Baru</div>
                        <div className="text-xl font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                          +{nexaScan.summary.added}
                        </div>
                      </div>
                      <div className="border-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] p-2.5">
                        <div className="text-[11px] font-semibold text-[#B45309] dark:text-[#FBBF24]">Fix / Ubah</div>
                        <div className="text-xl font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                          ~{nexaScan.summary.modified}
                        </div>
                      </div>
                      <div className="border-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] p-2.5">
                        <div className="text-[11px] font-semibold text-[#0077FF] dark:text-[#38BDF8]">Dihapus</div>
                        <div className="text-xl font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                          -{nexaScan.summary.removed}
                        </div>
                      </div>
                      <div className="border-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] p-2.5">
                        <div className="text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7]">KATEGORI / KEY</div>
                        <div className="text-xl font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                          {nexaScan.summary.categoryChanges + nexaScan.summary.localKeyMismatches}
                        </div>
                      </div>
                      <div className="border-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] p-2.5">
                        <div className="text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7]">SCRIPT HALAMAN</div>
                        <div className="text-xl font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                          {nexaScan.webScriptChanged ? 'UBAH' : 'SAMA'}
                        </div>
                      </div>
                    </div>

                    {/* Toggle details */}
                    <button
                      type="button"
                      onClick={() => setNexaDetailsExpanded((v) => !v)}
                      className="w-full px-3.5 py-2 bg-[#FAF8F3] dark:bg-[#0B0D10] hover:bg-[#ECEAE3] dark:hover:bg-[#232935] border-2 border-[#0A0A0A] dark:border-[#2E3646] flex items-center justify-between text-xs font-mono font-bold text-[#0A0A0A] dark:text-[#E6E9EF] cursor-pointer"
                    >
                      <span>
                        Detail Perubahan Real-Time ({nexaScan.changes.length + nexaScan.categoryChanges.length + nexaScan.localKeyMismatches.length + (nexaScan.webScriptChanged ? 1 : 0)} item)
                      </span>
                      {nexaDetailsExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    {nexaDetailsExpanded && (
                      <div className="max-h-96 overflow-y-auto border-2 border-[#0A0A0A] dark:border-[#2E3646] divide-y-2 divide-[#0A0A0A] bg-[#FFFFFF] dark:bg-[#12151B]">
                        {nexaScan.changes.map((c) => (
                          <div key={c.uid} className="p-3.5 space-y-1.5 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2 py-0.5 border border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[10px] font-bold ${
                                  c.type === 'added'
                                    ? 'bg-[#0F7B53] text-white'
                                    : c.type === 'modified'
                                      ? 'bg-[#ECEAE3] dark:bg-[#181C24] text-[#0A0A0A] dark:text-[#E6E9EF]'
                                      : 'bg-[#0077FF] text-white'
                                }`}
                              >
                                {c.type === 'added'
                                  ? 'BARU'
                                  : c.type === 'modified'
                                    ? 'FIX / UBAH'
                                    : 'DIHAPUS'}
                              </span>
                              <span className="font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">{c.name}</span>
                              <code className="px-1.5 py-0.5 bg-[#FAF8F3] dark:bg-[#0B0D10] border border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[10px]">
                                {c.method} {c.path}
                              </code>
                              <span className="font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7]">
                                [{c.folder || '-'}{c.needKey ? ' · API KEY' : ' · PUBLIK'}]
                              </span>
                            </div>
                            {c.desc && (
                              <p className="text-[11px] text-[#35332E] dark:text-[#C2C8D4]">{c.desc}</p>
                            )}
                            {c.params.length > 0 && (
                              <div className="font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7]">
                                Param:{' '}
                                {c.params
                                  .map((p) => `${p.n}:${p.t}${p.r ? '*' : ''}`)
                                  .join(', ')}
                              </div>
                            )}
                            {c.changedFields.length > 0 && (
                              <div className="mt-1.5 space-y-1 bg-[#FAF8F3] dark:bg-[#0B0D10] border border-[#0A0A0A]/30 dark:border-[#2E3646]/30 p-2 font-mono text-[10px]">
                                {c.changedFields.map((diff) => (
                                  <div key={diff.field} className="break-words">
                                    <span className="font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                                      {diff.field}:{' '}
                                    </span>
                                    <span className="text-[#0077FF] dark:text-[#38BDF8] line-through mr-1.5">
                                      {diff.before}
                                    </span>
                                    <span className="text-[#0F7B53] dark:text-[#34D399] font-bold">
                                      → {diff.after}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}

                        {nexaScan.categoryChanges.map((cat) => (
                          <div key={`cat-${cat.key}`} className="p-3.5 text-xs space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 bg-[#0A0A0A] text-white font-mono text-[10px] font-bold">
                                KATEGORI · {cat.type.toUpperCase()}
                              </span>
                              <span className="font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                                {cat.label} ({cat.key})
                              </span>
                            </div>
                            <div className="font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7]">
                              {cat.detail}
                            </div>
                          </div>
                        ))}

                        {nexaScan.localKeyMismatches.map((m) => (
                          <div key={`key-${m.path}`} className="p-3.5 text-xs space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 bg-[#0077FF] text-white font-mono text-[10px] font-bold">
                                MISMATCH KEY
                              </span>
                              <code className="font-mono font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">{m.path}</code>
                              <span className="text-[#52504A] dark:text-[#8B95A7]">({m.name})</span>
                            </div>
                            <div className="font-mono text-[10px] text-[#35332E] dark:text-[#C2C8D4]">
                              Lokal: {m.localNeedKey ? 'needKey' : 'publik'} → Remote:{' '}
                              {m.remoteNeedKey ? 'needKey' : 'publik'}
                            </div>
                          </div>
                        ))}

                        {nexaScan.webScriptChanged &&
                          nexaScan.changes.length === 0 &&
                          nexaScan.categoryChanges.length === 0 && (
                            <div className="p-3.5 text-xs space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 bg-[#1D9BF0] text-white font-mono text-[10px] font-bold">
                                  PERUBAHAN WEB / SCRIPT
                                </span>
                                <span className="font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                                  Halaman api.nexadev.my.id mengalami pembaruan
                                </span>
                              </div>
                              <div className="font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7]">
                                Hash halaman berubah: {nexaScan.baselinePageHash.slice(0, 14)} →{' '}
                                {nexaScan.remotePageHash.slice(0, 14)}
                              </div>
                            </div>
                          )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
        )}

        {/* NexaDev Auto-Login (login.php) & Real-Time Limit/API Key Monitor (dashboard.php) */}
        {adminTab === 'api' && (
        <section>
          <div className="manga-panel bg-[#FFFFFF] dark:bg-[#12151B] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b-2 border-[#0A0A0A] dark:border-[#2E3646] pb-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs text-[#52504A] dark:text-[#8B95A7]">
                  <span className="font-semibold text-[#0077FF] dark:text-[#38BDF8]">Auto-Login &amp; Monitor</span>
                  <span aria-hidden="true">·</span>
                  <span className="break-all">login.php → dashboard.php</span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                  Auto-Login API Key &amp; Limit Real-Time NexaDev
                </h2>
                <p className="text-xs text-[#52504A] dark:text-[#8B95A7] font-medium max-w-2xl leading-relaxed">
                  Alur otomatis: sistem login terlebih dahulu ke{' '}
                  <span className="font-mono font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                    https://api.nexadev.my.id/home/login.php
                  </span>{' '}
                  memakai Username, Password &amp; Cookie/Cache Login, lalu membaca API Key, sisa limit, dan detail akun secara real-time dari{' '}
                  <span className="font-mono font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                    https://api.nexadev.my.id/home/dashboard.php
                  </span>
                  . Seluruh tools ber-API Key otomatis memakai kunci aktif ini.
                </p>
              </div>
            </div>

            {nexaAccountError && (
              <div className="bg-[#0077FF] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] p-3 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{nexaAccountError}</span>
              </div>
            )}

            {/* Unified Status & Auto-Detected API Key Strip */}
            <div className="bg-[#FAF8F3] dark:bg-[#0B0D10] border-2 border-[#0A0A0A] dark:border-[#2E3646] divide-y-2 divide-[#0A0A0A]/15 dark:divide-[#2E3646] font-mono text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 border border-[#0A0A0A] dark:border-[#2E3646] font-bold ${
                      nexaAccount?.configured
                        ? nexaAccount.lastSyncOk
                          ? 'bg-[#0F7B53] text-white'
                          : 'bg-[#0077FF] text-white'
                        : 'bg-[#ECEAE3] dark:bg-[#181C24] text-[#B45309] dark:text-[#FBBF24]'
                    }`}
                  >
                    {nexaAccount?.configured
                      ? nexaAccount.lastSyncOk
                        ? 'TERHUBUNG REAL-TIME'
                        : 'PERLU CEK SESI'
                      : 'WAJIB ISI KREDENSIAL'}
                  </span>
                  {nexaAccount?.lastLoginMethod && (
                    <span className="px-2 py-0.5 bg-[#FFFFFF] dark:bg-[#12151B] border border-[#0A0A0A] dark:border-[#2E3646] text-[10px] font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                      {nexaAccount.lastLoginMethod === 'auto-login' ? 'LOGIN.PHP AUTO-LOGIN' : 'COOKIE / CACHE AKTIF'}
                    </span>
                  )}
                  {!nexaAccount?.apiKeyConfigured && (
                    <span className="font-bold text-[#52504A] dark:text-[#8B95A7]">
                      API Key Belum Aktif
                    </span>
                  )}
                </div>
                <div className="text-[#52504A] dark:text-[#8B95A7] text-[10px]">
                  {nexaAccount?.lastSyncAt
                    ? `Sync real-time: ${new Date(nexaAccount.lastSyncAt).toLocaleTimeString('id-ID')}${nexaAccount.profile ? ` · ${nexaAccount.profile.latencyMs} ms` : ''}`
                    : 'Menunggu konfigurasi Admin'}
                </div>
              </div>

              {nexaAccount?.apiKeyConfigured && (
                <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 bg-[#FFFFFF] dark:bg-[#12151B]">
                  <div className="min-w-[160px] flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7]">
                      <span className="text-[#0A0A0A] dark:text-[#E6E9EF]">
                        API Key Aktif ({nexaAccount.apiKeySource === 'dashboard-auto' ? 'Auto dashboard.php' : 'Env Server'})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#0F7B53] dark:text-[#34D399]">Otomatis</span>
                    </div>
                    <div className="font-mono text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF] break-all">
                      {nexaRevealedApiKey || nexaAccount.apiKeyMasked}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={nexaRevealingKey}
                      onClick={() =>
                        nexaRevealedApiKey
                          ? setNexaRevealedApiKey('')
                          : void handleRevealOrCopyNexaKey(false)
                      }
                      className="px-2.5 py-1.5 bg-[#FAF8F3] dark:bg-[#181C24] text-[#0A0A0A] dark:text-[#E6E9EF] border border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-[#ECEAE3] dark:hover:bg-[#1E232D]"
                    >
                      {nexaRevealedApiKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>{nexaRevealedApiKey ? 'Tutup' : 'Lihat'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={nexaRevealingKey}
                      onClick={() => void handleRevealOrCopyNexaKey(true)}
                      className="px-2.5 py-1.5 bg-[#0A0A0A] dark:bg-[#1E2430] text-white border border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer hover:opacity-90"
                    >
                      {nexaCopiedApiKey ? <Check className="w-3 h-3 text-[#4ADE80]" /> : <Copy className="w-3 h-3" />}
                      <span>{nexaCopiedApiKey ? 'Tersalin' : 'Salin Key'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Required Admin Credential Form */}
            <form onSubmit={handleSaveNexaAccount} className="grid grid-cols-1 md:grid-cols-12 gap-3.5 bg-[#FAF8F3] dark:bg-[#0B0D10] border-2 border-[#0A0A0A] dark:border-[#2E3646] p-4">
              <div className="md:col-span-6 space-y-1.5">
                <label className="flex items-center justify-between font-mono text-[10px] font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                  <span>USERNAME LOGIN.PHP</span>
                  <span className="text-[#0077FF] dark:text-[#38BDF8]">WAJIB</span>
                </label>
                <input
                  type="text"
                  value={nexaCredUsername}
                  onChange={(e) => setNexaCredUsername(e.target.value)}
                  placeholder="Username akun api.nexadev.my.id"
                  autoComplete="off"
                  className="manga-input w-full px-3 py-2 text-xs font-mono bg-white dark:bg-[#12151B]"
                />
              </div>

              <div className="md:col-span-6 space-y-1.5">
                <label className="flex items-center justify-between font-mono text-[10px] font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                  <span>PASSWORD LOGIN.PHP</span>
                  <span className={nexaAccount?.hasPassword ? 'text-[#0F7B53] dark:text-[#34D399]' : 'text-[#0077FF] dark:text-[#38BDF8]'}>
                    {nexaAccount?.hasPassword ? 'TERSIMPAN AMAN' : 'WAJIB'}
                  </span>
                </label>
                <div className="relative">
                  <input
                    type={nexaShowPassword ? 'text' : 'password'}
                    value={nexaCredPassword}
                    onChange={(e) => setNexaCredPassword(e.target.value)}
                    placeholder={
                      nexaAccount?.hasPassword
                        ? '•••••••• (kosongkan jika tidak diubah)'
                        : 'Password akun api.nexadev.my.id'
                    }
                    autoComplete="new-password"
                    className="manga-input w-full pr-9 pl-3 py-2 text-xs font-mono bg-white dark:bg-[#12151B]"
                  />
                  <button
                    type="button"
                    onClick={() => setNexaShowPassword((v) => !v)}
                    aria-label={nexaShowPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#52504A] dark:text-[#8B95A7] hover:text-[#0A0A0A] dark:hover:text-[#E6E9EF] cursor-pointer"
                  >
                    {nexaShowPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="md:col-span-12 space-y-1.5">
                <label className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                  <span>COOKIE / CACHE LOGIN (DARI BROWSER / LOGIN.PHP)</span>
                  <span className={nexaAccount?.hasCookieLogin ? 'text-[#0F7B53] dark:text-[#34D399]' : 'text-[#0077FF] dark:text-[#38BDF8]'}>
                    {nexaAccount?.hasCookieLogin
                      ? `TERSIMPAN: ${nexaAccount.activeCookiePreview}`
                      : 'WAJIB (misal: PHPSESSID=...; cf_clearance=...)'}
                  </span>
                </label>
                <input
                  type="text"
                  value={nexaCredCookie}
                  onChange={(e) => setNexaCredCookie(e.target.value)}
                  placeholder={
                    nexaAccount?.hasCookieLogin
                      ? 'Cookie/Cache tersimpan aman terenkripsi (kosongkan jika tidak perlu ganti)'
                      : 'Tempel cookie login di sini, contoh: PHPSESSID=abc123...; cf_clearance=...'
                  }
                  autoComplete="off"
                  className="manga-input w-full px-3 py-2 text-xs font-mono bg-white dark:bg-[#12151B]"
                />
              </div>

              <div className="md:col-span-12 pt-0.5">
                <motion.button
                  type="submit"
                  disabled={nexaAccountSaving}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.96 }}
                  className="manga-btn-crimson w-full py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {nexaAccountSaving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <KeyRound className="w-4 h-4" />
                  )}
                  <span>{nexaAccountSaving ? 'Login & Sinkron...' : 'Simpan & Auto-Login'}</span>
                </motion.button>
              </div>
            </form>
          </div>

          {/* Assistant WahyuDev Tools — Conversational AI API Key / Token Card */}
          <div className="manga-panel bg-[#FFFFFF] dark:bg-[#12151B] p-5 sm:p-6 space-y-5 mt-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b-2 border-[#0A0A0A] dark:border-[#2E3646] pb-4">
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#0077FF] dark:text-[#38BDF8]">
                  <Bot className="w-4 h-4" />
                  <span>Live Chat AI · Multi-Turn Ngobrol</span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                  Token / API Key Assistant WahyuDev Tools
                </h2>
                <p className="text-xs text-[#52504A] dark:text-[#8B95A7] font-medium max-w-2xl leading-relaxed">
                  Pasang API Key / Token asli (DeepSeek Official, OpenRouter Gratis, Groq Gratis, atau Google Gemini Gratis) agar{' '}
                  <strong className="text-[#0A0A0A] dark:text-[#E6E9EF]">Assistant WahyuDev Tools</strong>{' '}
                  bisa diajak ngobrol santai, cerdas, dan mengingat riwayat obrolan secara real-time.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAiBotGuideOpen((v) => !v)}
                className="manga-btn-paper px-3.5 py-2 text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer self-start"
              >
                {aiBotGuideOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                <span>Cara Ambil Token &amp; Link</span>
              </button>
            </div>

            {aiBotError && (
              <div className="bg-[#0077FF] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] p-3 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{aiBotError}</span>
              </div>
            )}

            {aiBotPreview && (
              <div className="bg-[#0F7B53] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] p-3 text-xs space-y-1">
                <div className="font-mono text-[10px] font-bold uppercase flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Tes Obrolan Berhasil</span>
                </div>
                <p className="font-medium leading-relaxed">{aiBotPreview}</p>
              </div>
            )}

            {/* Current Token Status Strip */}
            <div className="bg-[#FAF8F3] dark:bg-[#0B0D10] border-2 border-[#0A0A0A] dark:border-[#2E3646] divide-y-2 divide-[#0A0A0A]/15 dark:divide-[#2E3646] font-mono text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 border border-[#0A0A0A] dark:border-[#2E3646] font-bold ${
                      aiBotConfig?.configured
                        ? 'bg-[#0F7B53] text-white'
                        : 'bg-[#ECEAE3] dark:bg-[#181C24] text-[#B45309] dark:text-[#FBBF24]'
                    }`}
                  >
                    {aiBotConfig?.configured ? 'TOKEN AKTIF' : 'BELUM ADA TOKEN (MODE CADANGAN)'}
                  </span>
                  {aiBotConfig?.detectedProvider && (
                    <span className="px-2 py-0.5 bg-[#FFFFFF] dark:bg-[#12151B] border border-[#0A0A0A] dark:border-[#2E3646] text-[10px] font-bold uppercase text-[#0A0A0A] dark:text-[#E6E9EF]">
                      {aiBotConfig.detectedProvider} · {aiBotConfig.model || aiBotConfig.defaultModel}
                    </span>
                  )}
                  {aiBotConfig?.source && aiBotConfig.source !== 'none' && (
                    <span className="px-2 py-0.5 bg-[#FFFFFF] dark:bg-[#12151B] border border-[#0A0A0A] dark:border-[#2E3646] text-[10px] text-[#52504A] dark:text-[#8B95A7]">
                      {aiBotConfig.source === 'admin-panel' ? 'Terenkripsi Admin Panel' : 'Env Server'}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-[#52504A] dark:text-[#8B95A7]">
                  {aiBotConfig?.keyMasked ? `Token: ${aiBotConfig.keyMasked}` : 'Isi token di form bawah'}
                </div>
              </div>
            </div>

            {/* Expandable Guide with Official Free & Paid Links */}
            {aiBotGuideOpen && (
              <div className="bg-[#FAF8F3] dark:bg-[#0B0D10] border-2 border-[#0A0A0A] dark:border-[#2E3646] p-4 space-y-3 text-xs">
                <div className="font-mono text-[11px] font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                  Pilih salah satu link resmi di bawah untuk membuat API Key / Token:
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="bg-[#FFFFFF] dark:bg-[#12151B] border-2 border-[#0A0A0A] dark:border-[#2E3646] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">1. OpenRouter (Gratis DeepSeek V3/R1)</span>
                      <span className="px-1.5 py-0.5 bg-[#0F7B53] text-white font-mono text-[9px] font-bold">GRATIS</span>
                    </div>
                    <p className="text-[11px] text-[#52504A] dark:text-[#8B95A7] leading-relaxed">
                      Daftar gratis (Google/GitHub) → buka menu Keys → klik Create API Key → salin token (awalan <code className="font-mono">sk-or-v1-...</code>).
                    </p>
                    <a
                      href="https://openrouter.ai/keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#0077FF] dark:text-[#38BDF8] hover:underline"
                    >
                      <span>https://openrouter.ai/keys</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  <div className="bg-[#FFFFFF] dark:bg-[#12151B] border-2 border-[#0A0A0A] dark:border-[#2E3646] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">2. Groq API (Gratis &amp; Super Cepat)</span>
                      <span className="px-1.5 py-0.5 bg-[#0F7B53] text-white font-mono text-[9px] font-bold">GRATIS</span>
                    </div>
                    <p className="text-[11px] text-[#52504A] dark:text-[#8B95A7] leading-relaxed">
                      Login dengan Google → klik Create API Key → salin token (awalan <code className="font-mono">gsk_...</code>). Respon instan kurang dari 1 detik.
                    </p>
                    <a
                      href="https://console.groq.com/keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#0077FF] dark:text-[#38BDF8] hover:underline"
                    >
                      <span>https://console.groq.com/keys</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  <div className="bg-[#FFFFFF] dark:bg-[#12151B] border-2 border-[#0A0A0A] dark:border-[#2E3646] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">3. Google AI Studio (Gemini Gratis)</span>
                      <span className="px-1.5 py-0.5 bg-[#0F7B53] text-white font-mono text-[9px] font-bold">GRATIS</span>
                    </div>
                    <p className="text-[11px] text-[#52504A] dark:text-[#8B95A7] leading-relaxed">
                      Login akun Google → klik Create API key → salin token (awalan <code className="font-mono">AIza...</code>).
                    </p>
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#0077FF] dark:text-[#38BDF8] hover:underline"
                    >
                      <span>https://aistudio.google.com/apikey</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  <div className="bg-[#FFFFFF] dark:bg-[#12151B] border-2 border-[#0A0A0A] dark:border-[#2E3646] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">4. DeepSeek Official API</span>
                      <span className="px-1.5 py-0.5 bg-[#0077FF] text-white font-mono text-[9px] font-bold">RESMI</span>
                    </div>
                    <p className="text-[11px] text-[#52504A] dark:text-[#8B95A7] leading-relaxed">
                      Daftar di platform resmi DeepSeek → isi saldo → Create new API key (awalan <code className="font-mono">sk-...</code>).
                    </p>
                    <a
                      href="https://platform.deepseek.com/api_keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#0077FF] dark:text-[#38BDF8] hover:underline"
                    >
                      <span>https://platform.deepseek.com/api_keys</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            )}

            {/* Token Form */}
            <form onSubmit={handleSaveAiBotConfig} className="grid grid-cols-1 md:grid-cols-12 gap-3.5 bg-[#FAF8F3] dark:bg-[#0B0D10] border-2 border-[#0A0A0A] dark:border-[#2E3646] p-4">
              <div className="md:col-span-4 space-y-1.5">
                <label className="font-mono text-[10px] font-bold text-[#0A0A0A] dark:text-[#E6E9EF] block">
                  PROVIDER AI
                </label>
                <select
                  value={aiBotProvider}
                  onChange={(e) =>
                    setAiBotProvider(
                      e.target.value as 'auto' | 'deepseek' | 'openrouter' | 'groq' | 'gemini'
                    )
                  }
                  className="manga-input w-full px-3 py-2 text-xs font-mono bg-white dark:bg-[#12151B]"
                >
                  <option value="auto">Auto Deteksi dari Awalan Token</option>
                  <option value="openrouter">OpenRouter (Gratis DeepSeek/Llama)</option>
                  <option value="groq">Groq (Gratis Cepat)</option>
                  <option value="gemini">Google Gemini (Gratis)</option>
                  <option value="deepseek">DeepSeek Official</option>
                </select>
              </div>

              <div className="md:col-span-8 space-y-1.5">
                <label className="flex items-center justify-between font-mono text-[10px] font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                  <span>API KEY / TOKEN CHAT</span>
                  <span className={aiBotConfig?.configured ? 'text-[#0F7B53] dark:text-[#34D399]' : 'text-[#0077FF] dark:text-[#38BDF8]'}>
                    {aiBotConfig?.configured ? 'TERSIMPAN AMAN' : 'TEMPEL TOKEN DI SINI'}
                  </span>
                </label>
                <div className="relative">
                  <input
                    type={aiBotShowKey ? 'text' : 'password'}
                    value={aiBotApiKey}
                    onChange={(e) => setAiBotApiKey(e.target.value)}
                    placeholder={
                      aiBotConfig?.source === 'admin-panel'
                        ? '•••••••• (kosongkan jika tidak ganti token)'
                        : 'Tempel API Key: sk-or-v1-... / gsk_... / AIza... / sk-...'
                    }
                    autoComplete="off"
                    className="manga-input w-full pr-9 pl-3 py-2 text-xs font-mono bg-white dark:bg-[#12151B]"
                  />
                  <button
                    type="button"
                    onClick={() => setAiBotShowKey((v) => !v)}
                    aria-label={aiBotShowKey ? 'Sembunyikan token' : 'Tampilkan token'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#52504A] dark:text-[#8B95A7] hover:text-[#0A0A0A] dark:hover:text-[#E6E9EF] cursor-pointer"
                  >
                    {aiBotShowKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="md:col-span-12 space-y-1.5">
                <label className="flex items-center justify-between font-mono text-[10px] font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                  <span>MODEL AI (OPSIONAL — KOSONGKAN UNTUK OTOMATIS)</span>
                  <span className="text-[#52504A] dark:text-[#8B95A7]">
                    Default: {aiBotConfig?.defaultModel || 'deepseek/deepseek-chat-v3-0324:free'}
                  </span>
                </label>
                <input
                  type="text"
                  value={aiBotModel}
                  onChange={(e) => setAiBotModel(e.target.value)}
                  placeholder="Kosongkan untuk otomatis, atau isi misal: deepseek-chat / gemini-2.5-flash"
                  autoComplete="off"
                  className="manga-input w-full px-3 py-2 text-xs font-mono bg-white dark:bg-[#12151B]"
                />
              </div>

              <div className="md:col-span-12 flex flex-wrap items-center gap-2.5 pt-0.5">
                <motion.button
                  type="submit"
                  disabled={aiBotSaving || aiBotTesting}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.96 }}
                  className="manga-btn-crimson flex-1 min-w-[180px] py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {aiBotSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                  <span>{aiBotSaving ? 'Menyimpan & Mengetes...' : 'Simpan & Aktifkan Token'}</span>
                </motion.button>

                <button
                  type="button"
                  disabled={aiBotSaving || aiBotTesting || !aiBotConfig?.configured}
                  onClick={() => void handleTestAiBotConnection()}
                  className="manga-btn-paper py-2.5 px-4 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {aiBotTesting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bot className="w-4 h-4" />}
                  <span>Tes Obrolan</span>
                </button>

                {aiBotConfig?.source === 'admin-panel' && (
                  <button
                    type="button"
                    disabled={aiBotSaving || aiBotTesting}
                    onClick={() => void handleClearAiBotToken()}
                    className="manga-btn-paper py-2.5 px-3.5 text-xs text-[#0077FF] dark:text-[#38BDF8] inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Token</span>
                  </button>
                )}
              </div>
            </form>
          </div>
        </section>
        )}

        {/* User Management Table */}
        {adminTab === 'users' && (
        <section className="space-y-4">
          {/* Admin Registration Cap Control Panel */}
          {(() => {
            const currentCap = Math.max(0, Number(stats?.maxRegisteredUsers ?? 0));
            const currentRegUsers = Number(
              stats?.registeredRegularUsers ??
                users.filter((u) => !u.isAdmin).length
            );
            const capReached = currentCap > 0 && currentRegUsers >= currentCap;
            const pctFilled =
              currentCap > 0 ? Math.min(100, Math.round((currentRegUsers / currentCap) * 100)) : 0;

            return (
              <div className="manga-panel bg-[#FFFFFF] dark:bg-[#12151B] p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-[#0A0A0A]/15 dark:border-[#2E3646] pb-3.5">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-[#0077FF] dark:text-[#38BDF8]">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Kontrol Kuota Pendaftaran Website</span>
                    </div>
                    <h2 className="font-display text-lg sm:text-xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                      Batas Maksimal User Terdaftar
                    </h2>
                    <p className="text-xs text-[#52504A] dark:text-[#8B95A7] font-medium max-w-2xl leading-relaxed">
                      Batasi jumlah user baru yang bisa mendaftar (misal <strong className="text-[#0A0A0A] dark:text-[#E6E9EF]">100</strong>). Jika kuota penuh, pendaftar baru otomatis mendapat popup pemberitahuan, sedangkan akun yang sudah terdaftar tetap aman untuk logout maupun login ulang.
                    </p>
                  </div>

                  <div className="shrink-0 bg-[#FAF8F3] dark:bg-[#0B0D10] border-2 border-[#0A0A0A] dark:border-[#2E3646] px-3.5 py-2 font-mono text-xs tabular-nums">
                    <div className="text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7] uppercase">
                      Terisi Saat Ini
                    </div>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span
                        className={`text-lg font-bold ${
                          capReached
                            ? 'text-[#0077FF] dark:text-[#38BDF8]'
                            : 'text-[#0F7B53] dark:text-[#34D399]'
                        }`}
                      >
                        {currentRegUsers.toLocaleString('id-ID')}
                      </span>
                      <span className="text-[#52504A] dark:text-[#8B95A7] font-bold">
                        / {currentCap > 0 ? currentCap.toLocaleString('id-ID') : 'Tanpa Batas'}
                      </span>
                    </div>
                  </div>
                </div>

                {currentCap > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between font-mono text-[11px] font-bold">
                      <span className={capReached ? 'text-[#0077FF] dark:text-[#38BDF8]' : 'text-[#0F7B53] dark:text-[#34D399]'}>
                        {capReached
                          ? 'Kuota Penuh — Pendaftaran Baru Dibatasi'
                          : `Tersisa ${Math.max(0, currentCap - currentRegUsers).toLocaleString('id-ID')} slot pendaftaran`}
                      </span>
                      <span className="text-[#52504A] dark:text-[#8B95A7] tabular-nums">{pctFilled}%</span>
                    </div>
                    <div className="w-full h-2 bg-[#ECEAE3] dark:bg-[#0B0D10] border border-[#0A0A0A] dark:border-[#2E3646] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          capReached ? 'bg-[#0077FF]' : 'bg-[#0F7B53]'
                        }`}
                        style={{ width: `${pctFilled}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { label: 'Tanpa Batas', value: 0 },
                      { label: '50 User', value: 50 },
                      { label: '100 User', value: 100 },
                      { label: '250 User', value: 250 },
                      { label: '500 User', value: 500 },
                    ].map((preset) => {
                      const active = currentCap === preset.value;
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          disabled={savingMaxUsers}
                          onClick={() => void handleSaveRegistrationLimit(preset.value)}
                          className={`px-2.5 py-1.5 border-2 font-mono text-[11px] font-bold cursor-pointer disabled:opacity-50 transition-colors ${
                            active
                              ? 'bg-[#0A0A0A] dark:bg-[#0077FF] text-white border-[#0A0A0A] dark:border-[#00D4FF]'
                              : 'bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0A0A0A] dark:text-[#E6E9EF] border-[#0A0A0A] dark:border-[#2E3646] hover:bg-[#ECEAE3] dark:hover:bg-[#1E232D]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleSaveRegistrationLimit();
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="number"
                      min={0}
                      max={1000000}
                      value={maxUsersInput}
                      onChange={(e) => setMaxUsersInput(e.target.value)}
                      placeholder="0 = Tanpa Batas"
                      aria-label="Maksimal user yang boleh mendaftar"
                      className="manga-input w-36 px-3 py-2 text-xs font-mono font-bold tabular-nums"
                    />
                    <button
                      type="submit"
                      disabled={savingMaxUsers}
                      className="manga-btn-crimson px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      {savingMaxUsers ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>{savingMaxUsers ? 'Menyimpan...' : 'Simpan Batas'}</span>
                    </button>
                  </form>
                </div>
              </div>
            );
          })()}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-display text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">
              <Users className="w-5 h-5 text-[#0077FF] dark:text-[#38BDF8]" />
              <span>Daftar User &amp; Sandi ({filteredUsers.length})</span>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#0A0A0A] dark:text-[#E6E9EF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Cari nama atau email user..."
                className="manga-input w-full pl-9 pr-3 py-2 text-xs font-medium"
              />
            </div>
          </div>

          <div className="manga-panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#0A0A0A] text-[#FAF8F3] font-mono border-b-2 border-[#0A0A0A] dark:border-[#2E3646]">
                  <tr>
                    <th className="py-3 px-4 text-left font-bold">USER &amp; EMAIL</th>
                    <th className="py-3 px-4 text-left font-bold">STATUS VIP</th>
                    <th className="py-3 px-4 text-left font-bold">PASSWORD</th>
                    <th className="py-3 px-4 text-left font-bold">LOGIN VIA</th>
                    <th className="py-3 px-4 text-left font-bold">SALURAN</th>
                    <th className="py-3 px-4 text-right font-bold">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0A0A0A]/15 dark:divide-[#2E3646]/15 bg-[#FFFFFF] dark:bg-[#12151B]">
                  {filteredUsers.map((u) => (
                    <tr key={u.email} className="hover:bg-[#FAF8F3] dark:hover:bg-[#1E232D]">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div>
                          <div className="font-bold text-[#0A0A0A] dark:text-[#E6E9EF] flex items-center gap-1.5">
                            <span>{u.name}</span>
                            {u.isAdmin && (
                              <span className="font-mono text-[10px] font-semibold text-[#0077FF] dark:text-[#38BDF8]">
                                · Owner
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[11px] text-[#52504A] dark:text-[#8B95A7]">{u.email}</div>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[10px] font-bold">
                        {u.isAdmin ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0A0A0A] text-[#FFD43B] border border-[#0A0A0A] dark:border-[#2E3646]">
                            <Crown className="w-3 h-3" />
                            <span>VIP Owner</span>
                          </span>
                        ) : (
                          <div className="space-y-1">
                            <select
                              aria-label={`Atur VIP untuk ${u.email}`}
                              disabled={updatingVipEmail === u.email}
                              value={
                                u.vipAlightMotion && u.vipCapcut
                                  ? 'both'
                                  : u.vipAlightMotion
                                    ? 'am-weekly'
                                    : u.vipCapcut
                                      ? 'capcut-weekly'
                                      : 'none'
                              }
                              onChange={(e) =>
                                handleSetUserVip(
                                  u.email,
                                  e.target.value as 'none' | 'am-weekly' | 'capcut-weekly' | 'both'
                                )
                              }
                              className={`px-2 py-1 border-2 border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[10px] font-bold cursor-pointer disabled:opacity-50 ${
                                u.isVip
                                  ? 'bg-[#0F7B53] text-white'
                                  : 'bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0A0A0A] dark:text-[#E6E9EF]'
                              }`}
                            >
                              <option value="none">Non-VIP (Standar)</option>
                              <option value="am-weekly">VIP Paket A (Tools &amp; Media)</option>
                              <option value="both">Vip Permanen</option>
                            </select>
                            {u.isVip && (() => {
                              const isPerm =
                                u.vipAlightMotionExpiresAt === null ||
                                u.vipCapcutExpiresAt === null ||
                                u.vipTier === 'both' ||
                                u.vipTier === 'max';
                              const expTs = u.vipAlightMotionExpiresAt ?? u.vipCapcutExpiresAt ?? u.vipExpiresAt ?? null;
                              const dur = formatLiveVipDuration(wibNowMs, u.vipStartedAt, expTs, isPerm);
                              return (
                                <div className="font-mono text-[9px] leading-snug space-y-0.5 tabular-nums">
                                  <div className="text-[#0F7B53] dark:text-[#34D399] font-bold">
                                    {dur.elapsed}
                                  </div>
                                  <div className={dur.expired ? 'text-rose-500 font-bold' : 'text-[#52504A] dark:text-[#8B95A7]'}>
                                    {dur.remaining}
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[10px] font-bold">
                        {u.passwordStatus === 'protected' ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#0F7B53] dark:text-[#34D399]">
                            <KeyRound className="w-3 h-3" />
                            Tersandi
                          </span>
                        ) : u.passwordStatus === 'google' ? (
                          <span className="font-mono text-[11px] font-semibold text-[#0A0A0A] dark:text-[#E6E9EF]">
                            Google
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] font-semibold text-[#0077FF] dark:text-[#38BDF8]">
                            Belum ada
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-[#35332E] dark:text-[#C2C8D4]">
                        {u.provider === 'google' ? 'Google' : 'Email / OTP'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] font-bold">
                        <span className={u.channelJoined ? 'text-[#0F7B53] dark:text-[#34D399]' : 'text-[#0077FF] dark:text-[#38BDF8]'}>
                          {u.channelJoined ? 'Bergabung' : 'Belum'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {u.isAdmin ? (
                            <span className="px-2.5 py-1 bg-[#ECEAE3] dark:bg-[#181C24] text-[#52504A] dark:text-[#8B95A7] border-2 border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[10px] font-bold">
                              AKUN PEMILIK
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setPasswordTarget(u);
                                  setNewUserPassword('');
                                  setShowNewUserPassword(true);
                                  setSavedPasswordValue('');
                                  setCopiedNewPass(false);
                                }}
                                className="px-2.5 py-1.5 bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0A0A0A] dark:text-[#E6E9EF] border-2 border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-[#ECEAE3] dark:hover:bg-[#232935]"
                                title="Atur / Ganti Password User"
                              >
                                <KeyRound className="w-3 h-3" />
                                <span>Sandi</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setNotifTarget(u.email);
                                  setNotifTitle('Info dari Admin WahyuDev Tools');
                                  setNotifBody(`Halo ${u.name}, `);
                                  setNotifOpen(true);
                                }}
                                className="px-2.5 py-1.5 bg-[#FFFFFF] dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF] border-2 border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-[#ECEAE3] dark:hover:bg-[#232935]"
                              >
                                <Bell className="w-3 h-3" />
                                <span>Notif</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenChatWithUser(u.email)}
                                className="px-2.5 py-1.5 bg-[#0A0A0A] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <MessageSquare className="w-3 h-3" />
                                <span>Chat</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTargetEmail(u.email)}
                                className="p-1.5 bg-[#FFFFFF] dark:bg-[#12151B] text-[#0077FF] dark:text-[#38BDF8] border-2 border-[#0A0A0A] dark:border-[#2E3646] hover:bg-[#0077FF] hover:text-white cursor-pointer"
                                title="Hapus Akun User Permanen"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
        )}

        {/* Pending & Confirmed VIP Upgrade Orders (2 Separate Boxes) */}
        {adminTab === 'vip' && (() => {
          const pendingOrders = vipOrders.filter((o) => o.status === 'pending');
          const approvedOrders = vipOrders.filter((o) => o.status === 'approved');
          const rejectedOrders = vipOrders.filter((o) => o.status === 'rejected');
          const historyOrders = confirmedBoxTab === 'approved' ? approvedOrders : rejectedOrders;
          const userByEmail = new Map(users.map((u) => [u.email.toLowerCase(), u]));
          return (
            <section className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-display text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                  <Crown className="w-5 h-5 text-[#0077FF] dark:text-[#38BDF8]" />
                  <span>Verifikasi Upgrade VIP ({pendingOrders.length} Menunggu)</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void loadVipOrders();
                    void loadOverview(true, true);
                  }}
                  className="manga-btn-paper px-3 py-1.5 text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Refresh Real-Time</span>
                </button>
              </div>

              {/* Kotak 1 (Atas): Verifikasi Konfirmasi Pembelian VIP (Pending) */}
              <div className="manga-panel overflow-hidden">
                <div className="px-4 py-3 bg-[#0A0A0A] text-[#FAF8F3] border-b-2 border-[#0077FF] flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 font-display text-sm sm:text-base">
                    <Clock className="w-4 h-4 text-[#38BDF8]" />
                    <span>Kotak 1 · Verifikasi Konfirmasi Pembelian VIP ({pendingOrders.length})</span>
                  </div>
                  <span className="font-mono text-[10px] text-[#38BDF8] font-bold">
                    BUKTI HD ASLI (TANPA KOMPRESI)
                  </span>
                </div>
                {pendingOrders.length === 0 ? (
                  <div className="p-6 text-center text-xs font-mono text-[#52504A] dark:text-[#8B95A7] bg-white dark:bg-[#12151B]">
                    Tidak ada konfirmasi pembelian VIP yang menunggu verifikasi.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-[#ECEAE3] dark:bg-[#181C24] text-[#0A0A0A] dark:text-[#E6E9EF] font-mono border-b-2 border-[#0A0A0A] dark:border-[#2E3646]">
                        <tr>
                          <th className="py-2.5 px-4 text-left">USER &amp; PAKET</th>
                          <th className="py-2.5 px-4 text-left">PENGIRIM</th>
                          <th className="py-2.5 px-4 text-left">BUKTI HD</th>
                          <th className="py-2.5 px-4 text-left">WAKTU KIRIM</th>
                          <th className="py-2.5 px-4 text-right">TINDAKAN</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#0A0A0A]/15 dark:divide-[#2E3646]/15 bg-white dark:bg-[#12151B]">
                        {pendingOrders.map((o) => {
                          const busy = processingOrderId === o.id;
                          return (
                            <tr key={o.id} className="hover:bg-[#FAF8F3] dark:hover:bg-[#1E232D]">
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className="font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                                  {o.name || o.email.split('@')[0]}
                                  {o.username ? (
                                    <span className="ml-1.5 font-mono text-[11px] font-semibold text-[#1D9BF0]">
                                      @{o.username}
                                    </span>
                                  ) : null}
                                </div>
                                <div className="font-mono text-[10px] font-bold text-[#0077FF] dark:text-[#38BDF8]">
                                  {o.packageName} · Rp {o.priceIdr.toLocaleString('id-ID')}
                                </div>
                                <div className="font-mono text-[10px] text-[#8B95A7]">{o.email}</div>
                                {o.note && (
                                  <div className="font-mono text-[10px] text-[#52504A] dark:text-[#C2C8D4] mt-0.5 max-w-[220px] truncate" title={o.note}>
                                    Catatan: {o.note}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px]">
                                a.n. {o.senderName}
                                <div className="text-[10px] text-[#8B95A7]">
                                  {o.paymentMethod === 'qris' ? 'QRIS' : 'SeaBank'}
                                </div>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                {o.proofImage ? (
                                  <button
                                    type="button"
                                    onClick={() => setProofLightbox(o.proofImage || null)}
                                    className="group relative w-16 h-16 border-2 border-[#0A0A0A] dark:border-[#2E3646] overflow-hidden cursor-pointer block shadow-[2px_2px_0px_#0077FF]"
                                    title="Klik untuk lihat bukti HD asli"
                                  >
                                    <img
                                      src={o.proofImage}
                                      alt="Bukti HD VIP"
                                      className="w-full h-full object-cover"
                                    />
                                    <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                      <ZoomIn className="w-4 h-4" />
                                    </span>
                                  </button>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7]">
                                {new Date(o.createdAt).toLocaleString('id-ID', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleVipOrderAction(o.id, 'approve')}
                                    className="px-3 py-1.5 bg-[#0F7B53] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {busy ? '...' : 'Setujui VIP'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleVipOrderAction(o.id, 'reject')}
                                    className="px-2.5 py-1.5 bg-white dark:bg-[#12151B] text-[#0077FF] dark:text-[#38BDF8] border-2 border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    Tolak
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Kotak 2 (Bawah): User VIP Sudah Dikonfirmasi (Real-Time Duration) */}
              <div className="manga-panel overflow-hidden">
                <div className="px-4 py-3 bg-[#0A0A0A] text-[#FAF8F3] border-b-2 border-[#0F7B53] flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 font-display text-sm sm:text-base">
                    <CheckCircle2 className="w-4 h-4 text-[#34D399]" />
                    <span>Kotak 2 · User VIP Sudah Dikonfirmasi ({approvedOrders.length})</span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setConfirmedBoxTab('approved')}
                      className={`px-2.5 py-1 border cursor-pointer ${
                        confirmedBoxTab === 'approved'
                          ? 'bg-[#0F7B53] text-white border-white'
                          : 'bg-[#12151B] text-[#C2C8D4] border-[#2E3646]'
                      }`}
                    >
                      Dikonfirmasi ({approvedOrders.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmedBoxTab('rejected')}
                      className={`px-2.5 py-1 border cursor-pointer ${
                        confirmedBoxTab === 'rejected'
                          ? 'bg-[#0077FF] text-white border-white'
                          : 'bg-[#12151B] text-[#C2C8D4] border-[#2E3646]'
                      }`}
                    >
                      Ditolak ({rejectedOrders.length})
                    </button>
                  </div>
                </div>
                {historyOrders.length === 0 ? (
                  <div className="p-6 text-center text-xs font-mono text-[#52504A] dark:text-[#8B95A7] bg-white dark:bg-[#12151B]">
                    {confirmedBoxTab === 'approved'
                      ? 'Belum ada pembelian VIP yang dikonfirmasi.'
                      : 'Tidak ada pesanan VIP yang ditolak.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-[#ECEAE3] dark:bg-[#181C24] text-[#0A0A0A] dark:text-[#E6E9EF] font-mono border-b-2 border-[#0A0A0A] dark:border-[#2E3646]">
                        <tr>
                          <th className="py-2.5 px-4 text-left">USER &amp; PAKET</th>
                          <th className="py-2.5 px-4 text-left">BUKTI HD</th>
                          <th className="py-2.5 px-4 text-left">TGL KONFIRMASI</th>
                          <th className="py-2.5 px-4 text-left">DURASI REAL-TIME</th>
                          <th className="py-2.5 px-4 text-right">STATUS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#0A0A0A]/15 dark:divide-[#2E3646]/15 bg-white dark:bg-[#12151B]">
                        {historyOrders.map((o) => {
                          const liveUser = userByEmail.get(o.email.toLowerCase());
                          const isPermOrder =
                            o.packageId === 'combo-weekly' ||
                            o.packageId === 'max' ||
                            Boolean(
                              liveUser &&
                                (liveUser.vipAlightMotionExpiresAt === null ||
                                  liveUser.vipCapcutExpiresAt === null)
                            );
                          const confirmedMs = o.processedAt
                            ? Date.parse(o.processedAt)
                            : Date.parse(o.createdAt);
                          const liveStartedAt = liveUser?.vipStartedAt ?? (Number.isFinite(confirmedMs) ? confirmedMs : null);
                          const liveExpAt = liveUser
                            ? liveUser.vipAlightMotionExpiresAt ?? liveUser.vipCapcutExpiresAt ?? liveUser.vipExpiresAt ?? null
                            : null;
                          const dur = formatLiveVipDuration(
                            wibNowMs,
                            liveStartedAt,
                            liveExpAt,
                            isPermOrder
                          );
                          const stillActiveVip = Boolean(liveUser?.isVip) && !dur.expired;
                          return (
                            <tr key={o.id} className="hover:bg-[#FAF8F3] dark:hover:bg-[#1E232D]">
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className="font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                                  {o.name || o.email.split('@')[0]}
                                  {o.username ? (
                                    <span className="ml-1.5 font-mono text-[11px] font-semibold text-[#1D9BF0]">
                                      @{o.username}
                                    </span>
                                  ) : null}
                                </div>
                                <div className="font-mono text-[10px] font-bold text-[#0077FF] dark:text-[#38BDF8]">
                                  {o.packageName} · Rp {o.priceIdr.toLocaleString('id-ID')}
                                </div>
                                <div className="font-mono text-[10px] text-[#8B95A7]">{o.email}</div>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                {o.proofImage ? (
                                  <button
                                    type="button"
                                    onClick={() => setProofLightbox(o.proofImage || null)}
                                    className="inline-flex items-center gap-1.5 px-2 py-1 border-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] font-mono text-[10px] font-bold cursor-pointer hover:border-[#0077FF]"
                                    title="Lihat bukti HD"
                                  >
                                    <img
                                      src={o.proofImage}
                                      alt="Bukti VIP"
                                      className="w-8 h-8 object-cover border border-[#0A0A0A]/40"
                                    />
                                    <span>Lihat HD</span>
                                  </button>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7]">
                                {o.processedAt
                                  ? new Date(o.processedAt).toLocaleString('id-ID', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : new Date(o.createdAt).toLocaleDateString('id-ID')}
                                <div className="text-[9px] text-[#8B95A7]">
                                  a.n. {o.senderName} ({o.paymentMethod === 'qris' ? 'QRIS' : 'SeaBank'})
                                </div>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap font-mono text-[10px] tabular-nums">
                                {o.status === 'rejected' ? (
                                  <span className="text-[#8B95A7]">—</span>
                                ) : stillActiveVip ? (
                                  <div className="space-y-0.5">
                                    <div className="font-bold text-[#0F7B53] dark:text-[#34D399]">
                                      {dur.elapsed}
                                    </div>
                                    <div className="text-[#52504A] dark:text-[#C2C8D4]">
                                      {dur.remaining}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="font-bold text-rose-500">
                                    Berakhir / Non-VIP
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {o.status === 'rejected' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0077FF] text-white font-mono text-[10px] font-bold">
                                    <XCircle className="w-3 h-3" />
                                    <span>DITOLAK</span>
                                  </span>
                                ) : stillActiveVip ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0F7B53] text-white font-mono text-[10px] font-bold">
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>{isPermOrder ? 'PERMANEN' : 'AKTIF'}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#ECEAE3] dark:bg-[#181C24] text-[#52504A] dark:text-[#8B95A7] border border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[10px] font-bold">
                                    <span>HABIS</span>
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          );
        })()}

        {/* Global Notification Manager */}
        {adminTab === 'notifications' && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-display text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">
              <Bell className="w-5 h-5 text-[#0077FF] dark:text-[#38BDF8]" />
              <span>Kelola Notifikasi Global ({recentNotifications.length})</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setNotifTarget('all');
                  setNotifTitle(PERMANENT_BROADCAST_TITLE);
                  setNotifBody('');
                  setNotifOpen(true);
                }}
                className="manga-btn-ink px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Broadcast Notif</span>
              </button>
              {recentNotifications.length > 0 && (
                <button
                  type="button"
                  disabled={clearingAllNotifs}
                  onClick={handleClearAllNotificationsGlobal}
                  title="Hapus Semua Notifikasi Global"
                  className="manga-btn-crimson px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {clearingAllNotifs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  <span>Hapus Semua Notif</span>
                </button>
              )}
            </div>
          </div>

          <div className="manga-panel overflow-hidden">
            {recentNotifications.length === 0 ? (
              <div className="p-8 text-center text-xs font-mono text-[#52504A] dark:text-[#8B95A7]">
                Tidak ada notifikasi aktif. Broadcast pengumuman akan muncul di sini.
              </div>
            ) : (
              <ul className="divide-y divide-[#0A0A0A]/15 dark:divide-[#2E3646]/15 bg-[#FFFFFF] dark:bg-[#12151B]">
                {recentNotifications.map((n) => {
                  const isBroadcast = n.id.startsWith('ntf_bc_');
                  const busy = deletingNotifId === n.id;
                  return (
                    <li
                      key={n.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF8F3] dark:hover:bg-[#1E232D]"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="font-display text-sm text-[#0A0A0A] dark:text-[#E6E9EF]">{n.title}</span>
                          <span
                            className={`font-mono text-[11px] font-semibold ${
                              isBroadcast ? 'text-[#0077FF] dark:text-[#38BDF8]' : 'text-[#52504A] dark:text-[#8B95A7]'
                            }`}
                          >
                            · {isBroadcast ? 'Broadcast semua user' : n.recipient}
                          </span>
                        </div>
                        <p className="text-xs text-[#35332E] dark:text-[#C2C8D4] leading-relaxed">{n.body}</p>
                        <div className="font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7]">
                          {new Date(n.createdAt).toLocaleString('id-ID')}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteNotificationGlobal(n.id)}
                        className="px-3 py-1.5 bg-[#FFFFFF] dark:bg-[#12151B] text-[#0077FF] dark:text-[#38BDF8] border-2 border-[#0A0A0A] dark:border-[#2E3646] hover:bg-[#0077FF] hover:text-white font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 self-start sm:self-center disabled:opacity-60"
                      >
                        {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                        <span>{isBroadcast ? 'Hapus Semua User' : 'Hapus'}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
        )}
      </div>

      {/* Send Notification Modal */}
      <AnimatePresence>
        {notifOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="fixed inset-0 z-50 bg-[#0A0A0A]/82 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setNotifOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.72 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md manga-panel bg-[#FAF8F3] dark:bg-[#0B0D10] overflow-hidden will-change-transform"
            >
              <div className="bg-[#0A0A0A] text-white px-5 py-3.5 flex items-center justify-between">
                <div className="font-display text-base">
                  {notifTarget === 'all' ? 'Broadcast Semua User' : 'Kirim Notifikasi'}
                </div>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="p-1 text-white/80 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSendNotification} className="p-5 space-y-4">
                <div className="font-mono text-[11px] font-bold text-[#52504A] dark:text-[#8B95A7]">
                  Target:{' '}
                  <span className="text-[#0A0A0A] dark:text-[#E6E9EF]">
                    {notifTarget === 'all' ? 'Semua User Terdaftar' : notifTarget}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between font-mono text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7]">
                    <span>Judul Pengumuman</span>
                    {notifTarget === 'all' && (
                      <span className="px-1.5 py-0.5 bg-[#0A0A0A] text-[#FAF8F3] text-[9px]">
                        PERMANEN
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    readOnly={notifTarget === 'all'}
                    value={notifTarget === 'all' ? PERMANENT_BROADCAST_TITLE : notifTitle}
                    onChange={(e) => {
                      if (notifTarget !== 'all') setNotifTitle(e.target.value);
                    }}
                    placeholder="Judul pengumuman..."
                    className={`manga-input w-full px-3 py-2 text-sm font-bold ${
                      notifTarget === 'all' ? 'bg-[#ECEAE3] dark:bg-[#181C24] text-[#0A0A0A] dark:text-[#E6E9EF] cursor-not-allowed' : ''
                    }`}
                  />
                </div>
                <textarea
                  rows={3}
                  required
                  autoFocus
                  value={notifBody}
                  onChange={(e) => setNotifBody(e.target.value)}
                  placeholder="Isi pesan notifikasi..."
                  className="manga-input w-full px-3 py-2 text-sm font-medium resize-none"
                />
                <button
                  type="submit"
                  disabled={sendingNotif}
                  className="w-full manga-btn-ink py-2.5 text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {sendingNotif ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>Kirim Notifikasi</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Confirm Modal */}
      <AnimatePresence>
        {deleteTargetEmail && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="fixed inset-0 z-50 bg-[#0A0A0A]/82 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setDeleteTargetEmail(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.72 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm manga-panel bg-[#FAF8F3] dark:bg-[#0B0D10] p-5 space-y-4 will-change-transform"
            >
              <div className="font-display text-lg text-[#0077FF] dark:text-[#38BDF8]">Hapus Akun Permanen?</div>
              <p className="text-xs text-[#35332E] dark:text-[#C2C8D4] leading-relaxed">
                Akun <strong>{deleteTargetEmail}</strong> beserta seluruh data akun, chat, dan notifikasi pribadi akan dihapus permanen tanpa sisa.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTargetEmail(null)}
                  className="manga-btn-paper px-4 py-2 text-xs cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => handleDeleteUser(deleteTargetEmail)}
                  className="manga-btn-crimson px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Ya, Hapus</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Password Editor Modal */}
      <AnimatePresence>
        {passwordTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="fixed inset-0 z-50 bg-[#0A0A0A]/82 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Ganti Password User"
            onClick={closePasswordModal}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.72 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md manga-panel bg-[#FAF8F3] dark:bg-[#0B0D10] p-5 space-y-4 will-change-transform"
            >
              <div className="flex items-start justify-between gap-3 border-b-2 border-[#0A0A0A] dark:border-[#2E3646] pb-3">
                <div className="space-y-0.5">
                  <div className="font-display text-lg text-[#0A0A0A] dark:text-[#E6E9EF] flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-[#0077FF] dark:text-[#38BDF8]" />
                    <span>Ganti Password User</span>
                  </div>
                  <div className="font-mono text-[11px] text-[#52504A] dark:text-[#8B95A7] break-all">
                    {passwordTarget.name} · {passwordTarget.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closePasswordModal}
                  aria-label="Tutup modal password"
                  className="p-1 border-2 border-[#0A0A0A] dark:border-[#2E3646] bg-white dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#232935] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-[#ECEAE3] dark:bg-[#181C24] border-2 border-[#0A0A0A] dark:border-[#2E3646] p-3 text-[11px] text-[#35332E] dark:text-[#C2C8D4] leading-relaxed">
                Demi keamanan pengguna, <strong>password lama dienkripsi satu arah</strong> sehingga tidak bisa ditampilkan kembali. Status saat ini:{' '}
                <strong
                  className={
                    passwordTarget.passwordStatus === 'protected'
                      ? 'text-[#0F7B53] dark:text-[#34D399]'
                      : passwordTarget.passwordStatus === 'google'
                      ? 'text-[#1D4ED8]'
                      : 'text-[#0077FF] dark:text-[#38BDF8]'
                  }
                >
                  {passwordTarget.passwordStatus === 'protected'
                    ? 'Tersandi'
                    : passwordTarget.passwordStatus === 'google'
                    ? 'Login Google'
                    : 'Belum Ada Password'}
                </strong>
                . Password baru yang Anda simpan akan langsung menggantikan password lama.
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="admin-new-user-password"
                  className="block font-mono text-[11px] font-bold text-[#0A0A0A] dark:text-[#E6E9EF]"
                >
                  PASSWORD BARU (MIN. 6 KARAKTER)
                </label>
                <div className="flex items-stretch gap-1.5">
                  <div className="relative flex-1">
                    <input
                      id="admin-new-user-password"
                      type={showNewUserPassword ? 'text' : 'password'}
                      value={newUserPassword}
                      onChange={(e) => {
                        setNewUserPassword(e.target.value);
                        setSavedPasswordValue('');
                        setCopiedNewPass(false);
                      }}
                      placeholder="Masukkan atau buat password acak..."
                      autoComplete="new-password"
                      className="manga-input w-full pr-9 pl-3 py-2 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewUserPassword((v) => !v)}
                      aria-label={showNewUserPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#52504A] dark:text-[#8B95A7] hover:text-[#0A0A0A] dark:hover:text-[#E6E9EF] cursor-pointer"
                    >
                      {showNewUserPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={generateRandomPassword}
                    className="manga-btn-paper px-2.5 py-2 text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer shrink-0"
                    title="Buat password acak aman"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Acak</span>
                  </button>
                  <button
                    type="button"
                    disabled={!newUserPassword.trim()}
                    onClick={() => handleCopyPassword(newUserPassword.trim())}
                    className="manga-btn-paper px-2.5 py-2 text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                    title="Salin password"
                  >
                    {copiedNewPass ? (
                      <Check className="w-3.5 h-3.5 text-[#0F7B53] dark:text-[#34D399]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedNewPass ? 'Tersalin' : 'Salin'}</span>
                  </button>
                </div>
              </div>

              {savedPasswordValue && (
                <div className="bg-[#0F7B53]/12 border-2 border-[#0F7B53] p-3 space-y-2">
                  <div className="font-mono text-[11px] font-bold text-[#0F7B53] dark:text-[#34D399]">
                    Password berhasil disimpan &amp; password lama telah diganti!
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#12151B] border border-[#0F7B53] px-2.5 py-1.5 font-mono text-xs text-[#0A0A0A] dark:text-[#E6E9EF]">
                    <span className="break-all select-all">{savedPasswordValue}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyPassword(savedPasswordValue)}
                      className="text-[11px] font-bold text-[#0F7B53] dark:text-[#34D399] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      {copiedNewPass ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedNewPass ? 'Tersalin' : 'Salin'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closePasswordModal}
                  className="manga-btn-paper px-4 py-2 text-xs cursor-pointer"
                >
                  {savedPasswordValue ? 'Tutup' : 'Batal'}
                </button>
                <button
                  type="button"
                  disabled={savingPassword || newUserPassword.trim().length < 6}
                  onClick={handleAdminSetUserPassword}
                  className="manga-btn-crimson px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {savingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan Password</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Proof Image Lightbox */}
      <AnimatePresence>
        {proofLightbox && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setProofLightbox(null)}
            className="fixed inset-0 z-50 bg-[#0A0A0A]/90 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Bukti Transfer VIP"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-[94vw] max-h-[90vh] bg-[#FAF8F3] dark:bg-[#0B0D10] border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[8px_8px_0px_#0077FF] p-3 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[11px] font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                  Bukti Transfer VIP (HD Asli)
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={proofLightbox}
                    download="bukti-vip-hd"
                    className="px-2.5 py-1 bg-[#0F7B53] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[10px] font-bold inline-flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" />
                    <span>Unduh HD</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setProofLightbox(null)}
                    aria-label="Tutup bukti"
                    className="w-7 h-7 bg-[#0077FF] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="overflow-auto max-h-[80vh] flex items-center justify-center bg-[#05070A]">
                <img
                  src={proofLightbox}
                  alt="Bukti Transfer VIP HD"
                  className="max-h-[80vh] max-w-[90vw] w-auto h-auto object-contain"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
