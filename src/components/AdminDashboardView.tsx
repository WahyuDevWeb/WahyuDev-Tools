import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MessageSquare,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { AdminCreatorsPanel } from './AdminCreatorsPanel';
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
  onTemplatesChanged,
  onLiveStatusChanged,
  onNotificationsChanged,
  onPresenceChanged,
}: AdminDashboardViewProps) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [recentNotifications, setRecentNotifications] = useState<AdminNotificationRow[]>([]);
  const [customTemplateCount, setCustomTemplateCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [vipOrders, setVipOrders] = useState<TopUpOrderItem[]>([]);
  const [processingOrderId, setProcessingOrderId] = useState<string | null>(null);
  const [proofLightbox, setProofLightbox] = useState<string | null>(null);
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

  const loadCustomTemplateCount = useCallback(async () => {
    try {
      const resp = await fetch('/api/templates/custom', { cache: 'no-store' });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && Array.isArray(data.templates)) {
        setCustomTemplateCount(data.templates.length);
      }
    } catch {
      // Ignore transient error
    }
  }, []);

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
          : `Status VIP untuk ${email} dinonaktifkan (kembali ke Gratis 540p).`,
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

  useEffect(() => {
    loadOverview(false);
    loadCustomTemplateCount();
    loadVipOrders();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadOverview(true);
        loadVipOrders();
      }
    }, 25_000);
    return () => window.clearInterval(timer);
  }, [loadOverview, loadCustomTemplateCount, loadVipOrders]);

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
            Manajemen User, Creator, VIP &amp; Notif
          </h1>
          <p className="text-sm text-[#52504A] font-medium max-w-2xl">
            Atur status Admin Online &amp; AI Auto-Reply dalam 1 tombol, kelola Creator TikTok dengan sinkronisasi real-time otomatis, verifikasi Upgrade VIP AM &amp; CapCut, serta kelola akun user.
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
                label: 'Template Creator',
                value: String(customTemplateCount),
                sub: 'Sinkron Otomatis Real-time',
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

        {/* TikTok Creator Manager (CapCut & Alight Motion Real-Time) */}
        <AdminCreatorsPanel
          authHeader={authHeader}
          onChanged={() => {
            loadCustomTemplateCount();
            onTemplatesChanged?.();
          }}
        />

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
                              <option value="none">Gratis (540p)</option>
                              <option value="am-weekly">VIP Alight Motion (7 Hari)</option>
                              <option value="capcut-weekly">VIP Template CapCut (7 Hari)</option>
                              <option value="both">VIP Combo AM + CapCut (7 Hari)</option>
                            </select>
                            {u.isVip && (u.vipAlightMotionExpiresAt || u.vipCapcutExpiresAt) && (
                              <div className="font-mono text-[9px] text-[#52504A]">
                                {u.vipAlightMotionExpiresAt
                                  ? `AM s/d ${new Date(u.vipAlightMotionExpiresAt).toLocaleDateString('id-ID')}`
                                  : ''}
                                {u.vipAlightMotionExpiresAt && u.vipCapcutExpiresAt ? ' · ' : ''}
                                {u.vipCapcutExpiresAt
                                  ? `CC s/d ${new Date(u.vipCapcutExpiresAt).toLocaleDateString('id-ID')}`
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
