import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Bot,
  Clock,
  ImagePlus,
  Loader2,
  Power,
  Send,
  Trash2,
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
  lastSenderRole?: 'admin' | 'user' | 'ai';
  unreadCount: number;
  waitingReply?: boolean;
  waitingSince?: string | null;
  queueNumber?: number | null;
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
  aiAutoReplyEnabled: _aiAutoReplyEnabled = !adminOnline24h,
  onToggleAdminOnline,
  onClose,
  onChatRead,
}: LiveChatDrawerProps) {
  const [threads, setThreads] = useState<ChatThreadItem[]>([]);
  const [totalQueue, setTotalQueue] = useState<number>(0);
  const [myQueueNumber, setMyQueueNumber] = useState<number | null>(null);
  const [mobileShowList, setMobileShowList] = useState<boolean>(false);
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
  const [clearTarget, setClearTarget] = useState<{ email: string; name: string } | null>(null);
  const [clearingThread, setClearingThread] = useState(false);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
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
        setMobileShowList(false);
      } else {
        setMobileShowList(true);
      }
    } else {
      setActiveEmail(currentUserEmail.toLowerCase());
      setMobileShowList(false);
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
        setTotalQueue(
          typeof data.totalQueue === 'number'
            ? data.totalQueue
            : filtered.filter((t) => t.waitingReply).length
        );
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
        if (typeof data.totalQueue === 'number') setTotalQueue(data.totalQueue);
        setMyQueueNumber(typeof data.queueNumber === 'number' ? data.queueNumber : null);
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
    }, 3000);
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
      if (typeof data.totalQueue === 'number') setTotalQueue(data.totalQueue);
      setMyQueueNumber(typeof data.queueNumber === 'number' ? data.queueNumber : null);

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

  const handleClearThreadForEveryone = async () => {
    const targetEmail = clearTarget?.email || activeEmail;
    if (!isAdmin || !targetEmail || clearingThread) return;
    setClearingThread(true);
    setError('');
    setNotice('');
    try {
      const resp = await fetch(
        `/api/chat/messages?threadEmail=${encodeURIComponent(targetEmail)}`,
        {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: buildHeaders(),
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setError(data.error || 'Gagal menghapus seluruh chat.');
        return;
      }
      if (targetEmail.toLowerCase() === activeEmail.toLowerCase()) {
        setMessages([]);
      }
      setThreads((prev) => prev.filter((t) => t.email.toLowerCase() !== targetEmail.toLowerCase()));
      setClearTarget(null);
      if (typeof data.totalQueue === 'number') setTotalQueue(data.totalQueue);
      setNotice('Chat dihapus bersih untuk semua orang (Admin & User).');
      void fetchThreads();
      onChatReadRef.current?.();
    } catch {
      setError('Gagal menghubungi server untuk menghapus chat.');
    } finally {
      setClearingThread(false);
    }
  };

  const handleDeleteMessageForEveryone = async (messageId: string) => {
    if (!isAdmin || !messageId || messageId.startsWith('tmp_') || deletingMsgId) return;
    setDeletingMsgId(messageId);
    setError('');
    const prevMessages = messages;
    setMessages((curr) => curr.filter((m) => m.id !== messageId));
    try {
      const resp = await fetch(
        `/api/chat/messages/${encodeURIComponent(messageId)}`,
        {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: buildHeaders(),
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setMessages(prevMessages);
        setError(data.error || 'Gagal menghapus pesan.');
        return;
      }
      if (typeof data.totalQueue === 'number') setTotalQueue(data.totalQueue);
      setNotice('Pesan dihapus untuk semua orang.');
      void fetchThreads();
    } catch {
      setMessages(prevMessages);
      setError('Gagal menghubungi server untuk menghapus pesan.');
    } finally {
      setDeletingMsgId(null);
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

  const firstInQueue = isAdmin
    ? threads.find((t) => t.waitingReply && t.queueNumber === 1) ||
      threads.find((t) => t.waitingReply) ||
      null
    : null;
  const activeThread = isAdmin
    ? threads.find((t) => t.email.toLowerCase() === activeEmail.toLowerCase())
    : undefined;
  const isQueueBlockedForAdmin = Boolean(
    isAdmin &&
      firstInQueue &&
      activeEmail &&
      activeEmail.toLowerCase() !== firstInQueue.email.toLowerCase()
  );
  const chatHeaderTitle = isAdmin
    ? mobileShowList
      ? 'Antrian Live Chat'
      : activeThread?.name || activeEmail || 'Inbox Live Chat'
    : 'Admin Wahyudev Tools';
  const headerInitial = (
    chatHeaderTitle.trim().match(/[A-Za-z0-9]/)?.[0] ||
    chatHeaderTitle.trim().charAt(0) ||
    'W'
  ).toUpperCase();
  const getInitial = (name: string) =>
    (name.trim().match(/[A-Za-z0-9]/)?.[0] || name.trim().charAt(0) || 'U').toUpperCase();

  const renderWhatsAppThreadList = (onPicked: () => void) => (
    <div className="flex flex-col h-full bg-[#FAF8F3] dark:bg-[#0E1319]">
      <div className="px-3.5 py-2.5 border-b-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#ECEAE3] dark:bg-[#161B24] flex items-center justify-between gap-2 shrink-0">
        <div className="font-mono text-[10px] font-bold text-[#0A0A0A] dark:text-[#E6E9EF] uppercase">
          Daftar Chat ({threads.length})
        </div>
        {totalQueue > 0 ? (
          <span className="px-2 py-0.5 bg-[#0F7B53] text-white font-mono text-[9px] font-bold tabular-nums">
            {totalQueue} Antri
          </span>
        ) : (
          <span className="font-mono text-[9px] font-bold text-[#52504A] dark:text-[#8B95A7]">
            Antrian Kosong
          </span>
        )}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#0A0A0A]/12 dark:divide-[#2E3646]/40">
        {threads.length === 0 ? (
          <div className="p-5 text-center text-xs text-[#52504A] dark:text-[#8B95A7] font-medium">
            Belum ada pesan masuk dari user.
          </div>
        ) : (
          threads.map((t) => {
            const active = !mobileShowList && activeEmail.toLowerCase() === t.email.toLowerCase();
            const isNext = Boolean(t.waitingReply && t.queueNumber === 1);
            return (
              <div
                key={t.email}
                className={`w-full flex items-center transition-colors ${
                  active
                    ? 'bg-[#0A0A0A] text-[#FAF8F3]'
                    : isNext
                    ? 'bg-[#0F7B53]/12 dark:bg-[#0F7B53]/18 text-[#0A0A0A] dark:text-[#E6E9EF]'
                    : 'bg-transparent text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#1A202B]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveEmail(t.email);
                    onPicked();
                  }}
                  className="flex-1 min-w-0 text-left px-3 py-3 flex items-center gap-2.5 cursor-pointer"
                >
                  {/* WhatsApp-style Circular Avatar */}
                  <div className="relative shrink-0">
                    <div
                      className={`w-10 h-10 rounded-full border-2 flex items-center justify-center font-display text-sm font-black select-none ${
                        isNext
                          ? 'bg-[#0F7B53] text-white border-[#0F7B53]'
                          : active
                          ? 'bg-[#0077FF] text-white border-white'
                          : 'bg-[#0077FF] text-white border-[#0A0A0A] dark:border-[#2E3646]'
                      }`}
                    >
                      {getInitial(t.name)}
                    </div>
                    {t.waitingReply && typeof t.queueNumber === 'number' && (
                      <span
                        className={`absolute -top-1 -right-1 min-w-[20px] h-[18px] px-1 rounded-full border border-[#0A0A0A] font-mono text-[9px] font-bold flex items-center justify-center tabular-nums ${
                          isNext ? 'bg-[#FFD166] text-[#0A0A0A]' : 'bg-[#0077FF] text-white'
                        }`}
                        title={`Nomor Antrian #${t.queueNumber}`}
                      >
                        #{t.queueNumber}
                      </span>
                    )}
                  </div>

                  {/* Name + Last Message + Time + Unread */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">{t.name}</span>
                      <span
                        className={`font-mono text-[9px] shrink-0 tabular-nums ${
                          isNext
                            ? 'text-[#0F7B53] dark:text-[#34D399] font-bold'
                            : active
                            ? 'text-[#DCDAD2]'
                            : 'text-[#52504A] dark:text-[#8B95A7]'
                        }`}
                      >
                        {formatClock(t.lastAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span
                        className={`text-[11px] truncate ${
                          active ? 'text-[#DCDAD2]' : 'text-[#52504A] dark:text-[#8B95A7]'
                        }`}
                      >
                        {t.lastSenderRole === 'admin' ? 'Anda: ' : ''}
                        {t.lastText}
                      </span>
                      {t.unreadCount > 0 ? (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#25D366] text-[#0A0A0A] font-mono text-[9px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {t.unreadCount}
                        </span>
                      ) : t.waitingReply ? (
                        <span className="px-1.5 py-0.5 bg-[#FFD166] text-[#0A0A0A] font-mono text-[8px] font-bold shrink-0">
                          ANTRI
                        </span>
                      ) : null}
                    </div>
                    {isNext && (
                      <div className="mt-1 inline-flex items-center gap-1 font-mono text-[9px] font-bold text-[#0F7B53] dark:text-[#34D399]">
                        <Clock className="w-2.5 h-2.5 shrink-0" />
                        <span>ANTRIAN #1 · GILIRAN DIBALAS</span>
                      </div>
                    )}
                  </div>
                </button>
                <button
                  type="button"
                  disabled={clearingThread}
                  onClick={(e) => {
                    e.stopPropagation();
                    setClearTarget({ email: t.email, name: t.name });
                  }}
                  aria-label={`Hapus semua chat ${t.name}`}
                  title="Hapus Chat Semua Orang (Admin & User)"
                  className="mr-2.5 p-2 border border-[#EF4444]/60 bg-[#DC2626]/15 text-[#DC2626] dark:text-[#FCA5A5] hover:bg-[#DC2626] hover:text-white cursor-pointer shrink-0 disabled:opacity-50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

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
                {isAdmin && !mobileShowList && (
                  <button
                    type="button"
                    onClick={() => setMobileShowList(true)}
                    aria-label="Kembali ke daftar antrian chat"
                    className="sm:hidden p-1.5 border border-white/40 text-white hover:bg-[#0077FF] cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                {isAdmin ? (
                  <div
                    aria-hidden="true"
                    className="w-8 h-8 rounded-full bg-[#0077FF] border-2 border-[#FAF8F3] flex items-center justify-center shrink-0 font-display text-sm font-black text-white select-none"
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
                      !isAdmin || adminOnline24h ? 'text-[#4ADE80]' : 'text-[#FFD166]'
                    }`}
                  >
                    <span className="break-all">
                      {isAdmin
                        ? mobileShowList
                          ? `${totalQueue} Antrian Menunggu · ${adminOnline24h ? 'Admin Online (AI Off)' : 'Admin Offline (AI On)'}`
                          : activeThread?.waitingReply && activeThread.queueNumber
                          ? `Antrian #${activeThread.queueNumber} · ${activeEmail}`
                          : activeEmail || (adminOnline24h ? 'Admin Online (AI Off)' : 'Admin Offline (AI On)')
                        : 'Admin Online 24 Jam'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {isAdmin && !mobileShowList && activeEmail && (
                  <button
                    type="button"
                    disabled={clearingThread}
                    onClick={() =>
                      setClearTarget({
                        email: activeEmail,
                        name: activeThread?.name || activeEmail,
                      })
                    }
                    aria-label="Hapus chat semua orang"
                    title="Hapus Chat Semua Orang (Admin & User bersih total)"
                    className="p-2 border-2 border-[#EF4444] bg-[#B91C1C] text-white hover:bg-[#DC2626] cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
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
                        ? 'Admin Online (AI Off) — Di tampilan user tetap Admin Online 24 Jam. Klik untuk aktifkan AI auto-reply.'
                        : 'Admin Offline (AI On) — Di tampilan user tetap Admin Online 24 Jam. Klik untuk matikan AI auto-reply.'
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

            {/* User Live Queue Banner */}
            {!isAdmin && myQueueNumber !== null && (
              <div className="px-4 py-2 bg-[#0F7B53] text-white border-b-2 border-[#0A0A0A] flex items-center justify-between gap-2 text-[11px] font-mono font-bold shrink-0">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Nomor Antrian Anda: #{myQueueNumber}
                    {totalQueue > 0 ? ` dari ${totalQueue}` : ''}
                  </span>
                </span>
                <span className="px-1.5 py-0.5 bg-white/20 text-[9px]">MENUNGGU</span>
              </div>
            )}

            {/* Main Body */}
            <div className="flex-1 flex min-h-0 overflow-hidden">
              {/* Desktop Admin WhatsApp-style Queue Sidebar */}
              {isAdmin && (
                <aside className="hidden sm:block w-[275px] border-r-[3px] border-[#0A0A0A] dark:border-[#2E3646] shrink-0 overflow-hidden">
                  {renderWhatsAppThreadList(() => setMobileShowList(false))}
                </aside>
              )}

              {/* Mobile Admin Full-Screen WhatsApp-style Queue List */}
              {isAdmin && mobileShowList && (
                <div className="sm:hidden flex-1 min-w-0 min-h-0 overflow-hidden">
                  {renderWhatsAppThreadList(() => setMobileShowList(false))}
                </div>
              )}

              {/* Messages + Composer Column */}
              <div
                className={`${
                  isAdmin && mobileShowList ? 'hidden sm:flex' : 'flex'
                } flex-1 flex-col min-w-0 min-h-0 overflow-hidden`}
              >
                {/* Admin Mandatory FIFO Queue Lock Banner */}
                {isQueueBlockedForAdmin && firstInQueue && (
                  <div className="px-3.5 py-2.5 bg-[#FFD166] text-[#0A0A0A] border-b-2 border-[#0A0A0A] flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <div className="text-[11px] font-mono font-bold leading-snug">
                      Wajib Antri: Dahulukan <span>Antrian #1 ({firstInQueue.name})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveEmail(firstInQueue.email);
                        setMobileShowList(false);
                      }}
                      className="px-2.5 py-1 bg-[#0A0A0A] text-white font-mono text-[10px] font-bold cursor-pointer shrink-0"
                    >
                      Buka #1
                    </button>
                  </div>
                )}

                {/* Top Alert / Success Notice inside chat pane */}
                <div className={notice ? 'px-3 pt-2 bg-[#FAF8F3] dark:bg-[#0B0D10] shrink-0' : 'shrink-0'}>
                  <AutoDismissAlert
                    show={Boolean(notice)}
                    messageKey={notice}
                    variant="ok"
                    onDismiss={() => setNotice('')}
                  >
                    {notice}
                  </AutoDismissAlert>
                </div>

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
                          <div className="flex items-center gap-2 mt-1">
                            <span className="font-mono text-[9px] font-bold text-[#52504A] dark:text-[#8B95A7]">
                              {formatClock(m.createdAt)}
                            </span>
                            {isAdmin && !m.id.startsWith('tmp_') && (
                              <button
                                type="button"
                                disabled={deletingMsgId === m.id}
                                onClick={() => void handleDeleteMessageForEveryone(m.id)}
                                aria-label="Hapus pesan untuk semua orang"
                                title="Hapus pesan ini untuk Admin & User"
                                className="p-1 border border-[#EF4444]/45 bg-[#DC2626]/10 text-[#DC2626] dark:text-[#FCA5A5] hover:bg-[#DC2626] hover:text-white cursor-pointer disabled:opacity-40 transition-colors"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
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
                    if (isQueueBlockedForAdmin) return;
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
                      isQueueBlockedForAdmin
                        ? 'Balas Antrian #1 terlebih dahulu...'
                        : pendingImage
                        ? 'Tambahkan keterangan foto (opsional)...'
                        : isAdmin
                        ? activeEmail
                          ? 'Ketik balasan untuk user...'
                          : 'Pilih user di antrian...'
                        : 'Ketik pesan...'
                    }
                    disabled={(isAdmin && !activeEmail) || isQueueBlockedForAdmin}
                    className="manga-input flex-1 min-w-0 px-3 py-2.5 text-sm font-medium disabled:opacity-60"
                  />
                  <button
                    type="button"
                    disabled={compressingImg || (isAdmin && !activeEmail) || isQueueBlockedForAdmin}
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
                      (isAdmin && !activeEmail) ||
                      isQueueBlockedForAdmin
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

          {/* Delete-For-Everyone Confirmation Dialog */}
          <AnimatePresence>
            {clearTarget && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!clearingThread) setClearTarget(null);
                }}
                className="fixed inset-0 z-[65] bg-black/80 flex items-center justify-center p-4"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.94, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.94, y: 10 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm bg-[#FFFFFF] dark:bg-[#12151B] border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[8px_8px_0px_#EF4444] p-5 space-y-4 text-[#0A0A0A] dark:text-[#E6E9EF]"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 bg-[#DC2626] text-white border-2 border-[#0A0A0A] flex items-center justify-center shrink-0">
                      <Trash2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h3 className="font-display text-base leading-tight">
                        Hapus Chat Semua Orang?
                      </h3>
                      <p className="text-xs text-[#52504A] dark:text-[#8B95A7] leading-relaxed font-medium">
                        Seluruh pesan dengan <strong>{clearTarget.name || clearTarget.email}</strong> akan dihapus <strong>total bersih di sisi Admin dan User</strong> secara permanen.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={clearingThread}
                      onClick={() => setClearTarget(null)}
                      className="manga-btn-paper px-4 py-2 text-xs cursor-pointer disabled:opacity-50"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={clearingThread}
                      onClick={() => void handleClearThreadForEveryone()}
                      className="px-4 py-2 bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-xs border-2 border-[#0A0A0A] shadow-[3px_3px_0px_#0A0A0A] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {clearingThread ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      <span>{clearingThread ? 'Menghapus...' : 'Hapus Total'}</span>
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
