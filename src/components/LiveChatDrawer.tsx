import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bot,
  ImagePlus,
  Loader2,
  Power,
  Send,
  User as UserIcon,
  X,
  ZoomIn,
} from 'lucide-react';
import { compressImageFileToDataUrl } from '../utils/imageUpload';
import { AutoDismissAlert } from './AutoDismissAlert';
import { BrandLogoMark } from './BrandLogoMark';

export interface ChatMessageItem {
  id: string;
  threadEmail: string;
  senderRole: 'admin' | 'user' | 'ai';
  senderEmail: string;
  senderName: string;
  text: string;
  imageUrl?: string;
  createdAt: string;
  readByAdmin?: boolean;
  readByUser?: boolean;
}

export interface ChatThreadItem {
  email: string;
  name: string;
  lastText: string;
  lastAt: string;
  unreadCount: number;
}

interface LiveChatDrawerProps {
  open: boolean;
  isAdmin: boolean;
  currentUserEmail: string;
  authHeader: string;
  initialTargetEmail?: string;
  adminOnline24h?: boolean;
  aiAutoReplyEnabled?: boolean;
  onToggleAdminOnline?: (nextOnline: boolean) => Promise<void>;
  onClose: () => void;
  onChatRead?: () => void;
}

export function LiveChatDrawer({
  open,
  isAdmin,
  currentUserEmail,
  authHeader,
  initialTargetEmail,
  adminOnline24h = true,
  aiAutoReplyEnabled = !adminOnline24h,
  onToggleAdminOnline,
  onClose,
  onChatRead,
}: LiveChatDrawerProps) {
  const [threads, setThreads] = useState<ChatThreadItem[]>([]);
  const [activeEmail, setActiveEmail] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [draft, setDraft] = useState('');
  const [pendingImage, setPendingImage] = useState<string>('');
  const [pendingImageName, setPendingImageName] = useState<string>('');
  const [compressingImg, setCompressingImg] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [aiTyping, setAiTyping] = useState(false);
  const [loading, setLoading] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const onChatReadRef = useRef(onChatRead);
  onChatReadRef.current = onChatRead;

  useEffect(() => {
    if (!open) return;
    if (isAdmin) {
      if (
        initialTargetEmail &&
        initialTargetEmail.toLowerCase() !== currentUserEmail.toLowerCase()
      ) {
        setActiveEmail(initialTargetEmail.toLowerCase());
      }
    } else {
      setActiveEmail(currentUserEmail.toLowerCase());
    }
  }, [open, isAdmin, initialTargetEmail, currentUserEmail]);

  const buildHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { 'X-Requested-With': 'GalaxyHub' };
    if (authHeader) h.Authorization = authHeader;
    return h;
  }, [authHeader]);

  const fetchThreads = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const resp = await fetch('/api/chat/threads', {
        credentials: 'same-origin',
        headers: buildHeaders(),
      });
      if (!resp.ok) return;
      const data = await resp.json();
      if (Array.isArray(data.threads)) {
        const filtered = (data.threads as ChatThreadItem[]).filter(
          (t) => t.email.toLowerCase() !== currentUserEmail.toLowerCase()
        );
        setThreads(filtered);
        setActiveEmail((prev) => {
          if (prev && prev.toLowerCase() !== currentUserEmail.toLowerCase()) return prev;
          return filtered[0]?.email || '';
        });
      }
    } catch {
      // Ignore transient error
    }
  }, [isAdmin, buildHeaders, currentUserEmail]);

  const fetchMessages = useCallback(
    async (silent = false) => {
      const target = isAdmin ? activeEmail : currentUserEmail.toLowerCase();
      if (!target) {
        setMessages([]);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const qs = isAdmin ? `?userEmail=${encodeURIComponent(target)}` : '';
        const resp = await fetch(`/api/chat/messages${qs}`, {
          credentials: 'same-origin',
          headers: buildHeaders(),
        });
        if (!resp.ok) return;
        const data = await resp.json();
        if (Array.isArray(data.messages)) {
          setMessages(data.messages);
          onChatReadRef.current?.();
        }
      } catch {
        // Ignore transient error
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isAdmin, activeEmail, currentUserEmail, buildHeaders]
  );

  useEffect(() => {
    if (!open) return;
    if (isAdmin) fetchThreads();
    fetchMessages(false);
    const interval = window.setInterval(() => {
      if (isAdmin) fetchThreads();
      fetchMessages(true);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [open, isAdmin, activeEmail, fetchThreads, fetchMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, aiTyping, open]);

  // Prevent background page scroll while drawer is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const handlePickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setCompressingImg(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setPendingImage(dataUrl);
      setPendingImageName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses gambar.');
    } finally {
      setCompressingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSend = async (textToSend?: string, askAi = false) => {
    const clean = (textToSend ?? draft).trim();
    const imgToSend = textToSend ? '' : pendingImage;
    const imgNameToRestore = textToSend ? '' : pendingImageName;
    if (!clean && !imgToSend) return;
    if (isAdmin && !activeEmail) {
      setError('Pilih user terlebih dahulu untuk membalas chat.');
      return;
    }

    const tempId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const optimisticMsg: ChatMessageItem = {
      id: tempId,
      threadEmail: isAdmin ? activeEmail : currentUserEmail.toLowerCase(),
      senderRole: isAdmin ? 'admin' : 'user',
      senderEmail: currentUserEmail.toLowerCase(),
      senderName: isAdmin ? 'Admin Wahyudev Tools' : 'Anda',
      text: clean,
      imageUrl: imgToSend || undefined,
      createdAt: new Date().toISOString(),
    };

    // Instant optimistic UI: clear composer & show message immediately (<16ms)
    if (!textToSend) {
      setDraft('');
      setPendingImage('');
      setPendingImageName('');
    }
    setError('');
    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const resp = await fetch('/api/chat/messages', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          ...buildHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: clean,
          imageUrl: imgToSend || undefined,
          targetEmail: isAdmin ? activeEmail : undefined,
          askAi,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        if (!textToSend) {
          setDraft(clean);
          setPendingImage(imgToSend);
          setPendingImageName(imgNameToRestore);
        }
        setError(data.error || 'Gagal mengirim pesan.');
        return;
      }

      if (data.message) {
        setMessages((prev) => {
          const replaced = prev.map((m) =>
            m.id === tempId ? (data.message as ChatMessageItem) : m
          );
          if (data.aiReply) replaced.push(data.aiReply as ChatMessageItem);
          return replaced;
        });
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        await fetchMessages(true);
      }

      if (isAdmin) {
        void fetchThreads();
      } else if (data.aiPending) {
        // Trigger AI reply asynchronously so user's own send finishes instantly
        setAiTyping(true);
        void (async () => {
          try {
            const aiResp = await fetch('/api/chat/ai-reply', {
              method: 'POST',
              credentials: 'same-origin',
              headers: {
                ...buildHeaders(),
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ text: clean }),
            });
            const aiData = await aiResp.json().catch(() => ({}));
            if (aiResp.ok && aiData.aiReply) {
              const replyItem = aiData.aiReply as ChatMessageItem;
              setMessages((prev) =>
                prev.some((m) => m.id === replyItem.id) ? prev : [...prev, replyItem]
              );
            }
          } catch {
            // Silently ignore transient AI reply error; polling will pick up if persisted
          } finally {
            setAiTyping(false);
          }
        })();
      }
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      if (!textToSend) {
        setDraft(clean);
        setPendingImage(imgToSend);
        setPendingImageName(imgNameToRestore);
      }
      setError('Gagal menghubungi server chat.');
    }
  };

  const handleToggleOnline = async () => {
    if (!onToggleAdminOnline) return;
    setTogglingOnline(true);
    try {
      await onToggleAdminOnline(!adminOnline24h);
    } finally {
      setTogglingOnline(false);
    }
  };

  const formatClock = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const activeThread = isAdmin
    ? threads.find((t) => t.email.toLowerCase() === activeEmail.toLowerCase())
    : undefined;
  const chatHeaderTitle = isAdmin
    ? activeThread?.name || activeEmail || 'Inbox Live Chat'
    : 'Admin Wahyudev Tools';
  const headerInitial = (
    chatHeaderTitle.trim().match(/[A-Za-z0-9]/)?.[0] ||
    chatHeaderTitle.trim().charAt(0) ||
    'W'
  ).toUpperCase();
  const mobileSwitchThreads = isAdmin
    ? activeEmail
      ? threads.filter((t) => t.email.toLowerCase() !== activeEmail.toLowerCase())
      : threads
    : [];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 bg-[#0A0A0A]/78 flex items-end sm:items-center justify-end sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Live Chat WahyuDev Tools"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 440, damping: 36, mass: 0.78 }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${
              isAdmin ? 'sm:max-w-2xl' : 'sm:max-w-md'
            } h-[100dvh] sm:h-[640px] sm:max-h-[88dvh] bg-[#FAF8F3] dark:bg-[#0B0D10] border-t-[3px] sm:border-[3px] border-[#0A0A0A] dark:border-[#2E3646] sm:shadow-[8px_8px_0px_#0077FF] flex flex-col overflow-hidden will-change-transform`}
          >
            {/* Header */}
            <div className="bg-[#0A0A0A] text-[#FAF8F3] px-4 py-3 flex items-center justify-between gap-3 border-b-[3px] border-[#0A0A0A] dark:border-[#2E3646] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                {isAdmin ? (
                  <div
                    aria-hidden="true"
                    className="w-8 h-8 bg-[#0077FF] border-2 border-[#FAF8F3] flex items-center justify-center shrink-0 font-display text-sm sm:text-base font-black text-white select-none"
                  >
                    {headerInitial}
                  </div>
                ) : (
                  <BrandLogoMark className="w-8 h-8" />
                )}
                <div className="min-w-0">
                  <div className="font-display text-sm sm:text-base leading-tight break-words">
                    {chatHeaderTitle}
                  </div>
                  <div
                    className={`font-mono text-[10px] break-words ${
                      adminOnline24h ? 'text-[#4ADE80]' : 'text-[#FFD166]'
                    }`}
                  >
                    <span className="break-all">
                      {isAdmin
                        ? activeEmail || (adminOnline24h ? 'Admin Online' : 'Admin Offline')
                        : adminOnline24h
                        ? 'Admin Online'
                        : 'Admin Offline'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {isAdmin && onToggleAdminOnline && (
                  <button
                    type="button"
                    disabled={togglingOnline}
                    onClick={handleToggleOnline}
                    className={`px-2.5 py-1.5 font-mono text-[10px] font-bold border-2 border-white/50 inline-flex items-center gap-1 cursor-pointer ${
                      adminOnline24h ? 'bg-[#0F7B53] text-white' : 'bg-[#0077FF] text-white'
                    }`}
                    title={
                      adminOnline24h
                        ? 'Admin Online — klik untuk matikan Admin agar Assistant auto-reply aktif'
                        : 'Admin Offline (Assistant Auto-Reply Aktif) — klik untuk aktifkan Admin'
                    }
                  >
                    <Power className="w-3 h-3" />
                    <span>{adminOnline24h ? 'ON' : 'OFF'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup Live Chat"
                  className="p-2 border-2 border-white/40 text-white hover:bg-[#0077FF] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Mobile Admin Horizontal Thread Bar (only shown when there are other threads to switch to) */}
            {isAdmin && mobileSwitchThreads.length > 0 && (
              <div className="sm:hidden border-b-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#ECEAE3] dark:bg-[#181C24] px-3 py-2 flex items-center gap-2 overflow-x-auto shrink-0">
                {mobileSwitchThreads.map((t) => (
                  <button
                    key={t.email}
                    type="button"
                    onClick={() => setActiveEmail(t.email)}
                    className="px-3 py-1.5 text-xs font-bold border-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#FFFFFF] dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF] whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{t.name}</span>
                    {t.unreadCount > 0 && (
                      <span className="px-1.5 py-0.5 bg-[#0077FF] text-white font-mono text-[9px]">
                        {t.unreadCount}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {/* Main Body */}
            <div className="flex-1 flex min-h-0 overflow-hidden">
              {/* Desktop Admin Sidebar */}
              {isAdmin && (
                <aside className="hidden sm:block w-[220px] border-r-[3px] border-[#0A0A0A] dark:border-[#2E3646] bg-[#ECEAE3] dark:bg-[#181C24] overflow-y-auto shrink-0">
                  <div className="px-3 py-2.5 border-b-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] font-mono text-[10px] font-bold text-[#0A0A0A] dark:text-[#E6E9EF] uppercase">
                    Daftar Chat ({threads.length})
                  </div>
                  {threads.length === 0 ? (
                    <div className="p-4 text-xs text-[#52504A] dark:text-[#8B95A7] font-medium">
                      Belum ada pesan masuk dari user.
                    </div>
                  ) : (
                    threads.map((t) => {
                      const active = activeEmail === t.email;
                      return (
                        <button
                          key={t.email}
                          type="button"
                          onClick={() => setActiveEmail(t.email)}
                          className={`w-full text-left px-3 py-3 border-b border-[#0A0A0A]/20 dark:border-[#2E3646]/20 cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#0A0A0A] text-[#FAF8F3]'
                              : 'bg-transparent text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#FFFFFF] dark:hover:bg-[#1E232D]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold break-words">{t.name}</span>
                            {t.unreadCount > 0 && (
                              <span className="px-1.5 py-0.5 bg-[#0077FF] text-white font-mono text-[9px] font-bold shrink-0">
                                {t.unreadCount}
                              </span>
                            )}
                          </div>
                          <div
                            className={`font-mono text-[10px] break-words mt-0.5 ${
                              active ? 'text-[#DCDAD2]' : 'text-[#52504A] dark:text-[#8B95A7]'
                            }`}
                          >
                            {t.lastText}
                          </div>
                        </button>
                      );
                    })
                  )}
                </aside>
              )}

              {/* Messages + Composer Column */}
              <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
                {/* Scrollable Message History */}
                <div className="flex-1 min-h-0 overflow-y-auto screentone-light p-3.5 sm:p-4 space-y-3">
                  {loading && messages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs font-mono font-bold text-[#0A0A0A] dark:text-[#E6E9EF] gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0077FF] dark:text-[#38BDF8]" />
                      <span>Memuat percakapan...</span>
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
                      <div className="w-14 h-14 bg-[#FFFFFF] dark:bg-[#12151B] border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[4px_4px_0px_#0077FF] flex items-center justify-center">
                        <UserIcon className="w-7 h-7 text-[#0A0A0A] dark:text-[#E6E9EF]" />
                      </div>
                      <p className="font-display text-base text-[#0A0A0A] dark:text-[#E6E9EF]">
                        {isAdmin ? 'Belum Ada Pesan' : 'Mulai Chat dengan Admin'}
                      </p>
                      <p className="text-xs text-[#52504A] dark:text-[#8B95A7] max-w-xs leading-relaxed font-medium">
                        {isAdmin
                          ? 'Pilih user di daftar chat untuk mulai membalas atau melihat bukti transfer.'
                          : 'Kirim pertanyaan, laporkan kendala, atau unggah foto bukti transfer berhasil langsung di sini.'}
                      </p>
                    </div>
                  ) : (
                    messages.map((m) => {
                      const isAi = m.senderRole === 'ai';
                      const isMine = isAdmin ? m.senderRole === 'admin' : m.senderRole === 'user';
                      return (
                        <motion.div
                          key={m.id}
                          initial={{ opacity: 0, y: 8, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{ duration: 0.16 }}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[88%] px-3.5 py-2.5 mb-2 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words ${
                              isAi
                                ? 'manga-bubble bg-[#ECEAE3] dark:bg-[#181C24] screentone-light text-[#0A0A0A] dark:text-[#E6E9EF]'
                                : isMine
                                ? 'manga-bubble-right bg-[#0B1220] text-[#FAF8F3]'
                                : 'manga-bubble bg-[#FFFFFF] dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF]'
                            }`}
                          >
                            <div
                              className={`font-mono text-[10px] font-bold mb-1 flex items-center gap-1 ${
                                isAi
                                  ? 'text-[#1D9BF0]'
                                  : isMine
                                  ? 'text-[#38BDF8]'
                                  : 'text-[#0F7B53] dark:text-[#34D399]'
                              }`}
                            >
                              {isAi && <Bot className="w-3 h-3 shrink-0" />}
                              <span>
                                {isAi
                                  ? 'Assistant WahyuDev Tools'
                                  : m.senderRole === 'admin'
                                  ? 'Admin Wahyudev Tools'
                                  : m.senderName}
                              </span>
                            </div>

                            {m.imageUrl && (
                              <button
                                type="button"
                                onClick={() => setLightboxImg(m.imageUrl || null)}
                                className="group relative block mb-2 border-2 border-[#0A0A0A] dark:border-[#2E3646] overflow-hidden bg-[#FAF8F3] dark:bg-[#0B0D10] cursor-pointer max-w-[240px]"
                                title="Klik untuk memperbesar gambar"
                              >
                                <img
                                  src={m.imageUrl}
                                  alt="Lampiran chat"
                                  className="max-h-56 w-auto object-cover"
                                />
                                <span className="absolute bottom-1.5 right-1.5 p-1 bg-black/70 text-white opacity-90 group-hover:opacity-100">
                                  <ZoomIn className="w-3.5 h-3.5" />
                                </span>
                              </button>
                            )}

                            {m.text && m.text.replace(/\*\*/g, '')}
                          </div>
                          <span className="font-mono text-[9px] font-bold text-[#52504A] dark:text-[#8B95A7] mt-1">
                            {formatClock(m.createdAt)}
                          </span>
                        </motion.div>
                      );
                    })
                  )}
                  {aiTyping && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex flex-col items-start"
                    >
                      <div className="inline-flex items-center gap-1.5 font-mono text-[9px] font-bold text-[#0F7B53] dark:text-[#34D399] mb-1">
                        <Bot className="w-3 h-3" />
                        <span>Assistant WahyuDev Tools</span>
                      </div>
                      <div className="px-3.5 py-2.5 bg-[#FFFFFF] dark:bg-[#12151B] border-2 border-[#0A0A0A] dark:border-[#2E3646] text-xs font-mono text-[#52504A] dark:text-[#8B95A7] inline-flex items-center gap-2 shadow-[2px_2px_0px_#0F7B53]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F7B53] dark:text-[#34D399]" />
                        <span>Sedang mengetik...</span>
                      </div>
                    </motion.div>
                  )}
                  <div ref={endRef} />
                </div>

                <div className={error ? 'px-3 pt-2 bg-[#FAF8F3] dark:bg-[#0B0D10] shrink-0' : 'shrink-0'}>
                  <AutoDismissAlert
                    show={Boolean(error)}
                    messageKey={error}
                    variant="err"
                    onDismiss={() => setError('')}
                  >
                    {error}
                  </AutoDismissAlert>
                </div>

                {/* Pending Image Preview Bar */}
                <AnimatePresence>
                  {pendingImage && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="px-3 py-2 bg-[#ECEAE3] dark:bg-[#181C24] border-t-2 border-[#0A0A0A] dark:border-[#2E3646] flex items-center justify-between gap-3 shrink-0 overflow-hidden"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={pendingImage}
                          alt="Preview gambar"
                          className="w-11 h-11 object-cover border-2 border-[#0A0A0A] dark:border-[#2E3646] shrink-0 bg-white dark:bg-[#12151B]"
                        />
                        <div className="min-w-0">
                          <div className="font-mono text-[10px] font-bold text-[#0F7B53] dark:text-[#34D399]">
                            FOTO SIAP DIKIRIM
                          </div>
                          <div className="font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7] break-all">
                            {pendingImageName || 'lampiran.jpg'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingImage('');
                          setPendingImageName('');
                        }}
                        aria-label="Hapus gambar"
                        className="p-1.5 bg-[#0077FF] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Always-visible Safe-Area Composer with Image Upload */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSend();
                  }}
                  className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[#FFFFFF] dark:bg-[#12151B] border-t-[3px] border-[#0A0A0A] dark:border-[#2E3646] flex items-center gap-2 shrink-0"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePickImage}
                    className="hidden"
                  />
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={
                      pendingImage
                        ? 'Tambahkan keterangan foto (opsional)...'
                        : isAdmin
                        ? activeEmail
                          ? 'Ketik balasan untuk user...'
                          : 'Pilih user di atas...'
                        : 'Ketik pesan...'
                    }
                    disabled={isAdmin && !activeEmail}
                    className="manga-input flex-1 min-w-0 px-3 py-2.5 text-sm font-medium disabled:opacity-60"
                  />
                  <button
                    type="button"
                    disabled={compressingImg || (isAdmin && !activeEmail)}
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Lampirkan gambar"
                    title="Kirim foto / bukti transfer"
                    className="manga-btn-paper p-2.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {compressingImg ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#0077FF] dark:text-[#38BDF8]" />
                    ) : (
                      <ImagePlus className="w-4 h-4 text-[#0A0A0A] dark:text-[#E6E9EF]" />
                    )}
                  </button>
                  <button
                    type="submit"
                    disabled={
                      compressingImg ||
                      (!draft.trim() && !pendingImage) ||
                      (isAdmin && !activeEmail)
                    }
                    aria-label="Kirim pesan"
                    className="manga-btn-crimson px-4 py-2.5 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">Kirim</span>
                  </button>
                </form>
              </div>
            </div>
          </motion.div>

          {/* Fullscreen Image Lightbox */}
          <AnimatePresence>
            {lightboxImg && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxImg(null);
                }}
                className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="relative max-w-2xl max-h-[88vh] bg-[#FAF8F3] dark:bg-[#0B0D10] border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[8px_8px_0px_#0077FF] p-2"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxImg(null)}
                    aria-label="Tutup gambar"
                    className="absolute -top-3 -right-3 w-9 h-9 bg-[#0077FF] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <img
                    src={lightboxImg}
                    alt="Gambar diperbesar"
                    className="max-h-[82vh] w-auto object-contain border border-[#0A0A0A] dark:border-[#2E3646]"
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
