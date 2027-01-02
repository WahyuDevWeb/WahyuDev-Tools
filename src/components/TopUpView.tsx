import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Copy,
  CreditCard,
  ExternalLink,
  ImagePlus,
  Loader2,
  MessageSquare,
  QrCode,
  Send,
  ShieldAlert,
  Trash2,
  Wrench,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { PAYMENT_METHODS, TOPUP_PACKAGES, type TopUpPackage, type VipPackageId } from '../data/topupPackages';
import { TOOLS } from '../data/toolsCatalog';
import { AutoDismissAlert } from './AutoDismissAlert';
import { DEVELOPER } from '../data/developer';
import { readImageFileOriginalDataUrl } from '../utils/imageUpload';
import { formatFetchError, safeFetch } from '../lib/safeFetch';

export interface TopUpOrderItem {
  id: string;
  email: string;
  name: string;
  username?: string;
  packageId: VipPackageId;
  packageName: string;
  limitAmount: number;
  priceIdr: number;
  paymentMethod: 'seabank' | 'qris';
  senderName: string;
  note: string;
  proofImage?: string;
  status: 'pending' | 'approved' | 'rejected';
  queueNumber?: number | null;
  createdAt: string;
  processedAt?: string;
}

interface TopUpViewProps {
  authHeader: string;
  isAdmin: boolean;
  isVip: boolean;
  vipAlightMotion?: boolean;
  vipCapcut?: boolean;
  vipAlightMotionExpiresAt?: number | null;
  vipCapcutExpiresAt?: number | null;
  vipLabel?: string;
  vipExpiresAt?: number | null;
  onOpenChat: () => void;
  onOpenAbout: () => void;
}

export function TopUpView({
  authHeader,
  isAdmin,
  isVip,
  vipAlightMotion = false,
  vipCapcut = false,
  vipAlightMotionExpiresAt,
  vipCapcutExpiresAt,
  vipLabel,
  onOpenChat,
  onOpenAbout,
}: TopUpViewProps) {
  const [selectedPkg, setSelectedPkg] = useState<TopUpPackage | null>(null);
  const [selectedMethod, setSelectedMethod] = useState<'seabank' | 'qris' | null>(null);
  const [senderName, setSenderName] = useState('');
  const [note, setNote] = useState('');
  const [proofImage, setProofImage] = useState<string>('');
  const [proofName, setProofName] = useState<string>('');
  const [compressingProof, setCompressingProof] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [copiedRek, setCopiedRek] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [orders, setOrders] = useState<TopUpOrderItem[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);

  const paymentSectionRef = useRef<HTMLElement | null>(null);
  const methodDetailRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const buildHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { 'X-Requested-With': 'GalaxyHub' };
    if (authHeader) h.Authorization = authHeader;
    return h;
  }, [authHeader]);

  const loadOrders = useCallback(async () => {
    setLoadingOrders(true);
    try {
      const resp = await safeFetch(
        '/api/topup/orders',
        {
          credentials: 'same-origin',
          headers: buildHeaders(),
        },
        {
          timeoutMs: 12000,
          retries: 2,
        }
      );
      if (!resp.ok) return;
      const data = await resp.json();
      if (Array.isArray(data.orders)) {
        setOrders(data.orders as TopUpOrderItem[]);
      }
      if (typeof data.cooldownUntil === 'number' && data.cooldownUntil > Date.now()) {
        setCooldownUntil(data.cooldownUntil);
      } else {
        setCooldownUntil(null);
      }
    } catch {
      // Ignore transient network error
    } finally {
      setLoadingOrders(false);
    }
  }, [buildHeaders]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (!cooldownUntil) return;
    const t = window.setInterval(() => {
      const cur = Date.now();
      setNowTs(cur);
      if (cur >= cooldownUntil) {
        setCooldownUntil(null);
      }
    }, 30_000);
    return () => window.clearInterval(t);
  }, [cooldownUntil]);

  const remainingCooldownMs =
    !isAdmin && cooldownUntil ? Math.max(0, cooldownUntil - nowTs) : 0;
  const isCoolingDown = remainingCooldownMs > 0;

  const formatCooldownRemaining = (ms: number) => {
    const totalMin = Math.max(1, Math.ceil(ms / 60_000));
    const hours = Math.floor(totalMin / 60);
    const mins = totalMin % 60;
    if (hours > 0 && mins > 0) return `${hours} jam ${mins} menit`;
    if (hours > 0) return `${hours} jam`;
    return `${mins} menit`;
  };

  const handleSelectPackage = (pkg: TopUpPackage) => {
    if (isCoolingDown) {
      setBanner({
        type: 'err',
        text: `Anda sudah mengirim konfirmasi pembayaran. Harap tunggu ${formatCooldownRemaining(remainingCooldownMs)} lagi sebelum mengirim ulang.`,
      });
      return;
    }
    setSelectedPkg(pkg);
    setSelectedMethod(null);
    setBanner(null);
    window.setTimeout(() => {
      paymentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const handleSelectMethod = (method: 'seabank' | 'qris') => {
    if (isCoolingDown) {
      setBanner({
        type: 'err',
        text: `Anda sudah mengirim konfirmasi pembayaran. Harap tunggu ${formatCooldownRemaining(remainingCooldownMs)} lagi sebelum mengirim ulang.`,
      });
      return;
    }
    setSelectedMethod(method);
    setBanner(null);
    window.setTimeout(() => {
      methodDetailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 120);
  };

  const handleCopyRek = () => {
    navigator.clipboard?.writeText(PAYMENT_METHODS.seabank.accountNumber).catch(() => {});
    setCopiedRek(true);
    window.setTimeout(() => setCopiedRek(false), 1800);
  };

  const handleProofFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBanner(null);
    setCompressingProof(true);
    try {
      const dataUrl = await readImageFileOriginalDataUrl(file);
      setProofImage(dataUrl);
      setProofName(file.name);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memproses foto bukti transaksi.',
      });
    } finally {
      setCompressingProof(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    if (!selectedPkg || !selectedMethod) {
      setBanner({ type: 'err', text: 'Pilih paket dan metode pembayaran terlebih dahulu.' });
      return;
    }
    if (!senderName.trim()) {
      setBanner({ type: 'err', text: 'Masukkan nama pemilik rekening / e-wallet pengirim.' });
      return;
    }
    if (!proofImage) {
      setBanner({
        type: 'err',
        text: 'Foto bukti transaksi berhasil WAJIB diunggah sebelum mengirim konfirmasi.',
      });
      return;
    }
    setSubmitting(true);
    try {
      const resp = await safeFetch(
        '/api/topup/orders',
        {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            ...buildHeaders(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            packageId: selectedPkg.id,
            paymentMethod: selectedMethod,
            senderName: senderName.trim(),
            note: note.trim(),
            proofImage,
          }),
        },
        {
          timeoutMs: 25000,
          retries: 0,
        }
      );
      if (resp.status === 413) {
        setBanner({
          type: 'err',
          text: 'Ukuran foto bukti terlalu besar. Coba screenshot lain atau ulangi unggah.',
        });
        return;
      }
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        if (resp.status === 429 && typeof data.cooldownUntil === 'number') {
          setCooldownUntil(data.cooldownUntil);
          setSelectedMethod(null);
          setSelectedPkg(null);
        }
        setBanner({ type: 'err', text: data.error || 'Gagal mengirim konfirmasi Upgrade VIP.' });
        return;
      }
      const methodLabel = selectedMethod === 'qris' ? 'QRIS' : 'SeaBank';
      const sentPkgName = selectedPkg.name;
      const sentPriceLabel = selectedPkg.priceLabel;
      setSenderName('');
      setNote('');
      setProofImage('');
      setProofName('');
      // Collapse confirmation form & selection immediately after success to prevent duplicate spam
      setSelectedMethod(null);
      setSelectedPkg(null);
      if (!isAdmin) {
        const nextAllowed =
          typeof data.cooldownUntil === 'number'
            ? data.cooldownUntil
            : Date.now() + 24 * 60 * 60 * 1000;
        setCooldownUntil(nextAllowed);
        setNowTs(Date.now());
      }
      const qNum = typeof data.queueNumber === 'number' ? data.queueNumber : null;
      const qTotal = typeof data.totalPendingQueue === 'number' ? data.totalPendingQueue : null;
      const qSuffix = qNum
        ? ` Nomor Antrian Anda: #${qNum}${qTotal ? ` dari ${qTotal}` : ''}.`
        : '';
      setBanner({
        type: 'ok',
        text: `Konfirmasi ${sentPkgName} (${sentPriceLabel}) via ${methodLabel} sudah masuk ke Admin!${qSuffix} Form otomatis ditutup — Anda dapat mengirim ulang setelah 24 jam.`,
      });
      loadOrders();
    } catch (err) {
      setBanner({
        type: 'err',
        text: formatFetchError(err, 'Gagal terhubung ke server. Periksa koneksi internet Anda.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const formatDateShort = (ts?: number | null) => {
    if (!ts) return '';
    try {
      return new Date(ts).toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return '';
    }
  };

  const hasAnyVip = isAdmin || isVip || vipAlightMotion || vipCapcut;
  const isPermanentVip =
    isAdmin ||
    Boolean(vipAlightMotion && vipAlightMotionExpiresAt === null) ||
    Boolean(vipCapcut && vipCapcutExpiresAt === null) ||
    vipLabel?.toLowerCase().includes('permanen');
  const vipSummaryLine = isAdmin
    ? 'Akses Penuh Pemilik'
    : !hasAnyVip
      ? 'Akses Terkunci · Upgrade VIP'
      : isPermanentVip
        ? 'Paket VIP Permanen · Aktif Selamanya'
        : vipAlightMotion && typeof vipAlightMotionExpiresAt === 'number'
          ? `Paket VIP Mingguan s/d ${formatDateShort(vipAlightMotionExpiresAt)}`
          : vipCapcut && typeof vipCapcutExpiresAt === 'number'
            ? `Paket VIP Mingguan s/d ${formatDateShort(vipCapcutExpiresAt)}`
            : 'VIP Aktif';

  const renderConfirmationForm = (method: 'seabank' | 'qris') => {
    if (!selectedPkg) return null;
    const isQris = method === 'qris';
    return (
      <form
        onSubmit={handleSubmitOrder}
        className="manga-panel bg-[#FFFFFF] dark:bg-[#12151B] p-5 sm:p-6 space-y-4"
      >
        <div className="border-b-2 border-[#0A0A0A] dark:border-[#2E3646] pb-3 space-y-1">
          <h3 className="font-display text-lg sm:text-xl text-[#0A0A0A] dark:text-[#E6E9EF]">
            {isQris ? 'Kirim Konfirmasi Transfer QRIS' : 'Kirim Konfirmasi Transfer Manual'}
          </h3>
          <p className="text-xs text-[#52504A] dark:text-[#8B95A7] font-medium leading-relaxed">
            {isQris ? (
              <>
                Jika sudah berhasil transfer QRIS sebesar <strong>{selectedPkg.priceLabel}</strong>, wajib unggah screenshot bukti berhasil agar Admin mengaktifkan <strong>{selectedPkg.name}</strong> ({selectedPkg.durationLabel}).
              </>
            ) : (
              <>
                Setelah transfer tepat sebesar <strong>{selectedPkg.priceLabel}</strong> ke SeaBank <strong>{PAYMENT_METHODS.seabank.accountNumber}</strong>, wajib unggah foto bukti transfer berhasil agar Admin segera mengaktifkan <strong>{selectedPkg.name}</strong> ({selectedPkg.durationLabel}).
              </>
            )}
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={`topup-sender-${method}`}
            className="font-mono text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF] block uppercase"
          >
            Nama Pemilik Rekening / E-Wallet Pengirim *
          </label>
          <input
            id={`topup-sender-${method}`}
            type="text"
            required
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            placeholder="Contoh: Budi Santoso (SeaBank / DANA / BCA / GoPay)"
            className="manga-input w-full px-3.5 py-2.5 text-sm font-medium"
          />
        </div>

        {/* Mandatory Proof Photo Upload */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="font-mono text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF] uppercase inline-flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-[#0077FF] dark:text-[#38BDF8]" />
              <span>Bukti Foto Transaksi Berhasil *</span>
            </label>
            <span className="px-2 py-0.5 bg-[#0077FF] text-white font-mono text-[9px] font-bold">
              WAJIB
            </span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleProofFileChange}
            className="hidden"
          />

          {proofImage ? (
            <div className="border-[3px] border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] p-3 flex flex-col sm:flex-row sm:items-center gap-3 shadow-[3px_3px_0px_#0F7B53]">
              <button
                type="button"
                onClick={() => setLightboxImg(proofImage)}
                className="relative group w-24 h-24 shrink-0 border-2 border-[#0A0A0A] dark:border-[#2E3646] overflow-hidden cursor-pointer bg-[#FFFFFF] dark:bg-[#12151B]"
                title="Klik untuk memperbesar"
              >
                <img src={proofImage} alt="Bukti transfer" className="w-full h-full object-cover" />
                <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                  <ZoomIn className="w-5 h-5" />
                </span>
              </button>
              <div className="flex-1 min-w-0 space-y-1">
                <div className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#0F7B53] dark:text-[#34D399]">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Foto bukti siap dikirim</span>
                </div>
                <div className="font-mono text-[11px] text-[#52504A] dark:text-[#8B95A7] break-all">
                  {proofName || 'bukti-transaksi.jpg'}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="manga-btn-paper px-3 py-1 text-[11px] cursor-pointer"
                  >
                    Ganti Foto
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProofImage('');
                      setProofName('');
                    }}
                    className="px-3 py-1 bg-white dark:bg-[#12151B] text-[#0077FF] dark:text-[#38BDF8] border-2 border-[#0A0A0A] dark:border-[#2E3646] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-[#0077FF] hover:text-white transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={compressingProof}
              onClick={() => fileInputRef.current?.click()}
              className="w-full border-[2.5px] border-dashed border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] hover:bg-[#ECEAE3] dark:hover:bg-[#232935] p-5 flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-colors"
            >
              {compressingProof ? (
                <>
                  <Loader2 className="w-6 h-6 animate-spin text-[#0077FF] dark:text-[#38BDF8]" />
                  <span className="font-mono text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                    Memuat foto bukti HD...
                  </span>
                </>
              ) : (
                <>
                  <div className="w-11 h-11 bg-[#FFFFFF] dark:bg-[#12151B] border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[3px_3px_0px_#0077FF] flex items-center justify-center">
                    <ImagePlus className="w-5 h-5 text-[#0A0A0A] dark:text-[#E6E9EF]" />
                  </div>
                  <div className="font-display text-sm text-[#0A0A0A] dark:text-[#E6E9EF]">
                    Klik untuk Unggah Screenshot Bukti Berhasil
                  </div>
                  <div className="font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7]">
                    JPG / PNG / WebP · Kualitas asli HD (tanpa dikompres, maks 8 MB)
                  </div>
                </>
              )}
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={`topup-note-${method}`}
            className="font-mono text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF] block uppercase"
          >
            Catatan / Jam Transfer (Opsional)
          </label>
          <textarea
            id={`topup-note-${method}`}
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Contoh: Transfer pukul 14:20 WIB, mohon cepat diproses min!"
            className="manga-input w-full px-3.5 py-2.5 text-sm font-medium resize-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || compressingProof}
          className="w-full manga-btn-crimson py-3 text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <CheckCircle2 className="w-4 h-4" />
          )}
          <span>
            {submitting
              ? 'Memproses Konfirmasi...'
              : isQris
                ? `Konfirmasi Pembayaran QRIS (${selectedPkg.priceLabel})`
                : 'Konfirmasi Pembayaran'}
          </span>
        </button>

        {/* Direct Proof Channels: Live Chat & Telegram */}
        <div className="pt-2 border-t-2 border-dashed border-[#0A0A0A]/25 dark:border-[#2E3646]/25 space-y-2">
          <div className="font-mono text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7] uppercase text-center">
            Atau kirim gambar bukti langsung ke Admin via:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenChat}
              className="manga-btn-ink py-2.5 px-3 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#19C37D]" />
              <span>Kirim Gambar Via Live Chat</span>
            </button>
            <a
              href={DEVELOPER.telegram}
              target="_blank"
              rel="noopener noreferrer"
              className="manga-btn-paper py-2.5 px-3 text-xs inline-flex items-center justify-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5 text-[#1D9BF0]" />
              <span>Kirim Gambar Via Telegram</span>
              <ExternalLink className="w-3 h-3 opacity-60" />
            </a>
          </div>
        </div>
      </form>
    );
  };

  return (
    <div className="space-y-9 min-w-0">
      {banner && (
        <div className="fixed top-4 inset-x-3 sm:left-1/2 sm:-translate-x-1/2 sm:inset-x-auto sm:w-full sm:max-w-lg z-[80] shadow-[6px_6px_0px_#05070A]">
          <AutoDismissAlert
            show={Boolean(banner)}
            messageKey={banner?.text}
            variant={banner?.type === 'ok' ? 'ok' : 'err'}
            prominent
            icon={
              banner?.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0" />
              )
            }
            onDismiss={() => setBanner(null)}
          >
            {banner?.text}
          </AutoDismissAlert>
        </div>
      )}

      {/* Bold Manga Hero Header */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="manga-crop-panel manga-speedlines border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[4px_4px_0px_#0077FF] dark:shadow-[4px_4px_0px_#0077FF] sm:shadow-[8px_8px_0px_#0077FF] bg-[#FFFFFF] dark:bg-[#12151B] overflow-hidden mr-[4px] sm:mr-0"
      >
        <div className="p-5 sm:p-8 screentone-light bg-[#FAF8F3] dark:bg-[#0B0D10] grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-center">
          <div className="lg:col-span-7 space-y-2.5">
            <div className="flex flex-wrap items-center gap-x-2 font-mono text-xs font-semibold text-[#52504A] dark:text-[#8B95A7]">
              <span className="text-[#0077FF] dark:text-[#38BDF8]">Upgrade VIP</span>
              <span aria-hidden="true">·</span>
              <span>Akses Fitur Premium</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl text-[#0A0A0A] dark:text-[#E6E9EF] leading-[1.08]">
              Upgrade VIP WahyuDev Tools
            </h1>
            <p className="text-xs sm:text-sm text-[#35332E] dark:text-[#C2C8D4] leading-relaxed font-medium max-w-2xl">
              Seluruh <strong>{TOOLS.length} tools web WahyuDev Tools</strong> kini khusus untuk akun <strong>Akses Vip / Centang Biru</strong>. Pilih <strong>Paket VIP Mingguan</strong> (7 Hari, otomatis terhapus saat masa habis) atau <strong>Paket VIP Permanen</strong> (Rp 20.850, aktif selamanya tanpa kadaluarsa) untuk membuka semuanya!
            </p>
          </div>

          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-3">
            <motion.div
              whileHover={{ y: -2 }}
              className="bg-[#0A0A0A] text-[#FAF8F3] border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[4px_4px_0px_#0077FF] p-4 space-y-1.5"
            >
              <div className="font-mono text-[10px] font-bold text-[#38BDF8] flex items-center gap-1">
                <Crown className="w-3.5 h-3.5" />
                <span>STATUS AKUN</span>
              </div>
              <div className="font-display text-lg sm:text-xl text-white leading-tight">
                {isAdmin
                  ? 'VIP Owner'
                  : hasAnyVip
                    ? vipLabel || 'VIP AKTIF'
                    : 'BELUM VIP'}
              </div>
              <div className="font-mono text-[10px] text-[#DCDAD2] leading-snug">
                {vipSummaryLine}
              </div>
            </motion.div>

            <motion.div
              whileHover={{ y: -2 }}
              className="bg-[#FFFFFF] dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF] border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[4px_4px_0px_#0A0A0A] dark:shadow-[4px_4px_0px_#05070A] p-4 space-y-1.5"
            >
              <div className="font-mono text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7]">
                AKSES TOOLS
              </div>
              <div className="font-mono text-lg sm:text-xl font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                {hasAnyVip ? 'AKSES VIP' : 'TERKUNCI'}
              </div>
              <div className="font-mono text-[10px] text-[#0F7B53] dark:text-[#34D399] font-bold leading-snug tabular-nums">
                {TOOLS.length} tools web · Khusus VIP / Centang Biru
              </div>
            </motion.div>
          </div>
        </div>
      </motion.section>

      {/* Step 1: 2 Manga Pricing Cards (Paket VIP Mingguan & Paket VIP Permanen) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-[3px] border-[#0A0A0A] dark:border-[#2E3646] pb-3">
          <h2 className="font-display text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">1. Pilih Paket VIP</h2>
          <span className="font-mono text-xs font-bold text-[#0077FF] dark:text-[#38BDF8]">
            MINGGUAN ATAU PERMANEN
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-4xl">
          {TOPUP_PACKAGES.map((pkg, idx) => {
            const active = selectedPkg?.id === pkg.id;
            const isPermCard = pkg.durationDays === 0;
            const platformActive =
              isAdmin ||
              (isPermCard
                ? isPermanentVip
                : vipAlightMotion && !isPermanentVip && typeof vipAlightMotionExpiresAt === 'number' && vipAlightMotionExpiresAt > Date.now());
            const platformExp =
              !isPermCard && typeof vipAlightMotionExpiresAt === 'number'
                ? vipAlightMotionExpiresAt
                : null;
            return (
              <motion.button
                key={pkg.id}
                type="button"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 440, damping: 34, delay: idx * 0.03 }}
                whileHover={{ y: -4, transition: { duration: 0.11 } }}
                whileTap={{ scale: 0.97 }}
                onClick={() => handleSelectPackage(pkg)}
                className={`manga-crop-panel text-left border-[3px] border-[#0A0A0A] dark:border-[#2E3646] p-6 flex flex-col justify-between gap-5 transition-colors cursor-pointer relative ${
                  active
                    ? 'bg-[#0A0A0A] text-[#FAF8F3] shadow-[4px_4px_0px_#0077FF] sm:shadow-[8px_8px_0px_#0077FF] mr-[4px] sm:mr-0'
                    : pkg.highlight
                    ? 'bg-[#ECEAE3] dark:bg-[#181C24] screentone-light text-[#0A0A0A] dark:text-[#E6E9EF] shadow-[4px_4px_0px_#0077FF] sm:shadow-[6px_6px_0px_#0077FF] hover:bg-[#E4E1D7] dark:hover:bg-[#28303E] mr-[4px] sm:mr-0'
                    : 'bg-[#FFFFFF] dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF] shadow-[4px_4px_0px_#0A0A0A] dark:shadow-[4px_4px_0px_#05070A] sm:shadow-[6px_6px_0px_#0A0A0A] hover:bg-[#FAF8F3] dark:hover:bg-[#1E232D] mr-[4px] sm:mr-0'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-[10px] font-bold px-2.5 py-0.5 border-2 border-[#0A0A0A] dark:border-[#2E3646] ${
                        active || pkg.highlight
                          ? 'bg-[#0077FF] text-white'
                          : 'bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0A0A0A] dark:text-[#E6E9EF]'
                      }`}
                    >
                      {pkg.tag}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(platformActive || (!isPermCard && isPermanentVip)) && (
                        <span className="font-mono text-[9px] font-bold px-2 py-0.5 bg-[#0077FF] text-white border border-[#0A0A0A] dark:border-[#2E3646]">
                          {isAdmin
                            ? 'OWNER'
                            : isPermanentVip
                              ? isPermCard
                                ? 'PERMANEN'
                                : 'SUDAH PERMANEN'
                              : platformExp
                                ? `AKTIF S/D ${formatDateShort(platformExp)}`
                                : 'AKTIF'}
                        </span>
                      )}
                      {active && <CheckCircle2 className="w-5 h-5 text-[#38BDF8] shrink-0" />}
                    </div>
                  </div>

                  <div>
                    <div className="font-display text-2xl leading-tight">{pkg.name}</div>
                    <div
                      className={`font-mono text-xs font-bold mt-1 ${
                        active ? 'text-[#38BDF8]' : 'text-[#0077FF] dark:text-[#38BDF8]'
                      }`}
                    >
                      {pkg.durationLabel}
                    </div>
                  </div>

                  <div className="pt-2 border-t-2 border-current/20">
                    <div className="font-mono text-3xl font-bold tabular-nums">
                      {pkg.priceLabel}
                    </div>
                  </div>

                  <ul className="space-y-1.5 text-xs pt-1">
                    {pkg.perks.map((perk) => (
                      <li key={perk} className="flex items-start gap-2 leading-snug">
                        <Check
                          className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                            active ? 'text-[#4ADE80]' : 'text-[#0F7B53] dark:text-[#34D399]'
                          }`}
                        />
                        <span className={active ? 'text-[#DCDAD2]' : 'text-[#35332E] dark:text-[#C2C8D4]'}>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div
                  className={`w-full text-center py-2.5 font-display text-xs border-2 border-[#0A0A0A] dark:border-[#2E3646] ${
                    active ? 'bg-[#0077FF] text-white' : 'bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0A0A0A] dark:text-[#E6E9EF]'
                  }`}
                >
                  {active ? 'PAKET DIPILIH · LANJUT KE PEMBAYARAN ↓' : 'PILIH PAKET INI'}
                </div>
              </motion.button>
            );
          })}
        </div>
      </section>

      {/* Step 2: Payment Method Selector (Details stay HIDDEN until user clicks SeaBank or QRIS!) */}
      <section ref={paymentSectionRef} className="space-y-4 scroll-mt-28">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b-[3px] border-[#0A0A0A] dark:border-[#2E3646] pb-3">
          <h2 className="font-display text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">2. Metode Pembayaran</h2>
          {selectedPkg ? (
            <span className="font-mono text-xs font-bold text-[#0F7B53] dark:text-[#34D399]">
              {selectedPkg.name} · {selectedPkg.priceLabel} ({selectedPkg.durationLabel})
            </span>
          ) : (
            <span className="font-mono text-xs font-bold text-[#52504A] dark:text-[#8B95A7]">
              Pilih paket di langkah 1 dulu
            </span>
          )}
        </div>

        <AnimatePresence mode="wait">
          {isCoolingDown ? (
            <motion.div
              key="cooldown-lock"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="manga-panel bg-[#131720] border-[#34D399]/60 p-6 text-center space-y-2.5"
            >
              <div className="inline-flex items-center gap-2 font-mono text-xs font-bold text-[#34D399]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>KONFIRMASI SUDAH TERKIRIM KE ADMIN</span>
              </div>
              <div className="font-display text-lg text-[#E4E8F0]">
                Tunggu {formatCooldownRemaining(remainingCooldownMs)} Lagi
              </div>
              {(() => {
                const activePending = orders.find((o) => o.status === 'pending' && typeof o.queueNumber === 'number');
                if (!activePending?.queueNumber) return null;
                return (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#0F7B53] text-white border-2 border-white/30 font-mono text-xs font-bold tabular-nums">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>Nomor Antrian Verifikasi Anda: #{activePending.queueNumber}</span>
                  </div>
                );
              })()}
              <p className="text-xs text-[#8993A6] font-medium max-w-lg mx-auto leading-relaxed">
                Demi mencegah duplikat di inbox Admin, konfirmasi pembayaran hanya bisa dikirim <strong>1x setiap 24 jam</strong>. Pesanan Anda sudah tersimpan dan tampil pada Riwayat Konfirmasi di bawah.
              </p>
            </motion.div>
          ) : !selectedPkg ? (
            <motion.div
              key="no-pkg"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="manga-panel bg-[#FAF8F3] dark:bg-[#0B0D10] screentone-light p-6 text-center space-y-2"
            >
              <div className="font-display text-base text-[#0A0A0A] dark:text-[#E6E9EF]">
                Silakan klik salah satu paket di atas terlebih dahulu
              </div>
              <p className="text-xs text-[#52504A] dark:text-[#8B95A7] font-medium">
                Setelah memilih paket, halaman otomatis mengarah ke sini untuk memilih metode <strong>Manual SeaBank</strong> atau <strong>Otomatis QRIS</strong>.
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="method-picker"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="space-y-5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <motion.button
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.985 }}
                  onClick={() => handleSelectMethod('seabank')}
                  className={`p-4 border-[3px] border-[#0A0A0A] dark:border-[#2E3646] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                    selectedMethod === 'seabank'
                      ? 'bg-[#0A0A0A] text-[#FAF8F3] shadow-[4px_4px_0px_#0077FF] sm:shadow-[6px_6px_0px_#0077FF] mr-[4px] sm:mr-0'
                      : 'bg-[#FFFFFF] dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] sm:shadow-[4px_4px_0px_#0A0A0A] hover:bg-[#FAF8F3] dark:hover:bg-[#1E232D] mr-[4px] sm:mr-0'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 bg-[#FF6A00] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] flex items-center justify-center shrink-0">
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-base leading-tight">Manual SeaBank</div>
                      <div
                        className={`font-mono text-[11px] break-words ${
                          selectedMethod === 'seabank'
                            ? 'text-[#19C37D]'
                            : 'text-[#0F7B53] dark:text-[#34D399] font-bold'
                        }`}
                      >
                        AKTIF · Klik untuk lihat rekening
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 bg-[#0F7B53] text-white font-mono text-[10px] font-bold border border-[#0A0A0A] dark:border-[#2E3646] shrink-0">
                    {selectedMethod === 'seabank' ? 'DIPILIH' : 'READY'}
                  </span>
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.985 }}
                  onClick={() => handleSelectMethod('qris')}
                  className={`p-4 border-[3px] border-[#0A0A0A] dark:border-[#2E3646] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                    selectedMethod === 'qris'
                      ? 'bg-[#0A0A0A] text-[#FAF8F3] shadow-[4px_4px_0px_#0077FF] sm:shadow-[6px_6px_0px_#0077FF] mr-[4px] sm:mr-0'
                      : 'bg-[#ECEAE3] dark:bg-[#181C24] text-[#0A0A0A] dark:text-[#E6E9EF] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] sm:shadow-[4px_4px_0px_#0A0A0A] hover:bg-[#FAF8F3] dark:hover:bg-[#1E232D] mr-[4px] sm:mr-0'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 bg-[#0077FF] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] flex items-center justify-center shrink-0">
                      <QrCode className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-base leading-tight">Otomatis QRIS 24 Jam</div>
                      <div
                        className={`font-mono text-[11px] break-words ${
                          selectedMethod === 'qris'
                            ? 'text-[#38BDF8]'
                            : 'text-[#0077FF] dark:text-[#38BDF8] font-bold'
                        }`}
                      >
                        Maintenance · Klik untuk detail
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 bg-[#0077FF] text-white font-mono text-[10px] font-bold border border-[#0A0A0A] dark:border-[#2E3646] shrink-0">
                    {selectedMethod === 'qris' ? 'DIPILIH' : 'MT'}
                  </span>
                </motion.button>
              </div>

              {!selectedMethod && (
                <div className="border-2 border-dashed border-[#0A0A0A] dark:border-[#2E3646] bg-[#FFFFFF] dark:bg-[#12151B] px-4 py-3 text-center font-mono text-xs font-bold text-[#52504A] dark:text-[#8B95A7]">
                  ↑ Klik salah satu tombol metode pembayaran di atas untuk menampilkan detail rekening / QRIS &amp; formulir bukti transfer.
                </div>
              )}

              <div ref={methodDetailRef} className="scroll-mt-28">
                <AnimatePresence mode="wait">
                  {selectedMethod === 'seabank' && (
                    <motion.div
                      key="detail-seabank"
                      initial={{ opacity: 0, y: 14, scale: 0.99 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.22 }}
                      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
                    >
                      {/* SeaBank Transfer Ticket Card */}
                      <div className="lg:col-span-5 manga-panel-ink p-6 space-y-5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#38BDF8]">
                            REKENING RESMI SEABANK
                          </span>
                          <span className="px-2 py-0.5 bg-[#0F7B53] text-white font-mono text-[10px] font-bold">
                            MANUAL
                          </span>
                        </div>

                        <div className="bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0A0A0A] dark:text-[#E6E9EF] border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[4px_4px_0px_#0077FF] p-4 space-y-3">
                          <div>
                            <div className="font-mono text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7]">
                              BANK TUJUAN
                            </div>
                            <div className="font-display text-xl">
                              {PAYMENT_METHODS.seabank.bankName}
                            </div>
                          </div>

                          <div>
                            <div className="font-mono text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7]">
                              NOMOR REKENING
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-1">
                              <code className="font-mono text-xl sm:text-2xl font-bold tracking-wider text-[#0A0A0A] dark:text-[#E6E9EF]">
                                {PAYMENT_METHODS.seabank.accountNumber}
                              </code>
                              <button
                                type="button"
                                onClick={handleCopyRek}
                                className="manga-btn-ink px-3 py-1.5 text-[11px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                              >
                                {copiedRek ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>{copiedRek ? 'Disalin' : 'Salin'}</span>
                              </button>
                            </div>
                          </div>

                          <div className="pt-2 border-t-2 border-dashed border-[#0A0A0A]/30 dark:border-[#2E3646]/30">
                            <div className="font-mono text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7]">
                              REKENING PENERIMA (ADMIN)
                            </div>
                            <div className="font-display text-lg text-[#0A0A0A] dark:text-[#E6E9EF]">
                              {PAYMENT_METHODS.seabank.accountHolder}
                            </div>
                          </div>
                        </div>

                        <div className="bg-white/10 border border-white/25 p-3.5 space-y-1 font-mono text-xs">
                          <div className="flex justify-between">
                            <span className="text-[#DCDAD2]">Paket:</span>
                            <span className="font-bold text-white">{selectedPkg.name}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#DCDAD2]">Masa Aktif:</span>
                            <span className="font-bold text-[#19C37D]">
                              {selectedPkg.durationLabel}
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-white/20 pt-1.5 mt-1.5">
                            <span className="text-[#DCDAD2]">Total Transfer:</span>
                            <span className="font-bold text-base text-[#38BDF8]">
                              {selectedPkg.priceLabel}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* SeaBank Mandatory Proof Confirmation Form */}
                      <div className="lg:col-span-7">{renderConfirmationForm('seabank')}</div>
                    </motion.div>
                  )}

                  {selectedMethod === 'qris' && (
                    <motion.div
                      key="detail-qris"
                      initial={{ opacity: 0, y: 14, scale: 0.99 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.22 }}
                      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
                    >
                      {/* Honest QRIS Maintenance Notice */}
                      <div className="lg:col-span-5 manga-panel bg-[#FFFFFF] dark:bg-[#12151B] p-6 text-center space-y-4 screentone-light">
                        <div className="w-14 h-14 mx-auto bg-[#0077FF] text-white border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[4px_4px_0px_#0A0A0A] dark:shadow-[4px_4px_0px_#05070A] flex items-center justify-center">
                          <Wrench className="w-7 h-7" />
                        </div>
                        <div className="space-y-1.5">
                          <p className="font-mono text-xs font-semibold text-[#0077FF] dark:text-[#38BDF8]">
                            Sedang Pemeliharaan
                          </p>
                          <h3 className="font-display text-xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                            QRIS Otomatis 24 Jam Sedang Perbaikan
                          </h3>
                          <p className="text-xs text-[#35332E] dark:text-[#C2C8D4] leading-relaxed font-medium">
                            Scan QRIS otomatis sedang dalam tahap pemeliharaan. Untuk transfer baru, silakan gunakan <strong>Manual SeaBank</strong>. Jika Anda sudah terlanjur transfer via QRIS manual dari Admin, unggah foto bukti di formulir sebelah kanan.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSelectMethod('seabank')}
                            className="manga-btn-ink px-4 py-2 text-xs cursor-pointer"
                          >
                            Pindah ke SeaBank
                          </button>
                          <button
                            type="button"
                            onClick={onOpenAbout}
                            className="manga-btn-paper px-4 py-2 text-xs cursor-pointer"
                          >
                            Hubungi Admin
                          </button>
                        </div>
                      </div>

                      {/* QRIS Mandatory Proof Confirmation Form */}
                      <div className="lg:col-span-7">{renderConfirmationForm('qris')}</div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Order History */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">
          {isAdmin ? 'Semua Riwayat Pesanan VIP' : 'Riwayat Upgrade VIP Anda'}
        </h2>
        <div className="manga-panel overflow-hidden">
          {loadingOrders ? (
            <div className="p-8 text-center font-mono text-xs font-bold flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#0077FF] dark:text-[#38BDF8]" />
              <span>Memuat riwayat pesanan...</span>
            </div>
          ) : orders.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#52504A] dark:text-[#8B95A7] font-medium bg-[#FFFFFF] dark:bg-[#12151B]">
              Belum ada riwayat konfirmasi Upgrade VIP. Pilih paket di atas untuk menikmati akses prioritas WahyuDev Tools.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#0A0A0A] text-[#FAF8F3] font-mono border-b-2 border-[#0A0A0A] dark:border-[#2E3646]">
                  <tr>
                    <th className="py-3 px-4 text-left">PAKET VIP</th>
                    <th className="py-3 px-4 text-left">PENGIRIM</th>
                    <th className="py-3 px-4 text-left">BUKTI</th>
                    <th className="py-3 px-4 text-left">DURASI</th>
                    <th className="py-3 px-4 text-left">STATUS</th>
                    <th className="py-3 px-4 text-right">WAKTU</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0A0A0A]/15 dark:divide-[#2E3646]/15 bg-[#FFFFFF] dark:bg-[#12151B]">
                  {orders.map((o) => {
                    const pkgMeta = TOPUP_PACKAGES.find((p) => p.id === o.packageId);
                    return (
                    <tr key={o.id} className="hover:bg-[#FAF8F3] dark:hover:bg-[#1E232D] transition-colors">
                      <td className="py-3 px-4 font-bold text-[#0A0A0A] dark:text-[#E6E9EF] whitespace-nowrap">
                        {pkgMeta?.name || o.packageName}
                        <div className="font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7]">
                          Rp {o.priceIdr.toLocaleString('id-ID')} · {o.paymentMethod === 'qris' ? 'QRIS' : 'SeaBank'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#35332E] dark:text-[#C2C8D4] whitespace-nowrap">
                        <div className="font-bold text-[#E4E8F0]">
                          {o.name || o.senderName}
                          {o.username ? (
                            <span className="ml-1 font-mono text-[10px] text-[#1D9BF0]">@{o.username}</span>
                          ) : null}
                        </div>
                        <div className="font-mono text-[10px] text-[#8B95A7]">
                          Rekening: {o.senderName}
                          {isAdmin ? ` · ${o.email}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {o.proofImage ? (
                          <button
                            type="button"
                            onClick={() => setLightboxImg(o.proofImage || null)}
                            className="w-11 h-11 border-2 border-[#0A0A0A] dark:border-[#2E3646] overflow-hidden cursor-pointer hover:shadow-[2px_2px_0px_#0077FF] transition-shadow block bg-[#FAF8F3] dark:bg-[#0B0D10]"
                            title="Lihat foto bukti"
                          >
                            <img
                              src={o.proofImage}
                              alt="Bukti Upgrade VIP"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ) : (
                          <span className="font-mono text-[10px] text-[#9E9B93]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-[#0F7B53] dark:text-[#34D399] whitespace-nowrap">
                        {pkgMeta?.durationLabel || 'VIP Aktif'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {o.status === 'approved' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0F7B53] text-white font-mono text-[10px] font-bold border border-[#0A0A0A] dark:border-[#2E3646]">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>DISETUJUI</span>
                          </span>
                        ) : o.status === 'rejected' ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0077FF] text-white font-mono text-[10px] font-bold border border-[#0A0A0A] dark:border-[#2E3646]">
                              <XCircle className="w-3 h-3" />
                              <span>DITOLAK</span>
                            </span>
                            <div className="font-mono text-[9px] text-[#38BDF8]">
                              Silakan konfirmasi ulang
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#ECEAE3] dark:bg-[#181C24] text-[#0A0A0A] dark:text-[#E6E9EF] font-mono text-[10px] font-bold border border-[#0A0A0A] dark:border-[#2E3646]">
                              <Clock className="w-3 h-3 text-[#0077FF] dark:text-[#38BDF8]" />
                              <span>MENUNGGU</span>
                            </span>
                            {typeof o.queueNumber === 'number' && (
                              <div className="font-mono text-[10px] font-bold text-[#0F7B53] dark:text-[#34D399] tabular-nums">
                                Antrian #{o.queueNumber}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[11px] text-[#52504A] dark:text-[#8B95A7] whitespace-nowrap">
                        {formatTime(o.createdAt)}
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

      {/* Proof Image Lightbox */}
      <AnimatePresence>
        {lightboxImg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            onClick={() => setLightboxImg(null)}
            className="fixed inset-0 z-50 bg-[#0A0A0A]/90 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Preview Bukti Transaksi"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.72 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-2xl max-h-[88vh] bg-[#FAF8F3] dark:bg-[#0B0D10] border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[8px_8px_0px_#0077FF] p-2 will-change-transform"
            >
              <button
                type="button"
                onClick={() => setLightboxImg(null)}
                aria-label="Tutup preview"
                className="absolute -top-3 -right-3 w-9 h-9 bg-[#0077FF] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] flex items-center justify-center cursor-pointer shadow-[2px_2px_0px_#0A0A0A] dark:shadow-[2px_2px_0px_#05070A]"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                src={lightboxImg}
                alt="Bukti Transaksi"
                className="max-h-[82vh] w-auto object-contain border border-[#0A0A0A] dark:border-[#2E3646]"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
