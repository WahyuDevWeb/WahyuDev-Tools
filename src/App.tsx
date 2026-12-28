import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { motion, AnimatePresence, useScroll, useSpring } from 'framer-motion';
import {
  ArrowRight,
  Bookmark,
  Clock,
  Crown,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Link2,
  LogOut,
  Menu,
  MessageSquare,
  MoreVertical,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
  ArrowUp,
} from 'lucide-react';
import {
  auth,
  deleteUserAccountPermanently,
  ensureUserProfile,
  getRedirectUser,
  saveUserChannelJoined,
  signOutFirebase,
} from './firebase';
import { formatFetchError, safeFetch } from './lib/safeFetch';
import { ASSETS, DEVELOPER, SOCIAL_LINKS } from './data/developer';
import {
  FALLBACK_PREVIEW_BY_STYLE,
  PLATFORM_LABELS,
  TEMPLATE_CATEGORIES,
  type TemplateCategory,
  type TemplatePlatform,
  type TrackedCreator,
  type VideoTemplate,
} from './data/videoTemplates';
import { VideoBackground } from './components/VideoBackground';
import { BrandSplash } from './components/BrandSplash';
import { AuthGate, type AuthSessionUser, type PendingGoogleAuth } from './components/AuthGate';
import { ChannelJoinGate, clearChannelOpenedState } from './components/ChannelJoinGate';
import { DeleteAccountModal } from './components/DeleteAccountModal';
import { LinkPasteBar } from './components/LinkPasteBar';
import { TemplateEditorModal } from './components/TemplateEditorModal';
import { AboutDeveloperSection } from './components/AboutDeveloperSection';
import { NotificationBell, type AppNotificationItem } from './components/NotificationBell';
import { LiveChatDrawer } from './components/LiveChatDrawer';
import { AdminDashboardView } from './components/AdminDashboardView';
import { TopUpView } from './components/TopUpView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PullToRefresh } from './components/PullToRefresh';

type AppView = 'home' | 'templates' | 'link' | 'saved' | 'vip' | 'about' | 'admin';

const SESSION_TOKEN_STORAGE = 'gh_token';
const SESSION_USER_STORAGE = 'gh_user_cache';
const CHANNEL_GATE_SESSION_KEY = 'gh_channel_gate_ok';
const FAVORITES_KEY_PREFIX = 'kv_favorites:';

const BASE_NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'home', label: 'Beranda' },
  { id: 'templates', label: 'Template' },
  { id: 'link', label: 'Studio Link' },
  { id: 'saved', label: 'Tersimpan' },
  { id: 'vip', label: 'VIP' },
  { id: 'about', label: 'Tentang' },
];

function hasChannelGatePassedForSession(email?: string | null): boolean {
  if (!email) return false;
  try {
    return window.sessionStorage.getItem(CHANNEL_GATE_SESSION_KEY) === email.trim().toLowerCase();
  } catch {
    return false;
  }
}

function markChannelGatePassedForSession(email: string) {
  try {
    window.sessionStorage.setItem(CHANNEL_GATE_SESSION_KEY, email.trim().toLowerCase());
  } catch {
    // Ignore storage errors
  }
}

function clearChannelGateSession() {
  try {
    window.sessionStorage.removeItem(CHANNEL_GATE_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

function readStoredToken(): string {
  try {
    return window.localStorage.getItem(SESSION_TOKEN_STORAGE) || '';
  } catch {
    return '';
  }
}

function readStoredUser(): AuthSessionUser | null {
  try {
    const raw = window.localStorage.getItem(SESSION_USER_STORAGE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSessionUser;
    if (parsed && parsed.email) return parsed;
    return null;
  } catch {
    return null;
  }
}

function persistSessionLocally(token: string, user: AuthSessionUser) {
  try {
    if (token) window.localStorage.setItem(SESSION_TOKEN_STORAGE, token);
    window.localStorage.setItem(SESSION_USER_STORAGE, JSON.stringify(user));
  } catch {
    // Ignore storage quota errors
  }
}

function clearLocalSession() {
  try {
    window.localStorage.removeItem(SESSION_TOKEN_STORAGE);
    window.localStorage.removeItem(SESSION_USER_STORAGE);
  } catch {
    // Ignore storage errors
  }
  clearChannelGateSession();
}

function readSavedTemplates(email?: string | null): string[] {
  if (!email) return [];
  try {
    const raw = window.localStorage.getItem(`${FAVORITES_KEY_PREFIX}${email.trim().toLowerCase()}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeSavedTemplates(email: string | null | undefined, ids: string[]) {
  if (!email) return;
  try {
    window.localStorage.setItem(
      `${FAVORITES_KEY_PREFIX}${email.trim().toLowerCase()}`,
      JSON.stringify(ids)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const { scrollYProgress } = useScroll();
  const scrollBarScale = useSpring(scrollYProgress, {
    stiffness: 420,
    damping: 36,
    restDelta: 0.001,
  });
  const [showScrollTop, setShowScrollTop] = useState(false);
  const showScrollTopRef = useRef(false);

  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 360;
      if (next !== showScrollTopRef.current) {
        showScrollTopRef.current = next;
        setShowScrollTop(next);
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const [authReady, setAuthReady] = useState(false);
  const [splashMounted, setSplashMounted] = useState(true);
  const handleSplashFinished = useCallback(() => setSplashMounted(false), []);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firebaseToken, setFirebaseToken] = useState<string>('');
  const [otpToken, setOtpToken] = useState<string>(() => readStoredToken());
  const [sessionUser, setSessionUser] = useState<AuthSessionUser | null>(() => readStoredUser());
  const [pendingGoogleAuth, setPendingGoogleAuth] = useState<PendingGoogleAuth | null>(null);
  const googlePopupBusyRef = useRef(false);
  const [channelGateConfirmed, setChannelGateConfirmed] = useState<boolean>(() => {
    const stored = readStoredUser();
    return Boolean(stored && hasChannelGatePassedForSession(stored.email));
  });
  const sessionUserRef = useRef<AuthSessionUser | null>(sessionUser);
  const pollInFlightRef = useRef(false);
  useEffect(() => {
    sessionUserRef.current = sessionUser;
    if (sessionUser) {
      persistSessionLocally(otpToken || readStoredToken(), sessionUser);
    }
  }, [sessionUser, otpToken]);

  // Navigation & Studio state
  const [view, setView] = useState<AppView>('home');
  const [platformFilter, setPlatformFilter] = useState<'all' | TemplatePlatform>('all');
  const [categoryFilter, setCategoryFilter] = useState<TemplateCategory>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [creatorFilter, setCreatorFilter] = useState<string>('all');
  const [creators, setCreators] = useState<TrackedCreator[]>([]);
  const [customTemplates, setCustomTemplates] = useState<VideoTemplate[]>([]);
  const [activeTemplate, setActiveTemplate] = useState<VideoTemplate | null>(null);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [applyingUpdates, setApplyingUpdates] = useState(false);
  const [updateNotice, setUpdateNotice] = useState<{
    pendingCount: number;
    text: string;
    previewTitles: string[];
  } | null>(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dotsMenuOpen, setDotsMenuOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatTargetEmail, setChatTargetEmail] = useState<string>('');
  const dotsMenuRef = useRef<HTMLDivElement | null>(null);

  const [presence, setPresence] = useState<{
    onlineCount: number;
    userCount?: number;
    adminCount?: number;
    totalRegistered: number;
    updatedAt?: number;
  } | null>(() => {
    try {
      const raw = window.sessionStorage.getItem('gh_presence_cache');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        onlineCount?: number;
        userCount?: number;
        adminCount?: number;
        totalRegistered?: number;
        updatedAt?: number;
      };
      if (parsed && typeof parsed.onlineCount === 'number' && parsed.onlineCount >= 0) {
        return {
          onlineCount: parsed.onlineCount,
          userCount: typeof parsed.userCount === 'number' ? parsed.userCount : undefined,
          adminCount: typeof parsed.adminCount === 'number' ? parsed.adminCount : undefined,
          totalRegistered:
            typeof parsed.totalRegistered === 'number' ? parsed.totalRegistered : parsed.onlineCount,
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
        };
      }
      return null;
    } catch {
      return null;
    }
  });
  const lastPresenceUpdatedAtRef = useRef<number>(0);
  const presenceInFlightRef = useRef<boolean>(false);
  const applyPresenceSnapshot = useCallback(
    (
      incoming:
        | {
            onlineCount?: number;
            userCount?: number;
            adminCount?: number;
            totalRegistered?: number;
            updatedAt?: number;
          }
        | null
        | undefined
    ) => {
      if (!incoming || typeof incoming.onlineCount !== 'number' || !Number.isFinite(incoming.onlineCount)) {
        return;
      }
      const nextTs = typeof incoming.updatedAt === 'number' ? incoming.updatedAt : 0;
      if (nextTs > 0 && lastPresenceUpdatedAtRef.current > 0 && nextTs < lastPresenceUpdatedAtRef.current) {
        return;
      }
      if (nextTs > lastPresenceUpdatedAtRef.current) {
        lastPresenceUpdatedAtRef.current = nextTs;
      }
      const nextOnline = Math.max(0, Math.floor(incoming.onlineCount));
      const nextTotal =
        typeof incoming.totalRegistered === 'number'
          ? Math.max(0, Math.floor(incoming.totalRegistered))
          : nextOnline;
      const nextUsers =
        typeof incoming.userCount === 'number' ? Math.max(0, Math.floor(incoming.userCount)) : undefined;
      const nextAdmins =
        typeof incoming.adminCount === 'number' ? Math.max(0, Math.floor(incoming.adminCount)) : undefined;
      setPresence((prev) => {
        if (
          prev &&
          prev.onlineCount === nextOnline &&
          prev.totalRegistered === nextTotal &&
          prev.userCount === nextUsers &&
          prev.adminCount === nextAdmins
        ) {
          return prev;
        }
        const nextObj = {
          onlineCount: nextOnline,
          userCount: nextUsers,
          adminCount: nextAdmins,
          totalRegistered: nextTotal,
          updatedAt: nextTs || Date.now(),
        };
        try {
          window.sessionStorage.setItem('gh_presence_cache', JSON.stringify(nextObj));
        } catch {
          // Ignore storage error
        }
        return nextObj;
      });
    },
    []
  );

  const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifBootstrappedRef = useRef(false);
  const [adminOnline24h, setAdminOnline24h] = useState<boolean>(true);
  const [aiAutoReplyEnabled, setAiAutoReplyEnabled] = useState<boolean>(false);

  // Load saved template IDs per user
  const sessionEmailKey = sessionUser?.email || '';
  useEffect(() => {
    setSavedIds(readSavedTemplates(sessionEmailKey));
  }, [sessionEmailKey]);

  // Load live creator collections & custom templates automatically in real-time (no built-in/default templates)
  const refreshCustomTemplates = useCallback(async () => {
    try {
      const [tplResp, crResp] = await Promise.all([
        fetch('/api/templates/custom?realtime=1', { cache: 'no-store' }),
        fetch('/api/creators', { cache: 'no-store' }),
      ]);
      if (tplResp.ok) {
        const data = await tplResp.json().catch(() => ({}));
        if (Array.isArray(data.templates)) {
          const normalized = (data.templates as VideoTemplate[]).map((t) => ({
            ...t,
            previewImage:
              t.previewImage ||
              FALLBACK_PREVIEW_BY_STYLE[t.motionStyle] ||
              FALLBACK_PREVIEW_BY_STYLE['jedag-jedug'],
          }));
          setCustomTemplates(normalized);
        }
      }
      if (crResp.ok) {
        const cData = await crResp.json().catch(() => ({}));
        if (Array.isArray(cData.creators)) {
          setCreators(cData.creators as TrackedCreator[]);
        }
      }
    } catch {
      // Keep current synced state on transient offline errors
    }
  }, []);

  useEffect(() => {
    void refreshCustomTemplates();
    fetch('/api/auth/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((sData) => {
        if (sData && typeof sData.adminOnline24h === 'boolean') {
          setAdminOnline24h(sData.adminOnline24h);
          setAiAutoReplyEnabled(!sData.adminOnline24h);
        }
      })
      .catch(() => {});

    // Real-time auto-sync: pull newly added creators & templates every 20s when visible
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshCustomTemplates();
      }
    }, 20_000);
    return () => window.clearInterval(intervalId);
  }, [refreshCustomTemplates, sessionEmailKey]);

  const allTemplates = useMemo(() => customTemplates, [customTemplates]);

  // Real-time sync for Admin Online/AI status & active session
  useEffect(() => {
    if (!sessionEmailKey) return;
    let active = true;
    const pollAdminLive = async () => {
      if (pollInFlightRef.current) return;
      pollInFlightRef.current = true;
      try {
        try {
          const resp = await fetch('/api/status/admin-live', { cache: 'no-store' });
          if (resp.ok) {
            const data = await resp.json();
            if (!active) return;
            if (typeof data.adminOnline24h === 'boolean') {
              const nextOnline = data.adminOnline24h;
              setAdminOnline24h((prev) => (prev === nextOnline ? prev : nextOnline));
              setAiAutoReplyEnabled((prev) => (prev === !nextOnline ? prev : !nextOnline));
            }
          }
        } catch {
          // Ignore transient errors
        }

        try {
          const meHeaders: Record<string, string> = { 'X-Requested-With': 'GalaxyHub' };
          const storedTok = readStoredToken();
          if (storedTok) {
            meHeaders.Authorization = `Bearer ${storedTok}`;
          } else if (auth.currentUser) {
            const freshIdToken = await auth.currentUser.getIdToken().catch(() => '');
            if (freshIdToken) meHeaders.Authorization = `Bearer ${freshIdToken}`;
          }
          const meResp = await fetch('/api/auth/me', {
            cache: 'no-store',
            credentials: 'same-origin',
            headers: meHeaders,
          });
          if (meResp.status === 401 && active) {
            const curEmail = sessionUserRef.current?.email;
            clearChannelOpenedState(curEmail);
            clearLocalSession();
            setChannelGateConfirmed(false);
            setOtpToken('');
            setSessionUser(null);
            setActiveTemplate(null);
            return;
          }
          if (meResp.ok && active) {
            const meData = await meResp.json();
            if (meData?.presence) {
              applyPresenceSnapshot(meData.presence);
            }
            if (meData?.user) {
              const srv = meData.user as AuthSessionUser;
              setSessionUser((prev) => {
                if (!prev) return prev;
                if (prev.email.toLowerCase() !== String(srv.email || '').toLowerCase()) return prev;
                const nextJoined = Boolean(srv.channelJoined || prev.channelJoined);
                const nextIsVip = Boolean(srv.isVip);
                const nextVipAM = Boolean(srv.vipAlightMotion);
                const nextVipCapcut = Boolean(srv.vipCapcut);
                const nextVipAMExp = srv.vipAlightMotionExpiresAt ?? null;
                const nextVipCapcutExp = srv.vipCapcutExpiresAt ?? null;
                const nextVipTier = srv.vipTier || 'none';
                const nextVipExpiresAt = srv.vipExpiresAt ?? null;
                const nextVipLabel = srv.vipLabel || '';
                if (
                  prev.channelJoined === nextJoined &&
                  prev.isAdmin === Boolean(srv.isAdmin) &&
                  prev.name === (srv.name || prev.name) &&
                  Boolean(prev.isVip) === nextIsVip &&
                  Boolean(prev.vipAlightMotion) === nextVipAM &&
                  Boolean(prev.vipCapcut) === nextVipCapcut &&
                  (prev.vipAlightMotionExpiresAt ?? null) === nextVipAMExp &&
                  (prev.vipCapcutExpiresAt ?? null) === nextVipCapcutExp &&
                  (prev.vipTier || 'none') === nextVipTier &&
                  (prev.vipExpiresAt ?? null) === nextVipExpiresAt
                ) {
                  return prev;
                }
                const merged: AuthSessionUser = {
                  ...prev,
                  name: srv.name || prev.name,
                  channelJoined: nextJoined,
                  isAdmin: Boolean(srv.isAdmin),
                  role: srv.role === 'admin' ? 'admin' : 'user',
                  isVip: nextIsVip,
                  vipAlightMotion: nextVipAM,
                  vipCapcut: nextVipCapcut,
                  vipAlightMotionExpiresAt: nextVipAMExp,
                  vipCapcutExpiresAt: nextVipCapcutExp,
                  vipTier: nextVipTier,
                  vipExpiresAt: nextVipExpiresAt,
                  vipLabel: nextVipLabel,
                };
                persistSessionLocally(storedTok, merged);
                return merged;
              });
            }
          }
        } catch {
          // Ignore transient errors
        }
      } finally {
        pollInFlightRef.current = false;
      }
    };
    pollAdminLive();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        pollAdminLive();
      }
    }, 12_000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        pollAdminLive();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [sessionEmailKey, applyPresenceSnapshot]);

  // Close 3-dot menu on outside click
  useEffect(() => {
    if (!dotsMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (dotsMenuRef.current && !dotsMenuRef.current.contains(e.target as Node)) {
        setDotsMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [dotsMenuOpen]);

  // Combined Online Presence heartbeat
  useEffect(() => {
    if (!sessionEmailKey) {
      setPresence(null);
      lastPresenceUpdatedAtRef.current = 0;
      try {
        window.sessionStorage.removeItem('gh_presence_cache');
      } catch {
        // Ignore storage error
      }
      return;
    }

    let active = true;
    const sendHeartbeat = async () => {
      if (presenceInFlightRef.current) return;
      presenceInFlightRef.current = true;
      try {
        const headers: Record<string, string> = { 'X-Requested-With': 'GalaxyHub' };
        const storedTok = readStoredToken();
        if (storedTok) {
          headers.Authorization = `Bearer ${storedTok}`;
        } else if (otpToken) {
          headers.Authorization = `Bearer ${otpToken}`;
        } else if (auth.currentUser) {
          const fresh = await auth.currentUser.getIdToken().catch(() => firebaseToken);
          if (fresh) headers.Authorization = `Bearer ${fresh}`;
        } else if (firebaseToken) {
          headers.Authorization = `Bearer ${firebaseToken}`;
        }
        const resp = await fetch('/api/presence/heartbeat', {
          method: 'POST',
          cache: 'no-store',
          credentials: 'same-origin',
          headers,
        });
        if (!resp.ok) return;
        const data = await resp.json();
        if (active && !data?.presenceUnavailable) {
          applyPresenceSnapshot(data);
        }
      } catch {
        // Keep current count intact
      } finally {
        presenceInFlightRef.current = false;
      }
    };

    sendHeartbeat();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    }, 25_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [sessionEmailKey, otpToken, firebaseToken, applyPresenceSnapshot]);

  // Firebase Auth & Session Hydration (strictly preserved)
  useEffect(() => {
    getRedirectUser().catch(() => null);
    let active = true;

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      const isGoogleProvider = Boolean(
        fbUser?.providerData?.some((p) => p.providerId === 'google.com')
      );
      if (fbUser && (fbUser.emailVerified || isGoogleProvider)) {
        setFirebaseUser(fbUser);
        try {
          const idToken = await fbUser.getIdToken();
          if (!active) return;
          setFirebaseToken(idToken);

          if (googlePopupBusyRef.current) {
            if (active) setAuthReady(true);
            return;
          }

          const googleResp = await fetch('/api/auth/google', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'GalaxyHub',
            },
            body: JSON.stringify({ idToken }),
          });
          const googleData = await googleResp.json().catch(() => null);
          if (!active) return;

          if (googleData?.requiresOtp) {
            clearLocalSession();
            setOtpToken('');
            setSessionUser(null);
            setPendingGoogleAuth({
              idToken,
              email: String(googleData.email || fbUser.email || ''),
              name: String(googleData.name || fbUser.displayName || 'Kreator'),
              otpToken: String(googleData.otpToken || ''),
              cooldownSeconds: Number(googleData.cooldownSeconds || 60),
              message: typeof googleData.message === 'string' ? googleData.message : undefined,
              errorMessage:
                googleResp.status >= 400 && typeof googleData.error === 'string'
                  ? googleData.error
                  : undefined,
            });
            setAuthReady(true);
            return;
          }

          if (!googleResp.ok || !googleData?.ok || !googleData?.user || !googleData?.token) {
            if (googleResp.status === 401 || googleResp.status === 403) {
              clearChannelOpenedState(fbUser.email);
              clearLocalSession();
              setOtpToken('');
              setSessionUser(null);
            } else {
              const cached = readStoredUser();
              if (
                cached &&
                readStoredToken() &&
                cached.email.toLowerCase() === (fbUser.email || '').toLowerCase()
              ) {
                setSessionUser(cached);
                setOtpToken(readStoredToken());
              } else {
                setSessionUser(null);
              }
            }
            setAuthReady(true);
            return;
          }

          setPendingGoogleAuth(null);
          const serverToken = String(googleData.token);
          const serverUser = googleData.user as AuthSessionUser;
          const serverKey = serverUser?.apiKey || `glx_${fbUser.uid.slice(0, 18)}`;

          let profile: Awaited<ReturnType<typeof ensureUserProfile>> | null = null;
          try {
            profile = await ensureUserProfile(fbUser, serverKey);
          } catch (fsErr) {
            console.warn('Firestore profile sync skipped:', fsErr);
          }
          if (!active) return;

          const nextUser: AuthSessionUser = {
            id: serverUser?.id || fbUser.uid,
            email: serverUser?.email || profile?.email || fbUser.email || '',
            name: serverUser?.name || profile?.displayName || fbUser.displayName || 'Kreator',
            provider: 'google',
            emailVerified: true,
            apiKey: serverKey,
            channelJoined: Boolean(profile?.channelJoined || serverUser?.channelJoined),
            totalRequests: Number(serverUser?.totalRequests || 0),
            limitBalance: serverUser?.isAdmin ? 999999 : Math.max(0, Number(serverUser?.limitBalance ?? 0)),
            totalLimitUsed: Math.max(0, Number(serverUser?.totalLimitUsed ?? 0)),
            limitVersion: Number(serverUser?.limitVersion ?? 0),
            role: serverUser?.role === 'admin' ? 'admin' : 'user',
            isAdmin: Boolean(serverUser?.isAdmin),
            isVip: Boolean(serverUser?.isVip),
            vipAlightMotion: Boolean(serverUser?.vipAlightMotion),
            vipCapcut: Boolean(serverUser?.vipCapcut),
            vipAlightMotionExpiresAt: serverUser?.vipAlightMotionExpiresAt ?? null,
            vipCapcutExpiresAt: serverUser?.vipCapcutExpiresAt ?? null,
            vipTier: serverUser?.vipTier || 'none',
            vipExpiresAt: serverUser?.vipExpiresAt ?? null,
            vipLabel: serverUser?.vipLabel || '',
          };
          if (serverToken) setOtpToken(serverToken);
          setSessionUser(nextUser);
          persistSessionLocally(serverToken || readStoredToken(), nextUser);
        } catch (err) {
          console.error('Auth sync error:', err);
          if (!active) return;
          const cached = readStoredUser();
          if (
            cached &&
            readStoredToken() &&
            cached.email.toLowerCase() === (fbUser.email || '').toLowerCase()
          ) {
            setSessionUser(cached);
          } else {
            setSessionUser(null);
          }
        }
        if (active) setAuthReady(true);
        return;
      }

      setFirebaseUser(null);
      setFirebaseToken('');

      const storedToken = readStoredToken();
      const storedUser = readStoredUser();

      try {
        const headers: Record<string, string> = { 'X-Requested-With': 'GalaxyHub' };
        if (storedToken) {
          headers.Authorization = `Bearer ${storedToken}`;
        }
        const resp = await fetch('/api/auth/me', {
          cache: 'no-store',
          credentials: 'same-origin',
          headers,
        });
        if (resp.ok) {
          const data = await resp.json();
          if (active && data?.user) {
            const hydrated: AuthSessionUser = {
              ...data.user,
              channelJoined: Boolean(data.user.channelJoined),
              isAdmin: Boolean(data.user.isAdmin),
              role: data.user.role === 'admin' ? 'admin' : 'user',
            };
            setSessionUser(hydrated);
            persistSessionLocally(storedToken, hydrated);
            if (storedToken) setOtpToken(storedToken);
            setAuthReady(true);
            return;
          }
        }
        if (resp.status === 401) {
          if (active) {
            clearChannelOpenedState(storedUser?.email);
            clearLocalSession();
            setOtpToken('');
            setSessionUser(null);
            setAuthReady(true);
          }
          return;
        }
      } catch {
        if (active && storedUser) {
          setSessionUser(storedUser);
          if (storedToken) setOtpToken(storedToken);
          setAuthReady(true);
          return;
        }
      }

      if (active) {
        if (storedToken && storedUser) {
          setSessionUser(storedUser);
          setOtpToken(storedToken);
        } else {
          setSessionUser(null);
        }
        setAuthReady(true);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const authHeader = useMemo(() => {
    if (otpToken) return `Bearer ${otpToken}`;
    if (firebaseToken) return `Bearer ${firebaseToken}`;
    const stored = readStoredToken();
    return stored ? `Bearer ${stored}` : '';
  }, [otpToken, firebaseToken]);

  const handleCheckCreatorUpdates = useCallback(async () => {
    if (!authHeader) return;
    setCheckingUpdates(true);
    try {
      const resp = await fetch('/api/creators/check-updates', {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: {
          'X-Requested-With': 'GalaxyHub',
          Authorization: authHeader,
        },
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        setUpdateNotice({
          pendingCount: 0,
          text: data?.error || 'Gagal memeriksa update template/preset creator.',
          previewTitles: [],
        });
        return;
      }
      const pendingCount = Number(data.pendingCount || 0);
      const items = Array.isArray(data.pendingItems)
        ? (data.pendingItems as Array<{ creatorName?: string; title?: string }>)
        : [];
      if (pendingCount > 0) {
        setUpdateNotice({
          pendingCount,
          text: `Ditemukan ${pendingCount} template CapCut / preset Alight Motion baru! Klik "Update Sekarang" untuk memasukkannya ke web.`,
          previewTitles: items
            .slice(0, 3)
            .map((it) => `${it.creatorName || 'Creator'}: ${it.title || 'Preset Baru'}`),
        });
      } else {
        setUpdateNotice({
          pendingCount: 0,
          text: `Seluruh template & preset creator sudah up-to-date (${data.totalTemplates ?? customTemplates.length} item siap pakai).`,
          previewTitles: [],
        });
      }
    } catch {
      setUpdateNotice({
        pendingCount: 0,
        text: 'Koneksi terputus saat mengecek update creator.',
        previewTitles: [],
      });
    } finally {
      setCheckingUpdates(false);
    }
  }, [authHeader, customTemplates.length]);

  const handleApplyCreatorUpdates = useCallback(async () => {
    if (!authHeader) return;
    setApplyingUpdates(true);
    try {
      const resp = await fetch('/api/creators/sync-updates', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'X-Requested-With': 'GalaxyHub',
          Authorization: authHeader,
        },
      });
      const data = await resp.json().catch(() => ({}));
      await refreshCustomTemplates();
      if (resp.ok && data?.ok) {
        const imported = Number(data.importedCount || 0);
        setUpdateNotice({
          pendingCount: 0,
          text:
            imported > 0
              ? `${imported} template CapCut & preset Alight Motion terbaru berhasil masuk ke katalog web!`
              : 'Semua template & preset creator sudah sinkron penuh.',
          previewTitles: [],
        });
      }
    } catch {
      setUpdateNotice({
        pendingCount: 0,
        text: 'Gagal menerapkan pembaruan. Coba beberapa saat lagi.',
        previewTitles: [],
      });
    } finally {
      setApplyingUpdates(false);
    }
  }, [authHeader, refreshCustomTemplates]);

  // Notifications & unread chat polling
  const fetchNotifications = useCallback(async () => {
    if (!sessionUserRef.current) return;
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'GalaxyHub' };
      const tok = otpToken || firebaseToken || readStoredToken();
      if (tok) headers.Authorization = `Bearer ${tok}`;
      const resp = await fetch('/api/notifications', {
        credentials: 'same-origin',
        headers,
      });
      if (!resp.ok) return;
      const data = await resp.json();
      const list = (Array.isArray(data.notifications) ? data.notifications : []) as AppNotificationItem[];
      setNotifications(list);
      const nextUnreadNotif = Number(data.unreadCount || 0);
      const nextUnreadChat = Number(data.unreadChatCount || 0);
      setUnreadNotifCount((prev) => (prev === nextUnreadNotif ? prev : nextUnreadNotif));
      setUnreadChatCount((prev) => (prev === nextUnreadChat ? prev : nextUnreadChat));

      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        if (notifBootstrappedRef.current) {
          for (const n of list) {
            if (!n.read && !seenNotifIdsRef.current.has(n.id)) {
              try {
                new Notification(n.title, {
                  body: n.body,
                  icon: ASSETS.developerAvatar,
                });
              } catch {
                // Ignore notification errors in sandboxed iframes
              }
            }
          }
        }
      }
      list.forEach((n) => seenNotifIdsRef.current.add(n.id));
      notifBootstrappedRef.current = true;
    } catch {
      // Ignore transient poll errors
    }
  }, [otpToken, firebaseToken]);

  useEffect(() => {
    if (!sessionEmailKey) {
      setNotifications([]);
      setUnreadNotifCount(0);
      setUnreadChatCount(0);
      seenNotifIdsRef.current = new Set();
      notifBootstrappedRef.current = false;
      return;
    }
    fetchNotifications();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotifications();
      }
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [sessionEmailKey, fetchNotifications]);

  const handleMarkNotificationRead = useCallback(
    async (id?: string, all?: boolean) => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'GalaxyHub',
      };
      if (authHeader) headers.Authorization = authHeader;
      await fetch('/api/notifications/read', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ id, all }),
      }).catch(() => {});
      fetchNotifications();
    },
    [authHeader, fetchNotifications]
  );

  const handleDeleteNotification = useCallback(
    async (id: string) => {
      const headers: Record<string, string> = { 'X-Requested-With': 'GalaxyHub' };
      if (authHeader) headers.Authorization = authHeader;
      await fetch(`/api/admin/notifications/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers,
      }).catch(() => {});
      fetchNotifications();
    },
    [authHeader, fetchNotifications]
  );

  const handleClearAllNotifications = useCallback(async () => {
    const headers: Record<string, string> = { 'X-Requested-With': 'GalaxyHub' };
    if (authHeader) headers.Authorization = authHeader;
    await fetch('/api/admin/notifications', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers,
    }).catch(() => {});
    fetchNotifications();
  }, [authHeader, fetchNotifications]);

  const handleToggleAdminOnline = useCallback(
    async (nextOnline: boolean) => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'GalaxyHub',
      };
      if (authHeader) headers.Authorization = authHeader;
      const resp = await fetch('/api/admin/live-status', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          adminOnline24h: nextOnline,
          aiAutoReplyEnabled: !nextOnline,
        }),
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => ({}));
        if (typeof data.adminOnline24h === 'boolean') {
          const next = data.adminOnline24h;
          setAdminOnline24h((prev) => (prev === next ? prev : next));
          setAiAutoReplyEnabled((prev) => (prev === !next ? prev : !next));
        }
      }
    },
    [authHeader]
  );

  const handleOpenChatWithUser = useCallback((email: string) => {
    setChatTargetEmail(email);
    setChatOpen(true);
  }, []);

  const handleLiveStatusChanged = useCallback(
    ({ adminOnline24h: nextOn }: { adminOnline24h: boolean; aiAutoReplyEnabled: boolean }) => {
      setAdminOnline24h((prev) => (prev === nextOn ? prev : nextOn));
      setAiAutoReplyEnabled((prev) => (prev === !nextOn ? prev : !nextOn));
    },
    []
  );

  const handleChatRead = useCallback(() => {
    setUnreadChatCount((prev) => (prev === 0 ? prev : 0));
  }, []);

  const handleEmailAuthenticated = useCallback((token: string, user: AuthSessionUser) => {
    const normalized: AuthSessionUser = {
      ...user,
      channelJoined: Boolean(user.channelJoined),
      isAdmin: Boolean(user.isAdmin),
      role: user.role === 'admin' ? 'admin' : 'user',
    };
    setPendingGoogleAuth(null);
    clearChannelGateSession();
    setChannelGateConfirmed(false);
    setOtpToken(token);
    setSessionUser(normalized);
    persistSessionLocally(token, normalized);
    setView(normalized.isAdmin ? 'admin' : 'home');
  }, []);

  const handleGooglePopupBusyChange = useCallback((busy: boolean) => {
    googlePopupBusyRef.current = busy;
  }, []);

  const handleCancelPendingGoogle = useCallback(() => {
    setPendingGoogleAuth(null);
    setFirebaseUser(null);
    setFirebaseToken('');
    signOutFirebase().catch(() => {});
  }, []);

  const handleSignOut = async () => {
    setDotsMenuOpen(false);
    setDeleteModalOpen(false);
    setChatOpen(false);
    clearChannelOpenedState(sessionUser?.email);
    clearLocalSession();
    setChannelGateConfirmed(false);
    setOtpToken('');
    setSessionUser(null);
    setActiveTemplate(null);
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'GalaxyHub' },
    }).catch(() => {});
    if (firebaseUser) {
      await signOutFirebase().catch(() => {});
    }
  };

  const handleConfirmChannelJoined = async () => {
    if (!sessionUser) return;
    const maxAttempts = 3;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'GalaxyHub',
      };
      const liveToken = otpToken || firebaseToken || readStoredToken();
      if (liveToken) {
        headers.Authorization = `Bearer ${liveToken}`;
      } else if (authHeader) {
        headers.Authorization = authHeader;
      }

      try {
        const resp = await safeFetch(
          '/api/auth/channel-joined',
          {
            method: 'POST',
            credentials: 'same-origin',
            headers,
            body: JSON.stringify({ joined: true }),
          },
          { retries: 0, timeoutMs: 12000 }
        );

        if (resp.ok) {
          lastError = null;
          break;
        }
        const data = (await resp.json().catch(() => ({}))) as { error?: string };
        const isTransient = resp.status >= 500 || resp.status === 429;
        lastError = new Error(
          data.error ||
            (isTransient
              ? 'Server sedang sibuk. Silakan ketuk "Masuk Sekarang" lagi sebentar.'
              : 'Gagal menyimpan konfirmasi saluran.')
        );
        if (!isTransient || attempt === maxAttempts - 1) throw lastError;
      } catch (err) {
        const friendly = formatFetchError(err, 'Gagal menyimpan konfirmasi saluran.');
        const isRetryable = friendly.startsWith('Koneksi ') && attempt < maxAttempts - 1;
        lastError = new Error(friendly);
        if (!isRetryable) throw lastError;
      }
      await new Promise((resolve) => window.setTimeout(resolve, 600 * (attempt + 1)));
    }
    if (lastError) throw lastError;

    if (firebaseUser) {
      await saveUserChannelJoined(firebaseUser.uid, true).catch(() => {});
    }
    clearChannelOpenedState(sessionUser.email);
    markChannelGatePassedForSession(sessionUser.email);
    setChannelGateConfirmed(true);
    setSessionUser((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, channelJoined: true };
      persistSessionLocally(otpToken || readStoredToken(), updated);
      return updated;
    });
  };

  const handleConfirmDeleteAccount = async () => {
    if (!sessionUser) return;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'GalaxyHub',
    };
    if (authHeader) headers.Authorization = authHeader;

    const resp = await fetch('/api/auth/account', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify({ confirm: 'HAPUS' }),
    });
    if (!resp.ok) {
      const data = await resp.json().catch(() => ({}));
      throw new Error(data.error || 'Gagal menghapus akun di server.');
    }

    if (firebaseUser) {
      await deleteUserAccountPermanently(firebaseUser);
    }

    clearChannelOpenedState(sessionUser.email);
    clearLocalSession();
    try {
      window.localStorage.removeItem(`${FAVORITES_KEY_PREFIX}${sessionUser.email.trim().toLowerCase()}`);
    } catch {
      // Ignore
    }
    setDeleteModalOpen(false);
    setDotsMenuOpen(false);
    setChatOpen(false);
    setOtpToken('');
    setSessionUser(null);
    setActiveTemplate(null);
    setSavedIds([]);
  };

  const handleToggleSaveTemplate = useCallback(
    (templateId: string) => {
      setSavedIds((prev) => {
        const next = prev.includes(templateId)
          ? prev.filter((id) => id !== templateId)
          : [templateId, ...prev];
        writeSavedTemplates(sessionUserRef.current?.email, next);
        return next;
      });
    },
    []
  );

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTemplates.filter((tpl) => {
      if (platformFilter !== 'all' && tpl.platform !== platformFilter) return false;
      if (categoryFilter !== 'Semua' && tpl.category !== categoryFilter) return false;
      if (creatorFilter !== 'all' && tpl.creatorId !== creatorFilter) return false;
      if (q) {
        const hay = `${tpl.title} ${tpl.description} ${tpl.author} ${tpl.platform} ${tpl.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allTemplates, platformFilter, categoryFilter, creatorFilter, searchQuery]);

  const savedTemplates = useMemo(
    () => allTemplates.filter((tpl) => savedIds.includes(tpl.id)),
    [allTemplates, savedIds]
  );

  const featuredTemplates = useMemo(() => allTemplates.slice(0, 6), [allTemplates]);

  const isAdmin = Boolean(sessionUser?.isAdmin || sessionUser?.role === 'admin');
  const needsChannelGate = Boolean(
    sessionUser && !isAdmin && !channelGateConfirmed && !sessionUser.channelJoined
  );
  const navItems = useMemo(
    () => (isAdmin ? [...BASE_NAV_ITEMS, { id: 'admin' as AppView, label: 'Admin' }] : BASE_NAV_ITEMS),
    [isAdmin]
  );

  const navigateTo = useCallback((target: AppView) => {
    setView(target);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const userInitial = (sessionUser?.name?.trim()?.[0] || sessionUser?.email?.[0] || 'K').toUpperCase();

  return (
    <>
      {splashMounted && <BrandSplash ready={authReady} onFinished={handleSplashFinished} />}

      {!authReady ? (
        <div className="min-h-[100dvh] bg-[#FAF8F3]" aria-hidden="true" />
      ) : !sessionUser ? (
        <AuthGate
          onEmailAuthenticated={handleEmailAuthenticated}
          pendingGoogleAuth={pendingGoogleAuth}
          onCancelPendingGoogle={handleCancelPendingGoogle}
          onGooglePopupBusyChange={handleGooglePopupBusyChange}
        />
      ) : needsChannelGate ? (
        <ChannelJoinGate
          userName={sessionUser.name}
          userEmail={sessionUser.email}
          onConfirmJoined={handleConfirmChannelJoined}
          onSignOut={handleSignOut}
        />
      ) : (
        <div className="min-h-screen flex flex-col relative text-[#0A0A0A] overflow-x-clip">
          <VideoBackground />

          {/* Top Scroll Progress Bar */}
          <motion.div
            aria-hidden="true"
            style={{ scaleX: scrollBarScale }}
            className="fixed top-0 inset-x-0 h-[3px] bg-[#D61F26] origin-left z-50 pointer-events-none"
          />

          {/* Compact Ink Status Bar with Online Counter */}
          <div className="bg-[#0A0A0A] text-[#FAF8F3] border-b border-white/15">
            <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-9 flex items-center justify-between gap-2 sm:gap-3 text-[11px] font-mono">
              <div className="inline-flex items-center gap-2 font-bold">
                <span className="w-2 h-2 rounded-full bg-[#19C37D] shrink-0" aria-hidden="true" />
                <Users className="w-3.5 h-3.5 text-[#19C37D] shrink-0" />
                <span className="tabular-nums">
                  {presence ? presence.onlineCount : 1} Online
                </span>
              </div>

              <div className="inline-flex items-center gap-2 min-w-0">
                <span className="w-5 h-5 bg-[#D61F26] text-white font-display text-[10px] flex items-center justify-center shrink-0">
                  {userInitial}
                </span>
                <span className="font-bold truncate max-w-[140px] sm:max-w-[220px]">
                  {sessionUser.name}
                </span>
                {isAdmin ? (
                  <span className="hidden sm:inline px-1.5 py-0.5 bg-[#D61F26] text-white text-[9px] font-bold">
                    ADMIN
                  </span>
                ) : sessionUser.isVip ? (
                  <button
                    type="button"
                    onClick={() => navigateTo('vip')}
                    className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#0F7B53] text-white text-[9px] font-bold cursor-pointer"
                  >
                    <Crown className="w-2.5 h-2.5" />
                    <span>VIP</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigateTo('vip')}
                    className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#D61F26] text-white text-[9px] font-bold cursor-pointer"
                  >
                    <Crown className="w-2.5 h-2.5" />
                    <span>UPGRADE VIP</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Sticky Editorial Manga Header */}
          <header className="sticky top-0 z-40 bg-[#FAF8F3] border-b-[3px] border-[#0A0A0A]">
            <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-3">
              {/* Brand Wordmark — full VORTEX MOTION text without truncation on 320px+ phones */}
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className="font-display text-[11px] min-[360px]:text-[12px] min-[400px]:text-[14px] sm:text-xl lg:text-2xl leading-none tracking-tight bg-[#0A0A0A] text-[#FAF8F3] px-2 min-[390px]:px-2.5 sm:px-3.5 py-1.5 border-2 border-[#0A0A0A] shadow-[2px_2px_0px_#D61F26] sm:shadow-[3px_3px_0px_#D61F26] whitespace-nowrap shrink-0 cursor-pointer hover:-translate-y-0.5 transition-transform"
              >
                VORTEX MOTION
              </button>

              {/* Desktop Navigation */}
              <nav className="hidden lg:flex items-center gap-1" aria-label="Navigasi utama">
                {navItems.map((item) => {
                  const active = view === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTo(item.id)}
                      className={`px-3.5 py-2 text-xs font-bold border-2 transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#0A0A0A] text-[#FAF8F3] border-[#0A0A0A] shadow-[2px_2px_0px_#D61F26]'
                          : 'bg-transparent text-[#0A0A0A] border-transparent hover:border-[#0A0A0A] hover:bg-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </nav>

              {/* Right Utility Controls */}
              <div className="flex items-center gap-1 min-[390px]:gap-1.5 sm:gap-2 shrink-0">
                <NotificationBell
                  notifications={notifications}
                  unreadCount={unreadNotifCount}
                  isAdmin={isAdmin}
                  onMarkRead={handleMarkNotificationRead}
                  onDeleteNotification={isAdmin ? handleDeleteNotification : undefined}
                  onClearAllNotifications={isAdmin ? handleClearAllNotifications : undefined}
                  onOpenChat={() => setChatOpen(true)}
                  onOpenAdmin={isAdmin ? () => navigateTo('admin') : undefined}
                />

                {/* 3-Dot Account Menu */}
                <div className="relative" ref={dotsMenuRef}>
                  <button
                    type="button"
                    onClick={() => setDotsMenuOpen((o) => !o)}
                    aria-label="Menu akun"
                    className="w-8 h-8 min-[390px]:w-9 min-[390px]:h-9 sm:w-10 sm:h-10 bg-white border-2 border-[#0A0A0A] shadow-[2px_2px_0px_#0A0A0A] flex items-center justify-center cursor-pointer hover:bg-[#ECEAE3]"
                  >
                    <MoreVertical className="w-4 h-4 text-[#0A0A0A]" />
                  </button>

                  <AnimatePresence>
                    {dotsMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.96 }}
                        transition={{ duration: 0.14 }}
                        className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-24px)] bg-white border-[3px] border-[#0A0A0A] shadow-[6px_6px_0px_#0A0A0A] overflow-hidden z-50"
                      >
                        <div className="bg-[#0A0A0A] text-[#FAF8F3] px-4 py-3 border-b-2 border-[#0A0A0A]">
                          <div className="font-display text-sm truncate">{sessionUser.name}</div>
                          <div className="font-mono text-[10px] text-[#DCDAD2] truncate">
                            {sessionUser.email}
                          </div>
                        </div>

                        <div className="p-1.5 space-y-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDotsMenuOpen(false);
                              setChatOpen(true);
                            }}
                            className="w-full text-left px-3 py-2.5 text-xs font-bold text-[#0A0A0A] hover:bg-[#FFF9E6] border-2 border-transparent hover:border-[#0A0A0A] flex items-center gap-2.5 cursor-pointer"
                          >
                            <MessageSquare className="w-4 h-4 text-[#1D9BF0] shrink-0" />
                            <span>{isAdmin ? 'Inbox Live Chat' : 'Live Chat Admin'}</span>
                          </button>

                          <a
                            href={DEVELOPER.whatsappChannel}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setDotsMenuOpen(false)}
                            className="w-full text-left px-3 py-2.5 text-xs font-bold text-[#0A0A0A] hover:bg-[#FFF9E6] border-2 border-transparent hover:border-[#0A0A0A] flex items-center gap-2.5"
                          >
                            <ExternalLink className="w-4 h-4 text-[#0F7B53] shrink-0" />
                            <span>Saluran WhatsApp Resmi</span>
                          </a>

                          <PWAInstallButton
                            variant="menu-item"
                            onAfterAction={() => setDotsMenuOpen(false)}
                          />

                          <div className="my-1 border-t-2 border-[#0A0A0A]/15" />

                          <button
                            type="button"
                            onClick={handleSignOut}
                            className="w-full text-left px-3 py-2.5 text-xs font-bold text-[#0A0A0A] hover:bg-[#ECEAE3] border-2 border-transparent hover:border-[#0A0A0A] flex items-center gap-2.5 cursor-pointer"
                          >
                            <LogOut className="w-4 h-4 shrink-0" />
                            <span>Keluar ({sessionUser.name}) — Data Aman</span>
                          </button>

                          {!isAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setDotsMenuOpen(false);
                                setDeleteModalOpen(true);
                              }}
                              className="w-full text-left px-3 py-2.5 text-xs font-bold text-[#D61F26] hover:bg-[#FEE2E2] border-2 border-transparent hover:border-[#D61F26] flex items-center gap-2.5 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 shrink-0" />
                              <span>Hapus Akun Permanen</span>
                            </button>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Mobile Drawer Toggle */}
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((o) => !o)}
                  aria-label="Buka menu navigasi"
                  className="lg:hidden w-8 h-8 min-[390px]:w-9 min-[390px]:h-9 sm:w-10 sm:h-10 bg-white border-2 border-[#0A0A0A] shadow-[2px_2px_0px_#0A0A0A] flex items-center justify-center cursor-pointer"
                >
                  {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Mobile Nav Drawer */}
            <AnimatePresence>
              {mobileMenuOpen && (
                <motion.nav
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="lg:hidden overflow-hidden border-t-2 border-[#0A0A0A] bg-white"
                  aria-label="Navigasi seluler"
                >
                  <div className="p-3 grid grid-cols-2 gap-2">
                    {navItems.map((item) => {
                      const active = view === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigateTo(item.id)}
                          className={`px-3 py-2.5 text-xs font-bold border-2 border-[#0A0A0A] cursor-pointer text-left ${
                            active
                              ? 'bg-[#0A0A0A] text-[#FAF8F3] shadow-[2px_2px_0px_#D61F26]'
                              : 'bg-[#FAF8F3] text-[#0A0A0A]'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </motion.nav>
              )}
            </AnimatePresence>
          </header>

          {/* Main Content */}
          <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-10 min-w-0">
            <AnimatePresence mode="wait">
              {view === 'home' && (
                <motion.div
                  key="view-home"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-8 sm:space-y-12 min-w-0"
                >
                  {/* Editorial Hero + Featured Template Preview */}
                  <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch min-w-0">
                    <div className="lg:col-span-7 manga-panel bg-[#FFFFFF] p-5 sm:p-8 flex flex-col justify-between gap-5 sm:gap-6 screentone-light min-w-0 mr-[5px] sm:mr-0">
                      <div className="space-y-3.5 sm:space-y-4">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] sm:text-[11px] font-bold">
                          <span className="manga-stamp px-2.5 py-0.5 text-[10px] whitespace-nowrap shrink-0">
                            GRATIS &amp; CEPAT
                          </span>
                          <span className="text-[#0A0A0A] whitespace-nowrap">CAPCUT · ALIGHT MOTION · MP4</span>
                        </div>
                        <h1 className="font-display text-[1.7rem] min-[380px]:text-3xl sm:text-5xl text-[#0A0A0A] leading-[1.08] tracking-tight">
                          Bikin Video Viral Pakai Fotomu Sendiri.
                        </h1>
                        <p className="text-sm sm:text-base text-[#35332E] leading-relaxed font-medium max-w-xl">
                          Pilih atau tempel link <strong>Template CapCut</strong> dan <strong>Preset Alight Motion</strong> tanpa perlu membuka aplikasinya. Pasang fotomu, atur klip &amp; musik, lalu ekspor langsung jadi video <strong>MP4 HD</strong>.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => navigateTo('templates')}
                          className="manga-btn-crimson px-5 py-3 text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-white" />
                          <span>
                            {allTemplates.length > 0
                              ? `Jelajahi ${allTemplates.length} Template`
                              : 'Jelajahi Katalog Creator'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigateTo('link')}
                          className="manga-btn-ink px-5 py-3 text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                        >
                          <Link2 className="w-4 h-4 text-[#FF6B6B]" />
                          <span>Tempel Link Video</span>
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => navigateTo('admin')}
                            className="manga-btn-paper px-4 py-3 text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                          >
                            <ShieldCheck className="w-4 h-4 text-[#D61F26]" />
                            <span>Panel Admin</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Featured Spot Card */}
                    {featuredTemplates[0] && (
                      <button
                        type="button"
                        onClick={() => setActiveTemplate(featuredTemplates[0])}
                        className="lg:col-span-5 manga-panel bg-[#0A0A0A] text-[#FAF8F3] overflow-hidden relative min-h-[280px] sm:min-h-[320px] text-left group cursor-pointer"
                      >
                        <img
                          src={featuredTemplates[0].previewImage}
                          alt={featuredTemplates[0].title}
                          className="absolute inset-0 w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/35 to-transparent" />
                        <div className="absolute top-4 left-4 flex items-center gap-2">
                          <span className="manga-stamp px-2.5 py-0.5 text-[10px]">
                            PALING VIRAL
                          </span>
                          <span className="bg-[#0A0A0A]/90 text-white border border-white/40 px-2 py-0.5 font-mono text-[10px] font-bold">
                            {PLATFORM_LABELS[featuredTemplates[0].platform]}
                          </span>
                        </div>
                        <div className="absolute bottom-5 left-5 right-5 space-y-2">
                          <h2 className="font-display text-2xl leading-tight text-white">
                            {featuredTemplates[0].title}
                          </h2>
                          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#FAF8F3]/90">
                            <span>{featuredTemplates[0].slotCount} Foto</span>
                            <span>·</span>
                            <span>{featuredTemplates[0].durationSec} Detik</span>
                            <span>·</span>
                            <span>{featuredTemplates[0].bpm} BPM</span>
                          </div>
                          <div className="inline-flex items-center gap-1.5 font-display text-xs bg-[#D61F26] text-white px-3 py-1.5 border-2 border-white">
                            <span>Ganti Foto Sekarang</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </div>
                        </div>
                      </button>
                    )}
                  </section>

                  {/* Paste Link Bar (TikTok / YouTube / CapCut / Alight Motion) */}
                  <LinkPasteBar
                    authHeader={authHeader}
                    onOpenResolvedTemplate={(tpl) => setActiveTemplate(tpl)}
                    onTemplateShared={refreshCustomTemplates}
                  />

                  {/* Quick Categories */}
                  <section className="space-y-4">
                    <div className="flex items-end justify-between gap-4 border-b-[3px] border-[#0A0A0A] pb-3">
                      <h2 className="font-display text-2xl text-[#0A0A0A]">Kategori Viral</h2>
                      <button
                        type="button"
                        onClick={() => {
                          setPlatformFilter('all');
                          setCategoryFilter('Semua');
                          navigateTo('templates');
                        }}
                        className="font-mono text-xs font-bold text-[#D61F26] hover:underline cursor-pointer"
                      >
                        Lihat semua →
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
                      {TEMPLATE_CATEGORIES.filter((c) => c !== 'Semua').map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            setCategoryFilter(cat);
                            setPlatformFilter('all');
                            navigateTo('templates');
                          }}
                          className="manga-card p-3.5 text-left space-y-1 cursor-pointer group"
                        >
                          <div className="font-display text-sm text-[#0A0A0A] group-hover:text-[#D61F26] transition-colors">
                            {cat}
                          </div>
                          <div className="font-mono text-[10px] font-bold text-[#52504A]">
                            {allTemplates.filter((t) => t.category === cat).length} template
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Creator Showcase Strip (Home) */}
                  {creators.length > 0 && (
                    <section className="space-y-4">
                      <div className="flex items-end justify-between gap-4 border-b-[3px] border-[#0A0A0A] pb-3">
                        <h2 className="font-display text-2xl text-[#0A0A0A]">
                          Creator CapCut &amp; Alight Motion
                        </h2>
                        <span className="font-mono text-[11px] font-bold text-[#52504A]">
                          {creators.length} Creator Aktif
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2.5">
                        {creators.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setCreatorFilter(c.id);
                              setPlatformFilter('all');
                              setCategoryFilter('Semua');
                              navigateTo('templates');
                            }}
                            className="manga-card px-3.5 py-2.5 inline-flex items-center gap-2 cursor-pointer"
                          >
                            <span
                              className={`px-1.5 py-0.5 border border-[#0A0A0A] font-mono text-[9px] font-bold uppercase ${
                                c.platform === 'alight-motion'
                                  ? 'bg-[#D61F26] text-white'
                                  : 'bg-[#0F7B53] text-white'
                              }`}
                            >
                              {c.platform === 'alight-motion' ? 'AM' : 'CC'}
                            </span>
                            <span className="font-display text-xs text-[#0A0A0A]">{c.displayName}</span>
                            <span className="font-mono text-[10px] text-[#52504A]">
                              ({c.itemCount})
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Trending Templates Grid */}
                  <section className="space-y-4">
                    <div className="flex items-end justify-between gap-4 border-b-[3px] border-[#0A0A0A] pb-3">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-[#D61F26]" />
                        <h2 className="font-display text-2xl text-[#0A0A0A]">
                          Koleksi Creator Terbaru
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCreatorFilter('all');
                          navigateTo('templates');
                        }}
                        className="font-mono text-xs font-bold text-[#0A0A0A] hover:text-[#D61F26] cursor-pointer"
                      >
                        Semua ({allTemplates.length}) →
                      </button>
                    </div>

                    {featuredTemplates.length === 0 ? (
                      <div className="manga-panel bg-white p-8 sm:p-10 text-center space-y-3">
                        <div className="font-display text-lg sm:text-xl text-[#0A0A0A]">
                          Belum ada template atau preset dari creator
                        </div>
                        <p className="text-xs sm:text-sm text-[#52504A] max-w-lg mx-auto">
                          Tidak ada template bawaan yang ditampilkan. Tempel link TikTok, YouTube, CapCut, atau Alight Motion di atas untuk langsung membuat video MP4{isAdmin ? ', atau tambahkan Creator TikTok di Panel Admin.' : '.'}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => navigateTo('link')}
                            className="manga-btn-ink px-4 py-2 text-xs cursor-pointer"
                          >
                            Tempel Link Video
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => navigateTo('admin')}
                              className="manga-btn-crimson px-4 py-2 text-xs cursor-pointer"
                            >
                              Tambah Creator di Admin
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 sm:gap-5">
                        {featuredTemplates.map((tpl) => (
                          <TemplateCard
                            key={tpl.id}
                            template={tpl}
                            isSaved={savedIds.includes(tpl.id)}
                            onToggleSave={handleToggleSaveTemplate}
                            onSelect={setActiveTemplate}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                </motion.div>
              )}

              {view === 'templates' && (
                <motion.div
                  key="view-templates"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-6"
                >
                  <div className="border-b-[3px] border-[#0A0A0A] pb-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                    <div>
                      <span className="font-mono text-[10px] font-bold text-[#D61F26]">
                        KATALOG LENGKAP · SINKRON REAL-TIME
                      </span>
                      <h1 className="font-display text-3xl sm:text-4xl text-[#0A0A0A]">
                        Template CapCut &amp; Alight Motion
                      </h1>
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
                      <button
                        type="button"
                        disabled={checkingUpdates || applyingUpdates}
                        onClick={handleCheckCreatorUpdates}
                        className="manga-btn-paper px-3.5 py-2.5 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdates ? 'animate-spin' : ''}`} />
                        <span>{checkingUpdates ? 'Mengecek...' : 'Cek Update Template / Preset'}</span>
                      </button>
                      <div className="relative w-full sm:w-64 lg:w-72">
                        <Search className="w-4 h-4 text-[#0A0A0A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Cari template CapCut atau Alight Motion..."
                          className="manga-input w-full pl-9 pr-3 py-2.5 text-xs font-medium bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  {updateNotice && (
                    <div
                      className={`manga-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        updateNotice.pendingCount > 0 ? 'bg-[#FFF9E6]' : 'bg-[#FAF8F3]'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-[#0A0A0A]">
                          {updateNotice.text}
                        </div>
                        {updateNotice.previewTitles.length > 0 && (
                          <div className="font-mono text-[11px] text-[#52504A] truncate">
                            {updateNotice.previewTitles.join(' · ')}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {updateNotice.pendingCount > 0 && (
                          <button
                            type="button"
                            disabled={applyingUpdates}
                            onClick={handleApplyCreatorUpdates}
                            className="manga-btn-crimson px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${applyingUpdates ? 'animate-spin' : ''}`} />
                            <span>{applyingUpdates ? 'Mengupdate...' : 'Update Sekarang'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setUpdateNotice(null)}
                          aria-label="Tutup pemberitahuan update"
                          className="p-2 border-2 border-[#0A0A0A] bg-white hover:bg-[#ECEAE3] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Platform Filter Tabs */}
                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        { id: 'all', label: `Semua (${allTemplates.length})` },
                        {
                          id: 'capcut',
                          label: `CapCut (${allTemplates.filter((t) => t.platform === 'capcut').length})`,
                        },
                        {
                          id: 'alight-motion',
                          label: `Alight Motion (${allTemplates.filter((t) => t.platform === 'alight-motion').length})`,
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPlatformFilter(opt.id)}
                        className={`px-3.5 py-2 text-xs font-bold border-2 border-[#0A0A0A] cursor-pointer transition-colors ${
                          platformFilter === opt.id
                            ? 'bg-[#D61F26] text-white shadow-[2px_2px_0px_#0A0A0A]'
                            : 'bg-white text-[#0A0A0A] hover:bg-[#ECEAE3]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {/* Creator Filter Strip */}
                  {creators.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      <button
                        type="button"
                        onClick={() => setCreatorFilter('all')}
                        className={`px-3 py-1.5 text-xs font-mono font-bold border-2 border-[#0A0A0A] whitespace-nowrap cursor-pointer shrink-0 ${
                          creatorFilter === 'all'
                            ? 'bg-[#0F7B53] text-white'
                            : 'bg-white text-[#0A0A0A] hover:bg-[#ECEAE3]'
                        }`}
                      >
                        Semua Creator
                      </button>
                      {creators.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setCreatorFilter(c.id)}
                          className={`px-3 py-1.5 text-xs font-mono font-bold border-2 border-[#0A0A0A] whitespace-nowrap cursor-pointer shrink-0 ${
                            creatorFilter === c.id
                              ? 'bg-[#0F7B53] text-white'
                              : 'bg-white text-[#0A0A0A] hover:bg-[#ECEAE3]'
                          }`}
                        >
                          {c.displayName} ({c.itemCount})
                        </button>
                      ))}
                    </div>
                  )}

                  {filteredTemplates.length === 0 ? (
                    <div className="manga-panel bg-white p-8 sm:p-10 text-center space-y-3 mr-[4px] sm:mr-0">
                      <div className="font-display text-lg text-[#0A0A0A]">
                        {allTemplates.length === 0
                          ? 'Katalog masih kosong — belum ada creator ditambahkan'
                          : 'Tidak ada template yang cocok'}
                      </div>
                      <p className="text-xs text-[#52504A] max-w-md mx-auto">
                        {allTemplates.length === 0
                          ? 'Tidak ada template bawaan yang ditampilkan. Begitu Admin menambahkan Creator CapCut atau Alight Motion, seluruh preset dan templatenya langsung muncul otomatis untuk semua user.'
                          : 'Coba ubah kata kunci pencarian atau reset filter platform dan creator.'}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {allTemplates.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPlatformFilter('all');
                              setCategoryFilter('Semua');
                              setCreatorFilter('all');
                              setSearchQuery('');
                            }}
                            className="manga-btn-ink px-4 py-2 text-xs cursor-pointer"
                          >
                            Reset Filter
                          </button>
                        )}
                        {isAdmin && allTemplates.length === 0 && (
                          <button
                            type="button"
                            onClick={() => navigateTo('admin')}
                            className="manga-btn-crimson px-4 py-2 text-xs cursor-pointer"
                          >
                            Buka Panel Admin
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                      {filteredTemplates.map((tpl) => (
                        <TemplateCard
                          key={tpl.id}
                          template={tpl}
                          isSaved={savedIds.includes(tpl.id)}
                          onToggleSave={handleToggleSaveTemplate}
                          onSelect={setActiveTemplate}
                        />
                      ))}
                    </div>
                  )}
                </motion.div>
              )}

              {view === 'link' && (
                <motion.div
                  key="view-link"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-8"
                >
                  <div className="border-b-[3px] border-[#0A0A0A] pb-4 space-y-1.5">
                    <span className="font-mono text-[10px] font-bold text-[#D61F26]">
                      IMPORT LINK OTOMATIS
                    </span>
                    <h1 className="font-display text-3xl sm:text-4xl text-[#0A0A0A]">
                      Studio Link TikTok &amp; YouTube
                    </h1>
                    <p className="text-sm text-[#52504A] font-medium max-w-2xl">
                      Cukup salin tautan video viral dari TikTok, YouTube Shorts, CapCut, atau Alight Motion. Sistem otomatis menyiapkan preset yang cocok untuk langsung diganti fotomu.
                    </p>
                  </div>

                  <LinkPasteBar
                    authHeader={authHeader}
                    onOpenResolvedTemplate={(tpl) => setActiveTemplate(tpl)}
                    onTemplateShared={refreshCustomTemplates}
                  />

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {[
                      {
                        step: '01',
                        title: 'Salin Link Preset / Template',
                        desc: 'Tempel tautan CapCut, Alight Motion, atau postingan TikTok/YouTube yang berisi Preset AM atau Template CapCut.',
                      },
                      {
                        step: '02',
                        title: 'Deteksi Struktur Otomatis',
                        desc: 'Sistem memvalidasi preset, memecah struktur klip & transisi beat lagu. Link tanpa preset tidak akan diterima.',
                      },
                      {
                        step: '03',
                        title: 'Ganti Foto & Unduh MP4',
                        desc: 'Unggah 2–8 foto pilihanmu, atur teks atau musik MP3, lalu ekspor jadi MP4 HD langsung di browser.',
                      },
                    ].map((s) => (
                      <div key={s.step} className="manga-panel bg-white p-5 space-y-2">
                        <span className="manga-stamp px-2.5 py-0.5 text-[10px]">{s.step}</span>
                        <h3 className="font-display text-lg text-[#0A0A0A]">{s.title}</h3>
                        <p className="text-xs text-[#52504A] leading-relaxed font-medium">
                          {s.desc}
                        </p>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {view === 'saved' && (
                <motion.div
                  key="view-saved"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-6"
                >
                  <div className="border-b-[3px] border-[#0A0A0A] pb-4 space-y-1">
                    <span className="font-mono text-[10px] font-bold text-[#D61F26]">
                      KOLEKSI PRIBADI
                    </span>
                    <h1 className="font-display text-3xl sm:text-4xl text-[#0A0A0A]">
                      Template Tersimpan ({savedTemplates.length})
                    </h1>
                  </div>

                  {savedTemplates.length === 0 ? (
                    <div className="manga-panel bg-white p-10 text-center space-y-3">
                      <Bookmark className="w-8 h-8 text-[#D61F26] mx-auto" />
                      <div className="font-display text-lg text-[#0A0A0A]">
                        Belum ada template tersimpan
                      </div>
                      <p className="text-xs text-[#52504A] max-w-md mx-auto">
                        Ketuk ikon simpan pada kartu template CapCut atau Alight Motion favoritmu agar gampang dibuka kapan saja.
                      </p>
                      <button
                        type="button"
                        onClick={() => navigateTo('templates')}
                        className="manga-btn-crimson px-5 py-2.5 text-xs cursor-pointer"
                      >
                        Cari Template Viral
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                      {savedTemplates.map((tpl) => (
                        <TemplateCard
                          key={tpl.id}
                          template={tpl}
                          isSaved={true}
                          onToggleSave={handleToggleSaveTemplate}
                          onSelect={setActiveTemplate}
                        />
                      ))}
                    </div>
                  )}
                </motion.div>
              )}

              {view === 'vip' && (
                <motion.div
                  key="view-vip"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                >
                  <TopUpView
                    authHeader={authHeader}
                    isAdmin={isAdmin}
                    isVip={isAdmin || Boolean(sessionUser.isVip)}
                    vipAlightMotion={isAdmin || Boolean(sessionUser.vipAlightMotion)}
                    vipCapcut={isAdmin || Boolean(sessionUser.vipCapcut)}
                    vipAlightMotionExpiresAt={sessionUser.vipAlightMotionExpiresAt}
                    vipCapcutExpiresAt={sessionUser.vipCapcutExpiresAt}
                    vipLabel={sessionUser.vipLabel}
                    vipExpiresAt={sessionUser.vipExpiresAt}
                    onOpenChat={() => setChatOpen(true)}
                    onOpenAbout={() => navigateTo('about')}
                  />
                </motion.div>
              )}

              {view === 'about' && (
                <motion.div
                  key="view-about"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                >
                  <AboutDeveloperSection
                    totalTemplates={allTemplates.length}
                    totalCategories={TEMPLATE_CATEGORIES.length - 1}
                  />
                </motion.div>
              )}

              {view === 'admin' && isAdmin && (
                <motion.div
                  key="view-admin"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                >
                  <AdminDashboardView
                    authHeader={authHeader}
                    onOpenChatWithUser={handleOpenChatWithUser}
                    onTemplatesChanged={refreshCustomTemplates}
                    onLiveStatusChanged={handleLiveStatusChanged}
                    onNotificationsChanged={fetchNotifications}
                    onPresenceChanged={applyPresenceSnapshot}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </main>

          <footer className="border-t-[3px] border-[#0A0A0A] bg-[#0A0A0A] mt-12">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-semibold text-[#DCDAD2]">
              <div>
                © 2026 <span className="text-[#FAF8F3] font-bold">{DEVELOPER.name}</span> · Vortex Motion
              </div>
              <div className="flex flex-wrap items-center justify-center gap-5">
                {SOCIAL_LINKS.map((link) => (
                  <a
                    key={link.id}
                    href={link.href}
                    target={link.id === 'email' ? undefined : '_blank'}
                    rel={link.id === 'email' ? undefined : 'noopener noreferrer'}
                    className="manga-tap hover:text-[#FF6B6B] underline-offset-4 hover:underline transition-colors whitespace-nowrap"
                  >
                    {link.label}
                  </a>
                ))}
              </div>
            </div>
          </footer>

          {/* Floating Scroll-to-Top + Live Chat Triggers */}
          <div className="fixed bottom-5 right-5 z-30 flex items-center gap-2.5">
            <AnimatePresence>
              {showScrollTop && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, scale: 0.7, y: 14 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.7, y: 14 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 24 }}
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  aria-label="Kembali ke atas"
                  title="Kembali ke atas"
                  className="manga-btn-paper p-3 cursor-pointer"
                >
                  <ArrowUp className="w-4 h-4 text-[#0A0A0A]" />
                </motion.button>
              )}
            </AnimatePresence>

            <motion.button
              type="button"
              whileHover={{ scale: 1.04, y: -3 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => setChatOpen(true)}
              aria-label="Buka Live Chat"
              className="manga-btn-ink manga-float px-4 py-3 text-xs inline-flex items-center gap-2 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 text-[#19C37D]" />
              <span className="hidden sm:inline">{isAdmin ? 'Inbox Chat' : 'Live Chat'}</span>
              {unreadChatCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 bg-[#D61F26] text-white border border-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadChatCount > 99 ? '99+' : unreadChatCount}
                </span>
              )}
            </motion.button>
          </div>

          {activeTemplate && (
            <TemplateEditorModal
              key={activeTemplate.id}
              template={activeTemplate}
              isFavorite={savedIds.includes(activeTemplate.id)}
              isAdmin={isAdmin}
              isVip={isAdmin || Boolean(sessionUser.isVip)}
              vipAlightMotion={isAdmin || Boolean(sessionUser.vipAlightMotion)}
              vipCapcut={isAdmin || Boolean(sessionUser.vipCapcut)}
              onOpenUpgradeVip={() => {
                setActiveTemplate(null);
                navigateTo('vip');
              }}
              onToggleFavorite={handleToggleSaveTemplate}
              onClose={() => setActiveTemplate(null)}
            />
          )}

          <LiveChatDrawer
            open={chatOpen}
            isAdmin={isAdmin}
            currentUserEmail={sessionUser.email}
            authHeader={authHeader}
            initialTargetEmail={chatTargetEmail}
            adminOnline24h={adminOnline24h}
            aiAutoReplyEnabled={aiAutoReplyEnabled}
            onToggleAdminOnline={isAdmin ? handleToggleAdminOnline : undefined}
            onClose={() => setChatOpen(false)}
            onChatRead={handleChatRead}
          />

          <DeleteAccountModal
            open={deleteModalOpen}
            email={sessionUser.email}
            onClose={() => setDeleteModalOpen(false)}
            onConfirmDelete={handleConfirmDeleteAccount}
          />
        </div>
      )}
      <PullToRefresh />
      <OfflineIndicator />
    </>
  );
}

const TemplateCard = memo(function TemplateCard({
  template,
  isSaved,
  onToggleSave,
  onSelect,
}: {
  template: VideoTemplate;
  isSaved: boolean;
  onToggleSave: (id: string) => void;
  onSelect: (tpl: VideoTemplate) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(template)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(template);
        }
      }}
      className="manga-card cv-auto overflow-hidden flex flex-col justify-between text-left cursor-pointer group bg-white"
    >
      {/* 3:4 Portrait Cover */}
      <div className="relative aspect-[3/4] w-full bg-[#0A0A0A] overflow-hidden border-b-2 border-[#0A0A0A]">
        {!imgFailed && template.previewImage ? (
          <img
            src={template.previewImage}
            alt={template.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full screentone-dark flex items-center justify-center">
            <Film className="w-8 h-8 text-[#FAF8F3]/60" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25 pointer-events-none" />

        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-2">
          <span
            className={`px-2 py-0.5 border border-[#0A0A0A] font-mono text-[9px] font-bold uppercase ${
              template.platform === 'capcut'
                ? 'bg-[#FAF8F3] text-[#0A0A0A]'
                : 'bg-[#D61F26] text-white'
            }`}
          >
            {PLATFORM_LABELS[template.platform]}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave(template.id);
            }}
            aria-label={isSaved ? 'Hapus dari tersimpan' : 'Simpan template'}
            className={`p-1.5 border-2 border-[#0A0A0A] cursor-pointer ${
              isSaved ? 'bg-[#D61F26] text-white' : 'bg-[#FAF8F3]/95 text-[#0A0A0A]'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-white' : ''}`} />
          </button>
        </div>

        {(template.trending || template.isCustom) && (
          <span className="absolute bottom-2.5 left-2.5 bg-[#0A0A0A]/90 text-[#FAF8F3] border border-white/30 px-2 py-0.5 font-mono text-[9px] font-bold">
            {template.isCustom ? 'BARU' : 'TRENDING'}
          </span>
        )}
      </div>

      {/* Metadata & Action */}
      <div className="p-3 sm:p-4 flex flex-col justify-between gap-2.5 flex-1">
        <div className="space-y-1">
          <h3 className="font-display text-sm sm:text-base text-[#0A0A0A] leading-snug line-clamp-2">
            {template.title}
          </h3>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold text-[#52504A]">
            <span className="inline-flex items-center gap-1">
              <ImageIcon className="w-3 h-3" />
              {template.slotCount}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {template.durationSec}s
            </span>
            <span>{template.bpm} BPM</span>
          </div>
        </div>

        <div className="pt-2 border-t border-[#0A0A0A]/15 flex items-center justify-between gap-2 text-[11px] font-bold">
          <span className="font-mono text-[10px] text-[#52504A] truncate">
            Editor: {template.author}
          </span>
          <span className="font-display text-[#D61F26] inline-flex items-center gap-1 shrink-0">
            <span>Pakai</span>
            <Play className="w-3 h-3 fill-[#D61F26]" />
          </span>
        </div>
      </div>
    </div>
  );
});
