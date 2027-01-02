import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  Check,
  CheckCircle2,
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
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Timer,
  Trash2,
  Users,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import { TOOL_CATEGORIES, TOOLS } from '../data/toolsCatalog';
import { AutoDismissAlert } from './AutoDismissAlert';
import type { TopUpOrderItem } from './TopUpView';

const PERMANENT_BROADCAST_TITLE = 'Pengumuman WahyuDev Tools';

const MAINTENANCE_DAY_PRESETS = [1, 2, 3, 7, 14, 30] as const;

function formatElapsedParts(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days} hr ${hours} jam ${mins} mnt ${secs} dtk`;
  if (hours > 0) return `${hours} jam ${mins} mnt ${secs} dtk`;
  return `${mins} mnt ${secs} dtk`;
}

function formatMaintenanceEndPreview(days: number): string {
  try {
    const end = new Date(Date.now() + Math.max(1, days) * 86_400_000);
    return end.toLocaleString('id-ID', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatMaintenanceRemaining(untilMs: number | null | undefined, nowMs: number): string {
  if (typeof untilMs !== 'number' || !Number.isFinite(untilMs)) return 'Aktif (tanpa batas waktu)';
  const rem = untilMs - nowMs;
  if (rem <= 0) return 'Waktu habis · Segera terbuka otomatis';
  return `Sisa ${formatElapsedParts(rem)}`;
}

function formatLiveVipDuration(
  nowMs: number,
  startedAt: number | null | undefined,
  expiresAt: number | null | undefined,
  isPermanent: boolean
): { elapsed: string; remaining: string; expired: boolean } {
  if (isPermanent) {
    return {
      elapsed: 'Aktif Selamanya',
      remaining: 'Paket VIP Permanen',
      expired: false,
    };
  }
  const elapsed = startedAt ? `Aktif ${formatElapsedParts(nowMs - startedAt)}` : 'Aktif';
  if (typeof expiresAt === 'number') {
    const remMs = expiresAt - nowMs;
    if (remMs <= 0) {
      return { elapsed, remaining: 'Masa habis · Auto-hapus', expired: true };
    }
    return { elapsed, remaining: `Sisa ${formatElapsedParts(remMs)}`, expired: false };
  }
  return { elapsed, remaining: 'Masa habis · Auto-hapus', expired: true };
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
  maintenanceMode?: boolean;
  maintenanceUntil?: number | null;
  databaseConnected?: boolean;
  unreadAdminChats: number;
  unreadAdminNotifs: number;
  pendingTopUps?: number;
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

// Shared wall-clock 1s ticker so only tiny timer leaf components re-render (never the full dashboard)
let sharedTickNow = Date.now();
let sharedTickTimer: number | null = null;
const sharedTickListeners = new Set<() => void>();

function startSharedTicker() {
  if (sharedTickTimer !== null) return;
  const step = () => {
    if (sharedTickListeners.size === 0) {
      sharedTickTimer = null;
      return;
    }
    const now = Date.now();
    sharedTickNow = now;
    sharedTickListeners.forEach((fn) => fn());
    const delay = Math.max(50, 1000 - (now % 1000) + 10);
    sharedTickTimer = window.setTimeout(step, delay);
  };
  const now = Date.now();
  sharedTickNow = now;
  const delay = Math.max(50, 1000 - (now % 1000) + 10);
  sharedTickTimer = window.setTimeout(step, delay);
}

function useSharedSecondTick(): number {
  const [now, setNow] = useState(() => sharedTickNow || Date.now());
  useEffect(() => {
    const onTick = () => {
      if (document.visibilityState === 'visible') {
        setNow(sharedTickNow);
      }
    };
    sharedTickListeners.add(onTick);
    startSharedTicker();
    return () => {
      sharedTickListeners.delete(onTick);
      if (sharedTickListeners.size === 0 && sharedTickTimer !== null) {
        window.clearTimeout(sharedTickTimer);
        sharedTickTimer = null;
      }
    };
  }, []);
  return now;
}

const LiveResetTimerCard = memo(function LiveResetTimerCard({
  resetTargetMs,
  resetElapsedPercent,
}: {
  resetTargetMs: number | null;
  resetElapsedPercent: number | null;
}) {
  const nowMs = useSharedSecondTick();
  const { countdown, elapsedPct } = getWibResetClock(
    nowMs,
    resetTargetMs,
    resetElapsedPercent
  );
  return (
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
  );
});

const LiveVipDurationText = memo(function LiveVipDurationText({
  startedAt,
  expiresAt,
  isPerm,
  compact = false,
}: {
  startedAt?: number | null;
  expiresAt?: number | null;
  isPerm?: boolean;
  compact?: boolean;
}) {
  const nowMs = useSharedSecondTick();
  const dur = formatLiveVipDuration(nowMs, startedAt, expiresAt, Boolean(isPerm));
  if (compact) {
    return (
      <div className="font-mono text-[9px] leading-snug space-y-0.5 tabular-nums">
        <div className="text-[#0077FF] dark:text-[#38BDF8] font-bold">
          {dur.elapsed}
        </div>
        <div className={dur.expired ? 'text-[#8B95A7] font-bold' : 'text-[#52504A] dark:text-[#8B95A7]'}>
          {dur.remaining}
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-0.5">
      <div className="font-bold text-[#0077FF] dark:text-[#38BDF8]">
        {dur.elapsed}
      </div>
      <div className={dur.expired ? 'text-[#8B95A7] font-bold' : 'text-[#52504A] dark:text-[#C2C8D4]'}>
        {dur.remaining}
      </div>
    </div>
  );
});

interface AdminDashboardViewProps {
  authHeader: string;
  onOpenChatWithUser: (email: string) => void;
  onTemplatesChanged?: () => void;
  onLiveStatusChanged?: (status: {
    adminOnline24h: boolean;
    aiAutoReplyEnabled: boolean;
    maintenanceMode?: boolean;
    maintenanceUntil?: number | null;
  }) => void;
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
  type AdminTabId = 'overview' | 'api' | 'users' | 'vip' | 'notifications';
  const [adminTab, setAdminTab] = useState<AdminTabId>(() => {
    try {
      const saved = sessionStorage.getItem('wd_admin_tab');
      if (
        saved === 'overview' ||
        saved === 'api' ||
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
  const nexaAccountInFlightRef = useRef(false);
  const prevPendingTopUpsRef = useRef<number | null>(null);
  const [updatingVipEmail, setUpdatingVipEmail] = useState<string | null>(null);

  // Assistant WahyuDev Tools — Single DeepSeek / OpenRouter API Key Engine
  const [aiBotConfig, setAiBotConfig] = useState<{
    configured: boolean;
    provider: string;
    detectedProvider: string | null;
    model: string;
    defaultModel: string;
    keyMasked: string;
    source: string;
    lastTestOk: boolean | null;
    lastTestError: string | null;
    lastTestModel: string | null;
  } | null>(null);
  const [aiBotKeyInput, setAiBotKeyInput] = useState('');
  const [aiBotShowKey, setAiBotShowKey] = useState(false);
  const [aiBotSaving, setAiBotSaving] = useState(false);
  const [aiBotClearing, setAiBotClearing] = useState(false);
  const [aiBotTesting, setAiBotTesting] = useState(false);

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
        cache: 'no-cache',
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      if (resp.status === 304) return;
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
    const prevOrders = vipOrders;
    const prevStats = stats;
    // Optimistic instant update so Admin clicks feel immediate
    const nowIso = new Date().toISOString();
    setVipOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? { ...o, status: action === 'approve' ? 'approved' : 'rejected', processedAt: nowIso }
          : o
      )
    );
    setStats((prev) =>
      prev ? { ...prev, pendingTopUps: Math.max(0, (prev.pendingTopUps || 0) - 1) } : prev
    );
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
        setVipOrders(prevOrders);
        setStats(prevStats);
        setBanner({ type: 'err', text: data.error || 'Gagal memproses pesanan VIP.' });
        return;
      }
      setBanner({
        type: 'ok',
        text:
          action === 'approve'
            ? 'Pesanan VIP disetujui dan langsung aktif pada akun user!'
            : 'Pesanan VIP ditolak. User diberi pesan untuk konfirmasi pembelian ulang tanpa batas tunggu.',
      });
      void Promise.all([loadVipOrders(), loadOverview(true, true)]);
      onNotificationsChanged?.();
    } catch {
      setVipOrders(prevOrders);
      setStats(prevStats);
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
            ...(typeof nextStats?.maintenanceMode === 'boolean'
              ? { maintenanceMode: nextStats.maintenanceMode }
              : {}),
            ...('maintenanceUntil' in (nextStats || {})
              ? {
                  maintenanceUntil:
                    typeof nextStats?.maintenanceUntil === 'number' &&
                    Number.isFinite(nextStats.maintenanceUntil)
                      ? nextStats.maintenanceUntil
                      : null,
                }
              : {}),
          });
        }
        // Refresh full HD orders only when pending order count actually changes
        if (
          typeof nextStats?.pendingTopUps === 'number' &&
          prevPendingTopUpsRef.current !== null &&
          prevPendingTopUpsRef.current !== nextStats.pendingTopUps
        ) {
          void loadVipOrders();
        }
        if (typeof nextStats?.pendingTopUps === 'number') {
          prevPendingTopUpsRef.current = nextStats.pendingTopUps;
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
    [buildHeaders, loadVipOrders]
  );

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
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      if (!resp.ok) return;
      const data = await resp.json().catch(() => ({}));
      if (data.ok && data.config) {
        setAiBotConfig(data.config);
      }
    } catch {
      // Ignore transient error
    }
  }, [buildHeaders]);

  const showTopBanner = (type: 'ok' | 'err', text: string) => {
    setBanner({ type, text });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSaveAiBotConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    if (!aiBotKeyInput.trim() && !aiBotConfig?.configured) {
      showTopBanner('err', 'Masukkan API Key Google Gemini terlebih dahulu.');
      return;
    }
    setAiBotSaving(true);
    try {
      const resp = await fetch('/api/admin/ai-bot-config', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          ...buildHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          provider: 'gemini',
          apiKey: aiBotKeyInput.trim() || undefined,
          runTest: true,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        showTopBanner('err', data.error || 'Gagal menghubungkan API Key Google Gemini.');
        return;
      }
      setAiBotConfig(data.config);
      setAiBotKeyInput('');
      if (data.testOk === false) {
        showTopBanner('err', data.testError || 'API Key tersimpan, tapi koneksi Google Gemini gagal.');
      } else {
        const modelLabel = data.testModel || data.config?.defaultModel || 'gemini-3.5-flash-lite';
        showTopBanner('ok', `Google Gemini berhasil terhubung (${modelLabel})!`);
      }
    } catch {
      showTopBanner('err', 'Koneksi gagal saat menghubungkan API Key Google Gemini.');
    } finally {
      setAiBotSaving(false);
    }
  };

  const handleClearAiBotKey = async () => {
    setAiBotClearing(true);
    setBanner(null);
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
        setAiBotConfig(data.config);
        setAiBotKeyInput('');
        showTopBanner('ok', 'API Key Google Gemini dihapus.');
      } else {
        showTopBanner('err', data.error || 'Gagal menghapus API Key Google Gemini.');
      }
    } catch {
      showTopBanner('err', 'Koneksi gagal saat menghapus API Key.');
    } finally {
      setAiBotClearing(false);
    }
  };

  const handleTestAiBotConnection = async () => {
    setAiBotTesting(true);
    setBanner(null);
    try {
      const resp = await fetch('/api/admin/ai-bot-config/test', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        showTopBanner('err', data.error || 'Tes respons Google Gemini gagal.');
        return;
      }
      const speedText = typeof data.latencyMs === 'number' ? ` (${(data.latencyMs / 1000).toFixed(2)} dtk)` : '';
      const replyText = String(data.replyPreview || 'Google Gemini siap diajak ngobrol!').slice(0, 160);
      showTopBanner('ok', `Tes Obrolan Berhasil${speedText}: ${replyText}`);
    } catch {
      showTopBanner('err', 'Koneksi gagal saat mengetes Google Gemini.');
    } finally {
      setAiBotTesting(false);
    }
  };

  useEffect(() => {
    loadOverview(false);
    loadVipOrders();
    void loadAiBotConfig();
    void loadNexaAccountStatus(true, true);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadOverview(true);
      }
    }, 10_000);
    const nexaAccountTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadNexaAccountStatus(true, true);
      }
    }, 8_000);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(nexaAccountTimer);
    };
  }, [loadOverview, loadVipOrders, loadAiBotConfig, loadNexaAccountStatus]);

  useEffect(() => {
    if (adminTab === 'vip') {
      void loadVipOrders();
    }
  }, [adminTab, loadVipOrders]);

  const [togglingMaintenance, setTogglingMaintenance] = useState(false);
  const [confirmMaintenanceOpen, setConfirmMaintenanceOpen] = useState(false);
  const [maintenanceDays, setMaintenanceDays] = useState<number>(1);
  const [maintenanceCustomDays, setMaintenanceCustomDays] = useState<string>('');
  const maintenanceTickMs = useSharedSecondTick();

  const resolvedMaintenanceDays = (() => {
    const trimmed = maintenanceCustomDays.trim();
    if (trimmed) {
      const n = Math.floor(Number(trimmed));
      if (Number.isFinite(n) && n >= 1) return Math.min(365, n);
    }
    return Math.max(1, Math.min(365, Math.floor(maintenanceDays || 1)));
  })();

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
      const nextMaint = typeof data.maintenanceMode === 'boolean' ? data.maintenanceMode : undefined;
      const nextMaintUntil =
        typeof data.maintenanceUntil === 'number' && Number.isFinite(data.maintenanceUntil)
          ? data.maintenanceUntil
          : data.maintenanceUntil === null
            ? null
            : undefined;
      setStats((prev) =>
        prev
          ? {
              ...prev,
              adminOnline24h: nextOnline,
              aiAutoReplyEnabled: nextAi,
              ...(nextMaint !== undefined ? { maintenanceMode: nextMaint } : {}),
              ...(nextMaintUntil !== undefined ? { maintenanceUntil: nextMaintUntil } : {}),
            }
          : prev
      );
      onLiveStatusChanged?.({
        adminOnline24h: nextOnline,
        aiAutoReplyEnabled: nextAi,
        ...(nextMaint !== undefined ? { maintenanceMode: nextMaint } : {}),
        ...(nextMaintUntil !== undefined ? { maintenanceUntil: nextMaintUntil } : {}),
      });
      setBanner({
        type: 'ok',
        text: `Status diperbarui: Admin ${nextOnline ? 'ON (AI Auto-Reply otomatis OFF)' : 'OFF (AI Auto-Reply otomatis ON)'}. Di tampilan user tetap "Admin Online 24 Jam".`,
      });
    } catch {
      setBanner({ type: 'err', text: 'Koneksi gagal saat mengubah status live.' });
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleToggleMaintenance = async (nextMaintenance: boolean, daysOverride?: number) => {
    const daysToUse = Math.max(
      1,
      Math.min(365, Math.floor(daysOverride ?? resolvedMaintenanceDays))
    );
    setTogglingMaintenance(true);
    setBanner(null);
    try {
      const resp = await fetch('/api/admin/live-status', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          ...buildHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          nextMaintenance
            ? { maintenanceMode: true, maintenanceDays: daysToUse }
            : { maintenanceMode: false }
        ),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        setBanner({ type: 'err', text: data.error || 'Gagal mengubah mode Maintenance.' });
        return;
      }
      const resolvedMaint = Boolean(data.maintenanceMode);
      const resolvedUntil =
        resolvedMaint &&
        typeof data.maintenanceUntil === 'number' &&
        Number.isFinite(data.maintenanceUntil)
          ? data.maintenanceUntil
          : null;
      const resolvedOnline =
        typeof data.adminOnline24h === 'boolean'
          ? data.adminOnline24h
          : Boolean(stats?.adminOnline24h ?? true);
      setStats((prev) =>
        prev
          ? {
              ...prev,
              maintenanceMode: resolvedMaint,
              maintenanceUntil: resolvedUntil,
            }
          : prev
      );
      onLiveStatusChanged?.({
        adminOnline24h: resolvedOnline,
        aiAutoReplyEnabled: !resolvedOnline,
        maintenanceMode: resolvedMaint,
        maintenanceUntil: resolvedUntil,
      });
      setConfirmMaintenanceOpen(false);
      setBanner({
        type: 'ok',
        text: resolvedMaint
          ? `Mode Maintenance DIAKTIFKAN selama ${daysToUse} hari. Pengunjung melihat halaman pemberitahuan & hitungan mundur otomatis.`
          : 'Mode Maintenance DIMATIKAN. Website kembali dapat dibuka oleh semua pengunjung.',
      });
    } catch {
      setBanner({ type: 'err', text: 'Koneksi gagal saat mengubah mode Maintenance.' });
    } finally {
      setTogglingMaintenance(false);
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
    const prevNotifs = recentNotifications;
    const bcMatch = id.match(/^(ntf_bc_[a-f0-9]+)_/);
    // Optimistic instant removal so deleting feels immediate
    setRecentNotifications((prev) =>
      prev.filter((n) => n.id !== id && !(bcMatch && n.id.startsWith(`${bcMatch[1]}_`)))
    );
    try {
      const resp = await fetch(`/api/admin/notifications/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setRecentNotifications(prevNotifs);
        setBanner({ type: 'err', text: data.error || 'Gagal menghapus notifikasi.' });
        return;
      }
      setBanner({
        type: 'ok',
        text: `Notifikasi berhasil dihapus (${data.deletedCount ?? 1} item dibersihkan).`,
      });
      onNotificationsChanged?.();
    } catch {
      setRecentNotifications(prevNotifs);
      setBanner({ type: 'err', text: 'Koneksi gagal saat menghapus notifikasi.' });
    } finally {
      setDeletingNotifId(null);
    }
  };

  const handleClearAllNotificationsGlobal = async () => {
    setClearingAllNotifs(true);
    setBanner(null);
    const prevNotifs = recentNotifications;
    setRecentNotifications([]);
    try {
      const resp = await fetch('/api/admin/notifications', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setRecentNotifications(prevNotifs);
        setBanner({ type: 'err', text: data.error || 'Gagal membersihkan notifikasi.' });
        return;
      }
      setBanner({
        type: 'ok',
        text: `Seluruh notifikasi dibersihkan dari semua akun (${data.deletedCount ?? 0} dihapus).`,
      });
      onNotificationsChanged?.();
    } catch {
      setRecentNotifications(prevNotifs);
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
  const maintenanceModeActive = Boolean(stats?.maintenanceMode);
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
      id: 'users',
      label: 'User & Sandi',
      icon: Users,
      meta: String(users.length),
    },
    {
      id: 'vip',
      label: 'Order VIP',
      icon: Crown,
      meta: String(pendingVipCount),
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
            Pilih menu pengaturan di bawah untuk mengelola status Maintenance, login NexaDev, API key, daftar user, order VIP, dan notifikasi tanpa scroll panjang.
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
            {adminNavItems.map((item, idx) => {
              const Icon = item.icon;
              const isActive = adminTab === item.id;
              return (
                <div key={item.id} className="contents">
                  <button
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

                  {idx === 0 && (
                    <button
                      type="button"
                      disabled={togglingMaintenance}
                      onClick={() => setConfirmMaintenanceOpen(true)}
                      aria-pressed={maintenanceModeActive}
                      title={
                        maintenanceModeActive
                          ? 'Mode Maintenance sedang AKTIF — klik untuk atur durasi atau matikan'
                          : 'Mode Maintenance nonaktif — klik untuk pilih durasi maintenance'
                      }
                      className={`px-3.5 py-2.5 text-xs font-mono font-bold border-2 whitespace-nowrap shrink-0 inline-flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-60 ${
                        maintenanceModeActive
                          ? 'bg-[#0077FF] text-white border-[#0A0A0A] shadow-[3px_3px_0px_#003E8A]'
                          : 'bg-[#FFFFFF] dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF] border-[#0A0A0A] dark:border-[#2E3646] shadow-[2px_2px_0px_#0A0A0A] dark:shadow-[2px_2px_0px_#05070A] hover:bg-[#EBF4FF] dark:hover:bg-[#152238]'
                      }`}
                    >
                      <Wrench
                        className={`w-4 h-4 shrink-0 ${
                          maintenanceModeActive
                            ? 'text-white animate-pulse'
                            : 'text-[#0077FF] dark:text-[#38BDF8]'
                        }`}
                      />
                      <span>Maintenance</span>
                      <span
                        aria-hidden="true"
                        className={
                          maintenanceModeActive
                            ? 'text-white/70'
                            : 'text-[#52504A]/50 dark:text-[#8B95A7]/50'
                        }
                      >
                        ·
                      </span>
                      <span
                        className={`text-[11px] font-bold ${
                          maintenanceModeActive
                            ? 'text-white'
                            : 'text-[#52504A] dark:text-[#8B95A7]'
                        }`}
                      >
                        {maintenanceModeActive ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  )}
                </div>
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
                  ? 'Admin Online · Assistant AI OFF'
                  : 'Admin Offline · Assistant AI Auto-Reply ON'}
              </div>
              <p className="text-xs text-[#52504A] dark:text-[#8B95A7] font-medium max-w-2xl leading-relaxed">
                {adminOnline
                  ? 'Di tampilan user tetap tertulis "Admin Online 24 Jam" dan Assistant AI otomatis OFF sehingga semua chat ditunggu/dibalas manual oleh Admin.'
                  : 'Di tampilan user tetap tertulis "Admin Online 24 Jam" dan Assistant AI otomatis ON untuk membalas seluruh pesan user secara real-time.'}
              </p>
              <div className="font-mono text-xs font-semibold text-[#52504A] dark:text-[#8B95A7]">
                Mode Admin: <strong className={adminOnline ? 'text-[#0F7B53] dark:text-[#34D399]' : 'text-[#0077FF] dark:text-[#38BDF8]'}>{adminOnline ? 'Online (Manual)' : 'Offline (AI Jalan)'}</strong>
                <span aria-hidden="true" className="mx-2 text-[#52504A] dark:text-[#8B95A7]/60">·</span>
                Tampilan User: <strong className="text-[#0F7B53] dark:text-[#34D399]">Admin Online 24 Jam</strong>
                <span aria-hidden="true" className="mx-2 text-[#52504A] dark:text-[#8B95A7]/60">·</span>
                AI: <strong className={aiAutoReply ? 'text-[#38BDF8]' : 'text-[#52504A] dark:text-[#8B95A7]'}>{aiAutoReply ? 'ON' : 'OFF'}</strong>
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

              {/* RESET TIMER (isolated 1s memoized component) */}
              <LiveResetTimerCard
                resetTargetMs={p?.resetTargetMs ?? null}
                resetElapsedPercent={p?.resetElapsedPercent ?? null}
              />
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

          {/* Assistant WahyuDev Tools — Google Gemini API Key Card */}
          <form
            onSubmit={handleSaveAiBotConfig}
            className="manga-panel bg-[#FFFFFF] dark:bg-[#12151B] p-5 sm:p-6 space-y-4 mt-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-[#0A0A0A] dark:border-[#2E3646] pb-4">
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#0077FF] dark:text-[#38BDF8]">
                  <Bot className="w-4 h-4" />
                  <span>Live Chat AI · Google Gemini</span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                  Assistant WahyuDev Tools (Google Gemini)
                </h2>
                <p className="text-xs text-[#52504A] dark:text-[#8B95A7] font-medium max-w-2xl leading-relaxed">
                  Pakai <strong>Google Gemini</strong> sebagai satu-satunya AI Live Chat (aktif otomatis saat Admin Offline dengan memori percakapan penuh).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
                <motion.button
                  type="button"
                  disabled={aiBotTesting}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => void handleTestAiBotConnection()}
                  className="manga-btn-paper px-3.5 py-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {aiBotTesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
                  <span>{aiBotTesting ? 'Mengetes...' : 'Tes Obrolan'}</span>
                </motion.button>
                {aiBotConfig?.configured && aiBotConfig.source === 'admin-panel' && (
                  <button
                    type="button"
                    disabled={aiBotClearing}
                    onClick={() => void handleClearAiBotKey()}
                    className="px-3 py-2 bg-white dark:bg-[#12151B] text-[#0077FF] dark:text-[#38BDF8] border-2 border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Key</span>
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-mono text-[11px] font-bold text-[#0A0A0A] dark:text-[#E6E9EF] uppercase flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#0077FF] dark:text-[#38BDF8]" />
                <span>API Key Google Gemini</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  type={aiBotShowKey ? 'text' : 'password'}
                  value={aiBotKeyInput}
                  onChange={(e) => setAiBotKeyInput(e.target.value)}
                  placeholder={
                    aiBotConfig?.configured
                      ? `Aktif: ${aiBotConfig.keyMasked} (kosongkan jika tidak ganti)`
                      : 'Tempel AIza...'
                  }
                  className="manga-input flex-1 min-w-0 px-3 py-2 text-xs font-mono"
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={() => setAiBotShowKey((v) => !v)}
                  aria-label="Tampilkan atau sembunyikan API Key"
                  className="manga-btn-paper p-2 cursor-pointer shrink-0"
                >
                  {aiBotShowKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-[#0077FF] dark:text-[#38BDF8] hover:underline"
              >
                <span>Ambil API Key Google Gemini</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <motion.button
                type="submit"
                disabled={aiBotSaving}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.96 }}
                className="manga-btn-crimson px-4 py-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {aiBotSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>{aiBotSaving ? 'Menghubungkan...' : 'Connect Apikey'}</span>
              </motion.button>
            </div>
          </form>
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
                                  ? 'bg-[#0077FF] text-white'
                                  : 'bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0A0A0A] dark:text-[#E6E9EF]'
                              }`}
                            >
                              <option value="none">Non-VIP (Standar)</option>
                              <option value="am-weekly">Paket VIP Mingguan</option>
                              <option value="both">Paket VIP Permanen</option>
                            </select>
                            {u.isVip && (() => {
                              const isPerm =
                                u.vipTier === 'both' ||
                                u.vipTier === 'max' ||
                                Boolean(u.vipAlightMotion && u.vipAlightMotionExpiresAt === null) ||
                                Boolean(u.vipCapcut && u.vipCapcutExpiresAt === null);
                              const expTs = isPerm
                                ? null
                                : u.vipAlightMotion && typeof u.vipAlightMotionExpiresAt === 'number'
                                  ? u.vipAlightMotionExpiresAt
                                  : u.vipCapcut && typeof u.vipCapcutExpiresAt === 'number'
                                    ? u.vipCapcutExpiresAt
                                    : typeof u.vipExpiresAt === 'number'
                                      ? u.vipExpiresAt
                                      : null;
                              return (
                                <LiveVipDurationText
                                  startedAt={u.vipStartedAt}
                                  expiresAt={expTs}
                                  isPerm={isPerm}
                                  compact
                                />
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
          const pendingOrders = vipOrders
            .filter((o) => o.status === 'pending')
            .slice()
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
          const approvedOrders = vipOrders.filter((o) => o.status === 'approved');
          const userByEmail = new Map(users.map((u) => [u.email.toLowerCase(), u]));
          return (
            <section className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-display text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                  <Crown className="w-5 h-5 text-[#0077FF] dark:text-[#38BDF8]" />
                  <span>Verifikasi Upgrade VIP ({pendingOrders.length} Menunggu)</span>
                </div>
              </div>

              {/* Kotak 1 (Atas): Konfirmasi Pembelian Akses Vip User */}
              <div className="manga-panel overflow-hidden">
                <div className="px-4 py-3 bg-[#0A0A0A] text-[#FAF8F3] border-b-2 border-[#0077FF] flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 font-display text-sm sm:text-base">
                    <Clock className="w-4 h-4 text-[#38BDF8]" />
                    <span>Konfirmasi Pembelian Akses Vip User</span>
                  </div>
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
                          <th className="py-2.5 px-3 text-center whitespace-nowrap">ANTRIAN</th>
                          <th className="py-2.5 px-4 text-left">USER &amp; PAKET</th>
                          <th className="py-2.5 px-4 text-left">PENGIRIM</th>
                          <th className="py-2.5 px-4 text-left whitespace-nowrap">BUKTI HD</th>
                          <th className="py-2.5 px-4 text-left">WAKTU KIRIM</th>
                          <th className="py-2.5 px-4 text-right">TINDAKAN</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#0A0A0A]/15 dark:divide-[#2E3646]/15 bg-white dark:bg-[#12151B]">
                        {pendingOrders.map((o, idx) => {
                          const busy = processingOrderId === o.id;
                          const qNum = typeof o.queueNumber === 'number' ? o.queueNumber : idx + 1;
                          return (
                            <tr key={o.id} className="hover:bg-[#FAF8F3] dark:hover:bg-[#1E232D]">
                              <td className="py-3 px-3 text-center whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center justify-center min-w-[38px] px-2 py-1 font-mono text-[11px] font-bold border-2 border-[#0A0A0A] tabular-nums ${
                                    qNum === 1
                                      ? 'bg-[#0F7B53] text-white'
                                      : 'bg-[#ECEAE3] dark:bg-[#181C24] text-[#0A0A0A] dark:text-[#E6E9EF]'
                                  }`}
                                >
                                  #{qNum}
                                </span>
                              </td>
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

              {/* Kotak 2 (Bawah): Data User Vip Berhasil Di Konfirmasi */}
              <div className="manga-panel overflow-hidden">
                <div className="px-4 py-3 bg-[#0A0A0A] text-[#FAF8F3] border-b-2 border-[#0F7B53] flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 font-display text-sm sm:text-base">
                    <CheckCircle2 className="w-4 h-4 text-[#34D399]" />
                    <span>Data User Vip Berhasil Di Konfirmasi ({approvedOrders.length})</span>
                  </div>
                </div>
                {approvedOrders.length === 0 ? (
                  <div className="p-6 text-center text-xs font-mono text-[#52504A] dark:text-[#8B95A7] bg-white dark:bg-[#12151B]">
                    Belum ada pembelian VIP yang dikonfirmasi.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-[#ECEAE3] dark:bg-[#181C24] text-[#0A0A0A] dark:text-[#E6E9EF] font-mono border-b-2 border-[#0A0A0A] dark:border-[#2E3646]">
                        <tr>
                          <th className="py-2.5 px-4 text-left">USER &amp; PAKET</th>
                          <th className="py-2.5 px-4 text-left whitespace-nowrap min-w-[132px]">BUKTI HD</th>
                          <th className="py-2.5 px-4 text-left">TGL KONFIRMASI</th>
                          <th className="py-2.5 px-4 text-left">DURASI REAL-TIME</th>
                          <th className="py-2.5 px-4 text-right">STATUS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#0A0A0A]/15 dark:divide-[#2E3646]/15 bg-white dark:bg-[#12151B]">
                        {approvedOrders.map((o) => {
                          const liveUser = userByEmail.get(o.email.toLowerCase());
                          const isPermOrder =
                            o.packageId === 'combo-weekly' ||
                            o.packageId === 'max' ||
                            Boolean(
                              liveUser &&
                                (liveUser.vipTier === 'both' ||
                                  liveUser.vipTier === 'max' ||
                                  (liveUser.vipAlightMotion &&
                                    liveUser.vipAlightMotionExpiresAt === null) ||
                                  (liveUser.vipCapcut && liveUser.vipCapcutExpiresAt === null))
                            );
                          const confirmedMs = o.processedAt
                            ? Date.parse(o.processedAt)
                            : Date.parse(o.createdAt);
                          const liveStartedAt =
                            liveUser?.vipStartedAt ??
                            (Number.isFinite(confirmedMs) ? confirmedMs : null);
                          const liveExpAt = isPermOrder
                            ? null
                            : liveUser
                              ? liveUser.vipAlightMotion &&
                                typeof liveUser.vipAlightMotionExpiresAt === 'number'
                                ? liveUser.vipAlightMotionExpiresAt
                                : liveUser.vipCapcut &&
                                    typeof liveUser.vipCapcutExpiresAt === 'number'
                                  ? liveUser.vipCapcutExpiresAt
                                  : typeof liveUser.vipExpiresAt === 'number'
                                    ? liveUser.vipExpiresAt
                                    : null
                              : null;
                          const stillActiveVip =
                            Boolean(liveUser?.isVip) &&
                            (isPermOrder ||
                              (typeof liveExpAt === 'number' && liveExpAt > Date.now()));
                          const displayOrderPkgName =
                            o.packageId === 'am-weekly'
                              ? 'Paket VIP Mingguan'
                              : o.packageId === 'combo-weekly' || o.packageId === 'max'
                                ? 'Paket VIP Permanen'
                                : o.packageName;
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
                                  {displayOrderPkgName} · Rp {o.priceIdr.toLocaleString('id-ID')}
                                </div>
                                <div className="font-mono text-[10px] text-[#8B95A7]">{o.email}</div>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap min-w-[132px]">
                                {o.proofImage ? (
                                  <button
                                    type="button"
                                    onClick={() => setProofLightbox(o.proofImage || null)}
                                    className="inline-flex items-center justify-center gap-2 px-2.5 py-1.5 min-w-[104px] whitespace-nowrap shrink-0 border-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] font-mono text-[10px] font-bold cursor-pointer hover:border-[#0077FF]"
                                    title="Lihat bukti HD"
                                  >
                                    <img
                                      src={o.proofImage}
                                      alt="Bukti VIP"
                                      className="w-8 h-8 shrink-0 object-cover border border-[#0A0A0A]/40"
                                    />
                                    <span className="whitespace-nowrap shrink-0">Lihat HD</span>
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
                                {stillActiveVip ? (
                                  <LiveVipDurationText
                                    startedAt={liveStartedAt}
                                    expiresAt={liveExpAt}
                                    isPerm={isPermOrder}
                                  />
                                ) : (
                                  <span className="font-bold text-[#8B95A7]">
                                    Berakhir / Non-VIP
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {stillActiveVip ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0077FF] text-white font-mono text-[10px] font-bold">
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

      {/* Maintenance Mode Duration Picker Modal (Native Cyber-Blue Theme) */}
      <AnimatePresence>
        {confirmMaintenanceOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              if (!togglingMaintenance) setConfirmMaintenanceOpen(false);
            }}
            className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Atur Durasi Mode Maintenance"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#FFFFFF] dark:bg-[#0F1522] border-[3px] border-[#0A0A0A] dark:border-[#25344D] shadow-[8px_8px_0px_#0077FF] p-5 space-y-4 text-[#0A0A0A] dark:text-[#E6E9EF]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 bg-[#0077FF] border-2 border-[#0A0A0A] text-white flex items-center justify-center shrink-0">
                    <Wrench className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <h3 className="font-display text-base sm:text-lg leading-tight">
                      {maintenanceModeActive
                        ? 'Pengaturan Mode Maintenance'
                        : 'Pilih Durasi Maintenance'}
                    </h3>
                    <p className="text-xs text-[#52504A] dark:text-[#8B95A7] leading-relaxed font-medium">
                      {maintenanceModeActive
                        ? 'Website sedang ditutup sementara untuk pengunjung. Anda dapat memperbarui durasi atau langsung membuka website kembali.'
                        : 'Pilih berapa hari website ditutup. Setelah durasi selesai, website otomatis terbuka kembali.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={togglingMaintenance}
                  onClick={() => setConfirmMaintenanceOpen(false)}
                  aria-label="Tutup modal maintenance"
                  className="w-7 h-7 bg-[#FAF8F3] dark:bg-[#12151B] border-2 border-[#0A0A0A] dark:border-[#25344D] flex items-center justify-center cursor-pointer shrink-0 hover:border-[#0077FF]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {maintenanceModeActive && (
                <div className="bg-[#EBF4FF] dark:bg-[#070B14] border-2 border-[#0077FF]/60 p-3 space-y-1 font-mono text-[11px]">
                  <div className="flex items-center gap-1.5 text-[#0077FF] dark:text-[#38BDF8] font-bold">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>{formatMaintenanceRemaining(stats?.maintenanceUntil, maintenanceTickMs)}</span>
                  </div>
                  {typeof stats?.maintenanceUntil === 'number' && (
                    <div className="text-[10px] text-[#52504A] dark:text-[#8B95A7]">
                      Berakhir otomatis:{' '}
                      <span className="font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                        {new Date(stats.maintenanceUntil).toLocaleString('id-ID', {
                          weekday: 'short',
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2.5">
                <div className="font-mono text-[10px] font-bold uppercase text-[#52504A] dark:text-[#38BDF8]">
                  Pilih Cepat (1 – 30 Hari)
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {MAINTENANCE_DAY_PRESETS.map((d) => {
                    const selected = !maintenanceCustomDays.trim() && maintenanceDays === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={togglingMaintenance}
                        onClick={() => {
                          setMaintenanceDays(d);
                          setMaintenanceCustomDays('');
                        }}
                        className={`py-2 px-2 border-2 font-mono text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 ${
                          selected
                            ? 'bg-[#0077FF] text-white border-[#0A0A0A] shadow-[2px_2px_0px_#003E8A]'
                            : 'bg-[#FAF8F3] dark:bg-[#070B14] text-[#0A0A0A] dark:text-[#E6E9EF] border-[#0A0A0A] dark:border-[#25344D] hover:border-[#0077FF]'
                        }`}
                      >
                        {d} Hari
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5 pt-1">
                  <label
                    htmlFor="maintenance-custom-days"
                    className="block font-mono text-[10px] font-bold uppercase text-[#52504A] dark:text-[#8B95A7]"
                  >
                    Atau Isi Custom Hari (1 – 365)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="maintenance-custom-days"
                      type="number"
                      min={1}
                      max={365}
                      inputMode="numeric"
                      value={maintenanceCustomDays}
                      disabled={togglingMaintenance}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^\d]/g, '').slice(0, 3);
                        setMaintenanceCustomDays(raw);
                      }}
                      placeholder="Contoh: 5"
                      className="flex-1 px-3 py-2 bg-[#FAF8F3] dark:bg-[#070B14] border-2 border-[#0A0A0A] dark:border-[#25344D] font-mono text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF] focus:outline-none focus:border-[#0077FF]"
                    />
                    <span className="font-mono text-xs font-bold text-[#52504A] dark:text-[#8B95A7] shrink-0">
                      Hari
                    </span>
                  </div>
                </div>

                <div className="bg-[#FAF8F3] dark:bg-[#070B14] border border-[#0A0A0A]/25 dark:border-[#25344D] px-3 py-2 font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7]">
                  Durasi dipilih:{' '}
                  <span className="font-bold text-[#0077FF] dark:text-[#38BDF8]">
                    {resolvedMaintenanceDays} Hari
                  </span>{' '}
                  · Estimasi selesai:{' '}
                  <span className="font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                    {formatMaintenanceEndPreview(resolvedMaintenanceDays)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {maintenanceModeActive ? (
                  <>
                    <button
                      type="button"
                      disabled={togglingMaintenance}
                      onClick={() => void handleToggleMaintenance(true, resolvedMaintenanceDays)}
                      className="manga-btn-paper px-3.5 py-2 text-xs font-mono font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Timer className="w-3.5 h-3.5 text-[#38BDF8]" />
                      <span>Perbarui {resolvedMaintenanceDays} Hari</span>
                    </button>
                    <button
                      type="button"
                      disabled={togglingMaintenance}
                      onClick={() => void handleToggleMaintenance(false)}
                      className="px-4 py-2 bg-[#0077FF] hover:bg-[#0095FF] text-white font-bold text-xs border-2 border-[#0A0A0A] shadow-[3px_3px_0px_#0A0A0A] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {togglingMaintenance ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Wrench className="w-3.5 h-3.5" />
                      )}
                      <span>{togglingMaintenance ? 'Menyimpan...' : 'Matikan Maintenance'}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={togglingMaintenance}
                      onClick={() => setConfirmMaintenanceOpen(false)}
                      className="manga-btn-paper px-4 py-2 text-xs cursor-pointer disabled:opacity-50"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={togglingMaintenance}
                      onClick={() => void handleToggleMaintenance(true, resolvedMaintenanceDays)}
                      className="px-4 py-2 bg-[#0077FF] hover:bg-[#0095FF] text-white font-bold text-xs border-2 border-[#0A0A0A] shadow-[3px_3px_0px_#0A0A0A] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {togglingMaintenance ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Wrench className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {togglingMaintenance
                          ? 'Menyimpan...'
                          : `Aktifkan ${resolvedMaintenanceDays} Hari`}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
