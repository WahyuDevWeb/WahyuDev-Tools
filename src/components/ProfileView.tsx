import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  Calendar,
  Camera,
  Check,
  Clock,
  Copy,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import type { AuthSessionUser } from './AuthGate';
import { safeFetch } from '../lib/safeFetch';

interface ProfileViewProps {
  user: AuthSessionUser;
  isAdmin: boolean;
  onUserUpdated: (nextUser: AuthSessionUser) => void;
  onGoVip: () => void;
  onBack: () => void;
  onSignOut: () => void;
}

type ProfileTabId = 'edit' | 'security' | 'status';

interface UserOrderRecord {
  id: string;
  packageName: string;
  priceIdr: number;
  paymentMethod: 'seabank' | 'qris';
  senderName: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  processedAt?: string;
}

function cropAvatarToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const size = 320;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia di browser.'));
          return;
        }
        const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
        const sx = ((img.naturalWidth || img.width) - side) / 2;
        const sy = ((img.naturalHeight || img.height) - side) / 2;
        ctx.fillStyle = '#0C0F14';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function formatDateTimeId(val?: string | number | null): string {
  if (!val) return '—';
  const d = typeof val === 'number' ? new Date(val) : new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ProfileView({
  user,
  isAdmin,
  onUserUpdated,
  onGoVip,
  onBack,
  onSignOut,
}: ProfileViewProps) {
  const defaultUsername =
    user.username || (isAdmin ? 'wahyudev' : user.email.split('@')[0].replace(/[^a-z0-9._]/gi, '').toLowerCase());

  const [activeTab, setActiveTab] = useState<ProfileTabId>('edit');

  // Edit Profil State
  const [name, setName] = useState(user.name || '');
  const [username, setUsername] = useState(defaultUsername);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Keamanan (Ubah Password dengan Password Lama + Password Baru + OTP)
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showOldPass, setShowOldPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmNewPass, setShowConfirmNewPass] = useState(false);
  const [pwStep, setPwStep] = useState<'form' | 'otp'>('form');
  const [pwOtpToken, setPwOtpToken] = useState('');
  const [pwOtpCode, setPwOtpCode] = useState('');
  const [pwCooldown, setPwCooldown] = useState(0);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwNotice, setPwNotice] = useState('');

  // Status Akun Detail State (real-time otomatis tanpa tombol manual)
  const [myOrders, setMyOrders] = useState<UserOrderRecord[]>([]);
  const [showApiKey, setShowApiKey] = useState(false);
  const [copiedApiKey, setCopiedApiKey] = useState(false);
  const onUserUpdatedRef = useRef(onUserUpdated);
  onUserUpdatedRef.current = onUserUpdated;
  const avatarDirtyRef = useRef(false);

  useEffect(() => {
    setName(user.name || '');
    setUsername(
      user.username ||
        (isAdmin ? 'wahyudev' : user.email.split('@')[0].replace(/[^a-z0-9._]/gi, '').toLowerCase())
    );
    if (!avatarDirtyRef.current) {
      setAvatarUrl(user.avatarUrl || '');
    }
  }, [user.name, user.username, user.avatarUrl, user.email, isAdmin]);

  useEffect(() => {
    if (pwCooldown <= 0) return;
    const t = window.setInterval(() => {
      setPwCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [pwCooldown]);

  const syncAccountStatusRealtime = useCallback(async () => {
    try {
      const token = window.localStorage.getItem('gh_token') || '';
      const headers: Record<string, string> = {
        'X-Requested-With': 'GalaxyHub',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      const [meResp, ordResp] = await Promise.all([
        fetch('/api/auth/me', { cache: 'no-store', credentials: 'same-origin', headers }),
        fetch('/api/topup/orders', { cache: 'no-store', credentials: 'same-origin', headers }),
      ]);
      if (meResp.ok) {
        const meData = await meResp.json().catch(() => null);
        if (meData?.user) {
          onUserUpdatedRef.current(meData.user as AuthSessionUser);
        }
      }
      if (ordResp.ok) {
        const ordData = await ordResp.json().catch(() => null);
        if (Array.isArray(ordData?.orders)) {
          setMyOrders(ordData.orders as UserOrderRecord[]);
        }
      }
    } catch {
      // Keep current snapshot on transient error
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'status' && activeTab !== 'security') return;
    void syncAccountStatusRealtime();

    if (activeTab !== 'status') return;
    const interval = window.setInterval(() => {
      void syncAccountStatusRealtime();
    }, 6000);
    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        void syncAccountStatusRealtime();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [activeTab, syncAccountStatusRealtime]);

  const isVerifiedBadge = Boolean(isAdmin || user.isVip);
  const displayInitial = (name.trim() || user.name || user.email || 'U').charAt(0).toUpperCase();

  const handleAvatarFile = async (file: File | null) => {
    if (!file) return;
    setError('');
    setNotice('');
    if (!file.type.startsWith('image/')) {
      setError('Pilih file gambar (JPG, PNG, atau WebP).');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('Ukuran foto profil maksimal 6 MB.');
      return;
    }
    try {
      const dataUrl = await cropAvatarToDataUrl(file);
      avatarDirtyRef.current = true;
      setAvatarUrl(dataUrl);
      setNotice('Foto profil siap disimpan. Tekan Simpan Profil.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses foto profil.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    const cleanName = name.trim();
    const cleanUsername = username.trim().replace(/^@+/, '');

    if (cleanName.length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (!/^[A-Za-z0-9._]{3,24}$/.test(cleanUsername)) {
      setError('Username 3–24 karakter, hanya huruf besar/kecil, angka, titik (.), atau garis bawah (_).');
      return;
    }

    setSaving(true);
    try {
      const token = window.localStorage.getItem('gh_token') || '';
      const resp = await safeFetch(
        '/api/profile/update',
        {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            'X-Requested-With': 'GalaxyHub',
          },
          body: JSON.stringify({
            name: cleanName,
            username: cleanUsername,
            avatarUrl,
          }),
        },
        { retries: 0, timeoutMs: 15000 }
      );
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok || !data.user) {
        setError(data?.error || 'Gagal menyimpan profil. Silakan coba lagi.');
        return;
      }
      avatarDirtyRef.current = false;
      onUserUpdated(data.user as AuthSessionUser);
      setNotice('Profil berhasil diperbarui.');
    } catch {
      setError('Tidak dapat terhubung ke server.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendPasswordOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setPwError('');
    setPwNotice('');

    if (oldPassword.length < 6) {
      setPwError('Masukkan password lama Anda minimal 6 karakter.');
      return;
    }
    if (newPassword.length < 6) {
      setPwError('Password baru wajib minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('Konfirmasi password baru tidak cocok.');
      return;
    }
    if (oldPassword === newPassword) {
      setPwError('Password baru harus berbeda dari password lama Anda.');
      return;
    }

    setPwLoading(true);
    try {
      const token = window.localStorage.getItem('gh_token') || '';
      const resp = await safeFetch(
        '/api/profile/password/send-otp',
        {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            'X-Requested-With': 'GalaxyHub',
          },
          body: JSON.stringify({
            oldPassword,
            newPassword,
          }),
        },
        { retries: 0, timeoutMs: 20000 }
      );
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        if (typeof data?.cooldownSeconds === 'number' && data.cooldownSeconds > 0) {
          setPwCooldown(data.cooldownSeconds);
        }
        setPwError(data?.error || 'Gagal memverifikasi password lama atau mengirim OTP.');
        return;
      }
      setPwOtpToken(typeof data.otpToken === 'string' ? data.otpToken : '');
      setPwOtpCode('');
      setPwCooldown(Number(data.cooldownSeconds || 60));
      setPwStep('otp');
      setPwNotice(data.message || `Kode OTP 6 digit telah dikirim ke ${user.email}.`);
    } catch {
      setPwError('Tidak dapat terhubung ke server. Periksa koneksi Anda.');
    } finally {
      setPwLoading(false);
    }
  };

  const handleConfirmPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    setPwNotice('');
    const cleanCode = pwOtpCode.replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      setPwError('Masukkan lengkap 6 digit kode OTP dari email Anda.');
      return;
    }
    setPwLoading(true);
    try {
      const token = window.localStorage.getItem('gh_token') || '';
      const resp = await safeFetch(
        '/api/profile/password/confirm',
        {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            'X-Requested-With': 'GalaxyHub',
          },
          body: JSON.stringify({
            oldPassword,
            newPassword,
            code: cleanCode,
            otpToken: pwOtpToken,
          }),
        },
        { retries: 0, timeoutMs: 18000 }
      );
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        setPwError(data?.error || 'Kode OTP tidak valid atau sudah kedaluwarsa.');
        return;
      }
      if (typeof data.token === 'string' && data.token) {
        try {
          window.localStorage.setItem('gh_token', data.token);
        } catch {
          // Ignore storage error
        }
      }
      if (data.user) {
        onUserUpdated(data.user as AuthSessionUser);
      }
      setOldPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwOtpCode('');
      setPwOtpToken('');
      setPwStep('form');
      setPwNotice('Password akun Anda berhasil diubah dan diamankan.');
    } catch {
      setPwError('Gagal menyimpan password baru. Silakan coba lagi.');
    } finally {
      setPwLoading(false);
    }
  };

  const handleCopyApiKey = async () => {
    if (!user.apiKey) return;
    try {
      await navigator.clipboard.writeText(user.apiKey);
      setCopiedApiKey(true);
      window.setTimeout(() => setCopiedApiKey(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const maskedApiKey = user.apiKey
    ? `${user.apiKey.slice(0, 8)}••••••••${user.apiKey.slice(-6)}`
    : '—';

  const vipExpiryDisplay = isAdmin
    ? 'Aktif Selamanya (Owner)'
    : user.isVip
    ? user.vipExpiresAt === null || user.vipExpiresAt === undefined
      ? 'Aktif Selamanya (Paket VIP Permanen)'
      : user.vipExpiresAt > Date.now()
        ? `Aktif s/d ${formatDateTimeId(user.vipExpiresAt)}`
        : 'Masa Habis · Auto-hapus'
    : 'Tidak Aktif (Non-VIP)';

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="manga-btn-paper px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali</span>
        </button>
        <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#8993A6]">
          Profil Saya
        </span>
      </div>

      {/* Editorial Profile Summary Card */}
      <div className="manga-panel manga-crop-panel screentone-light bg-[#131720] p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-7">
        <div className="relative shrink-0 self-start sm:self-center">
          <div className="w-24 h-24 sm:w-28 sm:h-28 border-[3px] border-[#2B3444] shadow-[4px_4px_0px_#00D4FF] bg-[#0C0F14] overflow-hidden flex items-center justify-center">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={name || user.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-display text-4xl text-[#E4E8F0]">{displayInitial}</span>
            )}
          </div>
          <label
            title="Ganti foto profil"
            className="absolute -bottom-2 -right-2 w-9 h-9 bg-[#0077FF] hover:bg-[#005CE6] border-2 border-[#0C0F14] text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                void handleAvatarFile(e.target.files?.[0] || null);
                e.target.value = '';
              }}
            />
            <Camera className="w-4 h-4" />
          </label>
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl sm:text-3xl text-[#E4E8F0] leading-tight break-words">
              {name.trim() || user.name}
            </h2>
            {isVerifiedBadge && (
              <BadgeCheck
                className="w-5 h-5 sm:w-6 sm:h-6 text-[#1D9BF0] shrink-0"
                aria-label={isAdmin ? 'Admin Terverifikasi' : 'VIP Terverifikasi'}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs sm:text-sm font-bold">
            <span className="text-[#BFC6D4]">@{username || defaultUsername}</span>
            {isVerifiedBadge && (
              <BadgeCheck className="w-4 h-4 text-[#1D9BF0] shrink-0" />
            )}
            <span aria-hidden="true" className="text-[#4B5568]">·</span>
            {isAdmin ? (
              <span className="inline-flex items-center gap-1 text-[#38BDF8]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin / Pemilik</span>
              </span>
            ) : user.isVip ? (
              <span className="inline-flex items-center gap-1 text-[#34D399]">
                <Crown className="w-3.5 h-3.5" />
                <span>{user.vipLabel || 'Member VIP'}</span>
              </span>
            ) : (
              <span className="text-[#8993A6]">Akun Standar (Non-VIP)</span>
            )}
          </div>

          <p className="font-mono text-xs text-[#8993A6] break-all">{user.email}</p>

          <div className="pt-1 flex flex-wrap items-center gap-2">
            {avatarUrl && (
              <button
                type="button"
                onClick={() => {
                  avatarDirtyRef.current = true;
                  setAvatarUrl('');
                  setActiveTab('edit');
                  setNotice('Foto profil akan dihapus setelah menekan Simpan Profil.');
                }}
                className="px-3 py-1.5 border border-[#2B3444] bg-[#0C0F14] text-[#8993A6] hover:text-[#38BDF8] font-mono text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Foto</span>
              </button>
            )}
            {!isAdmin && !user.isVip && (
              <button
                type="button"
                onClick={onGoVip}
                className="px-3 py-1.5 border border-[#1D9BF0]/60 bg-[#1D9BF0]/10 text-[#60A5FA] hover:bg-[#1D9BF0]/20 font-mono text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>Upgrade VIP (Centang Biru)</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3-Button Header Navigation Strip directly above the Update Profil card (never truncated) */}
      <div
        role="tablist"
        aria-label="Menu Pengaturan Profil"
        className="flex flex-wrap sm:grid sm:grid-cols-3 gap-2 sm:gap-3"
      >
        {(
          [
            { id: 'edit', label: 'Edit Profil', icon: UserIcon },
            { id: 'security', label: 'Keamanan', icon: KeyRound },
            { id: 'status', label: 'Status Akun', icon: Activity },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-w-fit px-2.5 sm:px-4 py-2.5 sm:py-3 border-2 font-mono text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
                active
                  ? 'bg-[#0C0F14] text-[#FAF8F3] border-[#00D4FF] shadow-[3px_3px_0px_#00D4FF]'
                  : 'bg-[#131720] text-[#BFC6D4] border-[#2B3444] hover:border-[#4B5568] hover:text-[#FAF8F3]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${active ? 'text-[#00D4FF]' : 'text-[#8993A6]'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Edit Profil (heading: Update Profil) */}
      {activeTab === 'edit' && (
        <form
          onSubmit={handleSave}
          className="manga-panel bg-[#131720] p-5 sm:p-7 space-y-5"
        >
          <div className="border-b-2 border-[#2B3444] pb-3 flex items-center gap-2.5">
            <div className="w-8 h-8 bg-[#0C0F14] border border-[#2B3444] text-[#00D4FF] flex items-center justify-center">
              <UserIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-base sm:text-lg text-[#E4E8F0]">Update Profil</h3>
              <p className="font-mono text-[10px] text-[#8993A6]">
                Centang biru tampil otomatis untuk Admin &amp; Member VIP aktif
              </p>
            </div>
          </div>

          {error && (
            <div className="border-2 border-[#00D4FF]/60 bg-[#191F2A] text-[#38BDF8] p-3.5 text-xs font-bold">
              {error}
            </div>
          )}
          {notice && (
            <div className="border-2 border-[#34D399]/60 bg-[#0C0F14] text-[#34D399] p-3.5 text-xs font-bold inline-flex items-center gap-2 w-full">
              <Check className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="profile-name" className="font-mono text-xs font-bold text-[#E4E8F0] block uppercase">
                Nama Lengkap
              </label>
              <input
                id="profile-name"
                type="text"
                required
                minLength={2}
                maxLength={64}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama Anda"
                className="manga-input w-full px-3.5 py-2.5 text-sm font-medium"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-username" className="font-mono text-xs font-bold text-[#E4E8F0] block uppercase">
                Username
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-[#8993A6]">
                  @
                </span>
                <input
                  id="profile-username"
                  type="text"
                  required
                  minLength={3}
                  maxLength={24}
                  value={username}
                  onChange={(e) =>
                    setUsername(e.target.value.replace(/[^A-Za-z0-9._]/g, ''))
                  }
                  placeholder="UsernameAnda"
                  className="manga-input w-full pl-8 pr-3.5 py-2.5 text-sm font-mono font-semibold"
                />
              </div>
              <span className="block font-mono text-[10px] text-[#8993A6]">
                3–24 karakter: huruf besar/kecil, angka, titik, atau underscore
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#2B3444]">
            <button
              type="button"
              onClick={onSignOut}
              className="manga-btn-paper px-4 py-2.5 text-xs inline-flex items-center gap-1.5 text-[#38BDF8] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar Akun</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="manga-btn-crimson px-6 py-2.5 text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Simpan Profil</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: Keamanan (Ubah Password dengan Password Lama + Password Baru + OTP) */}
      {activeTab === 'security' && (
        <div className="manga-panel bg-[#131720] p-5 sm:p-7 space-y-5">
          <div className="border-b-2 border-[#2B3444] pb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 bg-[#0C0F14] border border-[#2B3444] text-[#38BDF8] flex items-center justify-center">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-display text-base sm:text-lg text-[#E4E8F0]">Ubah Password Akun Kamu</h3>
                <p className="font-mono text-[10px] text-[#8993A6]">
                  Masukkan password lama &amp; password baru yang belum pernah digunakan, lalu verifikasi OTP ke {user.email}
                </p>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 border font-mono text-[10px] font-bold shrink-0 ${
                user.hasPassword === false
                  ? 'border-[#FBBF24]/50 bg-[#FBBF24]/10 text-[#FBBF24]'
                  : 'border-[#34D399]/50 bg-[#34D399]/10 text-[#34D399]'
              }`}
            >
              {user.hasPassword === false ? 'GOOGLE LOGIN' : 'TERSANDI'}
            </span>
          </div>

          {pwError && (
            <div className="border-2 border-[#00D4FF]/60 bg-[#191F2A] text-[#38BDF8] p-3.5 text-xs font-bold">
              {pwError}
            </div>
          )}
          {pwNotice && (
            <div className="border-2 border-[#34D399]/60 bg-[#0C0F14] text-[#34D399] p-3.5 text-xs font-bold inline-flex items-center gap-2 w-full">
              <Check className="w-4 h-4 shrink-0" />
              <span>{pwNotice}</span>
            </div>
          )}

          {user.hasPassword === false && !isAdmin ? (
            <div className="bg-[#0C0F14] border-2 border-[#2B3444] p-4 space-y-3 text-xs text-[#BFC6D4] leading-relaxed">
              <p>
                Akun ini terdaftar melalui <strong className="text-[#E4E8F0]">Google</strong> sehingga belum memiliki password lama. Untuk membuat password pertama atau mengatur ulang password, silakan keluar akun lalu gunakan fitur <strong className="text-[#38BDF8]">Lupa Password</strong> di tampilan awal Masuk / Daftar Akun.
              </p>
              <button
                type="button"
                onClick={onSignOut}
                className="manga-btn-paper px-4 py-2 text-xs inline-flex items-center gap-1.5 text-[#38BDF8] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar ke Menu Awal</span>
              </button>
            </div>
          ) : pwStep === 'form' ? (
            <form onSubmit={handleSendPasswordOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="sec-old-pw" className="font-mono text-xs font-bold text-[#E4E8F0] block uppercase">
                  Password Lama
                </label>
                <div className="relative">
                  <input
                    id="sec-old-pw"
                    type={showOldPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    placeholder="Masukkan password Anda saat ini"
                    className="manga-input w-full pl-3.5 pr-10 py-2.5 text-sm font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldPass((s) => !s)}
                    aria-label={showOldPass ? 'Sembunyikan password lama' : 'Lihat password lama'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#BFC6D4] hover:text-[#E4E8F0] cursor-pointer"
                  >
                    {showOldPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="sec-new-pw" className="font-mono text-xs font-bold text-[#E4E8F0] block uppercase">
                    Password Baru
                  </label>
                  <div className="relative">
                    <input
                      id="sec-new-pw"
                      type={showNewPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className="manga-input w-full pl-3.5 pr-10 py-2.5 text-sm font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPass((s) => !s)}
                      aria-label={showNewPass ? 'Sembunyikan password baru' : 'Lihat password baru'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#BFC6D4] hover:text-[#E4E8F0] cursor-pointer"
                    >
                      {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="sec-confirm-pw" className="font-mono text-xs font-bold text-[#E4E8F0] block uppercase">
                    Konfirmasi Password Baru
                  </label>
                  <div className="relative">
                    <input
                      id="sec-confirm-pw"
                      type={showConfirmNewPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Ulangi password baru"
                      className="manga-input w-full pl-3.5 pr-10 py-2.5 text-sm font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmNewPass((s) => !s)}
                      aria-label={showConfirmNewPass ? 'Sembunyikan konfirmasi password baru' : 'Lihat konfirmasi password baru'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#BFC6D4] hover:text-[#E4E8F0] cursor-pointer"
                    >
                      {showConfirmNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#2B3444]">
                <span className="font-mono text-[11px] text-[#8993A6]">
                  OTP konfirmasi dikirim ke {user.email}
                </span>
                <button
                  type="submit"
                  disabled={pwLoading || pwCooldown > 0}
                  className="manga-btn-crimson px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {pwLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Memeriksa &amp; Mengirim OTP...</span>
                    </>
                  ) : (
                    <>
                      <Mail className="w-4 h-4" />
                      <span>
                        {pwCooldown > 0
                          ? `Kirim Ulang OTP (${pwCooldown}d)`
                          : 'Kirim Kode OTP Konfirmasi'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleConfirmPasswordChange} className="space-y-4">
              <div className="bg-[#0C0F14] border border-[#2B3444] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#BFC6D4]">
                  Masukkan 6 digit kode OTP yang dikirim ke <strong className="text-[#E4E8F0]">{user.email}</strong> untuk menyimpan password baru Anda.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPwStep('form');
                    setPwError('');
                    setPwNotice('');
                  }}
                  className="font-mono text-[11px] font-bold text-[#60A5FA] hover:underline cursor-pointer"
                >
                  Ubah Password Lama/Baru
                </button>
              </div>

              <div className="space-y-1.5 max-w-xs">
                <label htmlFor="sec-otp-code" className="font-mono text-xs font-bold text-[#E4E8F0] block uppercase">
                  Kode OTP Konfirmasi (6 Digit)
                </label>
                <input
                  id="sec-otp-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={pwOtpCode}
                  onChange={(e) => setPwOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="manga-input w-full px-3.5 py-2.5 text-base font-mono tracking-[0.28em] font-bold text-center"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={pwLoading}
                  className="manga-btn-crimson px-5 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {pwLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Menyimpan Password...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Verifikasi OTP &amp; Simpan Password</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={pwLoading || pwCooldown > 0}
                  onClick={() => void handleSendPasswordOtp()}
                  className="manga-btn-paper px-4 py-2.5 text-xs cursor-pointer disabled:opacity-50"
                >
                  {pwCooldown > 0 ? `Kirim Ulang (${pwCooldown}d)` : 'Kirim Ulang OTP'}
                </button>
              </div>
            </form>
          )}

          <div className="bg-[#0C0F14] border border-[#2B3444] p-3.5 font-mono text-[11px] text-[#8993A6] leading-relaxed">
            Lupa password lama Anda? Fitur <strong className="text-[#E4E8F0]">Lupa Password / Reset</strong> tersedia di tampilan awal <strong className="text-[#E4E8F0]">Masuk / Daftar Akun</strong> (klik Keluar Akun terlebih dahulu).
          </div>
        </div>
      )}

      {/* TAB 3: Status Akun (Detail Lengkap Akun) */}
      {activeTab === 'status' && (
        <div className="space-y-5">
          <div className="manga-panel bg-[#131720] p-5 sm:p-7 space-y-5">
            <div className="border-b-2 border-[#2B3444] pb-3 flex items-center gap-2.5">
              <div className="w-8 h-8 bg-[#0C0F14] border border-[#2B3444] text-[#34D399] flex items-center justify-center shrink-0">
                <Activity className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-display text-base sm:text-lg text-[#E4E8F0]">Status Akun Lengkap</h3>
                <p className="font-mono text-[10px] text-[#8993A6]">
                  Rincian real-time identitas, verifikasi, VIP, keamanan, dan aktivitas akun Anda
                </p>
              </div>
            </div>

            {/* 3 Highlight Status Tiles */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-[#0C0F14] border-2 border-[#2B3444] p-3.5 space-y-1">
                <div className="font-mono text-[10px] font-bold uppercase text-[#8993A6]">
                  Status Keanggotaan
                </div>
                <div className="font-display text-base text-[#E4E8F0] flex items-center gap-1.5">
                  <span>{isAdmin ? 'Admin / Pemilik' : user.isVip ? user.vipLabel || 'Member VIP' : 'Standar (Non-VIP)'}</span>
                  {isVerifiedBadge && <BadgeCheck className="w-4 h-4 text-[#1D9BF0] shrink-0" />}
                </div>
                <div className="font-mono text-[10px] text-[#34D399]">
                  {isVerifiedBadge ? 'Centang Biru Aktif' : 'Standar · Upgrade VIP untuk Centang Biru'}
                </div>
              </div>

              <div className="bg-[#0C0F14] border-2 border-[#2B3444] p-3.5 space-y-1">
                <div className="font-mono text-[10px] font-bold uppercase text-[#8993A6]">
                  Deteksi Online Vip
                </div>
                <div className="font-display text-base text-[#34D399] flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#34D399] inline-block" />
                  <span>Terdeteksi Aktif</span>
                </div>
                <div className="font-mono text-[10px] text-[#8993A6]">
                  Email terdaftar otomatis dihitung sistem
                </div>
              </div>

              <div className="bg-[#0C0F14] border-2 border-[#2B3444] p-3.5 space-y-1">
                <div className="font-mono text-[10px] font-bold uppercase text-[#8993A6]">
                  Total Aktivitas Tools
                </div>
                <div className="font-mono text-xl font-bold text-[#E4E8F0] tabular-nums">
                  {Number(user.totalRequests || 0).toLocaleString('id-ID')} req
                </div>
                <div className="font-mono text-[10px] text-[#8993A6]">
                  Semua permintaan API &amp; tools
                </div>
              </div>
            </div>

            {/* Detail Rows Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 font-mono text-xs">
              <div className="bg-[#0C0F14] border border-[#2B3444] p-4 space-y-2.5">
                <div className="text-[10px] font-bold uppercase text-[#00D4FF] border-b border-[#2B3444] pb-1.5">
                  Identitas &amp; Autentikasi
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8993A6] shrink-0">ID Akun</span>
                  <span className="text-[#E4E8F0] font-bold break-all text-right">{user.id}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8993A6] shrink-0">Nama Lengkap</span>
                  <span className="text-[#E4E8F0] font-bold break-words text-right">{user.name}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8993A6] shrink-0">Username</span>
                  <span className="text-[#E4E8F0] font-bold break-all text-right">@{username || defaultUsername}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8993A6] shrink-0">Email Terdaftar</span>
                  <span className="text-[#E4E8F0] font-bold break-all text-right">{user.email}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8993A6]">Verifikasi Email</span>
                  <span className="text-[#34D399] font-bold">
                    {user.emailVerified ? 'Terverifikasi OTP' : 'Belum'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8993A6]">Metode Login</span>
                  <span className="text-[#E4E8F0] font-bold">
                    {user.provider === 'google' ? 'Google OAuth' : 'Email & Password OTP'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8993A6]">Status Password</span>
                  <span className={user.hasPassword === false ? 'text-[#FBBF24] font-bold' : 'text-[#34D399] font-bold'}>
                    {user.hasPassword === false ? 'Belum Diatur (Google)' : 'Tersandi Aman'}
                  </span>
                </div>
              </div>

              <div className="bg-[#0C0F14] border border-[#2B3444] p-4 space-y-2.5">
                <div className="text-[10px] font-bold uppercase text-[#60A5FA] border-b border-[#2B3444] pb-1.5">
                  Akses VIP, Fitur &amp; Riwayat Waktu
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8993A6]">Tier VIP</span>
                  <span className={isAdmin || user.isVip ? 'text-[#34D399] font-bold' : 'text-[#BFC6D4] font-bold'}>
                    {isAdmin ? 'VIP Owner' : user.isVip ? user.vipLabel || 'Member VIP' : 'Non-VIP'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8993A6]">Masa Berlaku</span>
                  <span className="text-[#E4E8F0] font-bold text-right">{vipExpiryDisplay}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8993A6]">Downloader HD &amp; MP3</span>
                  <span className={isAdmin || user.isVip ? 'text-[#34D399] font-bold' : 'text-[#8993A6]'}>
                    {isAdmin || user.isVip ? 'Akses Prioritas Aktif' : 'Standar'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8993A6]">Saluran WhatsApp</span>
                  <span className={user.channelJoined || isAdmin ? 'text-[#34D399] font-bold' : 'text-[#38BDF8] font-bold'}>
                    {user.channelJoined || isAdmin ? 'Sudah Bergabung' : 'Belum'}
                  </span>
                </div>
                <div className="flex justify-between gap-2 items-center">
                  <span className="text-[#8993A6] inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    <span>Terdaftar Sejak</span>
                  </span>
                  <span className="text-[#E4E8F0] font-bold text-right">{formatDateTimeId(user.createdAt)}</span>
                </div>
                <div className="flex justify-between gap-2 items-center">
                  <span className="text-[#8993A6] inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>Terakhir Aktif</span>
                  </span>
                  <span className="text-[#E4E8F0] font-bold text-right">{formatDateTimeId(user.lastSeenAt)}</span>
                </div>
              </div>
            </div>

            {/* Personal API Key Box */}
            <div className="bg-[#0C0F14] border border-[#2B3444] p-3.5 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="text-[10px] font-bold uppercase text-[#8993A6]">API Key Pribadi Akun</div>
                <div className="text-[#E4E8F0] font-bold break-all">
                  {showApiKey ? user.apiKey : maskedApiKey}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowApiKey((v) => !v)}
                  className="px-2.5 py-1.5 border border-[#2B3444] bg-[#131720] text-[#BFC6D4] hover:text-[#FAF8F3] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showApiKey ? 'Tutup' : 'Lihat'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyApiKey()}
                  className="px-2.5 py-1.5 border border-[#2B3444] bg-[#0077FF] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedApiKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedApiKey ? 'Disalin' : 'Salin'}</span>
                </button>
              </div>
            </div>

            {/* Riwayat Order VIP Saya */}
            {!isAdmin && (
              <div className="space-y-2.5">
                <div className="font-mono text-[11px] font-bold uppercase text-[#8993A6]">
                  Riwayat Konfirmasi Pembayaran VIP ({myOrders.length})
                </div>
                {myOrders.length === 0 ? (
                  <div className="bg-[#0C0F14] border border-[#2B3444] p-3.5 font-mono text-xs text-[#8993A6] flex flex-wrap items-center justify-between gap-2">
                    <span>Belum ada riwayat pembelian paket VIP.</span>
                    {!user.isVip && (
                      <button
                        type="button"
                        onClick={onGoVip}
                        className="text-[#60A5FA] font-bold hover:underline cursor-pointer"
                      >
                        Lihat Paket VIP
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {myOrders.slice(0, 6).map((ord) => (
                      <div
                        key={ord.id}
                        className="bg-[#0C0F14] border border-[#2B3444] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="font-bold text-[#E4E8F0]">{ord.packageName}</div>
                          <div className="text-[10px] text-[#8993A6]">
                            {ord.paymentMethod === 'qris' ? 'QRIS' : 'SeaBank'} · a.n. {ord.senderName} · {formatDateTimeId(ord.createdAt)}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 border text-[10px] font-bold ${
                            ord.status === 'approved'
                              ? 'border-[#34D399]/50 bg-[#34D399]/10 text-[#34D399]'
                              : ord.status === 'rejected'
                              ? 'border-[#38BDF8]/50 bg-[#38BDF8]/10 text-[#38BDF8]'
                              : 'border-[#FBBF24]/50 bg-[#FBBF24]/10 text-[#FBBF24]'
                          }`}
                        >
                          {ord.status === 'approved'
                            ? 'Disetujui'
                            : ord.status === 'rejected'
                            ? 'Ditolak'
                            : 'Menunggu Admin'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
