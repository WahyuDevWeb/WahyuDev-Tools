import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crown,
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
} from 'lucide-react';
import { TOOL_CATEGORIES, TOOLS } from '../data/toolsCatalog';
import { AutoDismissAlert } from './AutoDismissAlert';
import type { TopUpOrderItem } from './TopUpView';

const PERMANENT_BROADCAST_TITLE = 'Pengumuman WahyuDev Tools';

interface AdminStats {
  totalUsers: number;
  onlineUsers: number;
  regularUsers?: number;
  adminCount?: number;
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
    expiresAt: string;
    totalRequests: string;
    todayRequests: string;
    todayRequestsCount: number | null;
    totalRequestsCount: number | null;
    successRequestsCount: number | null;
  } | null;
}

function buildSparklineGeometry(
  points: NexaHistoryPoint[],
  width: number,
  height: number,
  padY = 6
): { linePath: string; areaPath: string; hasTrend: boolean } {
  const safeValues = points
    .map((p) => Number(p.value))
    .filter((v) => Number.isFinite(v));

  if (safeValues.length === 0) {
    const y = height - padY;
    return {
      linePath: `M 0 ${y.toFixed(1)} L ${width} ${y.toFixed(1)}`,
      areaPath: `M 0 ${y.toFixed(1)} L ${width} ${y.toFixed(1)} L ${width} ${height} L 0 ${height} Z`,
      hasTrend: false,
    };
  }

  const series = safeValues.length === 1 ? [safeValues[0], safeValues[0]] : safeValues;
  const minVal = Math.min(...series);
  const maxVal = Math.max(...series);
  const range = maxVal - minVal;
  const usableH = Math.max(4, height - padY * 2);

  const coords = series.map((val, idx) => {
    const x = (idx / (series.length - 1)) * width;
    const y =
      range <= 0
        ? height - padY - usableH * 0.2
        : padY + usableH - ((val - minVal) / range) * usableH;
    return { x, y };
  });

  const linePath = coords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const last = coords[coords.length - 1];
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${height} L 0 ${height} Z`;

  return { linePath, areaPath, hasTrend: range > 0 };
}

function getWibResetClock(nowMs: number): {
  countdown: string;
  elapsedPct: number;
} {
  const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
  const MS_IN_DAY = 86_400_000;
  const wibMs = nowMs + WIB_OFFSET_MS;
  const elapsedMs = ((wibMs % MS_IN_DAY) + MS_IN_DAY) % MS_IN_DAY;
  const remainingMs = Math.max(0, MS_IN_DAY - elapsedMs);

  const totalSec = Math.floor(remainingMs / 1000);
  const hh = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  const elapsedPct = Math.min(100, Math.max(0, Math.round((elapsedMs / MS_IN_DAY) * 100)));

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
  const [nexaAccountSyncing, setNexaAccountSyncing] = useState(false);
  const [nexaAccountError, setNexaAccountError] = useState('');
  const [nexaRevealedApiKey, setNexaRevealedApiKey] = useState('');
  const [nexaRevealingKey, setNexaRevealingKey] = useState(false);
  const [nexaCopiedApiKey, setNexaCopiedApiKey] = useState(false);
  const [nexaConfirmReset, setNexaConfirmReset] = useState(false);
  const [wibNowMs, setWibNowMs] = useState(() => Date.now());
  const nexaAccountInFlightRef = useRef(false);
  const [updatingVipEmail, setUpdatingVipEmail] = useState<string | null>(null);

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
                vipLabel: data.vipLabel || '',
              }
            : u
        )
      );
      setBanner({
        type: 'ok',
        text: data.isVip
          ? `Status ${data.vipLabel} berhasil diaktifkan untuk ${email} (otomatis terhapus saat masa 7 hari habis).`
          : `Status VIP untuk ${email} dinonaktifkan (kembali ke paket Gratis).`,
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
    async (live = true, silent = false) => {
      if (nexaAccountInFlightRef.current) return;
      nexaAccountInFlightRef.current = true;
      if (!silent) {
        setNexaAccountSyncing(true);
      }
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
        if (!silent) setNexaAccountSyncing(false);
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
    setNexaConfirmReset(false);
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

  const handleSyncNexaAccount = async (forceLogin = false) => {
    setNexaAccountSyncing(true);
    setNexaAccountError('');
    setNexaConfirmReset(false);
    try {
      const resp = await fetch('/api/admin/nexa-account/sync', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          ...buildHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ forceLogin }),
      });
      const data = await resp.json().catch(() => ({}));
      if (data.account) {
        setNexaAccount(data.account as NexaAccountStatusView);
      }
      if (!resp.ok || !data.ok) {
        setNexaAccountError(
          data.error || 'Gagal sinkronisasi real-time dengan dashboard.php.'
        );
        return;
      }
      setNexaRevealedApiKey('');
      setBanner({
        type: 'ok',
        text: forceLogin
          ? 'Login ulang via login.php berhasil dan detail dashboard.php diperbarui!'
          : 'Detail limit & API Key dari dashboard.php berhasil diperbarui secara real-time.',
      });
    } catch {
      setNexaAccountError('Koneksi gagal saat menyinkronkan dashboard NexaDev.');
    } finally {
      setNexaAccountSyncing(false);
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

  const handleDeleteNexaAccount = async () => {
    setNexaAccountSyncing(true);
    setNexaAccountError('');
    try {
      const resp = await fetch('/api/admin/nexa-account/config', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.account) {
        setNexaAccount(data.account as NexaAccountStatusView);
      }
      setNexaCredUsername('');
      setNexaCredPassword('');
      setNexaCredCookie('');
      setNexaRevealedApiKey('');
      setNexaConfirmReset(false);
      setBanner({
        type: 'ok',
        text: 'Kredensial auto-login & cookie NexaDev berhasil dihapus.',
      });
    } catch {
      setNexaAccountError('Gagal menghapus kredensial NexaDev.');
    } finally {
      setNexaAccountSyncing(false);
    }
  };

  useEffect(() => {
    loadOverview(false);
    loadVipOrders();
    void handleCheckNexaUpdates(false);
    void loadNexaAccountStatus(true, true);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadOverview(true);
        loadVipOrders();
      }
    }, 25_000);
    const nexaTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void handleCheckNexaUpdates(true);
      }
    }, 45_000);
    const nexaAccountTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadNexaAccountStatus(true, true);
      }
    }, 5_000);
    const wibTimer = window.setInterval(() => {
      setWibNowMs(Date.now());
    }, 1_000);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(nexaTimer);
      window.clearInterval(nexaAccountTimer);
      window.clearInterval(wibTimer);
    };
  }, [loadOverview, loadVipOrders, handleCheckNexaUpdates, loadNexaAccountStatus]);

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
      <div className="manga-panel p-12 text-center font-mono text-sm font-bold text-[#0A0A0A] flex items-center justify-center gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-[#D61F26]" />
        <span>Memuat Panel Admin...</span>
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div className="manga-panel p-8 bg-[#D61F26] text-white space-y-3">
        <div className="font-display text-lg">Akses Admin Gagal Dimuat</div>
        <p className="text-sm">{error}</p>
        <button
          type="button"
          onClick={() => loadOverview(false)}
          className="bg-white text-[#0A0A0A] border-2 border-[#0A0A0A] px-4 py-2 text-xs font-bold cursor-pointer"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  const adminOnline = Boolean(stats?.adminOnline24h ?? true);
  const aiAutoReply = !adminOnline;

  return (
    <div className="space-y-8 relative min-w-0">
      {/* Header */}
      <div className="border-b-[3px] border-[#0A0A0A] pb-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 manga-stamp px-2.5 py-0.5 text-[10px]">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>PANEL PEMILIK · WAHYUDEV TOOLS</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl text-[#0A0A0A]">
            Manajemen User, VIP &amp; Notif
          </h1>
          <p className="text-sm text-[#52504A] font-medium max-w-2xl">
            Atur status Admin Online &amp; AI Auto-Reply dalam 1 tombol, pantau Live Chat WahyuDev Tools, verifikasi Upgrade VIP, serta kelola akun user dan notifikasi.
          </p>
        </div>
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

      <div className="space-y-8">
        {/* Unified Admin Online + AI Auto-Reply Single Toggle Panel */}
        <section>
          <div className="manga-panel p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FFFFFF]">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-[#52504A]">
                <Radio className={`w-3.5 h-3.5 ${adminOnline ? 'text-[#0F7B53]' : 'text-[#D61F26]'}`} />
                <span>STATUS ADMIN ONLINE &amp; AI AUTO-REPLY (1 KONTROL)</span>
              </div>
              <div className="font-display text-xl sm:text-2xl text-[#0A0A0A]">
                {adminOnline
                  ? 'ADMIN ONLINE 24 JAM · AI AUTO-REPLY OFF'
                  : 'ADMIN SEDANG OFF · AI AUTO-REPLY ON'}
              </div>
              <p className="text-xs text-[#52504A] font-medium max-w-2xl leading-relaxed">
                {adminOnline
                  ? 'Admin aktif di Live Chat semua user dan AI Auto-Reply otomatis nonaktif. Klik tombol ke OFF jika Admin sedang istirahat agar AI otomatis membalas chat user.'
                  : 'Admin sedang offline — AI Auto-Reply otomatis aktif membalas pertanyaan seputar WahyuDev Tools (dan mengarahkan ke Telegram @WahyuDevWeb). Klik ke ON saat Admin kembali online.'}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span
                  className={`px-2 py-0.5 border-2 border-[#0A0A0A] font-mono text-[10px] font-bold ${
                    adminOnline ? 'bg-[#0F7B53] text-white' : 'bg-[#D61F26] text-white'
                  }`}
                >
                  ADMIN: {adminOnline ? 'ON' : 'OFF'}
                </span>
                <span
                  className={`px-2 py-0.5 border-2 border-[#0A0A0A] font-mono text-[10px] font-bold ${
                    aiAutoReply ? 'bg-[#1D9BF0] text-white' : 'bg-[#ECEAE3] text-[#52504A]'
                  }`}
                >
                  AI AUTO-REPLY: {aiAutoReply ? 'ON' : 'OFF'}
                </span>
              </div>
            </div>

            <motion.button
              type="button"
              disabled={togglingStatus}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => handleToggleAdminOnline(!adminOnline)}
              className={`w-full sm:w-auto px-6 py-3.5 text-xs sm:text-sm font-mono font-bold border-[3px] border-[#0A0A0A] shadow-[3px_3px_0px_#0A0A0A] cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 transition-colors ${
                adminOnline ? 'bg-[#0F7B53] text-white' : 'bg-[#D61F26] text-white'
              }`}
            >
              {adminOnline ? 'ADMIN ON' : 'ADMIN OFF'}
            </motion.button>
          </div>
        </section>

        {/* Clean KPI Strip */}
        {stats && (
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Total Online',
                value: String(stats.onlineUsers),
                sub: `${stats.regularUsers ?? Math.max(0, stats.onlineUsers - (stats.adminCount ?? 0))} User · ${stats.adminCount ?? 0} Admin`,
                color: 'text-[#0F7B53]',
              },
              {
                label: 'Tools Aktif',
                value: String(TOOLS.length),
                sub: `${TOOL_CATEGORIES.length} Chapter Siap Pakai`,
                color: 'text-[#D61F26]',
              },
              {
                label: 'Chat Belum Dibaca',
                value: String(stats.unreadAdminChats),
                sub: 'Pesan masuk dari user',
                color: stats.unreadAdminChats > 0 ? 'text-[#D61F26]' : 'text-[#0A0A0A]',
              },
              {
                label: 'Database User',
                value: String(stats.totalUsers),
                sub: stats.databaseConnected ? 'DB Terhubung' : 'Mode Lokal',
                color: 'text-[#0A0A0A]',
              },
            ].map((item) => (
              <div key={item.label} className="manga-panel p-5 flex flex-col justify-between gap-1.5">
                <span className="font-mono text-[10px] font-bold text-[#52504A] uppercase">{item.label}</span>
                <span className={`font-mono text-2xl sm:text-3xl font-bold tabular-nums ${item.color}`}>
                  {item.value}
                </span>
                <span className="font-mono text-[10px] text-[#52504A]">{item.sub}</span>
              </div>
            ))}
          </section>
        )}

        {/* Real-Time Update Scanner for https://api.nexadev.my.id */}
        <section>
          <div className="manga-panel bg-[#FFFFFF] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b-2 border-[#0A0A0A] pb-4">
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex flex-wrap items-center gap-2">
                  <span className="manga-stamp px-2.5 py-0.5 text-[10px] inline-flex items-center gap-1">
                    <Radar className="w-3 h-3" />
                    <span>SCANNER REAL-TIME</span>
                  </span>
                  <span className="font-mono text-[10px] font-bold text-[#52504A] break-all">
                    https://api.nexadev.my.id
                  </span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl text-[#0A0A0A]">
                  Cek Update &amp; Penambahan Tools NexaDev
                </h2>
                <p className="text-xs text-[#52504A] font-medium max-w-2xl leading-relaxed">
                  Mendeteksi otomatis secara real-time perubahan sekecil apa pun — tools baru, fix/perbaikan endpoint, perubahan parameter, status API key, kategori, hingga pembaruan skrip di{' '}
                  <span className="font-mono font-bold text-[#0A0A0A]">api.nexadev.my.id</span>.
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
                    className={`px-4 py-2.5 text-xs font-display border-[3px] border-[#0A0A0A] shadow-[3px_3px_0px_#0A0A0A] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors ${
                      nexaCopied
                        ? 'bg-[#0F7B53] text-white'
                        : 'bg-[#D61F26] text-white hover:bg-[#b5181e]'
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
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7B53]" />
                    )}
                    <span>Tandai Sudah Sinkron</span>
                  </button>
                )}
              </div>
            </div>

            {nexaScanError && (
              <div className="bg-[#D61F26] text-white border-2 border-[#0A0A0A] p-3 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{nexaScanError}</span>
              </div>
            )}

            {nexaScan && (
              <div className="space-y-4">
                {/* Live status strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FAF8F3] border-2 border-[#0A0A0A] px-3.5 py-2.5 font-mono text-[11px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 border border-[#0A0A0A] font-bold ${
                        nexaScan.hasUpdates
                          ? 'bg-[#D61F26] text-white'
                          : 'bg-[#0F7B53] text-white'
                      }`}
                    >
                      {nexaScan.hasUpdates
                        ? 'UPDATE TERDETEKSI'
                        : 'SUDAH TERBARU · TANPA PERUBAHAN'}
                    </span>
                    <span className="font-bold text-[#0A0A0A]">
                      {nexaScan.summary.totalRemoteEndpoints} Endpoint Remote ({nexaScan.summary.totalRemoteBuiltin} Built-in · {nexaScan.summary.totalRemoteCustom} Custom)
                    </span>
                    <span className="text-[#52504A]">
                      · {nexaScan.latencyMs} ms
                    </span>
                  </div>
                  <div className="text-[#52504A] text-[10px]">
                    Scan real-time: {new Date(nexaScan.checkedAt).toLocaleTimeString('id-ID')} · Hash{' '}
                    {nexaScan.remoteCatalogHash.slice(0, 8)} / {nexaScan.remotePageHash.slice(0, 8)}
                  </div>
                </div>

                {!nexaScan.hasUpdates ? (
                  <div className="p-3.5 bg-[#E9F7F1] border-2 border-[#0A0A0A] text-xs font-semibold text-[#0F7B53] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      Belum ada penambahan tools, fix, atau perubahan baru di https://api.nexadev.my.id. Tombol Salin Update akan muncul otomatis bila sistem mendeteksi pembaruan.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Counters */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono">
                      <div className="border-2 border-[#0A0A0A] bg-[#E9F7F1] p-2.5">
                        <div className="text-[10px] font-bold text-[#0F7B53]">BARU</div>
                        <div className="text-xl font-bold text-[#0A0A0A]">
                          +{nexaScan.summary.added}
                        </div>
                      </div>
                      <div className="border-2 border-[#0A0A0A] bg-[#FFF9E6] p-2.5">
                        <div className="text-[10px] font-bold text-[#B45309]">FIX / UBAH</div>
                        <div className="text-xl font-bold text-[#0A0A0A]">
                          ~{nexaScan.summary.modified}
                        </div>
                      </div>
                      <div className="border-2 border-[#0A0A0A] bg-[#FEE2E2] p-2.5">
                        <div className="text-[10px] font-bold text-[#D61F26]">DIHAPUS</div>
                        <div className="text-xl font-bold text-[#0A0A0A]">
                          -{nexaScan.summary.removed}
                        </div>
                      </div>
                      <div className="border-2 border-[#0A0A0A] bg-[#FAF8F3] p-2.5">
                        <div className="text-[10px] font-bold text-[#52504A]">KATEGORI / KEY</div>
                        <div className="text-xl font-bold text-[#0A0A0A]">
                          {nexaScan.summary.categoryChanges + nexaScan.summary.localKeyMismatches}
                        </div>
                      </div>
                      <div className="border-2 border-[#0A0A0A] bg-[#FAF8F3] p-2.5">
                        <div className="text-[10px] font-bold text-[#52504A]">SCRIPT HALAMAN</div>
                        <div className="text-xl font-bold text-[#0A0A0A]">
                          {nexaScan.webScriptChanged ? 'UBAH' : 'SAMA'}
                        </div>
                      </div>
                    </div>

                    {/* Toggle details */}
                    <button
                      type="button"
                      onClick={() => setNexaDetailsExpanded((v) => !v)}
                      className="w-full px-3.5 py-2 bg-[#FAF8F3] hover:bg-[#ECEAE3] border-2 border-[#0A0A0A] flex items-center justify-between text-xs font-mono font-bold text-[#0A0A0A] cursor-pointer"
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
                      <div className="max-h-96 overflow-y-auto border-2 border-[#0A0A0A] divide-y-2 divide-[#0A0A0A] bg-[#FFFFFF]">
                        {nexaScan.changes.map((c) => (
                          <div key={c.uid} className="p-3.5 space-y-1.5 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2 py-0.5 border border-[#0A0A0A] font-mono text-[10px] font-bold ${
                                  c.type === 'added'
                                    ? 'bg-[#0F7B53] text-white'
                                    : c.type === 'modified'
                                      ? 'bg-[#FFF9E6] text-[#0A0A0A]'
                                      : 'bg-[#D61F26] text-white'
                                }`}
                              >
                                {c.type === 'added'
                                  ? 'BARU'
                                  : c.type === 'modified'
                                    ? 'FIX / UBAH'
                                    : 'DIHAPUS'}
                              </span>
                              <span className="font-bold text-[#0A0A0A]">{c.name}</span>
                              <code className="px-1.5 py-0.5 bg-[#FAF8F3] border border-[#0A0A0A] font-mono text-[10px]">
                                {c.method} {c.path}
                              </code>
                              <span className="font-mono text-[10px] text-[#52504A]">
                                [{c.folder || '-'}{c.needKey ? ' · API KEY' : ' · PUBLIK'}]
                              </span>
                            </div>
                            {c.desc && (
                              <p className="text-[11px] text-[#35332E]">{c.desc}</p>
                            )}
                            {c.params.length > 0 && (
                              <div className="font-mono text-[10px] text-[#52504A]">
                                Param:{' '}
                                {c.params
                                  .map((p) => `${p.n}:${p.t}${p.r ? '*' : ''}`)
                                  .join(', ')}
                              </div>
                            )}
                            {c.changedFields.length > 0 && (
                              <div className="mt-1.5 space-y-1 bg-[#FAF8F3] border border-[#0A0A0A]/30 p-2 font-mono text-[10px]">
                                {c.changedFields.map((diff) => (
                                  <div key={diff.field} className="break-words">
                                    <span className="font-bold text-[#0A0A0A]">
                                      {diff.field}:{' '}
                                    </span>
                                    <span className="text-[#D61F26] line-through mr-1.5">
                                      {diff.before}
                                    </span>
                                    <span className="text-[#0F7B53] font-bold">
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
                              <span className="font-bold text-[#0A0A0A]">
                                {cat.label} ({cat.key})
                              </span>
                            </div>
                            <div className="font-mono text-[10px] text-[#52504A]">
                              {cat.detail}
                            </div>
                          </div>
                        ))}

                        {nexaScan.localKeyMismatches.map((m) => (
                          <div key={`key-${m.path}`} className="p-3.5 text-xs space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 bg-[#D61F26] text-white font-mono text-[10px] font-bold">
                                MISMATCH KEY
                              </span>
                              <code className="font-mono font-bold text-[#0A0A0A]">{m.path}</code>
                              <span className="text-[#52504A]">({m.name})</span>
                            </div>
                            <div className="font-mono text-[10px] text-[#35332E]">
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
                                <span className="font-bold text-[#0A0A0A]">
                                  Halaman api.nexadev.my.id mengalami pembaruan
                                </span>
                              </div>
                              <div className="font-mono text-[10px] text-[#52504A]">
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

        {/* NexaDev Auto-Login (login.php) & Real-Time Limit/API Key Monitor (dashboard.php) */}
        <section>
          <div className="manga-panel bg-[#FFFFFF] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b-2 border-[#0A0A0A] pb-4">
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex flex-wrap items-center gap-2">
                  <span className="manga-stamp px-2.5 py-0.5 text-[10px] inline-flex items-center gap-1">
                    <KeyRound className="w-3 h-3" />
                    <span>AUTO-LOGIN · REAL-TIME DASHBOARD</span>
                  </span>
                  <span className="font-mono text-[10px] font-bold text-[#52504A] break-all">
                    login.php → dashboard.php
                  </span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl text-[#0A0A0A]">
                  Auto-Login API Key &amp; Limit Real-Time NexaDev
                </h2>
                <p className="text-xs text-[#52504A] font-medium max-w-2xl leading-relaxed">
                  Alur otomatis: sistem login terlebih dahulu ke{' '}
                  <span className="font-mono font-bold text-[#0A0A0A]">
                    https://api.nexadev.my.id/home/login.php
                  </span>{' '}
                  memakai Username, Password &amp; Cookie/Cache Login, lalu membaca API Key, sisa limit, dan detail akun secara real-time dari{' '}
                  <span className="font-mono font-bold text-[#0A0A0A]">
                    https://api.nexadev.my.id/home/dashboard.php
                  </span>
                  . Seluruh tools ber-API Key otomatis memakai kunci aktif ini.
                </p>
              </div>

              {nexaAccount?.configured && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <motion.button
                    type="button"
                    disabled={nexaAccountSyncing || nexaAccountSaving}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => void handleSyncNexaAccount(false)}
                    className="manga-btn-ink px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${nexaAccountSyncing ? 'animate-spin' : ''}`} />
                    <span>{nexaAccountSyncing ? 'Menyinkron...' : 'Sync Real-Time'}</span>
                  </motion.button>

                  <motion.button
                    type="button"
                    disabled={nexaAccountSyncing || nexaAccountSaving}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => void handleSyncNexaAccount(true)}
                    className="manga-btn-paper px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <Lock className="w-3.5 h-3.5 text-[#D61F26]" />
                    <span>Login Ulang (login.php)</span>
                  </motion.button>

                  {!nexaConfirmReset ? (
                    <button
                      type="button"
                      disabled={nexaAccountSyncing || nexaAccountSaving}
                      onClick={() => setNexaConfirmReset(true)}
                      className="px-3 py-2 bg-white text-[#D61F26] border-2 border-[#0A0A0A] font-mono text-[11px] font-bold hover:bg-[#FEE2E2] cursor-pointer disabled:opacity-50"
                    >
                      Reset
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleDeleteNexaAccount()}
                        className="px-2.5 py-2 bg-[#D61F26] text-white border-2 border-[#0A0A0A] font-mono text-[11px] font-bold cursor-pointer"
                      >
                        Ya, Hapus
                      </button>
                      <button
                        type="button"
                        onClick={() => setNexaConfirmReset(false)}
                        className="px-2.5 py-2 bg-white text-[#0A0A0A] border-2 border-[#0A0A0A] font-mono text-[11px] font-bold cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {nexaAccountError && (
              <div className="bg-[#D61F26] text-white border-2 border-[#0A0A0A] p-3 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{nexaAccountError}</span>
              </div>
            )}

            {/* Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FAF8F3] border-2 border-[#0A0A0A] px-3.5 py-2.5 font-mono text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2 py-0.5 border border-[#0A0A0A] font-bold ${
                    nexaAccount?.configured
                      ? nexaAccount.lastSyncOk
                        ? 'bg-[#0F7B53] text-white'
                        : 'bg-[#D61F26] text-white'
                      : 'bg-[#FFF9E6] text-[#92400E]'
                  }`}
                >
                  {nexaAccount?.configured
                    ? nexaAccount.lastSyncOk
                      ? 'TERHUBUNG REAL-TIME'
                      : 'PERLU CEK SESI'
                    : 'WAJIB ISI KREDENSIAL'}
                </span>
                <span className="font-bold text-[#0A0A0A]">
                  {nexaAccount?.apiKeyConfigured
                    ? `API Key Aktif (${nexaAccount.apiKeySource === 'dashboard-auto' ? 'Auto dashboard.php' : 'Env Server'})`
                    : 'API Key Belum Aktif'}
                </span>
                {nexaAccount?.lastLoginMethod && (
                  <span className="px-2 py-0.5 bg-[#FFFFFF] border border-[#0A0A0A] text-[10px] font-bold text-[#0A0A0A]">
                    METODE: {nexaAccount.lastLoginMethod === 'auto-login' ? 'LOGIN.PHP AUTO-LOGIN' : 'COOKIE / CACHE AKTIF'}
                  </span>
                )}
              </div>
              <div className="text-[#52504A] text-[10px]">
                {nexaAccount?.lastSyncAt
                  ? `Sync real-time: ${new Date(nexaAccount.lastSyncAt).toLocaleTimeString('id-ID')}${nexaAccount.profile ? ` · ${nexaAccount.profile.latencyMs} ms` : ''}`
                  : 'Menunggu konfigurasi Admin'}
              </div>
            </div>

            {/* Required Admin Credential Form */}
            <form onSubmit={handleSaveNexaAccount} className="grid grid-cols-1 md:grid-cols-12 gap-3.5 bg-[#FAF8F3] border-2 border-[#0A0A0A] p-4">
              <div className="md:col-span-4 space-y-1.5">
                <label className="flex items-center justify-between font-mono text-[10px] font-bold text-[#0A0A0A]">
                  <span>USERNAME LOGIN.PHP</span>
                  <span className="text-[#D61F26]">WAJIB</span>
                </label>
                <input
                  type="text"
                  value={nexaCredUsername}
                  onChange={(e) => setNexaCredUsername(e.target.value)}
                  placeholder="Username akun api.nexadev.my.id"
                  autoComplete="off"
                  className="manga-input w-full px-3 py-2 text-xs font-mono bg-white"
                />
              </div>

              <div className="md:col-span-4 space-y-1.5">
                <label className="flex items-center justify-between font-mono text-[10px] font-bold text-[#0A0A0A]">
                  <span>PASSWORD LOGIN.PHP</span>
                  <span className={nexaAccount?.hasPassword ? 'text-[#0F7B53]' : 'text-[#D61F26]'}>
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
                    className="manga-input w-full pr-9 pl-3 py-2 text-xs font-mono bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setNexaShowPassword((v) => !v)}
                    aria-label={nexaShowPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#52504A] hover:text-[#0A0A0A] cursor-pointer"
                  >
                    {nexaShowPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="md:col-span-4 space-y-1.5 flex flex-col justify-end">
                <motion.button
                  type="submit"
                  disabled={nexaAccountSaving || nexaAccountSyncing}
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

              <div className="md:col-span-12 space-y-1.5">
                <label className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] font-bold text-[#0A0A0A]">
                  <span>COOKIE / CACHE LOGIN (DARI BROWSER / LOGIN.PHP)</span>
                  <span className={nexaAccount?.hasCookieLogin ? 'text-[#0F7B53]' : 'text-[#D61F26]'}>
                    {nexaAccount?.hasCookieLogin
                      ? `TERSIMPAN: ${nexaAccount.activeCookiePreview}`
                      : 'WAJIB (misal: PHPSESSID=...; cf_clearance=...)'}
                  </span>
                </label>
                <textarea
                  rows={2}
                  value={nexaCredCookie}
                  onChange={(e) => setNexaCredCookie(e.target.value)}
                  placeholder={
                    nexaAccount?.hasCookieLogin
                      ? 'Cookie/Cache tersimpan aman terenkripsi (kosongkan jika tidak perlu ganti, atau tempel cookie baru)'
                      : 'Tempel cookie login di sini, contoh: PHPSESSID=abc123...; cf_clearance=...'
                  }
                  className="manga-input w-full px-3 py-2 text-xs font-mono bg-white resize-y"
                />
              </div>
            </form>

            {/* Compact Auto-Detected API Key Bar */}
            {nexaAccount?.apiKeyConfigured && (
              <div className="border-2 border-[#0A0A0A] bg-[#FAF8F3] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="font-mono text-[10px] font-bold text-[#52504A] uppercase flex items-center gap-2">
                    <span>API KEY AKTIF</span>
                    <span className="text-[#0F7B53]">OTOMATIS</span>
                  </div>
                  <div className="font-mono text-xs font-bold text-[#0A0A0A] break-all">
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
                    className="px-2.5 py-1.5 bg-white border border-[#0A0A0A] font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-[#ECEAE3]"
                  >
                    {nexaRevealedApiKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{nexaRevealedApiKey ? 'Tutup' : 'Lihat'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={nexaRevealingKey}
                    onClick={() => void handleRevealOrCopyNexaKey(true)}
                    className="px-2.5 py-1.5 bg-[#0A0A0A] text-white border border-[#0A0A0A] font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {nexaCopiedApiKey ? <Check className="w-3 h-3 text-[#4ADE80]" /> : <Copy className="w-3 h-3" />}
                    <span>{nexaCopiedApiKey ? 'Tersalin' : 'Salin Key'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* 3 Real-Time Dashboard Cards: LIMIT TERSISA, REQUESTS, RESET TIMER */}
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

              const limitPoints =
                nexaAccount?.limitHistory && nexaAccount.limitHistory.length > 0
                  ? nexaAccount.limitHistory
                  : limitRem !== null
                    ? [{ ts: Date.now(), value: limitRem }]
                    : [];
              const limitSpark = buildSparklineGeometry(limitPoints, 280, 62, 6);

              const todayNum =
                p?.todayRequestsCount ??
                (p?.todayRequests ? Number.parseInt(p.todayRequests.replace(/[^\d]/g, ''), 10) : NaN);
              const totalNum =
                p?.totalRequestsCount ??
                (p?.totalRequests ? Number.parseInt(p.totalRequests.replace(/[^\d]/g, ''), 10) : NaN);
              const successNum = p?.successRequestsCount ?? null;
              const hasToday = Number.isFinite(todayNum);
              const hasTotal = Number.isFinite(totalNum);

              const requestPoints =
                nexaAccount?.requestHistory && nexaAccount.requestHistory.length > 0
                  ? nexaAccount.requestHistory
                  : hasToday
                    ? [{ ts: Date.now(), value: todayNum }]
                    : [];
              const reqSpark = buildSparklineGeometry(requestPoints, 280, 48, 5);

              const { countdown, elapsedPct } = getWibResetClock(wibNowMs);

              return (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-1">
                  {/* Card 1: LIMIT TERSISA */}
                  <div className="relative overflow-hidden rounded-2xl border border-[#1E2440] bg-[#0D1021] p-5 shadow-lg flex flex-col justify-between min-h-[218px]">
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-[#6366F1] via-[#818CF8] to-[#38BDF8]"
                    />
                    <div className="space-y-2.5 pl-1.5">
                      <div className="flex items-center gap-2 text-[#9AA4C7]">
                        <Gauge className="w-4 h-4 text-[#818CF8]" />
                        <span className="font-mono text-[11px] font-bold tracking-[0.14em] uppercase">
                          LIMIT TERSISA
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1 font-sans tabular-nums">
                        <span className="text-[38px] leading-none font-extrabold text-[#8B98FF] tracking-tight">
                          {limitRem !== null ? limitRem.toLocaleString('id-ID') : '—'}
                        </span>
                        {limitTot !== null && (
                          <span className="text-lg font-bold text-[#60A5FA]">
                            /{limitTot.toLocaleString('id-ID')}
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-xs text-[#9AA4C7]">
                        {computedPct !== null
                          ? `${computedPct.toLocaleString('id-ID')}% tersisa dari limit harian`
                          : p?.limitText || 'Menunggu sinkron dashboard.php...'}
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#1C213B] overflow-hidden">
                        <motion.div
                          className="h-full rounded-full bg-gradient-to-r from-[#6366F1] to-[#8B98FF]"
                          initial={false}
                          animate={{ width: `${limitBarWidth}%` }}
                          transition={{ duration: 0.45, ease: 'easeOut' }}
                        />
                      </div>
                    </div>
                    <div className="mt-4 pl-1.5">
                      <svg
                        viewBox="0 0 280 62"
                        className="w-full h-[54px] overflow-visible"
                        preserveAspectRatio="none"
                        role="img"
                        aria-label="Grafik limit tersisa real-time"
                      >
                        <defs>
                          <linearGradient id="nexaLimitGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#818CF8" stopOpacity="0.34" />
                            <stop offset="100%" stopColor="#818CF8" stopOpacity="0" />
                          </linearGradient>
                        </defs>
                        <path d={limitSpark.areaPath} fill="url(#nexaLimitGrad)" />
                        <path
                          d={limitSpark.linePath}
                          fill="none"
                          stroke="#8B98FF"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                  </div>

                  {/* Card 2: REQUESTS (REALTIME · 5S) */}
                  <div className="relative overflow-hidden rounded-2xl border border-[#1E2440] bg-[#0D1021] p-5 shadow-lg flex flex-col justify-between min-h-[218px]">
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-[#10B981] to-[#34D399]"
                    />
                    <div className="space-y-2.5 pl-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Activity className="w-4 h-4 text-[#10B981]" />
                        <span className="font-mono text-[11px] font-bold tracking-[0.14em] uppercase text-[#9AA4C7]">
                          REQUESTS
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#092C25] border border-[#10B981]/35 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-[0.08em] text-[#10B981]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                          REALTIME · 5S
                        </span>
                      </div>
                      <div className="text-[38px] leading-none font-extrabold text-[#10B981] tabular-nums tracking-tight">
                        {hasToday ? todayNum.toLocaleString('id-ID') : '—'}
                      </div>
                      <div className="font-mono text-xs text-[#9AA4C7]">
                        {hasToday
                          ? `${todayNum.toLocaleString('id-ID')} hari ini · Total ${
                              hasTotal ? totalNum.toLocaleString('id-ID') : '—'
                            }`
                          : hasTotal
                            ? `Total ${totalNum.toLocaleString('id-ID')} request`
                            : 'Menunggu data request real-time...'}
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-1 max-w-[260px]">
                        <div>
                          <div className="font-mono text-[10px] font-bold tracking-[0.08em] text-[#9AA4C7]">
                            TODAY
                          </div>
                          <div className="font-mono text-base font-extrabold text-[#10B981] tabular-nums">
                            {hasToday ? todayNum.toLocaleString('id-ID') : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="font-mono text-[10px] font-bold tracking-[0.08em] text-[#9AA4C7]">
                            TOTAL
                          </div>
                          <div className="font-mono text-base font-extrabold text-[#8B98FF] tabular-nums">
                            {hasTotal ? totalNum.toLocaleString('id-ID') : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="font-mono text-[10px] font-bold tracking-[0.08em] text-[#9AA4C7]">
                            SUCCESS
                          </div>
                          <div className="font-mono text-base font-extrabold text-[#10B981] tabular-nums">
                            {successNum !== null ? successNum.toLocaleString('id-ID') : '—'}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 pl-1.5">
                      <svg
                        viewBox="0 0 280 48"
                        className="w-full h-[38px] overflow-visible"
                        preserveAspectRatio="none"
                        role="img"
                        aria-label="Grafik requests real-time 5 detik"
                      >
                        <defs>
                          <linearGradient id="nexaReqGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
                            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                          </linearGradient>
                        </defs>
                        <path d={reqSpark.areaPath} fill="url(#nexaReqGrad)" />
                        <path
                          d={reqSpark.linePath}
                          fill="none"
                          stroke="#10B981"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                  </div>

                  {/* Card 3: RESET TIMER */}
                  <div className="relative overflow-hidden rounded-2xl border border-[#1E2440] bg-[#0D1021] p-5 shadow-lg flex flex-col justify-between min-h-[218px]">
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-[#F59E0B] to-[#FBBF24]"
                    />
                    <div className="space-y-3 pl-1.5">
                      <div className="flex items-center gap-2 text-[#9AA4C7]">
                        <Timer className="w-4 h-4 text-[#F59E0B]" />
                        <span className="font-mono text-[11px] font-bold tracking-[0.14em] uppercase">
                          RESET TIMER
                        </span>
                      </div>
                      <div className="text-[38px] leading-none font-extrabold text-[#F59E0B] font-mono tabular-nums tracking-tight">
                        {countdown}
                      </div>
                      <div className="font-mono text-xs text-[#9AA4C7]">
                        {p?.resetInfo || 'Reset otomatis jam 00:00 WIB'}
                      </div>
                    </div>
                    <div className="space-y-2.5 pl-1.5 mt-6">
                      <div className="w-full h-1.5 rounded-full bg-[#1C213B] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#D97706] to-[#FBBF24] transition-all duration-700"
                          style={{ width: `${elapsedPct}%` }}
                        />
                      </div>
                      <div className="font-mono text-xs text-[#9AA4C7] tabular-nums">
                        {elapsedPct}% hari ini berlalu
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </section>

        {/* User Management Table */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-display text-2xl text-[#0A0A0A]">
              <Users className="w-5 h-5 text-[#D61F26]" />
              <span>Daftar User &amp; Sandi ({filteredUsers.length})</span>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#0A0A0A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                <thead className="bg-[#0A0A0A] text-[#FAF8F3] font-mono border-b-2 border-[#0A0A0A]">
                  <tr>
                    <th className="py-3 px-4 text-left font-bold">USER &amp; EMAIL</th>
                    <th className="py-3 px-4 text-left font-bold">STATUS VIP</th>
                    <th className="py-3 px-4 text-left font-bold">PASSWORD</th>
                    <th className="py-3 px-4 text-left font-bold">LOGIN VIA</th>
                    <th className="py-3 px-4 text-left font-bold">SALURAN</th>
                    <th className="py-3 px-4 text-right font-bold">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0A0A0A]/15 bg-[#FFFFFF]">
                  {filteredUsers.map((u) => (
                    <tr key={u.email} className="hover:bg-[#FAF8F3]">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-[#0A0A0A] bg-[#19C37D]"
                            title="Akun aktif"
                          />
                          <div>
                            <div className="font-bold text-[#0A0A0A] flex items-center gap-1.5">
                              <span>{u.name}</span>
                              {u.isAdmin && (
                                <span className="px-1.5 py-0.5 bg-[#D61F26] text-white font-mono text-[9px]">
                                  OWNER
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[11px] text-[#52504A]">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[10px] font-bold">
                        {u.isAdmin ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0A0A0A] text-[#FFD43B] border border-[#0A0A0A]">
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
                              className={`px-2 py-1 border-2 border-[#0A0A0A] font-mono text-[10px] font-bold cursor-pointer disabled:opacity-50 ${
                                u.isVip
                                  ? 'bg-[#0F7B53] text-white'
                                  : 'bg-[#FAF8F3] text-[#0A0A0A]'
                              }`}
                            >
                              <option value="none">Gratis (Standar)</option>
                              <option value="am-weekly">VIP Paket A (7 Hari)</option>
                              <option value="capcut-weekly">VIP Paket B (7 Hari)</option>
                              <option value="both">VIP Full Combo (7 Hari)</option>
                            </select>
                            {u.isVip && (u.vipAlightMotionExpiresAt || u.vipCapcutExpiresAt) && (
                              <div className="font-mono text-[9px] text-[#52504A]">
                                {u.vipAlightMotionExpiresAt
                                  ? `A s/d ${new Date(u.vipAlightMotionExpiresAt).toLocaleDateString('id-ID')}`
                                  : ''}
                                {u.vipAlightMotionExpiresAt && u.vipCapcutExpiresAt ? ' · ' : ''}
                                {u.vipCapcutExpiresAt
                                  ? `B s/d ${new Date(u.vipCapcutExpiresAt).toLocaleDateString('id-ID')}`
                                  : ''}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[10px] font-bold">
                        {u.passwordStatus === 'protected' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0F7B53]/12 text-[#0F7B53] border border-[#0F7B53]/40">
                            <KeyRound className="w-3 h-3" />
                            Tersandi
                          </span>
                        ) : u.passwordStatus === 'google' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#1D4ED8]/10 text-[#1D4ED8] border border-[#1D4ED8]/35">
                            Google
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#D61F26]/10 text-[#D61F26] border border-[#D61F26]/40">
                            Belum Ada
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-[#35332E]">
                        {u.provider === 'google' ? 'Google' : 'Email / OTP'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] font-bold">
                        <span className={u.channelJoined ? 'text-[#0F7B53]' : 'text-[#D61F26]'}>
                          {u.channelJoined ? 'Bergabung' : 'Belum'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {u.isAdmin ? (
                            <span className="px-2.5 py-1 bg-[#ECEAE3] text-[#52504A] border-2 border-[#0A0A0A] font-mono text-[10px] font-bold">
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
                                className="px-2.5 py-1.5 bg-[#FAF8F3] text-[#0A0A0A] border-2 border-[#0A0A0A] font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-[#ECEAE3]"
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
                                className="px-2.5 py-1.5 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#0A0A0A] font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-[#ECEAE3]"
                              >
                                <Bell className="w-3 h-3" />
                                <span>Notif</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenChatWithUser(u.email)}
                                className="px-2.5 py-1.5 bg-[#0A0A0A] text-white border-2 border-[#0A0A0A] font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <MessageSquare className="w-3 h-3" />
                                <span>Chat</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTargetEmail(u.email)}
                                className="p-1.5 bg-[#FFFFFF] text-[#D61F26] border-2 border-[#0A0A0A] hover:bg-[#D61F26] hover:text-white cursor-pointer"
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

        {/* Pending & Recent VIP Upgrade Orders */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-2xl text-[#0A0A0A]">
              <Crown className="w-5 h-5 text-[#D61F26]" />
              <span>
                Verifikasi Upgrade VIP (
                {vipOrders.filter((o) => o.status === 'pending').length} Menunggu)
              </span>
            </div>
            <button
              type="button"
              onClick={loadVipOrders}
              className="manga-btn-paper px-3 py-1.5 text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Refresh</span>
            </button>
          </div>
          <div className="manga-panel overflow-hidden">
            {vipOrders.length === 0 ? (
              <div className="p-6 text-center text-xs font-mono text-[#52504A] bg-white">
                Belum ada pesanan Upgrade VIP masuk.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[#0A0A0A] text-[#FAF8F3] font-mono border-b-2 border-[#0A0A0A]">
                    <tr>
                      <th className="py-2.5 px-4 text-left">USER &amp; PAKET</th>
                      <th className="py-2.5 px-4 text-left">PENGIRIM</th>
                      <th className="py-2.5 px-4 text-left">BUKTI</th>
                      <th className="py-2.5 px-4 text-left">STATUS</th>
                      <th className="py-2.5 px-4 text-right">TINDAKAN</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0A0A0A]/15 bg-white">
                    {vipOrders.slice(0, 20).map((o) => {
                      const busy = processingOrderId === o.id;
                      return (
                        <tr key={o.id} className="hover:bg-[#FAF8F3]">
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <div className="font-bold text-[#0A0A0A]">{o.packageName}</div>
                            <div className="font-mono text-[10px] text-[#52504A]">
                              {o.email} · Rp {o.priceIdr.toLocaleString('id-ID')}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap font-mono text-[11px]">
                            {o.senderName} ({o.paymentMethod === 'qris' ? 'QRIS' : 'SeaBank'})
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            {o.proofImage ? (
                              <button
                                type="button"
                                onClick={() => setProofLightbox(o.proofImage || null)}
                                className="w-10 h-10 border-2 border-[#0A0A0A] overflow-hidden cursor-pointer block"
                                title="Lihat bukti transfer"
                              >
                                <img
                                  src={o.proofImage}
                                  alt="Bukti VIP"
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            {o.status === 'approved' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0F7B53] text-white font-mono text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>AKTIF</span>
                              </span>
                            ) : o.status === 'rejected' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#D61F26] text-white font-mono text-[10px] font-bold">
                                <XCircle className="w-3 h-3" />
                                <span>DITOLAK</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#FFF9E6] text-[#0A0A0A] border border-[#0A0A0A] font-mono text-[10px] font-bold">
                                <Clock className="w-3 h-3 text-[#D61F26]" />
                                <span>MENUNGGU</span>
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            {o.status === 'pending' ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleVipOrderAction(o.id, 'approve')}
                                  className="px-2.5 py-1 bg-[#0F7B53] text-white border-2 border-[#0A0A0A] font-mono text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  {busy ? '...' : 'Setujui VIP'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleVipOrderAction(o.id, 'reject')}
                                  className="px-2.5 py-1 bg-white text-[#D61F26] border-2 border-[#0A0A0A] font-mono text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  Tolak
                                </button>
                              </div>
                            ) : (
                              <span className="font-mono text-[10px] text-[#52504A]">Selesai</span>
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

        {/* Global Notification Manager */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-display text-2xl text-[#0A0A0A]">
              <Bell className="w-5 h-5 text-[#D61F26]" />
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
              <div className="p-8 text-center text-xs font-mono text-[#52504A]">
                Tidak ada notifikasi aktif. Broadcast pengumuman akan muncul di sini.
              </div>
            ) : (
              <ul className="divide-y divide-[#0A0A0A]/15 bg-[#FFFFFF]">
                {recentNotifications.map((n) => {
                  const isBroadcast = n.id.startsWith('ntf_bc_');
                  const busy = deletingNotifId === n.id;
                  return (
                    <li
                      key={n.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF8F3]"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm text-[#0A0A0A]">{n.title}</span>
                          <span
                            className={`px-1.5 py-0.5 border border-[#0A0A0A] font-mono text-[9px] font-bold uppercase ${
                              isBroadcast ? 'bg-[#D61F26] text-white' : 'bg-[#ECEAE3] text-[#0A0A0A]'
                            }`}
                          >
                            {isBroadcast ? 'BROADCAST SEMUA USER' : n.recipient}
                          </span>
                        </div>
                        <p className="text-xs text-[#35332E] leading-relaxed">{n.body}</p>
                        <div className="font-mono text-[10px] text-[#52504A]">
                          {new Date(n.createdAt).toLocaleString('id-ID')}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteNotificationGlobal(n.id)}
                        className="px-3 py-1.5 bg-[#FFFFFF] text-[#D61F26] border-2 border-[#0A0A0A] hover:bg-[#D61F26] hover:text-white font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 self-start sm:self-center disabled:opacity-60"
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
              className="w-full max-w-md manga-panel bg-[#FAF8F3] overflow-hidden will-change-transform"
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
                <div className="font-mono text-[11px] font-bold text-[#52504A]">
                  Target:{' '}
                  <span className="text-[#0A0A0A]">
                    {notifTarget === 'all' ? 'Semua User Terdaftar' : notifTarget}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between font-mono text-[10px] font-bold text-[#52504A]">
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
                      notifTarget === 'all' ? 'bg-[#ECEAE3] text-[#0A0A0A] cursor-not-allowed' : ''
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
              className="w-full max-w-sm manga-panel bg-[#FAF8F3] p-5 space-y-4 will-change-transform"
            >
              <div className="font-display text-lg text-[#D61F26]">Hapus Akun Permanen?</div>
              <p className="text-xs text-[#35332E] leading-relaxed">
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
              className="w-full max-w-md manga-panel bg-[#FAF8F3] p-5 space-y-4 will-change-transform"
            >
              <div className="flex items-start justify-between gap-3 border-b-2 border-[#0A0A0A] pb-3">
                <div className="space-y-0.5">
                  <div className="font-display text-lg text-[#0A0A0A] flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-[#D61F26]" />
                    <span>Ganti Password User</span>
                  </div>
                  <div className="font-mono text-[11px] text-[#52504A] break-all">
                    {passwordTarget.name} · {passwordTarget.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closePasswordModal}
                  aria-label="Tutup modal password"
                  className="p-1 border-2 border-[#0A0A0A] bg-white text-[#0A0A0A] hover:bg-[#ECEAE3] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-[#ECEAE3] border-2 border-[#0A0A0A] p-3 text-[11px] text-[#35332E] leading-relaxed">
                Demi keamanan pengguna, <strong>password lama dienkripsi satu arah</strong> sehingga tidak bisa ditampilkan kembali. Status saat ini:{' '}
                <strong
                  className={
                    passwordTarget.passwordStatus === 'protected'
                      ? 'text-[#0F7B53]'
                      : passwordTarget.passwordStatus === 'google'
                      ? 'text-[#1D4ED8]'
                      : 'text-[#D61F26]'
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
                  className="block font-mono text-[11px] font-bold text-[#0A0A0A]"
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
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#52504A] hover:text-[#0A0A0A] cursor-pointer"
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
                      <Check className="w-3.5 h-3.5 text-[#0F7B53]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedNewPass ? 'Tersalin' : 'Salin'}</span>
                  </button>
                </div>
              </div>

              {savedPasswordValue && (
                <div className="bg-[#0F7B53]/12 border-2 border-[#0F7B53] p-3 space-y-2">
                  <div className="font-mono text-[11px] font-bold text-[#0F7B53]">
                    Password berhasil disimpan &amp; password lama telah diganti!
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-white border border-[#0F7B53] px-2.5 py-1.5 font-mono text-xs text-[#0A0A0A]">
                    <span className="break-all select-all">{savedPasswordValue}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyPassword(savedPasswordValue)}
                      className="text-[11px] font-bold text-[#0F7B53] inline-flex items-center gap-1 shrink-0 cursor-pointer"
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
              className="relative max-w-xl max-h-[86vh] bg-[#FAF8F3] border-[3px] border-[#0A0A0A] shadow-[8px_8px_0px_#D61F26] p-2"
            >
              <button
                type="button"
                onClick={() => setProofLightbox(null)}
                aria-label="Tutup bukti"
                className="absolute -top-3 -right-3 w-8 h-8 bg-[#D61F26] text-white border-2 border-[#0A0A0A] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                src={proofLightbox}
                alt="Bukti Transfer VIP"
                className="max-h-[80vh] w-auto object-contain"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
