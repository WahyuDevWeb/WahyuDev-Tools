import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  Coins,
  Loader2,
  MessageSquare,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';

export interface AppNotificationItem {
  id: string;
  recipient: string;
  title: string;
  body: string;
  type: 'topup' | 'chat' | 'purchase_request' | 'system';
  read: boolean;
  createdAt: string;
}

interface NotificationBellProps {
  notifications: AppNotificationItem[];
  unreadCount: number;
  onMarkRead: (id?: string, all?: boolean) => Promise<void>;
  onDeleteNotification?: (id: string) => Promise<void>;
  onClearAllNotifications?: () => Promise<void>;
  onOpenChat: () => void;
  onOpenAdmin?: () => void;
  isAdmin?: boolean;
}

function getTypeIcon(type: AppNotificationItem['type']) {
  switch (type) {
    case 'topup':
      return <Coins className="w-4 h-4 text-[#0F7B53] dark:text-[#34D399] shrink-0" />;
    case 'chat':
      return <MessageSquare className="w-4 h-4 text-[#1D9BF0] shrink-0" />;
    case 'purchase_request':
      return <ShoppingBag className="w-4 h-4 text-[#0077FF] dark:text-[#38BDF8] shrink-0" />;
    default:
      return <ShieldCheck className="w-4 h-4 text-[#0A0A0A] dark:text-[#E6E9EF] shrink-0" />;
  }
}

export function NotificationBell({
  notifications,
  unreadCount,
  onMarkRead,
  onDeleteNotification,
  onClearAllNotifications,
  onOpenChat,
  onOpenAdmin,
  isAdmin,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const visibleNotifications = notifications.filter((n) => n.type !== 'chat');
  const visibleUnreadCount = Math.min(
    unreadCount,
    visibleNotifications.filter((n) => !n.read).length
  );
  const [permission, setPermission] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'denied'
  );
  const [mobileTopPx, setMobileTopPx] = useState(136);
  const [markingAll, setMarkingAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const syncPopoverTop = useCallback(() => {
    if (typeof window === 'undefined' || !popoverRef.current) return;
    const rect = popoverRef.current.getBoundingClientRect();
    const nextTop = Math.max(64, Math.min(Math.round(rect.bottom + 8), Math.max(120, window.innerHeight - 220)));
    setMobileTopPx(nextTop);
  }, []);

  useEffect(() => {
    if (!open) return;
    syncPopoverTop();
    const onOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', syncPopoverTop);
    window.addEventListener('scroll', syncPopoverTop, { passive: true });
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', syncPopoverTop);
      window.removeEventListener('scroll', syncPopoverTop);
    };
  }, [open, syncPopoverTop]);

  const requestBrowserPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
    } catch {
      // Ignore permission rejection errors
    }
  };

  const handleBellClick = async () => {
    const nextOpen = !open;
    if (nextOpen) {
      syncPopoverTop();
    }
    setOpen(nextOpen);
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      await requestBrowserPermission();
    } else if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(Notification.permission);
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || clearingAll) return;
    setMarkingAll(true);
    try {
      await onMarkRead(undefined, true);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleClearAll = async () => {
    if (!onClearAllNotifications || clearingAll || markingAll) return;
    setClearingAll(true);
    try {
      await onClearAllNotifications();
    } finally {
      setClearingAll(false);
    }
  };

  const handleDeleteOne = async (id: string) => {
    if (!onDeleteNotification || deletingId || clearingAll) return;
    setDeletingId(id);
    try {
      await onDeleteNotification(id);
    } finally {
      setDeletingId(null);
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

  const showMarkAllBtn = visibleUnreadCount > 0;
  const showClearAllBtn = Boolean(isAdmin && onClearAllNotifications && visibleNotifications.length > 0);
  const showActionRow = showMarkAllBtn || showClearAllBtn;

  return (
    <div ref={popoverRef} className="relative">
      <button
        type="button"
        onClick={handleBellClick}
        aria-label="Notifikasi & Izin Browser"
        title="Notifikasi & Aktifkan Izin Notifikasi"
        className="relative w-9 h-9 sm:w-10 sm:h-10 bg-white dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF] border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[2px_2px_0px_#0A0A0A] dark:shadow-[2px_2px_0px_#05070A] flex items-center justify-center shrink-0 cursor-pointer hover:bg-[#ECEAE3] dark:hover:bg-[#1E232D] transition-colors"
      >
        {visibleUnreadCount > 0 ? (
          <BellRing className="w-4 h-4 text-[#0077FF] dark:text-[#38BDF8]" />
        ) : (
          <Bell className="w-4 h-4 text-[#0A0A0A] dark:text-[#E6E9EF]" />
        )}
        {visibleUnreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-[#0077FF] text-white border border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
            {visibleUnreadCount > 99 ? '99+' : visibleUnreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <>
            {/* Mobile backdrop so popover is easy to close & cleanly elevated */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-40 bg-[#0A0A0A]/55 sm:hidden"
              aria-hidden="true"
            />

            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 5, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 480, damping: 34, mass: 0.7 }}
              role="dialog"
              aria-label="Daftar Notifikasi"
              style={{ ['--notif-top' as string]: `${mobileTopPx}px` }}
              className="fixed inset-x-3 top-[var(--notif-top,136px)] max-h-[calc(100dvh-var(--notif-top,136px)-16px)] sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-[390px] sm:max-h-[520px] flex flex-col bg-[#FFFFFF] dark:bg-[#12151B] border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[6px_6px_0px_#0A0A0A] dark:shadow-[6px_6px_0px_#05070A] z-50 overflow-hidden will-change-transform"
            >
              <div className="bg-[#0A0A0A] dark:bg-[#0B0D10] text-[#FAF8F3] border-b-[3px] border-[#0A0A0A] dark:border-[#2E3646] shrink-0">
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 flex-1">
                    <Bell className="w-4 h-4 text-[#38BDF8] shrink-0" />
                    <span className="font-display text-sm leading-tight">Notifikasi</span>
                    {visibleUnreadCount > 0 && (
                      <span className="px-1.5 py-0.5 bg-[#0077FF] text-white font-mono text-[10px] font-bold tabular-nums shrink-0 leading-none">
                        {visibleUnreadCount} baru
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Tutup notifikasi"
                    className="p-1.5 border border-white/30 text-white hover:bg-[#0077FF] transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {showActionRow && (
                  <div className="px-4 pb-3 pt-0.5 flex flex-wrap items-center gap-2">
                    {showMarkAllBtn && (
                      <button
                        type="button"
                        disabled={markingAll || clearingAll}
                        onClick={handleMarkAllRead}
                        className="flex-1 min-w-[120px] justify-center font-mono text-[11px] font-bold px-2.5 py-1.5 bg-white/15 hover:bg-white/25 text-white border border-white/30 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors whitespace-nowrap"
                        title="Tandai semua sudah dibaca"
                      >
                        {markingAll ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : (
                          <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>Baca Semua</span>
                      </button>
                    )}
                    {showClearAllBtn && (
                      <button
                        type="button"
                        disabled={clearingAll || markingAll}
                        onClick={handleClearAll}
                        className="flex-1 min-w-[120px] justify-center font-mono text-[11px] font-bold px-2.5 py-1.5 bg-[#0077FF] hover:bg-[#005CE6] text-white border border-white/40 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors whitespace-nowrap"
                        title="Hapus semua notifikasi di semua user & admin"
                      >
                        {clearingAll ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>Hapus Semua</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Browser Notification Permission Bar */}
              {typeof window !== 'undefined' && 'Notification' in window && (
                <div
                  className={`px-3.5 py-2.5 border-b-2 border-[#0A0A0A] dark:border-[#2E3646] flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold shrink-0 ${
                    permission === 'granted'
                      ? 'bg-[#FAF8F3] dark:bg-[#12151B] text-[#0F7B53] dark:text-[#34D399]'
                      : permission === 'denied'
                      ? 'bg-[#FAF8F3] dark:bg-[#12151B] text-[#0077FF] dark:text-[#38BDF8]'
                      : 'bg-[#ECEAE3] dark:bg-[#181C24] text-[#0A0A0A] dark:text-[#E6E9EF]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {permission === 'granted' ? (
                      <BellRing className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <BellOff className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="break-words">
                      {permission === 'granted'
                        ? 'Notifikasi Browser Aktif'
                        : permission === 'denied'
                        ? 'Izin notifikasi diblokir browser'
                        : 'Aktifkan notifikasi perangkat Anda'}
                    </span>
                  </div>
                  {permission === 'default' && (
                    <button
                      type="button"
                      onClick={requestBrowserPermission}
                      className="px-2.5 py-1 bg-[#0077FF] text-white border border-[#0A0A0A] dark:border-[#2E3646] font-mono text-[10px] shrink-0 cursor-pointer"
                    >
                      Aktifkan
                    </button>
                  )}
                </div>
              )}

              {/* Scrollable Notification List */}
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#0A0A0A]/15 dark:divide-[#2E3646]/15 screentone-light bg-[#FFFFFF] dark:bg-[#12151B]">
                {visibleNotifications.length === 0 ? (
                  <div className="px-5 py-10 text-center space-y-1.5 bg-[#FFFFFF] dark:bg-[#12151B]">
                    <p className="font-display text-sm text-[#0A0A0A] dark:text-[#E6E9EF]">Belum Ada Notifikasi</p>
                    <p className="text-xs text-[#52504A] dark:text-[#8B95A7] leading-relaxed">
                      Notifikasi transaksi VIP dan pengumuman resmi dari Admin akan tampil di sini.
                    </p>
                  </div>
                ) : (
                  visibleNotifications.map((n) => {
                    const isDeleting = deletingId === n.id || clearingAll;
                    return (
                      <div
                        key={n.id}
                        className={`w-full px-4 py-3.5 flex items-start gap-2.5 transition-colors ${
                          n.read
                            ? 'bg-[#FFFFFF] dark:bg-[#12151B] hover:bg-[#FAF8F3] dark:hover:bg-[#1E232D]'
                            : 'bg-[#ECEAE3] dark:bg-[#181C24] screentone-light hover:bg-[#E4E1D7] dark:hover:bg-[#232935]'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => {
                            if (!n.read) void onMarkRead(n.id, false);
                            if (n.type === 'chat') {
                              setOpen(false);
                              onOpenChat();
                            } else if (n.type === 'purchase_request' && isAdmin && onOpenAdmin) {
                              setOpen(false);
                              onOpenAdmin();
                            }
                          }}
                          className="flex-1 min-w-0 flex items-start gap-3 text-left cursor-pointer disabled:opacity-60"
                        >
                          <div className="mt-0.5 p-1.5 bg-[#FAF8F3] dark:bg-[#12151B] border border-[#0A0A0A] dark:border-[#2E3646] shrink-0">
                            {getTypeIcon(n.type)}
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF] leading-snug break-words">
                                {n.title}
                              </span>
                              {!n.read && (
                                <span className="w-2.5 h-2.5 rounded-full bg-[#0077FF] border border-[#0A0A0A] dark:border-[#2E3646] shrink-0 mt-0.5" />
                              )}
                            </div>
                            <p className="text-[11px] text-[#35332E] dark:text-[#C2C8D4] leading-relaxed break-words">
                              {n.body}
                            </p>
                            <div className="font-mono text-[10px] text-[#7A7770] dark:text-[#6E7A90]">
                              {formatTime(n.createdAt)}
                            </div>
                          </div>
                        </button>
                        {isAdmin && onDeleteNotification && (
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeleteOne(n.id);
                            }}
                            aria-label="Hapus notifikasi ini untuk semua"
                            title="Hapus notifikasi (bersih di semua user & admin)"
                            className="p-1.5 border border-[#0A0A0A]/30 dark:border-[#2E3646]/40 text-[#0077FF] dark:text-[#38BDF8] hover:bg-[#0077FF] hover:text-white shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
                          >
                            {deletingId === n.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
