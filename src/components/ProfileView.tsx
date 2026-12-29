import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Camera,
  Check,
  Crown,
  Loader2,
  LogOut,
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

  const [name, setName] = useState(user.name || '');
  const [username, setUsername] = useState(defaultUsername);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setName(user.name || '');
    setUsername(
      user.username ||
        (isAdmin ? 'wahyudev' : user.email.split('@')[0].replace(/[^a-z0-9._]/gi, '').toLowerCase())
    );
    setAvatarUrl(user.avatarUrl || '');
  }, [user.name, user.username, user.avatarUrl, user.email, isAdmin]);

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
    const cleanUsername = username.trim().replace(/^@+/, '').toLowerCase();

    if (cleanName.length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (!/^[a-z0-9._]{3,24}$/.test(cleanUsername)) {
      setError('Username 3–24 karakter, hanya huruf kecil, angka, titik (.), atau garis bawah (_).');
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
      onUserUpdated(data.user as AuthSessionUser);
      setNotice('Profil berhasil diperbarui.');
    } catch {
      setError('Tidak dapat terhubung ke server.');
    } finally {
      setSaving(false);
    }
  };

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
          Profil Akun
        </span>
      </div>

      {/* Editorial Profile Summary Card */}
      <div className="manga-panel bg-[#131720] p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-7">
        <div className="relative shrink-0 self-start sm:self-center">
          <div className="w-24 h-24 sm:w-28 sm:h-28 border-[3px] border-[#2B3444] shadow-[4px_4px_0px_#E5484D] bg-[#0C0F14] overflow-hidden flex items-center justify-center">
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
            className="absolute -bottom-2 -right-2 w-9 h-9 bg-[#E5484D] hover:bg-[#DC2626] border-2 border-[#0C0F14] text-white flex items-center justify-center cursor-pointer transition-colors"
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
            <h2 className="font-display text-2xl sm:text-3xl text-[#E4E8F0] leading-tight truncate">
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
              <span className="inline-flex items-center gap-1 text-[#F87171]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin / Pemilik</span>
              </span>
            ) : user.isVip ? (
              <span className="inline-flex items-center gap-1 text-[#34D399]">
                <Crown className="w-3.5 h-3.5" />
                <span>Member VIP</span>
              </span>
            ) : (
              <span className="text-[#8993A6]">Akun Gratis</span>
            )}
          </div>

          <p className="font-mono text-xs text-[#8993A6] truncate">{user.email}</p>

          <div className="pt-1 flex flex-wrap items-center gap-2">
            {avatarUrl && (
              <button
                type="button"
                onClick={() => {
                  setAvatarUrl('');
                  setNotice('Foto profil akan dihapus setelah menekan Simpan Profil.');
                }}
                className="px-3 py-1.5 border border-[#2B3444] bg-[#0C0F14] text-[#8993A6] hover:text-[#F87171] font-mono text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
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

      {/* Edit Profile Form */}
      <form
        onSubmit={handleSave}
        className="manga-panel bg-[#131720] p-5 sm:p-7 space-y-5"
      >
        <div className="border-b-2 border-[#2B3444] pb-3 flex items-center gap-2.5">
          <div className="w-8 h-8 bg-[#0C0F14] border border-[#2B3444] text-[#E5484D] flex items-center justify-center">
            <UserIcon className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-display text-base sm:text-lg text-[#E4E8F0]">Edit Profil</h3>
            <p className="font-mono text-[10px] text-[#8993A6]">
              Centang biru tampil otomatis untuk Admin &amp; Member VIP aktif
            </p>
          </div>
        </div>

        {error && (
          <div className="border-2 border-[#E5484D]/60 bg-[#191F2A] text-[#F87171] p-3.5 text-xs font-bold">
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
                  setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''))
                }
                placeholder="username_anda"
                className="manga-input w-full pl-8 pr-3.5 py-2.5 text-sm font-mono font-semibold"
              />
            </div>
            <span className="block font-mono text-[10px] text-[#8993A6]">
              3–24 karakter: huruf kecil, angka, titik, atau underscore
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#2B3444]">
          <button
            type="button"
            onClick={onSignOut}
            className="manga-btn-paper px-4 py-2.5 text-xs inline-flex items-center gap-1.5 text-[#F87171] cursor-pointer"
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
    </div>
  );
}
