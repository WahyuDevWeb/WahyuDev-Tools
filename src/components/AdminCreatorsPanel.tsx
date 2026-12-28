import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { type TrackedCreator } from '../data/videoTemplates';
import { AutoDismissAlert } from './AutoDismissAlert';

interface AdminCreatorsPanelProps {
  authHeader: string;
  onChanged?: () => void;
}

export function AdminCreatorsPanel({ authHeader, onChanged }: AdminCreatorsPanelProps) {
  const [creators, setCreators] = useState<TrackedCreator[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [bulkLinksById, setBulkLinksById] = useState<Record<string, string>>({});
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [applyingUpdates, setApplyingUpdates] = useState(false);
  const [pendingUpdateInfo, setPendingUpdateInfo] = useState<{
    pendingCount: number;
    items: Array<{ creatorName: string; platform: 'capcut' | 'alight-motion'; title: string; url: string }>;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [username, setUsername] = useState('');
  const [platform, setPlatform] = useState<'capcut' | 'alight-motion'>('capcut');
  const [linksText, setLinksText] = useState('');

  const buildHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { 'X-Requested-With': 'GalaxyHub' };
    if (authHeader) h.Authorization = authHeader;
    return h;
  }, [authHeader]);

  const loadCreators = useCallback(async () => {
    try {
      const resp = await fetch('/api/creators', { cache: 'no-store' });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && Array.isArray(data.creators)) {
        setCreators(data.creators as TrackedCreator[]);
      }
    } catch {
      // keep previous list on transient failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCreators();
  }, [loadCreators]);

  const handleAddCreator = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      setFeedback({ type: 'err', text: 'Masukkan @username atau link profil TikTok creator.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/admin/creators', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildHeaders(),
        },
        body: JSON.stringify({
          username: username.trim(),
          platform,
          linksText: linksText.trim(),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        setFeedback({ type: 'err', text: data?.error || 'Gagal menambahkan creator TikTok.' });
        return;
      }

      const imported = Number(data.importedCount || 0);
      const labelPlatform = platform === 'alight-motion' ? 'Alight Motion' : 'CapCut';
      if (imported > 0) {
        setFeedback({
          type: 'ok',
          text: `Creator ${data.creator.displayName} (${labelPlatform}) aktif & ${imported} template/preset langsung muncul untuk semua user.`,
        });
      } else if (data.discoveryBlocked) {
        setFeedback({
          type: 'ok',
          text: `Creator ${data.creator.displayName} (${labelPlatform}) berhasil ditambahkan. TikTok membatasi baca otomatis halaman profil — klik "Tambah Link Preset" di kartu creator untuk menempel banyak link sekaligus dan langsung tampil ke semua user.`,
        });
      } else {
        setFeedback({
          type: 'ok',
          text: `Creator ${data.creator.displayName} (${labelPlatform}) tersimpan & siap disinkronkan.`,
        });
      }

      setUsername('');
      setLinksText('');
      await loadCreators();
      onChanged?.();
    } catch {
      setFeedback({ type: 'err', text: 'Koneksi gagal saat menyimpan creator.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSyncCreatorLinks = async (creator: TrackedCreator, rawText?: string) => {
    setBusyId(creator.id);
    setFeedback(null);
    try {
      const resp = await fetch(`/api/admin/creators/${encodeURIComponent(creator.id)}/sync-links`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildHeaders(),
        },
        body: JSON.stringify({ linksText: (rawText || '').trim() }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        setFeedback({ type: 'err', text: data?.error || 'Gagal menyinkronkan link creator.' });
        return;
      }
      const imported = Number(data.importedCount || 0);
      const skipped = Number(data.skippedCount || 0);
      if (imported > 0) {
        setFeedback({
          type: 'ok',
          text: `${imported} preset/template baru dari ${creator.displayName} langsung tampil untuk semua user${skipped > 0 ? ` (${skipped} duplikat dilewati)` : ''}.`,
        });
        setBulkLinksById((prev) => ({ ...prev, [creator.id]: '' }));
        setExpandedId(null);
      } else if (data.discoveryBlocked) {
        setFeedback({
          type: 'err',
          text: `TikTok memblokir pembacaan profil otomatis untuk ${creator.displayName}. Tempel link video/CapCut/AM creator di kotak "Tambah Link Preset".`,
        });
      } else {
        setFeedback({
          type: 'ok',
          text: skipped > 0 ? `Semua link sudah ada di katalog (${skipped} duplikat dilewati).` : 'Tidak ada link baru ditemukan.',
        });
      }
      await loadCreators();
      onChanged?.();
    } catch {
      setFeedback({ type: 'err', text: 'Koneksi gagal saat sinkron link creator.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleCheckUpdates = async () => {
    setCheckingUpdates(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/creators/check-updates', {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        setFeedback({ type: 'err', text: data?.error || 'Gagal memeriksa update template/preset creator.' });
        return;
      }
      const pendingCount = Number(data.pendingCount || 0);
      const items = Array.isArray(data.pendingItems) ? data.pendingItems : [];
      if (pendingCount > 0) {
        setPendingUpdateInfo({ pendingCount, items });
        setFeedback({
          type: 'ok',
          text: `Terdeteksi ${pendingCount} template CapCut / preset Alight Motion baru dari creator! Klik "Update Sekarang" untuk langsung memasukkan semuanya ke web.`,
        });
      } else {
        setPendingUpdateInfo(null);
        const blocked = Array.isArray(data.blockedCreators) ? data.blockedCreators.length : 0;
        setFeedback({
          type: 'ok',
          text:
            blocked > 0
              ? `Semua project yang terbaca sudah masuk ke web (${data.totalTemplates ?? 0} total item). ${blocked} creator membatasi scan profil langsung.`
              : `Seluruh project lama & baru dari creator sudah sinkron penuh di web (${data.totalTemplates ?? 0} item).`,
        });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Koneksi gagal saat mengecek update creator.' });
    } finally {
      setCheckingUpdates(false);
    }
  };

  const handleApplyUpdatesNow = async () => {
    setApplyingUpdates(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/creators/sync-updates', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        setFeedback({ type: 'err', text: data?.error || 'Gagal memasukkan update ke katalog.' });
        return;
      }
      const imported = Number(data.importedCount || 0);
      setPendingUpdateInfo(null);
      setFeedback({
        type: 'ok',
        text:
          imported > 0
            ? `${imported} template CapCut & preset Alight Motion berhasil dimasukkan ke katalog web!`
            : `Sinkronisasi selesai — semua project (${data.totalTemplates ?? 0} item) sudah terbaru.`,
      });
      await loadCreators();
      onChanged?.();
    } catch {
      setFeedback({ type: 'err', text: 'Koneksi gagal saat menyinkronkan update creator.' });
    } finally {
      setApplyingUpdates(false);
    }
  };

  const handleDeleteCreator = async (creator: TrackedCreator) => {
    setBusyId(creator.id);
    setFeedback(null);
    try {
      const resp = await fetch(`/api/admin/creators/${encodeURIComponent(creator.id)}`, {
        method: 'DELETE',
        headers: buildHeaders(),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        setFeedback({ type: 'err', text: data?.error || 'Gagal menghapus creator.' });
        return;
      }
      setFeedback({
        type: 'ok',
        text: `Creator ${creator.displayName} & ${data.removedTemplates || 0} template terkait sudah dihapus.`,
      });
      await loadCreators();
      onChanged?.();
    } catch {
      setFeedback({ type: 'err', text: 'Koneksi gagal saat menghapus creator.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-display text-2xl text-[#0A0A0A]">
            <UserPlus className="w-5 h-5 text-[#D61F26]" />
            <span>Creator TikTok (CapCut &amp; Alight Motion)</span>
          </div>
          <p className="text-xs text-[#52504A] font-medium max-w-2xl">
            Tambahkan username creator TikTok sebagai <strong>Creator CapCut</strong> atau <strong>Creator Alight Motion</strong>. Sistem otomatis mengecek real-time seluruh project lama &amp; baru creator dan langsung memasukkannya ke web tanpa manual.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={checkingUpdates || applyingUpdates}
            onClick={handleCheckUpdates}
            className="manga-btn-paper px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdates ? 'animate-spin' : ''}`} />
            <span>{checkingUpdates ? 'Mengecek...' : 'Cek Update Template / Preset'}</span>
          </button>
          <span className="font-mono text-[11px] font-bold bg-[#0A0A0A] text-[#FAF8F3] px-2.5 py-1.5 border-2 border-[#0A0A0A]">
            {creators.length} CREATOR AKTIF
          </span>
        </div>
      </div>

      {pendingUpdateInfo && pendingUpdateInfo.pendingCount > 0 && (
        <div className="manga-panel bg-[#FFF9E6] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="font-display text-sm text-[#0A0A0A]">
              {pendingUpdateInfo.pendingCount} Template CapCut / Preset Alight Motion Baru Terdeteksi!
            </div>
            <div className="font-mono text-[11px] text-[#52504A] truncate">
              {pendingUpdateInfo.items
                .slice(0, 3)
                .map((it) => `${it.creatorName}: ${it.title}`)
                .join(' · ')}
            </div>
          </div>
          <button
            type="button"
            disabled={applyingUpdates}
            onClick={handleApplyUpdatesNow}
            className="manga-btn-crimson px-4 py-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
          >
            {applyingUpdates ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>{applyingUpdates ? 'Mengupdate...' : 'Update Sekarang'}</span>
          </button>
        </div>
      )}

      <AutoDismissAlert
        show={Boolean(feedback)}
        messageKey={feedback?.text}
        variant={feedback?.type === 'ok' ? 'ok' : 'err'}
        onDismiss={() => setFeedback(null)}
      >
        {feedback?.text}
      </AutoDismissAlert>

      {/* Add Creator Form */}
      <form onSubmit={handleAddCreator} className="manga-panel bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 space-y-1">
            <label className="font-mono text-[10px] font-bold text-[#52504A] uppercase">
              Username atau Link Profil TikTok
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="@namaeditor atau https://www.tiktok.com/@namaeditor"
              className="manga-input w-full px-3 py-2.5 text-xs font-medium min-h-[42px]"
            />
          </div>

          <div className="md:col-span-6 space-y-1">
            <label className="font-mono text-[10px] font-bold text-[#52504A] uppercase">
              Kategori Creator
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPlatform('capcut')}
                className={`min-h-[42px] px-3 py-2 border-2 border-[#0A0A0A] text-xs font-bold cursor-pointer transition-colors ${
                  platform === 'capcut'
                    ? 'bg-[#0F7B53] text-white shadow-[2px_2px_0px_#0A0A0A]'
                    : 'bg-[#FAF8F3] text-[#0A0A0A] hover:bg-[#ECEAE3]'
                }`}
              >
                Creator CapCut
              </button>
              <button
                type="button"
                onClick={() => setPlatform('alight-motion')}
                className={`min-h-[42px] px-3 py-2 border-2 border-[#0A0A0A] text-xs font-bold cursor-pointer transition-colors ${
                  platform === 'alight-motion'
                    ? 'bg-[#D61F26] text-white shadow-[2px_2px_0px_#0A0A0A]'
                    : 'bg-[#FAF8F3] text-[#0A0A0A] hover:bg-[#ECEAE3]'
                }`}
              >
                Creator Alight Motion
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <label className="font-mono text-[10px] font-bold text-[#52504A] uppercase">
            Tempel Link Template / Preset Creator (Opsional, 1 link per baris)
          </label>
          <textarea
            value={linksText}
            onChange={(e) => setLinksText(e.target.value)}
            rows={3}
            placeholder={'https://vt.tiktok.com/...\nhttps://www.capcut.com/t/...\nhttps://alight.link/...'}
            className="manga-input w-full px-3 py-2 text-xs font-mono leading-relaxed resize-y"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-[10px] text-[#52504A]">
            Jika TikTok membatasi baca otomatis profil, link yang ditempel di atas langsung ditarik otomatis via oEmbed.
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="manga-btn-ink px-5 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            <span>Tambah Creator &amp; Sinkronkan</span>
          </button>
        </div>
      </form>

      {/* Tracked Creators List */}
      {loading ? (
        <div className="manga-panel bg-white p-6 flex items-center justify-center gap-2 text-xs font-mono font-bold text-[#52504A]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Memuat daftar creator...</span>
        </div>
      ) : creators.length === 0 ? (
        <div className="manga-panel bg-[#FAF8F3] p-6 text-center space-y-1">
          <div className="font-display text-base text-[#0A0A0A]">Belum ada creator TikTok</div>
          <p className="text-xs text-[#52504A]">
            Tambahkan username creator CapCut atau Alight Motion di atas agar template &amp; presetnya langsung muncul di halaman semua user.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {creators.map((c) => {
            const isBusy = busyId === c.id;
            const isExpanded = expandedId === c.id;
            return (
              <div key={c.id} className="manga-panel bg-white p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 border-2 border-[#0A0A0A] font-mono text-[9px] font-bold uppercase ${
                          c.platform === 'alight-motion'
                            ? 'bg-[#D61F26] text-white'
                            : 'bg-[#0F7B53] text-white'
                        }`}
                      >
                        {c.platform === 'alight-motion' ? 'ALIGHT MOTION' : 'CAPCUT'}
                      </span>
                      <span className="font-mono text-[10px] font-bold text-[#52504A]">
                        {c.itemCount} item live
                      </span>
                    </div>
                    <a
                      href={c.profileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-display text-base text-[#0A0A0A] hover:text-[#D61F26] inline-flex items-center gap-1 break-all"
                    >
                      <span>{c.displayName}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDeleteCreator(c)}
                    title="Hapus creator & template terkait"
                    className="p-2 border-2 border-[#0A0A0A] bg-white text-[#D61F26] hover:bg-[#D61F26] hover:text-white cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : c.id)}
                    className="manga-btn-paper px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-[#D61F26]" />
                    <span>{isExpanded ? 'Tutup Form Link' : 'Tambah Link Preset'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSyncCreatorLinks(c)}
                    className="manga-btn-ink px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${isBusy ? 'animate-spin' : ''}`} />
                    <span>Cek Profil</span>
                  </button>
                </div>

                {isExpanded && (
                  <div className="border-t-2 border-[#0A0A0A] pt-3 space-y-2">
                    <textarea
                      value={bulkLinksById[c.id] || ''}
                      onChange={(e) =>
                        setBulkLinksById((prev) => ({ ...prev, [c.id]: e.target.value }))
                      }
                      rows={3}
                      placeholder="Tempel 1 atau banyak link TikTok / CapCut / Alight Motion dari creator ini..."
                      className="manga-input w-full px-3 py-2 text-[11px] font-mono leading-relaxed"
                    />
                    <button
                      type="button"
                      disabled={isBusy || !(bulkLinksById[c.id] || '').trim()}
                      onClick={() => handleSyncCreatorLinks(c, bulkLinksById[c.id])}
                      className="manga-btn-crimson px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                      <span>Simpan &amp; Tampilkan ke Semua User</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
