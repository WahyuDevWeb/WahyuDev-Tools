import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import { initSmoothWheelScroll } from './lib/smoothScroll';
import {
  ArrowRight,
  BadgeCheck,
  Bookmark,
  Crown,
  ExternalLink,
  Heart,
  LogOut,
  Menu,
  MessageSquare,
  MoreVertical,
  Play,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
  ArrowUp,
  BookOpen,
  BookMarked,
  Wrench,
  KeyRound,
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
import { fetchNexaHealth, setNexaAuthHeader } from './lib/nexaApi';
import { ASSETS, DEVELOPER, SOCIAL_LINKS } from './data/developer';
import {
  BOT_WEB_URL,
  CATEGORY_MAP,
  TOOL_CATEGORIES,
  TOOLS,
} from './data/toolsCatalog';
import type { NexaHealth, ToolCategoryId, ToolDefinition } from './types/tools';
import { VideoBackground } from './components/VideoBackground';
import { BrandSplash } from './components/BrandSplash';
import { BrandLogoMark } from './components/BrandLogoMark';
import {
  AuthGate,
  type AuthSessionUser,
  type PendingGoogleAuth,
  type RegistrationLimitNotice,
} from './components/AuthGate';
import { ChannelJoinGate, clearChannelOpenedState } from './components/ChannelJoinGate';
import { DeleteAccountModal } from './components/DeleteAccountModal';
import { ToolRunnerView } from './components/ToolRunnerView';
import { ToolIcon } from './components/ToolIcon';
import { AboutDeveloperSection } from './components/AboutDeveloperSection';
import { NotificationBell, type AppNotificationItem } from './components/NotificationBell';
import { LiveChatDrawer } from './components/LiveChatDrawer';
import { AdminDashboardView } from './components/AdminDashboardView';
import { TopUpView } from './components/TopUpView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { LiveWorldClock } from './components/LiveWorldClock';
import { ProfileView } from './components/ProfileView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PullToRefresh } from './components/PullToRefresh';
import { MaintenanceScreen } from './components/MaintenanceScreen';
import { useTheme } from './hooks/useTheme';

type AppView = 'home' | 'tools' | 'saved' | 'vip' | 'about' | 'admin' | 'profile';

const SESSION_TOKEN_STORAGE = 'gh_token';
const SESSION_USER_STORAGE = 'gh_user_cache';
const CHANNEL_GATE_SESSION_KEY = 'gh_channel_gate_ok';
const FAVORITES_KEY_PREFIX = 'wd_tool_favorites:';
const NAV_STATE_STORAGE_KEY = 'wd_nav_state';
function shouldShowSplashOnBoot(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    const navEntries =
      typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function'
        ? (performance.getEntriesByType('navigation') as PerformanceNavigationTiming[])
        : [];
    const navType = navEntries[0]?.type;
    // Skip splash only when returning via browser back/forward history (e.g. from external link).
    // Fresh open ('navigate') and page refresh ('reload') always play the intro animation.
    if (navType === 'back_forward') {
      return false;
    }
  } catch {
    // Ignore performance API errors
  }
  return true;
}

const VALID_APP_VIEWS: ReadonlySet<string> = new Set<AppView>([
  'home',
  'tools',
  'saved',
  'vip',
  'about',
  'admin',
  'profile',
]);

interface PersistedNavState {
  view: AppView;
  toolId: string | null;
  category: 'all' | ToolCategoryId;
}

function readInitialNavState(): PersistedNavState {
  try {
    const queryTool = new URLSearchParams(window.location.search).get('tool')?.trim();
    if (queryTool) {
      const found = TOOLS.find((t) => t.id === queryTool);
      if (found && !found.externalUrl) {
        return { view: 'tools', toolId: queryTool, category: 'all' };
      }
    }
    const rawHash = window.location.hash.replace(/^#\/?/, '').trim();
    if (rawHash) {
      if (rawHash.startsWith('tool/')) {
        const id = decodeURIComponent(rawHash.slice(5));
        const found = TOOLS.find((t) => t.id === id);
        if (found && !found.externalUrl) {
          return { view: 'tools', toolId: id, category: 'all' };
        }
        return { view: 'tools', toolId: null, category: 'all' };
      }
      if (VALID_APP_VIEWS.has(rawHash)) {
        const storedRaw = window.sessionStorage.getItem(NAV_STATE_STORAGE_KEY);
        const storedCat = storedRaw
          ? (JSON.parse(storedRaw) as Partial<PersistedNavState>).category
          : undefined;
        return {
          view: rawHash as AppView,
          toolId: null,
          category:
            storedCat &&
            (storedCat === 'all' || TOOL_CATEGORIES.some((c) => c.id === storedCat))
              ? storedCat
              : 'all',
        };
      }
    }
    const stored = window.sessionStorage.getItem(NAV_STATE_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as Partial<PersistedNavState>;
      const validView: AppView =
        parsed.view && VALID_APP_VIEWS.has(parsed.view) ? parsed.view : 'home';
      const parsedTool =
        validView === 'tools' && parsed.toolId
          ? TOOLS.find((t) => t.id === parsed.toolId)
          : null;
      const validToolId = parsedTool && !parsedTool.externalUrl ? parsedTool.id : null;
      const validCat: 'all' | ToolCategoryId =
        parsed.category &&
        (parsed.category === 'all' || TOOL_CATEGORIES.some((c) => c.id === parsed.category))
          ? parsed.category
          : 'all';
      return { view: validView, toolId: validToolId, category: validCat };
    }
  } catch {
    // ignore storage/hash errors
  }
  return { view: 'home', toolId: null, category: 'all' };
}

function writeNavState(state: PersistedNavState): void {
  try {
    window.sessionStorage.setItem(NAV_STATE_STORAGE_KEY, JSON.stringify(state));
    const nextHash =
      state.view === 'tools' && state.toolId
        ? `#tool/${encodeURIComponent(state.toolId)}`
        : state.view === 'home'
          ? ''
          : `#${state.view}`;
    if (window.location.hash !== nextHash) {
      const nextUrl = `${window.location.pathname}${window.location.search}${nextHash}`;
      const existingState =
        window.history.state && typeof window.history.state === 'object'
          ? window.history.state
          : null;
      window.history.replaceState(existingState, '', nextUrl);
    }
  } catch {
    // ignore storage/history errors
  }
}

const BASE_NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'home', label: 'Beranda' },
  { id: 'tools', label: 'Tools' },
  { id: 'saved', label: 'Tersimpan' },
  { id: 'vip', label: 'Akses Vip' },
  { id: 'about', label: 'Tentang' },
  { id: 'profile', label: 'Profil Saya' },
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
  useTheme();
  const scrollProgressBarRef = useRef<HTMLDivElement | null>(null);
  const scrollRafRef = useRef<number>(0);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const showScrollTopRef = useRef(false);

  const syncScrollIndicators = useCallback(() => {
    const docEl = document.documentElement;
    const scrollTop = window.scrollY ?? docEl.scrollTop ?? 0;
    const maxScroll = Math.max(0, docEl.scrollHeight - window.innerHeight);
    const progress = maxScroll > 2 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;

    if (scrollProgressBarRef.current) {
      scrollProgressBarRef.current.style.transform = `scale3d(${progress.toFixed(5)}, 1, 1)`;
    }

    const nextTop = scrollTop > 360;
    if (nextTop !== showScrollTopRef.current) {
      showScrollTopRef.current = nextTop;
      setShowScrollTop(nextTop);
    }
  }, []);

  const scheduleScrollSync = useCallback(() => {
    if (scrollRafRef.current) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = 0;
      syncScrollIndicators();
    });
  }, [syncScrollIndicators]);

  useEffect(() => {
    syncScrollIndicators();
    window.addEventListener('scroll', scheduleScrollSync, { passive: true });
    window.addEventListener('resize', scheduleScrollSync, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleScrollSync);
      ro.observe(document.documentElement);
      if (document.body) ro.observe(document.body);
    }

    return () => {
      window.removeEventListener('scroll', scheduleScrollSync);
      window.removeEventListener('resize', scheduleScrollSync);
      if (ro) ro.disconnect();
      if (scrollRafRef.current) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = 0;
      }
    };
  }, [scheduleScrollSync, syncScrollIndicators]);

  const [authReady, setAuthReady] = useState(false);
  const [splashMounted, setSplashMounted] = useState<boolean>(() => shouldShowSplashOnBoot());
  const handleSplashFinished = useCallback(() => {
    setSplashMounted(false);
  }, []);

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setSplashMounted(false);
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firebaseToken, setFirebaseToken] = useState<string>('');
  const [otpToken, setOtpToken] = useState<string>(() => readStoredToken());
  const [sessionUser, setSessionUser] = useState<AuthSessionUser | null>(() => readStoredUser());
  const [pendingGoogleAuth, setPendingGoogleAuth] = useState<PendingGoogleAuth | null>(null);
  const [authLimitPopup, setAuthLimitPopup] = useState<RegistrationLimitNotice | null>(null);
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

  // Navigation & WahyuDev Tools state (persisted across page reloads)
  const initialNav = useMemo(() => readInitialNavState(), []);
  const [view, setView] = useState<AppView>(initialNav.view);
  const [toolCategoryFilter, setToolCategoryFilter] = useState<'all' | ToolCategoryId>(
    initialNav.category
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTool, setActiveTool] = useState<ToolDefinition | null>(() =>
    initialNav.toolId ? TOOLS.find((t) => t.id === initialNav.toolId) || null : null
  );
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [nexaHealth, setNexaHealth] = useState<NexaHealth | null>(null);

  useEffect(() => {
    writeNavState({
      view,
      toolId: view === 'tools' && activeTool ? activeTool.id : null,
      category: toolCategoryFilter,
    });
  }, [view, activeTool, toolCategoryFilter]);

  useEffect(() => {
    if (!authReady) return;
    if (view === 'admin' && sessionUser && !sessionUser.isAdmin && sessionUser.role !== 'admin') {
      setView('home');
    }
  }, [authReady, view, sessionUser]);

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
  const [maintenanceMode, setMaintenanceMode] = useState<boolean>(false);
  const [maintenanceUntil, setMaintenanceUntil] = useState<number | null>(null);
  const [maintenanceAdminLoginOpen, setMaintenanceAdminLoginOpen] = useState<boolean>(false);

  // Load saved favorite tool IDs per user
  const sessionEmailKey = sessionUser?.email || '';
  useEffect(() => {
    setSavedIds(readSavedTemplates(sessionEmailKey));
  }, [sessionEmailKey]);

  // 120fps momentum wheel scroll on desktop fine pointers
  useEffect(() => {
    return initSmoothWheelScroll();
  }, []);

  const noopRefresh = useCallback(() => {
    void fetchNexaHealth().then((h) => {
      if (h) setNexaHealth(h);
    });
  }, []);

  const syncMaintenanceFromPayload = useCallback(
    (payload: { maintenanceMode?: unknown; maintenanceUntil?: unknown }) => {
      if (typeof payload.maintenanceMode === 'boolean') {
        const nextMaint = payload.maintenanceMode;
        setMaintenanceMode((prev) => (prev === nextMaint ? prev : nextMaint));
        if (!nextMaint) {
          setMaintenanceUntil(null);
          setMaintenanceAdminLoginOpen(false);
        } else if ('maintenanceUntil' in payload) {
          const nextUntil =
            typeof payload.maintenanceUntil === 'number' && Number.isFinite(payload.maintenanceUntil)
              ? payload.maintenanceUntil
              : null;
          setMaintenanceUntil((prev) => (prev === nextUntil ? prev : nextUntil));
        }
      }
    },
    []
  );

  const checkMaintenanceStatusNow = useCallback(async () => {
    try {
      const resp = await fetch('/api/status/admin-live', { cache: 'no-store' });
      if (!resp.ok) return;
      const data = await resp.json();
      if (typeof data.adminOnline24h === 'boolean') {
        const nextOnline = data.adminOnline24h;
        setAdminOnline24h((prev) => (prev === nextOnline ? prev : nextOnline));
        setAiAutoReplyEnabled((prev) => (prev === !nextOnline ? prev : !nextOnline));
      }
      syncMaintenanceFromPayload(data);
    } catch {
      // Ignore transient errors
    }
  }, [syncMaintenanceFromPayload]);

  useEffect(() => {
    void fetchNexaHealth().then((h) => {
      if (h) setNexaHealth(h);
    });
    fetch('/api/auth/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((sData) => {
        if (sData && typeof sData.adminOnline24h === 'boolean') {
          setAdminOnline24h(sData.adminOnline24h);
          setAiAutoReplyEnabled(!sData.adminOnline24h);
        }
        if (sData) {
          syncMaintenanceFromPayload(sData);
        }
      })
      .catch(() => {});
  }, [sessionEmailKey, syncMaintenanceFromPayload]);

  // Fast real-time maintenance auto-unlock watcher (runs for everyone while maintenance is active, and for logged-out visitors)
  useEffect(() => {
    if (sessionEmailKey && !maintenanceMode) return;
    let active = true;
    const pollPublicStatus = async () => {
      try {
        const resp = await fetch('/api/status/admin-live', { cache: 'no-store' });
        if (!resp.ok || !active) return;
        const data = await resp.json();
        if (!active) return;
        if (typeof data.adminOnline24h === 'boolean') {
          const nextOnline = data.adminOnline24h;
          setAdminOnline24h((prev) => (prev === nextOnline ? prev : nextOnline));
          setAiAutoReplyEnabled((prev) => (prev === !nextOnline ? prev : !nextOnline));
        }
        syncMaintenanceFromPayload(data);
      } catch {
        // Ignore transient errors
      }
    };
    const intervalMs = maintenanceMode ? 2_500 : 5_000;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pollPublicStatus();
      }
    }, intervalMs);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void pollPublicStatus();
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
  }, [sessionEmailKey, maintenanceMode, syncMaintenanceFromPayload]);

  // Force-logout ALL non-admin users the instant Maintenance Mode is activated
  useEffect(() => {
    if (!maintenanceMode || !sessionUser) return;
    const isCurrentAdmin = Boolean(sessionUser.isAdmin || sessionUser.role === 'admin');
    if (isCurrentAdmin) return;

    const liveToken = otpToken || firebaseToken || readStoredToken();
    clearChannelOpenedState(sessionUser.email);
    clearLocalSession();
    try {
      window.sessionStorage.removeItem('gh_presence_cache');
      window.sessionStorage.removeItem(NAV_STATE_STORAGE_KEY);
      window.sessionStorage.removeItem('wd_admin_tab');
      if (window.location.hash) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      }
    } catch {
      // Ignore storage errors
    }
    setDotsMenuOpen(false);
    setDeleteModalOpen(false);
    setChatOpen(false);
    setPresence(null);
    lastPresenceUpdatedAtRef.current = 0;
    setChannelGateConfirmed(false);
    setOtpToken('');
    setFirebaseUser(null);
    setFirebaseToken('');
    setSessionUser(null);
    setActiveTool(null);
    setView('home');
    setMaintenanceAdminLoginOpen(false);
    signOutFirebase().catch(() => {});

    const logoutHeaders: Record<string, string> = { 'X-Requested-With': 'GalaxyHub' };
    if (liveToken) {
      logoutHeaders.Authorization = `Bearer ${liveToken}`;
    }
    fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: logoutHeaders,
    }).catch(() => {});
  }, [maintenanceMode, sessionUser, otpToken, firebaseToken]);

  // Real-time sync for Admin Online/AI status, maintenance mode & active session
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
            syncMaintenanceFromPayload(data);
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
            setActiveTool(null);
            setChatOpen(false);
            setView('home');
            void signOutFirebase().catch(() => {});
            const errJson = await meResp.json().catch(() => null);
            if (errJson?.maintenanceMode) {
              syncMaintenanceFromPayload(errJson);
            }
            return;
          }
          if (meResp.ok && active) {
            const meData = await meResp.json();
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
                const nextUsername = srv.username || prev.username || '';
                // Never wipe an existing avatarUrl with an empty string from a cold/transient poll; explicit deletion clears via ProfileView onUserUpdated
                const nextAvatarUrl =
                  typeof srv.avatarUrl === 'string' && srv.avatarUrl.trim().length > 0
                    ? srv.avatarUrl
                    : prev.avatarUrl || '';
                const nextHasPassword =
                  typeof srv.hasPassword === 'boolean' ? srv.hasPassword : prev.hasPassword;
                const nextLastSeenAt =
                  typeof srv.lastSeenAt === 'number' ? srv.lastSeenAt : prev.lastSeenAt;
                const nextCreatedAt = srv.createdAt || prev.createdAt;
                const nextTotalRequests =
                  typeof srv.totalRequests === 'number' ? srv.totalRequests : prev.totalRequests;
                if (
                  prev.channelJoined === nextJoined &&
                  prev.isAdmin === Boolean(srv.isAdmin) &&
                  prev.name === (srv.name || prev.name) &&
                  (prev.username || '') === nextUsername &&
                  (prev.avatarUrl || '') === nextAvatarUrl &&
                  prev.hasPassword === nextHasPassword &&
                  prev.lastSeenAt === nextLastSeenAt &&
                  prev.totalRequests === nextTotalRequests &&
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
                  username: nextUsername || undefined,
                  avatarUrl: nextAvatarUrl || undefined,
                  hasPassword: nextHasPassword,
                  lastSeenAt: nextLastSeenAt,
                  createdAt: nextCreatedAt,
                  totalRequests: nextTotalRequests,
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

  // Single authoritative Real-Time Online Presence heartbeat (Admin + Users combined)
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

    const resolveAuthHeaders = async (): Promise<Record<string, string>> => {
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
      return headers;
    };

    const sendHeartbeat = async () => {
      if (presenceInFlightRef.current) return;
      presenceInFlightRef.current = true;
      try {
        const headers = await resolveAuthHeaders();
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

    void sendHeartbeat();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void sendHeartbeat();
      }
    }, 10_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void sendHeartbeat();
      }
    };
    const onFocusOrOnline = () => {
      void sendHeartbeat();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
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
            if (googleData?.code === 'REGISTRATION_LIMIT_REACHED') {
              clearChannelOpenedState(fbUser.email);
              clearLocalSession();
              setOtpToken('');
              setSessionUser(null);
              signOutFirebase().catch(() => {});
              setAuthLimitPopup({
                message:
                  String(googleData?.error || '') ||
                  'Mohon maaf, kuota pendaftaran user baru telah dibatasi oleh Admin/Pemilik website.',
                maxUsers: typeof googleData?.maxUsers === 'number' ? googleData.maxUsers : undefined,
                currentUsers: typeof googleData?.currentUsers === 'number' ? googleData.currentUsers : undefined,
              });
              setAuthReady(true);
              return;
            }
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
            createdAt: serverUser?.createdAt,
            lastSeenAt: serverUser?.lastSeenAt,
            hasPassword: serverUser?.hasPassword,
            username: serverUser?.username,
            avatarUrl:
              typeof serverUser?.avatarUrl === 'string' && serverUser.avatarUrl.trim().length > 0
                ? serverUser.avatarUrl
                : readStoredUser()?.email?.toLowerCase() === (fbUser.email || '').toLowerCase()
                ? readStoredUser()?.avatarUrl
                : undefined,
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

  useEffect(() => {
    setNexaAuthHeader(authHeader);
  }, [authHeader]);

  const historyBootstrappedRef = useRef(false);
  const chatHistoryPushedRef = useRef(false);
  const ignorePopUntilRef = useRef(0);
  const currentNavRef = useRef<PersistedNavState>({
    view: initialNav.view,
    toolId: initialNav.toolId,
    category: initialNav.category,
  });
  const overlaysRef = useRef({
    chatOpen: false,
    mobileMenuOpen: false,
    dotsMenuOpen: false,
    deleteModalOpen: false,
  });

  useEffect(() => {
    currentNavRef.current = {
      view,
      toolId: view === 'tools' && activeTool ? activeTool.id : null,
      category: toolCategoryFilter,
    };
  }, [view, activeTool, toolCategoryFilter]);

  useEffect(() => {
    overlaysRef.current = { chatOpen, mobileMenuOpen, dotsMenuOpen, deleteModalOpen };
  }, [chatOpen, mobileMenuOpen, dotsMenuOpen, deleteModalOpen]);

  const makeHashForNav = (state: PersistedNavState) =>
    state.view === 'tools' && state.toolId
      ? `#tool/${encodeURIComponent(state.toolId)}`
      : state.view === 'home'
        ? ''
        : `#${state.view}`;

  const pushNavHistory = useCallback((next: PersistedNavState) => {
    try {
      const cur = currentNavRef.current;
      if (
        cur.view === next.view &&
        cur.toolId === next.toolId &&
        cur.category === next.category
      ) {
        return;
      }
      const nextUrl = `${window.location.pathname}${window.location.search}${makeHashForNav(next)}`;
      window.history.pushState({ wdNav: true, ...next }, '', nextUrl);
    } catch {
      // Ignore history errors
    }
  }, []);

  // Seed initial history entry & handle Android / browser Back Button step-by-step
  useEffect(() => {
    if (!sessionEmailKey || !authReady) return;
    if (!historyBootstrappedRef.current) {
      historyBootstrappedRef.current = true;
      try {
        const initState: PersistedNavState = {
          view: currentNavRef.current.view,
          toolId: currentNavRef.current.toolId,
          category: currentNavRef.current.category,
        };
        const initUrl = `${window.location.pathname}${window.location.search}${makeHashForNav(initState)}`;
        window.history.replaceState({ wdNav: true, ...initState }, '', initUrl);
      } catch {
        // Ignore history errors
      }
    }

    const onPopState = (event: PopStateEvent) => {
      if (Date.now() < ignorePopUntilRef.current) {
        ignorePopUntilRef.current = 0;
        return;
      }

      // Close active overlays/menus first without exiting the page or replaying splash
      const ov = overlaysRef.current;
      if (ov.chatOpen) {
        chatHistoryPushedRef.current = false;
        setChatOpen(false);
        return;
      }
      if (ov.deleteModalOpen) {
        setDeleteModalOpen(false);
        try {
          const cur = currentNavRef.current;
          window.history.pushState(
            { wdNav: true, ...cur },
            '',
            `${window.location.pathname}${window.location.search}${makeHashForNav(cur)}`
          );
        } catch {
          // Ignore
        }
        return;
      }
      if (ov.dotsMenuOpen) {
        setDotsMenuOpen(false);
        try {
          const cur = currentNavRef.current;
          window.history.pushState(
            { wdNav: true, ...cur },
            '',
            `${window.location.pathname}${window.location.search}${makeHashForNav(cur)}`
          );
        } catch {
          // Ignore
        }
        return;
      }
      if (ov.mobileMenuOpen) {
        setMobileMenuOpen(false);
        try {
          const cur = currentNavRef.current;
          window.history.pushState(
            { wdNav: true, ...cur },
            '',
            `${window.location.pathname}${window.location.search}${makeHashForNav(cur)}`
          );
        } catch {
          // Ignore
        }
        return;
      }

      const st = event.state as (PersistedNavState & { wdNav?: boolean; wdOverlay?: string }) | null;
      if (st && st.wdNav) {
        const nextView: AppView = st.view || 'home';
        const nextCat: 'all' | ToolCategoryId = st.category || 'all';
        const foundTool =
          nextView === 'tools' && st.toolId
            ? TOOLS.find((t) => t.id === st.toolId) || null
            : null;
        const nextTool = foundTool && !foundTool.externalUrl ? foundTool : null;
        setToolCategoryFilter(nextCat);
        setActiveTool(nextTool);
        setView(nextView);
        setMobileMenuOpen(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      // Fallback: if hash changed manually without state
      const parsed = readInitialNavState();
      setToolCategoryFilter(parsed.category);
      const foundFallback = parsed.toolId ? TOOLS.find((t) => t.id === parsed.toolId) || null : null;
      setActiveTool(foundFallback && !foundFallback.externalUrl ? foundFallback : null);
      setView(parsed.view);
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [sessionEmailKey, authReady]);

  const openChatDrawer = useCallback((targetEmail?: string) => {
    if (typeof targetEmail === 'string') {
      setChatTargetEmail(targetEmail);
    }
    if (!overlaysRef.current.chatOpen) {
      try {
        const cur = currentNavRef.current;
        const currentUrl = `${window.location.pathname}${window.location.search}${makeHashForNav(cur)}`;
        window.history.pushState({ wdNav: true, wdOverlay: 'chat', ...cur }, '', currentUrl);
        chatHistoryPushedRef.current = true;
      } catch {
        chatHistoryPushedRef.current = false;
      }
    }
    setChatOpen(true);
  }, []);

  const closeChatDrawer = useCallback(() => {
    setChatOpen(false);
    const shouldPop =
      chatHistoryPushedRef.current ||
      Boolean(
        window.history.state &&
          typeof window.history.state === 'object' &&
          (window.history.state as { wdOverlay?: string }).wdOverlay === 'chat'
      );
    chatHistoryPushedRef.current = false;
    if (shouldPop) {
      ignorePopUntilRef.current = Date.now() + 300;
      try {
        window.history.back();
      } catch {
        ignorePopUntilRef.current = 0;
      }
    }
  }, []);

  const openTool = useCallback(
    (tool: ToolDefinition) => {
      if (tool.externalUrl || tool.category === 'bot') {
        return;
      }
      const next: PersistedNavState = {
        view: 'tools',
        toolId: tool.id,
        category: currentNavRef.current.category,
      };
      pushNavHistory(next);
      setActiveTool(tool);
      setView('tools');
      setMobileMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [pushNavHistory]
  );

  const selectToolCategory = useCallback(
    (cat: 'all' | ToolCategoryId) => {
      if (cat === 'bot') return;
      const next: PersistedNavState = { view: 'tools', toolId: null, category: cat };
      pushNavHistory(next);
      setToolCategoryFilter(cat);
      setActiveTool(null);
      setView('tools');
    },
    [pushNavHistory]
  );

  const closeActiveTool = useCallback(() => {
    const next: PersistedNavState = {
      view: 'tools',
      toolId: null,
      category: currentNavRef.current.category,
    };
    pushNavHistory(next);
    setActiveTool(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [pushNavHistory]);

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
      const list = (Array.isArray(data.notifications) ? data.notifications : []).filter(
        (n: AppNotificationItem) => n.type !== 'chat'
      ) as AppNotificationItem[];
      setNotifications(list);
      const nextUnreadNotif = list.filter((n) => !n.read).length;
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
                  icon: '/favicon-192x192.png',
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
      let prevList: AppNotificationItem[] | null = null;
      let prevUnread = 0;
      setNotifications((prev) => {
        prevList = prev;
        prevUnread = prev.filter((n) => !n.read).length;
        const next = prev.map((n) => (all || n.id === id ? { ...n, read: true } : n));
        setUnreadNotifCount(all ? 0 : next.filter((n) => !n.read).length);
        return next;
      });
      try {
        const resp = await fetch('/api/notifications/read', {
          method: 'POST',
          credentials: 'same-origin',
          headers,
          body: JSON.stringify({ id, all }),
        });
        if (!resp.ok && prevList) {
          setNotifications(prevList);
          setUnreadNotifCount(prevUnread);
          void fetchNotifications();
        }
      } catch {
        if (prevList) {
          setNotifications(prevList);
          setUnreadNotifCount(prevUnread);
        }
        void fetchNotifications();
      }
    },
    [authHeader, fetchNotifications]
  );

  const handleDeleteNotification = useCallback(
    async (id: string) => {
      const headers: Record<string, string> = { 'X-Requested-With': 'GalaxyHub' };
      if (authHeader) headers.Authorization = authHeader;
      const bcMatch = id.match(/^(ntf_bc_[a-f0-9]+)_/);
      let prevList: AppNotificationItem[] | null = null;
      let prevUnread = 0;
      setNotifications((prev) => {
        prevList = prev;
        prevUnread = prev.filter((n) => !n.read).length;
        const next = prev.filter(
          (n) => n.id !== id && !(bcMatch && n.id.startsWith(`${bcMatch[1]}_`))
        );
        setUnreadNotifCount(next.filter((n) => !n.read).length);
        return next;
      });
      try {
        const resp = await fetch(`/api/admin/notifications/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          credentials: 'same-origin',
          headers,
        });
        if (!resp.ok && prevList) {
          setNotifications(prevList);
          setUnreadNotifCount(prevUnread);
          void fetchNotifications();
        }
      } catch {
        if (prevList) {
          setNotifications(prevList);
          setUnreadNotifCount(prevUnread);
        }
        void fetchNotifications();
      }
    },
    [authHeader, fetchNotifications]
  );

  const handleClearAllNotifications = useCallback(async () => {
    const headers: Record<string, string> = { 'X-Requested-With': 'GalaxyHub' };
    if (authHeader) headers.Authorization = authHeader;
    let prevList: AppNotificationItem[] | null = null;
    let prevUnread = 0;
    setNotifications((prev) => {
      prevList = prev;
      prevUnread = prev.filter((n) => !n.read).length;
      return [];
    });
    setUnreadNotifCount(0);
    try {
      const resp = await fetch('/api/admin/notifications', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers,
      });
      if (!resp.ok && prevList) {
        setNotifications(prevList);
        setUnreadNotifCount(prevUnread);
        void fetchNotifications();
      }
    } catch {
      if (prevList) {
        setNotifications(prevList);
        setUnreadNotifCount(prevUnread);
      }
      void fetchNotifications();
    }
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

  const handleOpenChatWithUser = useCallback(
    (email: string) => {
      openChatDrawer(email);
    },
    [openChatDrawer]
  );

  const handleLiveStatusChanged = useCallback(
    ({
      adminOnline24h: nextOn,
      maintenanceMode: nextMaint,
      maintenanceUntil: nextUntil,
    }: {
      adminOnline24h: boolean;
      aiAutoReplyEnabled: boolean;
      maintenanceMode?: boolean;
      maintenanceUntil?: number | null;
    }) => {
      setAdminOnline24h((prev) => (prev === nextOn ? prev : nextOn));
      setAiAutoReplyEnabled((prev) => (prev === !nextOn ? prev : !nextOn));
      if (typeof nextMaint === 'boolean') {
        setMaintenanceMode((prev) => (prev === nextMaint ? prev : nextMaint));
        if (!nextMaint) {
          setMaintenanceUntil(null);
          setMaintenanceAdminLoginOpen(false);
        } else if (nextUntil !== undefined) {
          const normalized =
            typeof nextUntil === 'number' && Number.isFinite(nextUntil) ? nextUntil : null;
          setMaintenanceUntil((prev) => (prev === normalized ? prev : normalized));
        }
      }
    },
    []
  );

  const handleQuickDisableMaintenance = useCallback(async () => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'GalaxyHub',
    };
    if (authHeader) headers.Authorization = authHeader;
    try {
      const resp = await fetch('/api/admin/live-status', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ maintenanceMode: false }),
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => ({}));
        if (typeof data.maintenanceMode === 'boolean') {
          setMaintenanceMode(data.maintenanceMode);
        } else {
          setMaintenanceMode(false);
        }
        setMaintenanceUntil(null);
        setMaintenanceAdminLoginOpen(false);
      }
    } catch {
      // Ignore transient error
    }
  }, [authHeader]);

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
    const liveToken = otpToken || firebaseToken || readStoredToken();
    setDotsMenuOpen(false);
    setDeleteModalOpen(false);
    setChatOpen(false);
    clearChannelOpenedState(sessionUser?.email);
    clearLocalSession();
    try {
      window.sessionStorage.removeItem('gh_presence_cache');
      window.sessionStorage.removeItem(NAV_STATE_STORAGE_KEY);
      window.sessionStorage.removeItem('wd_admin_tab');
      if (window.location.hash) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      }
    } catch {
      // Ignore storage error
    }
    setPresence(null);
    lastPresenceUpdatedAtRef.current = 0;
    setChannelGateConfirmed(false);
    setOtpToken('');
    setSessionUser(null);
    setActiveTool(null);
    setView('home');
    const logoutHeaders: Record<string, string> = { 'X-Requested-With': 'GalaxyHub' };
    if (liveToken) {
      logoutHeaders.Authorization = `Bearer ${liveToken}`;
    }
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: logoutHeaders,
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
    setActiveTool(null);
    setSavedIds([]);
  };

  const handleToggleSaveTool = useCallback((toolId: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(toolId)
        ? prev.filter((id) => id !== toolId)
        : [toolId, ...prev];
      writeSavedTemplates(sessionUserRef.current?.email, next);
      return next;
    });
  }, []);

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return TOOLS.filter((t) => {
      if (toolCategoryFilter !== 'all' && t.category !== toolCategoryFilter) return false;
      if (q) {
        const hay = `${t.title} ${t.subtitle} ${t.category} ${t.badge || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [toolCategoryFilter, searchQuery]);

  const savedTools = useMemo(
    () => TOOLS.filter((t) => savedIds.includes(t.id)),
    [savedIds]
  );

  const featuredTools = useMemo(() => TOOLS.filter((t) => t.featured), []);

  const isAdmin = Boolean(sessionUser?.isAdmin || sessionUser?.role === 'admin');
  const needsChannelGate = Boolean(
    sessionUser && !isAdmin && !channelGateConfirmed && !sessionUser.channelJoined
  );
  const navItems = useMemo(
    () => (isAdmin ? [...BASE_NAV_ITEMS, { id: 'admin' as AppView, label: 'Admin' }] : BASE_NAV_ITEMS),
    [isAdmin]
  );

  const navigateTo = useCallback(
    (target: AppView) => {
      const next: PersistedNavState = {
        view: target,
        toolId: null,
        category: target === 'tools' ? currentNavRef.current.category : 'all',
      };
      pushNavHistory(next);
      setActiveTool(null);
      setView(target);
      setMobileMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [pushNavHistory]
  );

  useEffect(() => {
    scheduleScrollSync();
  }, [view, activeTool?.id, toolCategoryFilter, filteredTools.length, searchQuery, scheduleScrollSync]);

  const userInitial = (sessionUser?.name?.trim()?.[0] || sessionUser?.email?.[0] || 'K').toUpperCase();

  return (
    <MotionConfig
      reducedMotion="user"
      transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.68 }}
    >
      {splashMounted && <BrandSplash ready={authReady} onFinished={handleSplashFinished} />}

      {!authReady ? (
        <div className="min-h-[100dvh] bg-[#FAF8F3] dark:bg-[#070B14]" aria-hidden="true" />
      ) : maintenanceMode && !isAdmin && !(maintenanceAdminLoginOpen && !sessionUser) ? (
        <MaintenanceScreen
          isSignedInUser={false}
          maintenanceUntil={maintenanceUntil}
          onExpired={() => void checkMaintenanceStatusNow()}
          onOpenAdminLogin={() => setMaintenanceAdminLoginOpen(true)}
        />
      ) : !sessionUser ? (
        <div className="min-h-[100dvh] flex flex-col">
          {maintenanceMode && maintenanceAdminLoginOpen && (
            <div className="bg-[#0077FF] text-white border-b-2 border-[#0A0A0A] px-3 py-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] font-mono font-bold z-40">
              <span>Mode Maintenance aktif — halaman ini khusus login Pemilik/Admin</span>
              <button
                type="button"
                onClick={() => setMaintenanceAdminLoginOpen(false)}
                className="px-2.5 py-0.5 bg-[#0A0A0A] text-white border border-white/40 cursor-pointer"
              >
                Kembali
              </button>
            </div>
          )}
          <div className="flex-1">
            <AuthGate
              onEmailAuthenticated={handleEmailAuthenticated}
              pendingGoogleAuth={pendingGoogleAuth}
              onCancelPendingGoogle={handleCancelPendingGoogle}
              onGooglePopupBusyChange={handleGooglePopupBusyChange}
              externalLimitPopup={authLimitPopup}
              onDismissExternalLimitPopup={() => setAuthLimitPopup(null)}
            />
          </div>
        </div>
      ) : needsChannelGate ? (
        <ChannelJoinGate
          userName={sessionUser.name}
          userEmail={sessionUser.email}
          onConfirmJoined={handleConfirmChannelJoined}
          onSignOut={handleSignOut}
        />
      ) : (
        <div className="min-h-screen flex flex-col relative text-[#0A0A0A] dark:text-[#E6E9EF] overflow-x-clip manga-page-bg">
          <VideoBackground />

          {isAdmin && maintenanceMode && (
            <div className="bg-[#0077FF] text-white border-b-2 border-[#0A0A0A] px-3 py-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] font-mono font-bold z-40">
              <span className="inline-flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 shrink-0" />
                <span>MODE MAINTENANCE AKTIF — Pengunjung tidak dapat membuka website</span>
              </span>
              <button
                type="button"
                onClick={() => void handleQuickDisableMaintenance()}
                className="px-2.5 py-0.5 bg-[#0A0A0A] hover:bg-[#152238] text-white border border-white/40 cursor-pointer shrink-0"
              >
                Matikan Maintenance
              </button>
            </div>
          )}

          {/* Top Scroll Progress Bar (Direct 120fps GPU Composited) */}
          <div
            ref={scrollProgressBarRef}
            aria-hidden="true"
            style={{ transform: 'scale3d(0, 1, 1)' }}
            className="fixed top-0 inset-x-0 h-[3.5px] bg-gradient-to-r from-[#0077FF] via-[#00A3FF] to-[#00D4FF] shadow-[0_0_10px_rgba(0,212,255,0.6)] origin-left z-50 pointer-events-none will-change-transform"
          />

          {/* Compact Ink Status Bar with Real-Time Online Counter */}
          <div className="bg-[#0A0A0A] dark:bg-[#0B0D10] text-[#FAF8F3] border-b border-white/15 dark:border-[#2E3646]/25">
            <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 min-h-9 py-1 flex flex-wrap items-center justify-between gap-2 sm:gap-3 text-[11px] font-mono">
              <div
                className="inline-flex items-center gap-2 font-bold shrink-0 px-2.5 py-0.5 bg-[#12171F] border border-[#242F3D] rounded-sm"
                title={
                  presence
                    ? `${presence.onlineCount} akun terdaftar terdeteksi (${presence.userCount ?? 0} User · ${presence.adminCount ?? 0} Admin/Pemilik)`
                    : 'Mendeteksi akun terdaftar otomatis...'
                }
              >
                <span className="wd-beacon" aria-hidden="true">
                  <span className="wd-beacon-aura" />
                  <span className="wd-beacon-dot" />
                </span>
                <Users className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
                <motion.span
                  key={presence ? presence.onlineCount : 1}
                  initial={{ opacity: 0.5, y: -2 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22 }}
                  className="tabular-nums font-bold text-[#FAF8F3]"
                >
                  {presence ? presence.onlineCount : 1}
                </motion.span>
                <span className="text-[#E4E8F0] font-semibold">Online Vip</span>
              </div>

              <div className="hidden md:flex items-center justify-center">
                <LiveWorldClock variant="inline" />
              </div>

              <div className="inline-flex flex-wrap items-center gap-1.5 min-w-0">
                <div className="inline-flex items-center gap-1.5 min-w-0">
                  {sessionUser.avatarUrl ? (
                    <img
                      src={sessionUser.avatarUrl}
                      alt={sessionUser.name}
                      className="w-5 h-5 object-cover border border-white/25 shrink-0"
                    />
                  ) : (
                    <span className="w-5 h-5 bg-[#0077FF] text-white font-display text-[10px] flex items-center justify-center shrink-0">
                      {userInitial}
                    </span>
                  )}
                  <span className="font-bold break-words">
                    {sessionUser.name}
                  </span>
                  {(isAdmin || sessionUser.isVip) && (
                    <BadgeCheck className="w-3.5 h-3.5 text-[#1D9BF0] shrink-0" aria-label="Terverifikasi" />
                  )}
                </div>
                {isAdmin ? (
                  <span className="hidden sm:inline px-1.5 py-0.5 bg-[#0077FF] text-white text-[9px] font-bold">
                    ADMIN
                  </span>
                ) : sessionUser.isVip ? (
                  <button
                    type="button"
                    onClick={() => navigateTo('vip')}
                    className="manga-tap hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#0F7B53] text-white text-[9px] font-bold cursor-pointer"
                  >
                    <Crown className="w-2.5 h-2.5" />
                    <span>VIP</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigateTo('vip')}
                    className="manga-tap hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#0077FF] text-white text-[9px] font-bold cursor-pointer"
                  >
                    <Crown className="w-2.5 h-2.5" />
                    <span>AKSES VIP</span>
                  </button>
                )}
              </div>
            </div>
            <div className="md:hidden border-t border-white/10">
              <LiveWorldClock variant="bar" />
            </div>
          </div>

          {/* Sticky Editorial Manga Header */}
          <header className="sticky top-0 z-40 bg-[#FAF8F3] dark:bg-[#0B0D10] border-b-[3px] border-[#0A0A0A] dark:border-[#2E3646]">
            <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-2 sm:gap-3">
              {/* Brand Wordmark — proportionally taller & bolder without stretching horizontally */}
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className="font-display text-[11px] min-[375px]:text-[12.5px] min-[410px]:text-[14px] sm:text-[1.45rem] lg:text-[1.6rem] leading-none tracking-tighter bg-[#0A0A0A] dark:bg-[#1E2430] text-[#FAF8F3] dark:text-[#E6E9EF] px-2 min-[380px]:px-2.5 sm:px-3.5 py-1.5 sm:py-2 border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[3px_3px_0px_#0077FF] whitespace-nowrap shrink-0 cursor-pointer hover:-translate-y-0.5 transition-transform inline-flex items-center gap-1.5 sm:gap-2.5"
              >
                <BrandLogoMark className="w-5 h-5 sm:w-7 sm:h-7" />
                <span>WAHYUDEV TOOLS</span>
              </button>

              {/* Desktop Navigation */}
              <nav className="hidden lg:flex items-center gap-1" aria-label="Navigasi utama">
                {navItems.map((item) => {
                  const active = view === item.id;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      whileHover={{ y: -1.5 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => navigateTo(item.id)}
                      className={`relative px-3.5 py-2 text-xs font-bold border-2 whitespace-nowrap cursor-pointer transition-colors ${
                        active
                          ? 'text-[#FAF8F3] dark:text-[#E6E9EF] border-[#0A0A0A] dark:border-[#2E3646] shadow-[2px_2px_0px_#0077FF]'
                          : 'bg-transparent text-[#0A0A0A] dark:text-[#E6E9EF] border-transparent hover:border-[#0A0A0A] dark:hover:border-[#4A5568] hover:bg-white dark:hover:bg-[#12151B]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="wd-nav-active"
                          transition={{ type: 'spring', stiffness: 520, damping: 34, mass: 0.6 }}
                          className="absolute inset-0 bg-[#0A0A0A] dark:bg-[#1E2430] -z-0"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </motion.button>
                  );
                })}
              </nav>

              {/* Right Utility Controls — exact equal dimensions & comfortable gap */}
              <div className="flex items-center gap-1.5 min-[390px]:gap-2 sm:gap-2.5 shrink-0">
                <NotificationBell
                  notifications={notifications}
                  unreadCount={unreadNotifCount}
                  isAdmin={isAdmin}
                  onMarkRead={handleMarkNotificationRead}
                  onDeleteNotification={isAdmin ? handleDeleteNotification : undefined}
                  onClearAllNotifications={isAdmin ? handleClearAllNotifications : undefined}
                  onOpenChat={() => openChatDrawer()}
                  onOpenAdmin={isAdmin ? () => navigateTo('admin') : undefined}
                />

                {/* 3-Dot Account Menu */}
                <div className="relative" ref={dotsMenuRef}>
                  <button
                    type="button"
                    onClick={() => setDotsMenuOpen((o) => !o)}
                    aria-label="Menu akun"
                    className="w-9 h-9 sm:w-10 sm:h-10 bg-white dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF] border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[2px_2px_0px_#0A0A0A] dark:shadow-[2px_2px_0px_#05070A] flex items-center justify-center shrink-0 cursor-pointer hover:bg-[#ECEAE3] dark:hover:bg-[#1A1F28] transition-colors"
                  >
                    <MoreVertical className="w-4 h-4 text-[#0A0A0A] dark:text-[#E6E9EF]" />
                  </button>

                  <AnimatePresence>
                    {dotsMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.96 }}
                        transition={{ duration: 0.14 }}
                        className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-24px)] bg-white dark:bg-[#12151B] border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[6px_6px_0px_#0A0A0A] dark:shadow-[6px_6px_0px_#05070A] overflow-hidden z-50"
                      >
                        <div className="bg-[#0A0A0A] dark:bg-[#0C0F14] text-[#FAF8F3] px-4 py-3 border-b-2 border-[#0A0A0A] dark:border-[#2B3444] flex items-center gap-3">
                          {sessionUser.avatarUrl ? (
                            <img
                              src={sessionUser.avatarUrl}
                              alt={sessionUser.name}
                              className="w-9 h-9 object-cover border border-[#2B3444] shrink-0"
                            />
                          ) : (
                            <span className="w-9 h-9 bg-[#0077FF] text-white font-display text-sm flex items-center justify-center shrink-0">
                              {userInitial}
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="font-display text-sm break-words">{sessionUser.name}</span>
                              {(isAdmin || sessionUser.isVip) && (
                                <BadgeCheck className="w-3.5 h-3.5 text-[#1D9BF0] shrink-0" />
                              )}
                            </div>
                            <div className="font-mono text-[10px] text-[#BFC6D4] break-all">
                              @{sessionUser.username || (isAdmin ? 'wahyudev' : sessionUser.email.split('@')[0])}
                            </div>
                          </div>
                        </div>

                        <div className="p-1.5 space-y-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDotsMenuOpen(false);
                              openChatDrawer();
                            }}
                            className="w-full text-left px-3 py-2.5 text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#1A1F28] border-2 border-transparent hover:border-[#0A0A0A] dark:hover:border-[#4A5568] flex items-center gap-2.5 cursor-pointer"
                          >
                            <MessageSquare className="w-4 h-4 text-[#1D9BF0] shrink-0" />
                            <span>{isAdmin ? 'Inbox Live Chat' : 'Live Chat Admin'}</span>
                          </button>

                          <a
                            href={DEVELOPER.whatsappChannel}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setDotsMenuOpen(false)}
                            className="w-full text-left px-3 py-2.5 text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#1A1F28] border-2 border-transparent hover:border-[#0A0A0A] dark:hover:border-[#4A5568] flex items-center gap-2.5"
                          >
                            <ExternalLink className="w-4 h-4 text-[#0F7B53] dark:text-[#34D399] shrink-0" />
                            <span className="truncate">{DEVELOPER.whatsappChannelName}</span>
                          </a>

                          <PWAInstallButton
                            variant="menu-item"
                            onAfterAction={() => setDotsMenuOpen(false)}
                          />

                          <div className="my-1 border-t-2 border-[#0A0A0A]/15 dark:border-[#2E3646]/15" />

                          <button
                            type="button"
                            onClick={handleSignOut}
                            className="w-full text-left px-3 py-2.5 text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#1A1F28] border-2 border-transparent hover:border-[#0A0A0A] dark:hover:border-[#4A5568] flex items-center gap-2.5 cursor-pointer"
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
                              className="w-full text-left px-3 py-2.5 text-xs font-bold text-[#0077FF] dark:text-[#38BDF8] hover:bg-[#0077FF] hover:text-white border-2 border-transparent hover:border-[#0A0A0A] dark:hover:border-[#4A5568] flex items-center gap-2.5 cursor-pointer transition-colors"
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
                  className="lg:hidden w-9 h-9 sm:w-10 sm:h-10 bg-white dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF] border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[2px_2px_0px_#0A0A0A] dark:shadow-[2px_2px_0px_#05070A] flex items-center justify-center shrink-0 cursor-pointer hover:bg-[#ECEAE3] dark:hover:bg-[#1A1F28] transition-colors"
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
                  className="lg:hidden overflow-hidden border-t-2 border-[#0A0A0A] dark:border-[#2E3646] bg-white dark:bg-[#12151B]"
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
                          className={`px-3 py-2.5 text-xs font-bold border-2 border-[#0A0A0A] dark:border-[#2E3646] cursor-pointer text-left ${
                            active
                              ? 'bg-[#0A0A0A] dark:bg-[#1E2430] text-[#FAF8F3] dark:text-[#E6E9EF] shadow-[2px_2px_0px_#0077FF]'
                              : 'bg-[#FAF8F3] dark:bg-[#181C24] text-[#0A0A0A] dark:text-[#E6E9EF]'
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
              {view === 'home' && !activeTool && (
                <motion.div
                  key="view-home"
                  initial={{ opacity: 0, y: 12, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.99 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.65 }}
                  className="space-y-8 sm:space-y-12 min-w-0"
                >
                  {/* Editorial Manga Hero */}
                  <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch min-w-0">
                    <motion.div
                      initial={{ opacity: 0, y: 16, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ type: 'spring', stiffness: 440, damping: 32, mass: 0.68 }}
                      className="order-2 lg:order-1 lg:col-span-7 manga-panel manga-crop-panel manga-speedlines bg-[#FFFFFF] dark:bg-[#12151B] p-5 sm:p-8 flex flex-col justify-between gap-5 sm:gap-6 screentone-light min-w-0 mr-[5px] sm:mr-0"
                    >
                      <div className="space-y-3.5 sm:space-y-4">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs font-semibold text-[#52504A] dark:text-[#8B95A7] tabular-nums">
                          <span className="text-[#0077FF] dark:text-[#38BDF8]">Langsung di browser</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#0A0A0A] dark:text-[#E6E9EF]">
                            {TOOLS.length} tools · {TOOL_CATEGORIES.length} kategori
                          </span>
                        </div>
                        <h1 className="font-display text-[1.7rem] min-[380px]:text-3xl sm:text-5xl text-[#0A0A0A] dark:text-[#E6E9EF] leading-[1.08] tracking-tight">
                          Semua Tools Web Siap Pakai di Browser.
                        </h1>
                        <p className="text-sm sm:text-base text-[#35332E] dark:text-[#C2C8D4] leading-relaxed font-medium max-w-xl">
                          Jalankan langsung dari browser: <strong>Generator stiker &amp; fake lobby</strong>, <strong>Downloader sosial media</strong>, <strong>Stalker game</strong>, <strong>AI Chat</strong>, <strong>Al-Quran Audio</strong>, <strong>Jadwal Sholat</strong>, hingga <strong>Komiku Reader</strong>.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            selectToolCategory('all');
                          }}
                          className="manga-btn-crimson px-5 py-3 text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                        >
                          <Wrench className="w-4 h-4" />
                          <span>Jelajahi {TOOLS.length} Tools</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const komik = TOOLS.find((t) => t.id === 'komiku-reader');
                            if (komik) openTool(komik);
                          }}
                          className="manga-btn-ink px-5 py-3 text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                        >
                          <BookMarked className="w-4 h-4 text-[#38BDF8]" />
                          <span>Komiku Reader</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const quran = TOOLS.find((t) => t.id === 'islami-quran');
                            if (quran) openTool(quran);
                          }}
                          className="manga-btn-paper px-4 py-3 text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                        >
                          <BookOpen className="w-4 h-4 text-[#0F7B53] dark:text-[#34D399]" />
                          <span>Al-Quran Audio</span>
                        </button>
                      </div>
                    </motion.div>

                    {/* Featured Tankōbon Manga Panel */}
                    <motion.div
                      initial={{ opacity: 0, y: 16, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ type: 'spring', stiffness: 440, damping: 32, mass: 0.68, delay: 0.05 }}
                      className="order-1 lg:order-2 lg:col-span-5 manga-panel manga-crop-panel bg-[#0A0A0A] text-[#FAF8F3] overflow-hidden relative min-h-[260px] sm:min-h-[320px] flex flex-col justify-end group mr-[5px] sm:mr-0"
                    >
                      <img
                        src={ASSETS.mangaComicCoverCoder}
                        alt="Ilustrasi Manga WahyuDev Tools"
                        decoding="async"
                        fetchPriority="high"
                        className="absolute inset-0 w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-500 will-change-transform"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/45 to-transparent" />
                      <div className="absolute top-4 left-4">
                        <span className="bg-[#0A0A0A]/85 text-white px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                          Edisi Web · 01
                        </span>
                      </div>
                      <div className="relative z-10 p-5 space-y-2">
                        <h2 className="font-display text-2xl leading-tight text-white">
                          WahyuDev Tools
                        </h2>
                        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#FAF8F3]/90">
                          <span>{TOOLS.length} Tools</span>
                          <span>·</span>
                          <span>{TOOL_CATEGORIES.length} Chapter</span>
                          <span>·</span>
                          <span>Langsung Pakai</span>
                        </div>
                        <a
                          href={BOT_WEB_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="manga-tap inline-flex items-center gap-1.5 font-display text-xs bg-[#0077FF] text-white px-3.5 py-2 border-2 border-white cursor-pointer hover:bg-[#005CE6] transition-colors no-underline"
                        >
                          <span>Buka Web Bot</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </motion.div>
                  </section>

                  {/* 4 Quick Access Strip */}
                  <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    {[
                      { id: 'islami-quran', label: 'Al-Quran Audio', sub: '114 Surah + Murottal', color: '#0F7B53' },
                      { id: 'komiku-reader', label: 'Komiku Reader', sub: 'Baca Manga & Manhwa', color: '#0077FF' },
                      { id: 'bot-stiker', label: 'Bot Stiker WA', sub: 'Buka Web Bot Resmi', color: '#0A0A0A' },
                      { id: 'dl-tiktok', label: 'TikTok Downloader', sub: 'Tanpa Watermark', color: '#0077FF' },
                    ].map((quick, idx) => {
                      const target = TOOLS.find((t) => t.id === quick.id);
                      if (!target) return null;
                      const externalHref = target.externalUrl || (target.category === 'bot' ? BOT_WEB_URL : '');
                      const innerContent = (
                        <>
                          <div
                            className="w-10 h-10 border-2 border-[#0A0A0A] dark:border-[#2E3646] text-white flex items-center justify-center shrink-0 shadow-[2px_2px_0px_#0A0A0A] dark:shadow-[2px_2px_0px_#05070A]"
                            style={{ backgroundColor: quick.color }}
                          >
                            <ToolIcon name={target.icon} className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-xs sm:text-sm text-[#0A0A0A] dark:text-[#E6E9EF] group-hover:text-[#38BDF8] dark:group-hover:text-[#38BDF8] break-words">
                              {quick.label}
                            </div>
                            <div className="font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7] break-words">
                              {quick.sub}
                            </div>
                          </div>
                        </>
                      );
                      if (externalHref) {
                        return (
                          <motion.a
                            key={quick.id}
                            href={externalHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            initial={{ opacity: 0, y: 14, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{
                              type: 'spring',
                              stiffness: 460,
                              damping: 30,
                              delay: 0.06 + idx * 0.035,
                            }}
                            whileHover={{ y: -3, x: -2 }}
                            whileTap={{ scale: 0.97 }}
                            className="manga-card-motion p-4 text-left flex items-center gap-3 cursor-pointer group no-underline"
                          >
                            {innerContent}
                          </motion.a>
                        );
                      }
                      return (
                        <motion.button
                          key={quick.id}
                          type="button"
                          initial={{ opacity: 0, y: 14, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{
                            type: 'spring',
                            stiffness: 460,
                            damping: 30,
                            delay: 0.06 + idx * 0.035,
                          }}
                          whileHover={{ y: -3, x: -2 }}
                          whileTap={{ scale: 0.97 }}
                          onClick={() => openTool(target)}
                          className="manga-card-motion p-4 text-left flex items-center gap-3 cursor-pointer group"
                        >
                          {innerContent}
                        </motion.button>
                      );
                    })}
                  </section>

                  {/* Category Chapters */}
                  <section className="space-y-4">
                    <div className="flex items-end justify-between gap-4 border-b-[3px] border-[#0A0A0A] dark:border-[#2E3646] pb-3">
                      <h2 className="font-display text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">Chapter Kategori</h2>
                      <button
                        type="button"
                        onClick={() => {
                          setToolCategoryFilter('all');
                          setSearchQuery('');
                          navigateTo('tools');
                        }}
                        className="font-mono text-xs font-bold text-[#0077FF] dark:text-[#38BDF8] hover:underline cursor-pointer"
                      >
                        Lihat semua →
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                      {TOOL_CATEGORIES.map((cat, idx) => {
                        const count = TOOLS.filter((t) => t.category === cat.id).length;
                        const catInner = (
                          <>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-bold text-[#52504A] dark:text-[#8B95A7] tabular-nums">
                                {cat.chapterCode}.
                              </span>
                              <ToolIcon name={cat.icon} className="w-4 h-4 text-[#0077FF] dark:text-[#38BDF8]" />
                            </div>
                            <div className="font-display text-sm sm:text-base text-[#0A0A0A] dark:text-[#E6E9EF] group-hover:text-[#38BDF8] dark:group-hover:text-[#38BDF8] transition-colors">
                              {cat.shortLabel}
                            </div>
                            <div className="font-mono text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7]">
                              {cat.id === 'bot' ? 'Buka Web Bot →' : `${count} tools siap pakai`}
                            </div>
                          </>
                        );
                        if (cat.id === 'bot') {
                          return (
                            <motion.a
                              key={cat.id}
                              href={BOT_WEB_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              initial={{ opacity: 0, y: 14, scale: 0.97 }}
                              whileInView={{ opacity: 1, y: 0, scale: 1 }}
                              viewport={{ once: true, amount: 0.12 }}
                              transition={{
                                type: 'spring',
                                stiffness: 450,
                                damping: 30,
                                delay: Math.min(idx * 0.025, 0.2),
                              }}
                              whileHover={{ y: -3, x: -2 }}
                              whileTap={{ scale: 0.97 }}
                              className="manga-card-motion p-4 text-left space-y-2 cursor-pointer group no-underline block"
                            >
                              {catInner}
                            </motion.a>
                          );
                        }
                        return (
                          <motion.button
                            key={cat.id}
                            type="button"
                            initial={{ opacity: 0, y: 14, scale: 0.97 }}
                            whileInView={{ opacity: 1, y: 0, scale: 1 }}
                            viewport={{ once: true, amount: 0.12 }}
                            transition={{
                              type: 'spring',
                              stiffness: 450,
                              damping: 30,
                              delay: Math.min(idx * 0.025, 0.2),
                            }}
                            whileHover={{ y: -3, x: -2 }}
                            whileTap={{ scale: 0.97 }}
                            onClick={() => {
                              setSearchQuery('');
                              selectToolCategory(cat.id);
                            }}
                            className="manga-card-motion p-4 text-left space-y-2 cursor-pointer group"
                          >
                            {catInner}
                          </motion.button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Featured Tools Grid */}
                  <section className="space-y-4">
                    <div className="flex items-end justify-between gap-4 border-b-[3px] border-[#0A0A0A] dark:border-[#2E3646] pb-3">
                      <div>
                        <h2 className="font-display text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                          Tools Unggulan
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setToolCategoryFilter('all');
                          navigateTo('tools');
                        }}
                        className="font-mono text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF] hover:text-[#38BDF8] dark:hover:text-[#38BDF8] cursor-pointer"
                      >
                        Semua ({TOOLS.length}) →
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                      {featuredTools.map((tool) => (
                        <ToolCard
                          key={tool.id}
                          tool={tool}
                          isSaved={savedIds.includes(tool.id)}
                          onToggleSave={handleToggleSaveTool}
                          onSelect={openTool}
                        />
                      ))}
                    </div>
                  </section>
                </motion.div>
              )}

              {view === 'tools' && activeTool && (
                <motion.div
                  key={`tool-${activeTool.id}`}
                  initial={{ opacity: 0, y: 12, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.99 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.65 }}
                >
                  <ToolRunnerView
                    tool={activeTool}
                    isFavorite={savedIds.includes(activeTool.id)}
                    apiKeyConfigured={Boolean(nexaHealth?.apiKeyConfigured)}
                    isVipAccess={isAdmin || Boolean(sessionUser.isVip)}
                    onUpgradeVip={() => navigateTo('vip')}
                    onToggleFavorite={() => handleToggleSaveTool(activeTool.id)}
                    onBack={closeActiveTool}
                  />
                </motion.div>
              )}

              {view === 'tools' && !activeTool && (
                <motion.div
                  key="view-tools"
                  initial={{ opacity: 0, y: 12, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.99 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.65 }}
                  className="space-y-6"
                >
                  <div className="border-b-[3px] border-[#0A0A0A] dark:border-[#2E3646] pb-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                    <div>
                      <span className="font-mono text-xs font-semibold text-[#0077FF] dark:text-[#38BDF8]">
                        Katalog lengkap · Langsung di browser
                      </span>
                      <h1 className="font-display text-3xl sm:text-4xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                        Semua Tools Web ({TOOLS.length})
                      </h1>
                    </div>
                    <div className="relative w-full sm:w-72 lg:w-80">
                      <Search className="w-4 h-4 text-[#0A0A0A] dark:text-[#E6E9EF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari tool (brat, tiktok, quran, ff)..."
                        className="manga-input w-full pl-9 pr-3 py-2.5 text-xs font-medium bg-white dark:bg-[#12151B]"
                      />
                    </div>
                  </div>

                  {/* Category Filter Tabs */}
                  <div className="flex flex-wrap items-center gap-2">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => selectToolCategory('all')}
                      className={`relative px-3.5 py-2 text-xs font-bold border-2 border-[#0A0A0A] dark:border-[#2E3646] cursor-pointer transition-colors ${
                        toolCategoryFilter === 'all'
                          ? 'text-white shadow-[2px_2px_0px_#0A0A0A] dark:shadow-[2px_2px_0px_#05070A]'
                          : 'bg-white dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#1E232D]'
                      }`}
                    >
                      {toolCategoryFilter === 'all' && (
                        <motion.span
                          layoutId="wd-cat-active"
                          transition={{ type: 'spring', stiffness: 520, damping: 34, mass: 0.6 }}
                          className="absolute inset-0 bg-[#0077FF] -z-0"
                        />
                      )}
                      <span className="relative z-10">Semua ({TOOLS.length})</span>
                    </motion.button>
                    {TOOL_CATEGORIES.map((cat) => {
                      const count = TOOLS.filter((t) => t.category === cat.id).length;
                      const active = toolCategoryFilter === cat.id;
                      if (cat.id === 'bot') {
                        return (
                          <motion.a
                            key={cat.id}
                            href={BOT_WEB_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            whileTap={{ scale: 0.96 }}
                            className="relative px-3.5 py-2 text-xs font-bold border-2 border-[#0A0A0A] dark:border-[#2E3646] cursor-pointer transition-colors inline-flex items-center gap-1.5 bg-white dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#1E232D] no-underline"
                          >
                            <ToolIcon name={cat.icon} className="w-3.5 h-3.5 relative z-10" />
                            <span className="relative z-10">{cat.shortLabel} ({count})</span>
                            <ExternalLink className="w-3 h-3 relative z-10 text-[#0077FF] dark:text-[#38BDF8]" />
                          </motion.a>
                        );
                      }
                      return (
                        <motion.button
                          key={cat.id}
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          onClick={() => selectToolCategory(cat.id)}
                          className={`relative px-3.5 py-2 text-xs font-bold border-2 border-[#0A0A0A] dark:border-[#2E3646] cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                            active
                              ? 'text-[#FAF8F3] dark:text-[#E6E9EF] shadow-[2px_2px_0px_#0077FF]'
                              : 'bg-white dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#1E232D]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="wd-cat-active"
                              transition={{ type: 'spring', stiffness: 520, damping: 34, mass: 0.6 }}
                              className="absolute inset-0 bg-[#0A0A0A] dark:bg-[#1E2430] -z-0"
                            />
                          )}
                          <ToolIcon name={cat.icon} className="w-3.5 h-3.5 relative z-10" />
                          <span className="relative z-10">{cat.shortLabel} ({count})</span>
                        </motion.button>
                      );
                    })}
                  </div>

                  {filteredTools.length === 0 ? (
                    <div className="manga-panel bg-white dark:bg-[#12151B] p-10 text-center space-y-3">
                      <div className="font-display text-lg text-[#0A0A0A] dark:text-[#E6E9EF]">
                        Tool tidak ditemukan
                      </div>
                      <p className="text-xs text-[#52504A] dark:text-[#8B95A7]">
                        Coba ubah kata kunci pencarian atau pilih kategori lain.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setToolCategoryFilter('all');
                          setSearchQuery('');
                        }}
                        className="manga-btn-ink px-4 py-2 text-xs cursor-pointer"
                      >
                        Reset Filter
                      </button>
                    </div>
                  ) : toolCategoryFilter === 'all' && !searchQuery.trim() ? (
                    <div className="space-y-9">
                      {TOOL_CATEGORIES.map((cat) => {
                        const group = TOOLS.filter((t) => t.category === cat.id);
                        return (
                          <section key={cat.id} className="space-y-4">
                            <div className="flex items-end justify-between gap-3 border-b-2 border-[#0A0A0A] dark:border-[#2E3646] pb-2">
                              <div className="flex items-baseline gap-2">
                                <span className="font-mono text-sm font-bold text-[#0077FF] dark:text-[#38BDF8] tabular-nums">
                                  {cat.chapterCode}.
                                </span>
                                <h2 className="font-display text-xl sm:text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                                  {cat.label}
                                </h2>
                              </div>
                              <span className="font-mono text-[11px] font-semibold text-[#52504A] dark:text-[#8B95A7] tabular-nums whitespace-nowrap">
                                {group.length} tools
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                              {group.map((tool) => (
                                <ToolCard
                                  key={tool.id}
                                  tool={tool}
                                  isSaved={savedIds.includes(tool.id)}
                                  onToggleSave={handleToggleSaveTool}
                                  onSelect={openTool}
                                />
                              ))}
                            </div>
                          </section>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {filteredTools.map((tool) => (
                        <ToolCard
                          key={tool.id}
                          tool={tool}
                          isSaved={savedIds.includes(tool.id)}
                          onToggleSave={handleToggleSaveTool}
                          onSelect={openTool}
                        />
                      ))}
                    </div>
                  )}
                </motion.div>
              )}

              {view === 'saved' && (
                <motion.div
                  key="view-saved"
                  initial={{ opacity: 0, y: 12, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.99 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.65 }}
                  className="space-y-6"
                >
                  <div className="border-b-[3px] border-[#0A0A0A] dark:border-[#2E3646] pb-4 space-y-1">
                    <span className="font-mono text-[10px] font-bold text-[#0077FF] dark:text-[#38BDF8]">
                      KOLEKSI PRIBADI
                    </span>
                    <h1 className="font-display text-3xl sm:text-4xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                      Tools Tersimpan ({savedTools.length})
                    </h1>
                  </div>

                  {savedTools.length === 0 ? (
                    <div className="manga-panel bg-white dark:bg-[#12151B] p-10 text-center space-y-3">
                      <Bookmark className="w-8 h-8 text-[#0077FF] dark:text-[#38BDF8] mx-auto" />
                      <div className="font-display text-lg text-[#0A0A0A] dark:text-[#E6E9EF]">
                        Belum ada tool tersimpan
                      </div>
                      <p className="text-xs text-[#52504A] dark:text-[#8B95A7] max-w-md mx-auto">
                        Ketuk ikon hati pada kartu tool favoritmu agar bisa langsung dibuka kembali kapan saja.
                      </p>
                      <button
                        type="button"
                        onClick={() => navigateTo('tools')}
                        className="manga-btn-crimson px-5 py-2.5 text-xs cursor-pointer"
                      >
                        Jelajahi Tools
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {savedTools.map((tool) => (
                        <ToolCard
                          key={tool.id}
                          tool={tool}
                          isSaved={true}
                          onToggleSave={handleToggleSaveTool}
                          onSelect={openTool}
                        />
                      ))}
                    </div>
                  )}
                </motion.div>
              )}

              {view === 'vip' && (
                <motion.div
                  key="view-vip"
                  initial={{ opacity: 0, y: 12, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.99 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.65 }}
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
                    onOpenChat={() => openChatDrawer()}
                    onOpenAbout={() => navigateTo('about')}
                  />
                </motion.div>
              )}

              {view === 'about' && (
                <motion.div
                  key="view-about"
                  initial={{ opacity: 0, y: 12, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.99 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.65 }}
                >
                  <AboutDeveloperSection
                    totalTemplates={TOOLS.length}
                    totalCategories={TOOL_CATEGORIES.length}
                  />
                </motion.div>
              )}

              {view === 'admin' && isAdmin && (
                <motion.div
                  key="view-admin"
                  initial={{ opacity: 0, y: 12, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.99 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.65 }}
                >
                  <AdminDashboardView
                    authHeader={authHeader}
                    onOpenChatWithUser={handleOpenChatWithUser}
                    onTemplatesChanged={noopRefresh}
                    onLiveStatusChanged={handleLiveStatusChanged}
                    onNotificationsChanged={fetchNotifications}
                    onPresenceChanged={applyPresenceSnapshot}
                  />
                </motion.div>
              )}

              {view === 'profile' && (
                <motion.div
                  key="view-profile"
                  initial={{ opacity: 0, y: 12, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.99 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.65 }}
                >
                  <ProfileView
                    user={sessionUser}
                    isAdmin={isAdmin}
                    onUserUpdated={(nextUser) => {
                      setSessionUser(nextUser);
                      try {
                        window.localStorage.setItem(SESSION_USER_STORAGE, JSON.stringify(nextUser));
                      } catch {
                        // Ignore storage errors
                      }
                    }}
                    onGoVip={() => navigateTo('vip')}
                    onBack={() => navigateTo('home')}
                    onSignOut={handleSignOut}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </main>

          <footer className="border-t-[3px] border-[#0A0A0A] dark:border-[#2E3646] bg-[#0A0A0A] mt-12">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-semibold text-[#DCDAD2]">
              <div>
                © 2026 <span className="text-[#FAF8F3] font-bold">{DEVELOPER.name}</span> · WahyuDev Tools
              </div>
              <div className="flex flex-wrap items-center justify-center gap-5">
                {SOCIAL_LINKS.map((link) => (
                  <a
                    key={link.id}
                    href={link.href}
                    target={link.id === 'email' ? undefined : '_blank'}
                    rel={link.id === 'email' ? undefined : 'noopener noreferrer'}
                    className="manga-tap hover:text-[#38BDF8] underline-offset-4 hover:underline transition-colors whitespace-nowrap"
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
                  <ArrowUp className="w-4 h-4 text-[#0A0A0A] dark:text-[#E6E9EF]" />
                </motion.button>
              )}
            </AnimatePresence>

            <motion.button
              type="button"
              whileHover={{ scale: 1.04, y: -3 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => openChatDrawer()}
              aria-label="Buka Live Chat"
              className="manga-btn-ink manga-float px-4 py-3 text-xs inline-flex items-center gap-2 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 text-[#19C37D]" />
              <span className="hidden sm:inline">{isAdmin ? 'Inbox Chat' : 'Live Chat'}</span>
              {unreadChatCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 bg-[#0077FF] text-white border border-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadChatCount > 99 ? '99+' : unreadChatCount}
                </span>
              )}
            </motion.button>
          </div>


          <LiveChatDrawer
            open={chatOpen}
            isAdmin={isAdmin}
            currentUserEmail={sessionUser.email}
            authHeader={authHeader}
            initialTargetEmail={chatTargetEmail}
            adminOnline24h={adminOnline24h}
            aiAutoReplyEnabled={aiAutoReplyEnabled}
            onToggleAdminOnline={isAdmin ? handleToggleAdminOnline : undefined}
            onClose={closeChatDrawer}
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
    </MotionConfig>
  );
}

const ToolCard = memo(function ToolCard({
  tool,
  isSaved,
  onToggleSave,
  onSelect,
}: {
  tool: ToolDefinition;
  isSaved: boolean;
  onToggleSave: (id: string) => void;
  onSelect: (tool: ToolDefinition) => void;
}) {
  const cat = CATEGORY_MAP[tool.category];
  const isBot = tool.category === 'bot' || Boolean(tool.externalUrl);
  const externalHref = tool.externalUrl || (tool.category === 'bot' ? BOT_WEB_URL : '');

  const cardInner = (
    <>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#25344D]/80 font-mono text-[9px] font-bold tracking-wider uppercase text-[#8499B8]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-1.5 h-1.5 bg-[#00D4FF]" />
            <span>CH.{cat?.chapterCode || '01'}</span>
          </span>
          <span className="text-[#38BDF8]">{cat?.shortLabel || 'Tool'}</span>
        </div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-11 h-11 border-2 border-[#0A0A0A] dark:border-[#2E3646] text-white flex items-center justify-center shrink-0 shadow-[3px_3px_0px_#0077FF] group-hover:rotate-[-3deg] transition-transform"
              style={{ backgroundColor: cat?.accent || '#0077FF' }}
            >
              <ToolIcon name={tool.icon} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-1.5 font-mono text-[10px] font-semibold text-[#52504A] dark:text-[#8B95A7]">
                <span>{cat?.shortLabel}</span>
                {tool.badge && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#0077FF] dark:text-[#38BDF8]">{tool.badge}</span>
                  </>
                )}
              </div>
              <h3 className="font-display text-sm sm:text-base text-[#0A0A0A] dark:text-[#E6E9EF] leading-snug mt-0.5 group-hover:text-[#38BDF8] dark:group-hover:text-[#38BDF8] transition-colors">
                {tool.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleSave(tool.id);
            }}
            aria-label={isSaved ? 'Hapus dari tersimpan' : 'Simpan tool'}
            className={`p-1.5 border-2 border-[#0A0A0A] dark:border-[#2E3646] cursor-pointer shrink-0 ${
              isSaved ? 'bg-[#0077FF] text-white' : 'bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#1E232D]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-white' : ''}`} />
          </button>
        </div>

        <p className="text-xs text-[#52504A] dark:text-[#8B95A7] leading-relaxed font-medium break-words">
          {tool.subtitle}
        </p>
      </div>

      <div className="pt-2.5 border-t border-[#0A0A0A]/15 dark:border-[#2E3646]/15 flex items-center justify-between gap-2 text-[11px] font-bold">
        <span className="font-mono text-[10px] font-bold inline-flex items-center gap-1 text-[#0077FF] dark:text-[#38BDF8]">
          <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
          <span>{isBot ? 'Web Resmi' : 'Akses Vip'}</span>
        </span>
        {isBot ? (
          <span className="font-display text-[#0077FF] dark:text-[#38BDF8] inline-flex items-center gap-1 shrink-0">
            <span>Buka Web Bot</span>
            <ExternalLink className="w-3 h-3" />
          </span>
        ) : (
          <span className="font-display text-[#0077FF] dark:text-[#38BDF8] inline-flex items-center gap-1 shrink-0">
            <span>Buka</span>
            <Play className="w-3 h-3 fill-[#0077FF]" />
          </span>
        )}
      </div>
    </>
  );

  if (externalHref) {
    return (
      <motion.a
        href={externalHref}
        target="_blank"
        rel="noopener noreferrer"
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, amount: 0.08 }}
        transition={{ type: 'spring', stiffness: 450, damping: 32, mass: 0.65 }}
        whileHover={{ y: -3, x: -2 }}
        whileTap={{ scale: 0.98 }}
        className="manga-card-motion manga-crop-panel screentone-light p-4 sm:p-5 flex flex-col justify-between gap-4 text-left cursor-pointer group bg-white dark:bg-[#12151B] no-underline"
      >
        {cardInner}
      </motion.a>
    );
  }

  return (
    <motion.div
      role="button"
      tabIndex={0}
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ type: 'spring', stiffness: 450, damping: 32, mass: 0.65 }}
      whileHover={{ y: -3, x: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={() => onSelect(tool)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(tool);
        }
      }}
      className="manga-card-motion manga-crop-panel screentone-light p-4 sm:p-5 flex flex-col justify-between gap-4 text-left cursor-pointer group bg-white dark:bg-[#12151B]"
    >
      {cardInner}
    </motion.div>
  );
});
