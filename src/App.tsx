import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Bell,
  Cloud,
  Coins,
  Compass,
  Home,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Moon,
  Plus,
  RefreshCw,
  Send,
  Star,
  Sun,
  User as UserIcon,
  WifiOff,
  X,
  AlertTriangle,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  isValidFirestoreId,
  OperationType,
} from './firebase/firebaseClient';
import {
  ensurePlayerProvisioned,
  getDailyCheckInStatus,
  hasClaimedWeeklyPopupOnce,
  markWeeklyPopupClaimedLocal,
  safeUpdatePlayerDoc,
} from './firebase/playerService';
import {
  clearIncompleteRegDraft,
  loadIncompleteRegDraft,
  loginWithPasswordCredentials,
  registerWithPasswordCredentials,
  saveIncompleteRegDraft,
  subscribePromoSlides,
  syncRegistrationDraftToFirestore,
  unlockAdminWithPassword,
} from './firebase/authPortalService';
import {
  getOrCreateLocalDeviceId,
  registerOrHeartbeatDeviceSession,
  subscribeDeviceSessions,
  syncFullCloudProfileState,
  updateDeviceSessionActivity,
} from './firebase/deviceSyncService';
import { syncLiveApiTime, useLiveApiTime } from './services/liveTimeService';
import {
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_RGS_SYSTEM_CONFIG,
  DeviceSessionRecord,
  DirectMessage,
  DirectThread,
  HomePromoSlide,
  IncompleteRegistrationDraft,
  NotificationPrefs,
  PartyGameType,
  PartyRoom,
  PlayerNotification,
  PlayerPrivateInfo,
  PlayerProfile,
  RGS_ADMIN_AUTH_EMAIL,
  RGS_PLANS_CATALOG,
  RgsPlanId,
  RgsSystemConfig,
} from './types/ioisplay';
import {
  decryptProfileSnapshot,
  loadOfflineProfileCache,
  saveOfflineProfileCache,
} from './utils/cryptoSync';
import {
  loadWallpaperSettings,
  saveWallpaperSettings,
  WALLPAPER_CHANGED_EVENT,
  WALLPAPER_PRESETS,
  WallpaperPresetId,
} from './utils/wallpaperConfig';
import { audioFx } from './utils/audioFx';
import { DM_READ_EVENT, getDmLastReadMap, getFirestoreTsMs } from './utils/dmUnreadTracker';
const LobbyView = React.lazy(() =>
  import('./components/views/LobbyView').then((m) => ({ default: m.LobbyView }))
);
const VoiceRoomView = React.lazy(() =>
  import('./components/views/VoiceRoomView').then((m) => ({ default: m.VoiceRoomView }))
);
const GamesHubView = React.lazy(() =>
  import('./components/views/GamesHubView').then((m) => ({ default: m.GamesHubView }))
);
const MomentsView = React.lazy(() =>
  import('./components/views/MomentsView').then((m) => ({ default: m.MomentsView }))
);
const SocialHubView = React.lazy(() =>
  import('./components/views/SocialHubView').then((m) => ({ default: m.SocialHubView }))
);
const StoreAndAvatarView = React.lazy(() =>
  import('./components/views/StoreAndAvatarView').then((m) => ({ default: m.StoreAndAvatarView }))
);
const RewardsAndRanksView = React.lazy(() =>
  import('./components/views/RewardsAndRanksView').then((m) => ({ default: m.RewardsAndRanksView }))
);
const ProfileView = React.lazy(() =>
  import('./components/views/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const AdminAnalyticsView = React.lazy(() =>
  import('./components/views/AdminAnalyticsView').then((m) => ({ default: m.AdminAnalyticsView }))
);
const TasksView = React.lazy(() =>
  import('./components/views/TasksView').then((m) => ({ default: m.TasksView }))
);
const ArenaMapView = React.lazy(() =>
  import('./components/views/ArenaMapView').then((m) => ({ default: m.ArenaMapView }))
);
const DailyCheckInModal = React.lazy(() =>
  import('./components/DailyCheckInModal').then((m) => ({ default: m.DailyCheckInModal }))
);
const GiftAndProfileModal = React.lazy(() =>
  import('./components/GiftAndProfileModal').then((m) => ({ default: m.GiftAndProfileModal }))
);
import type { ShowcaseTab } from './components/GiftAndProfileModal';
const WorkspaceStudioModal = React.lazy(() =>
  import('./components/WorkspaceStudioModal').then((m) => ({ default: m.WorkspaceStudioModal }))
);
import { AvatarFrameBadge } from './components/AvatarFrameBadge';
import { OfflineIndicator } from './components/PWAInstallButton';
import { RGSBrandLogo, RGSEmblem, RGSWordmark } from './components/RGSBrandLogo';
const RGSGatewayPortal = React.lazy(() =>
  import('./components/RGSGatewayPortal').then((m) => ({ default: m.RGSGatewayPortal }))
);
const RGSCompleteRegistrationModal = React.lazy(() =>
  import('./components/RGSRegistrationModal').then((m) => ({ default: m.RGSCompleteRegistrationModal }))
);
const RGSPlanUpgradeModal = React.lazy(() =>
  import('./components/RGSRegistrationModal').then((m) => ({ default: m.RGSPlanUpgradeModal }))
);
import { LiveWallpaper } from './components/LiveWallpaper';
const WallpaperCustomizerModal = React.lazy(() =>
  import('./components/WallpaperCustomizerModal').then((m) => ({ default: m.WallpaperCustomizerModal }))
);
const UnifiedSystemsMenuModal = React.lazy(() =>
  import('./components/UnifiedSystemsMenuModal').then((m) => ({ default: m.UnifiedSystemsMenuModal }))
);
import type { MenuDestination } from './components/UnifiedSystemsMenuModal';
const HomePromoSliderModal = React.lazy(() =>
  import('./components/HomePromoSliderModal').then((m) => ({ default: m.HomePromoSliderModal }))
);
const TrustAndLegalModal = React.lazy(() =>
  import('./components/TrustAndLegalModal').then((m) => ({ default: m.TrustAndLegalModal }))
);
import type { TrustPageTab } from './components/TrustAndLegalModal';
import { clearWorkspaceToken } from './services/googleWorkspaceService';
import { micAudioMonitor } from './utils/micAudioMonitor';
import { recordDailyActivity } from './utils/dailyActivityTracker';

type NavTab =
  | 'games'
  | 'lobby'
  | 'social'
  | 'moments'
  | 'store'
  | 'map'
  | 'ranks'
  | 'tasks'
  | 'profile'
  | 'analytics';

const ADMIN_UNLOCK_SESSION_KEY = 'rgs_admin_unlocked';

function formatReadableAuthError(err: unknown, fallback: string): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in provider needs to be enabled in Firebase Authentication Console (Authentication → Sign-in method → Email/Password → Enable).';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : '<username>.github.io';
    return `Domain "${host}" is not authorized yet in Firebase Console (Authentication → Settings → Authorized domains → Add "${host}").`;
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'User ID, Email, or Password does not match your registration details.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'This Email Address is already registered. Please log in with your registered Email & Password.';
  }
  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters long.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid Email Address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network request failed. Check your internet connection and try again.';
  }

  const rawMsg = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (rawMsg === 'CODE_TAKEN') {
    return 'That User ID is already registered. Please choose another ID or leave blank.';
  }
  if (rawMsg === 'USERNAME_TAKEN') {
    return 'That Username is already taken. Please pick another Username.';
  }
  if (rawMsg === 'PHONE_TAKEN') {
    return 'This Mobile Number is already registered to another RGS account.';
  }
  if (rawMsg === 'EMAIL_TAKEN') {
    return 'This Email Address is already registered. Please log in instead.';
  }
  if (rawMsg.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMsg) as { error?: string; path?: string };
      if (parsed.error) {
        if (parsed.error.toLowerCase().includes('permission')) {
          return 'Account sync permissions check failed. Please sign out and sign back in cleanly.';
        }
        return `Unable to sync account${parsed.path ? ` (${parsed.path})` : ''}: ${parsed.error}`;
      }
    } catch {
      // Fall through
    }
  }
  return rawMsg || fallback;
}

export const App: React.FC = () => {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [player, setPlayer] = useState<PlayerProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<PlayerPrivateInfo | null>(null);
  const [systemConfig, setSystemConfig] = useState<RgsSystemConfig>(DEFAULT_RGS_SYSTEM_CONFIG);
  const [promoSlides, setPromoSlides] = useState<HomePromoSlide[]>([]);
  const [homePromoDismissed, setHomePromoDismissed] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(DEFAULT_NOTIFICATION_PREFS);
  const [allPlayers, setAllPlayers] = useState<PlayerProfile[]>([]);
  const [rooms, setRooms] = useState<PartyRoom[]>([]);
  const [notifications, setNotifications] = useState<PlayerNotification[]>([]);
  const [dmThreads, setDmThreads] = useState<DirectThread[]>([]);
  const [dmMsgsByThread, setDmMsgsByThread] = useState<Record<string, DirectMessage[]>>({});
  const [dmReadVersion, setDmReadVersion] = useState(0);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [showWorkspaceModal, setShowWorkspaceModal] = useState(false);
  const [showWallpaperModal, setShowWallpaperModal] = useState(false);
  const [showSystemsModal, setShowSystemsModal] = useState(false);
  const [trustModalTab, setTrustModalTab] = useState<TrustPageTab | null>(null);
  const [rejectedDismissedForSession, setRejectedDismissedForSession] = useState(false);
  const [pendingSyncDraft, setPendingSyncDraft] = useState<IncompleteRegistrationDraft | null>(null);
  const [draftUsernameEdit, setDraftUsernameEdit] = useState('');
  const [retryingSync, setRetryingSync] = useState(false);
  const [roomAlertBanner, setRoomAlertBanner] = useState<{
    roomId: string;
    roomTitle: string;
    message: string;
  } | null>(null);
  const prevWatchedCountsRef = useRef<Record<string, number>>({});
  const [inspectedTarget, setInspectedTarget] = useState<{
    player: PlayerProfile;
    tab: ShowcaseTab;
  } | null>(null);
  const [dmTargetPeer, setDmTargetPeer] = useState<PlayerProfile | null>(null);
  const [socialInitialTab, setSocialInitialTab] = useState<
    'global' | 'dm' | 'friends' | 'guild' | 'relations' | 'enemies'
  >('global');
  const [showRoarModal, setShowRoarModal] = useState(false);
  const [roarText, setRoarText] = useState('');
  const [roarSending, setRoarSending] = useState(false);
  const [roarFeedback, setRoarFeedback] = useState('');
  const autoPromptedCheckInRef = useRef(false);

  const [activeTab, setActiveTab] = useState<NavTab>('games');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [quickGame, setQuickGame] = useState<PartyGameType>('NONE');
  const [pendingMatchId, setPendingMatchId] = useState(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (params.get('match') || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  });
  const [darkMode, setDarkMode] = useState(false);
  const [wallpaperPresetState, setWallpaperPresetState] = useState<string>(
    () => loadWallpaperSettings().preset
  );
  const [deviceSessions, setDeviceSessions] = useState<DeviceSessionRecord[]>([]);
  const [resumeBanner, setResumeBanner] = useState<{
    tab?: NavTab;
    roomId?: string;
  } | null>(null);
  const restoredPlayerPrefsUidRef = useRef<string>('');
  const restoredPrivPrefsUidRef = useRef<string>('');
  const loginGraceUntilRef = useRef<number>(0);
  const pendingPasswordRegPromiseRef = useRef<Promise<void> | null>(null);
  const justRegisteredUidRef = useRef<string>('');

  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [signInError, setSignInError] = useState('');
  const [selectedGatewayPlan, setSelectedGatewayPlan] = useState<RgsPlanId>('free_gaming');
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.sessionStorage.getItem(ADMIN_UNLOCK_SESSION_KEY) === '1';
  });
  const [pendingAdminRedirect, setPendingAdminRedirect] = useState(false);
  const [pendingSponsor, setPendingSponsor] = useState(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (params.get('ref') || params.get('invite') || '').replace(/[^a-zA-Z0-9]/g, '');
  });
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const liveTime = useLiveApiTime(15000);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const onWallpaperChanged = () => {
      setWallpaperPresetState(loadWallpaperSettings().preset);
    };
    window.addEventListener(WALLPAPER_CHANGED_EVENT, onWallpaperChanged);
    return () => window.removeEventListener(WALLPAPER_CHANGED_EVENT, onWallpaperChanged);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Subscribe to public live RGS system_config & 7-photo Home promo slider (even while logged out)
  useEffect(() => {
    const unsubSys = onSnapshot(
      doc(db, 'system_config', 'rgs_platform'),
      (snap) => {
        if (snap.exists()) {
          setSystemConfig({
            ...DEFAULT_RGS_SYSTEM_CONFIG,
            ...(snap.data() as Partial<RgsSystemConfig>),
          });
        }
      },
      () => {
        // Fallback silently to DEFAULT_RGS_SYSTEM_CONFIG if not yet created by admin
      }
    );
    const unsubPromo = subscribePromoSlides((slides) => {
      setPromoSlides(slides);
    });
    return () => {
      unsubSys();
      unsubPromo();
    };
  }, []);

  // Session restore: explicitly check for incomplete registrations saved in localStorage
  // that failed to sync to the server, prompting retry instead of silently logging out.
  useEffect(() => {
    const restore = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setAuthUser(null);
        clearWorkspaceToken();
        if (typeof window !== 'undefined') {
          window.sessionStorage.removeItem(ADMIN_UNLOCK_SESSION_KEY);
        }
        setAdminUnlocked(false);
        setPlayer(null);
        setPrivateInfo(null);
        setDeviceSessions([]);
        setResumeBanner(null);
        restoredPlayerPrefsUidRef.current = '';
        restoredPrivPrefsUidRef.current = '';
        setPendingSyncDraft(null);
        setRejectedDismissedForSession(false);
        setShowCheckInModal(false);
        autoPromptedCheckInRef.current = false;
        setAuthReady(true);
        return;
      }

      loginGraceUntilRef.current = Date.now() + 5000;
      if (pendingPasswordRegPromiseRef.current) {
        await pendingPasswordRegPromiseRef.current.catch(() => undefined);
      }

      // Enforce complete Google Login removal BEFORE attaching Firestore listeners
      const hasPasswordAuth = user.providerData?.some((p) => p?.providerId === 'password');
      if (!hasPasswordAuth) {
        await signOut(auth).catch(() => undefined);
        setAuthUser(null);
        setPlayer(null);
        setPrivateInfo(null);
        setSignInError('Please sign in with your registered User ID / Email & Password.');
        setAuthReady(true);
        return;
      }

      setAuthUser(user);

      const unsyncedDraft = loadIncompleteRegDraft(user.uid);
      if (unsyncedDraft) {
        setDraftUsernameEdit(unsyncedDraft.username);
      }
      const cached = loadOfflineProfileCache(user.uid);
      const canFastBoot = Boolean(cached && cached.registrationCompleted && !unsyncedDraft);
      if (cached) {
        setPlayer(cached);
        if (canFastBoot) {
          setAuthReady(true);
        }
      }

      // Sync time in background without blocking initial UI
      void syncLiveApiTime(false, user.uid).catch(() => {});

      // Instant completion path when user just finished registering in this session
      if (justRegisteredUidRef.current === user.uid) {
        justRegisteredUidRef.current = '';
        setPendingSyncDraft(null);
        setSignInError('');
        setAuthReady(true);
        return;
      }

      const finalizeProvisionedProfile = (provisioned: PlayerProfile) => {
        if (provisioned.registrationCompleted) {
          clearIncompleteRegDraft(user.uid);
          setPendingSyncDraft(null);
        }
        setPlayer(provisioned);
        setSignInError('');

        if (hasClaimedWeeklyPopupOnce(provisioned)) {
          markWeeklyPopupClaimedLocal(provisioned.uid);
          if (!provisioned.weeklyPopupClaimedOnce) {
            safeUpdatePlayerDoc(provisioned.uid, { weeklyPopupClaimedOnce: true }).catch(() => {});
          }
        } else if (
          !autoPromptedCheckInRef.current &&
          provisioned.registrationCompleted &&
          !getDailyCheckInStatus(provisioned, Date.now()).checkedInToday
        ) {
          autoPromptedCheckInRef.current = true;
          setShowCheckInModal(true);
        }
      };

      // If cached profile is already complete, enter immediately and sync server silently in background
      if (canFastBoot && cached) {
        void ensurePlayerProvisioned(user, pendingSponsor)
          .then(finalizeProvisionedProfile)
          .catch(() => {});
        return;
      }

      try {
        if (unsyncedDraft) {
          const existingSnap = await getDoc(doc(db, 'players', user.uid)).catch(() => null);
          if (!existingSnap?.exists() || !existingSnap.data()?.registrationCompleted) {
            setPendingSyncDraft(unsyncedDraft);
            setSignInError(
              'Your registration was saved locally on this device, but did not finish syncing to the server.'
            );
            setAuthReady(true);
            return;
          }
        }

        const provisioned = await ensurePlayerProvisioned(user, pendingSponsor);
        finalizeProvisionedProfile(provisioned);
      } catch (err) {
        if (unsyncedDraft) {
          setPendingSyncDraft(unsyncedDraft);
        }
        setSignInError(formatReadableAuthError(err, 'Unable to sync player profile.'));
      } finally {
        setAuthReady(true);
      }
    });
    return restore;
  }, [pendingSponsor]);

  // Attach real-time Firestore listeners ONLY once authenticated
  useEffect(() => {
    if (!authUser || !isValidFirestoreId(authUser.uid)) return;

    const unsubPlayer = onSnapshot(
      doc(db, 'players', authUser.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PlayerProfile;
          setPlayer(data);
          saveOfflineProfileCache(authUser.uid, data);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `players/${authUser.uid}`)
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'users_private', authUser.uid),
      (snap) => {
        if (snap.exists()) {
          const priv = snap.data() as PlayerPrivateInfo;
          setPrivateInfo(priv);
          if (priv.notificationPrefs) {
            setNotifPrefs(priv.notificationPrefs);
            audioFx.muted = !priv.notificationPrefs.sound;
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users_private/${authUser.uid}`)
    );

    const unsubAllPlayers = onSnapshot(
      query(collection(db, 'players'), where('isBanned', '==', false), limit(120)),
      (snap) => {
        setAllPlayers(snap.docs.map((d) => d.data() as PlayerProfile));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'players')
    );

    const unsubRooms = onSnapshot(
      query(collection(db, 'rooms'), where('seatCount', '==', 8), limit(40)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as PartyRoom)
          .sort((a, b) => b.charmTotal - a.charmTotal);
        setRooms(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'rooms')
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications', authUser.uid, 'items'), where('uid', '==', authUser.uid), limit(20)),
      (snap) => {
        setNotifications(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlayerNotification, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `notifications/${authUser.uid}/items`)
    );

    const unsubDmThreads = onSnapshot(
      query(
        collection(db, 'direct_messages'),
        where('participants', 'array-contains', authUser.uid),
        limit(25)
      ),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DirectThread, 'id'>),
        }));
        setDmThreads(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'direct_messages')
    );

    const unsubDeviceSessions = subscribeDeviceSessions(authUser.uid, setDeviceSessions);

    return () => {
      unsubPlayer();
      unsubPrivate();
      unsubAllPlayers();
      unsubRooms();
      unsubNotifs();
      unsubDmThreads();
      unsubDeviceSessions();
    };
  }, [authUser]);

  // Steam-style Cross-Device Cloud Restore (theme, wallpaper preset & resume prompt once per login)
  useEffect(() => {
    if (!authUser || !player || !player.registrationCompleted) return;

    const applyCloudPrefs = (opts: {
      theme?: 'light' | 'dark';
      wallpaper?: string;
      tab?: string;
      roomId?: string;
    }) => {
      if (opts.theme === 'dark' || opts.theme === 'light') {
        setDarkMode(opts.theme === 'dark');
      }
      if (opts.wallpaper) {
        const meta = WALLPAPER_PRESETS.find((p) => p.id === opts.wallpaper);
        if (meta) {
          const cur = loadWallpaperSettings();
          if (cur.preset !== meta.id) {
            saveWallpaperSettings({
              ...cur,
              enabled: true,
              preset: meta.id as WallpaperPresetId,
              motionStyle: meta.defaultMotion,
              accentColor: meta.primaryHex,
            });
          }
          setWallpaperPresetState(meta.id);
        }
      }
      const validNavTabs: NavTab[] = [
        'games',
        'lobby',
        'social',
        'moments',
        'store',
        'map',
        'ranks',
        'tasks',
        'profile',
        'analytics',
      ];
      const targetTab = validNavTabs.includes(opts.tab as NavTab)
        ? (opts.tab as NavTab)
        : undefined;
      const targetRoom =
        opts.roomId && isValidFirestoreId(opts.roomId) ? opts.roomId : undefined;
      if (!pendingMatchId && (targetRoom || (targetTab && targetTab !== 'games'))) {
        setResumeBanner({ tab: targetTab, roomId: targetRoom });
      }
    };

    if (restoredPlayerPrefsUidRef.current !== player.uid) {
      restoredPlayerPrefsUidRef.current = player.uid;
      applyCloudPrefs({
        theme: player.preferredTheme,
        wallpaper: player.wallpaperPreset,
        tab: player.lastActiveTab,
        roomId: player.lastActiveRoomId,
      });
    }

    if (
      privateInfo?.encryptedSyncBlob &&
      restoredPrivPrefsUidRef.current !== player.uid
    ) {
      restoredPrivPrefsUidRef.current = player.uid;
      decryptProfileSnapshot(player.uid, privateInfo.encryptedSyncBlob)
        .then((snap) => {
          if (!snap) return;
          applyCloudPrefs({
            theme: snap.preferredTheme,
            wallpaper: snap.wallpaperPreset,
            tab: snap.lastActiveTab,
            roomId: snap.lastActiveRoomId,
          });
        })
        .catch(() => undefined);
    }
  }, [authUser, player, privateInfo?.encryptedSyncBlob, pendingMatchId]);

  // Multi-device session registration + heartbeat + remote revocation detection
  useEffect(() => {
    if (
      !authUser ||
      !isValidFirestoreId(authUser.uid) ||
      !player?.registrationCompleted ||
      player.isBanned
    ) {
      return;
    }

    const pushHeartbeat = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      registerOrHeartbeatDeviceSession({
        uid: authUser.uid,
        activeTab,
        activeRoomId: activeRoomId || '',
        activeMatchId: pendingMatchId || '',
        darkMode,
        wallpaperPreset: wallpaperPresetState,
        cloudSaveRev: Math.max(1, Math.round((player.lastCloudSyncMs || 1) / 1000)),
      }).catch(() => undefined);
    };

    pushHeartbeat();
    const timer = window.setInterval(pushHeartbeat, 45_000);
    return () => window.clearInterval(timer);
    // Heartbeat starts once on verified login and refreshes every 45s
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.uid, player?.registrationCompleted, player?.isBanned]);

  // Live activity update + debounced Steam Cloud save across devices
  useEffect(() => {
    if (
      !authUser ||
      !isValidFirestoreId(authUser.uid) ||
      !player?.registrationCompleted ||
      player.isBanned
    ) {
      return;
    }

    updateDeviceSessionActivity({
      uid: authUser.uid,
      activeTab,
      activeRoomId: activeRoomId || '',
      activeMatchId: pendingMatchId || '',
      darkMode,
      wallpaperPreset: wallpaperPresetState,
      cloudSaveRev: Math.max(1, Math.round((player.lastCloudSyncMs || 1) / 1000)),
    }).catch(() => undefined);

    const cloudTimer = window.setTimeout(() => {
      syncFullCloudProfileState({
        player,
        notifPrefs,
        darkMode,
        wallpaperPreset: wallpaperPresetState,
        activeTab,
        activeRoomId: activeRoomId || '',
      }).catch(() => undefined);
    }, 2500);

    return () => window.clearTimeout(cloudTimer);
    // Syncs lightweight activity & cross-device state when user switches tab/room/theme
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.uid, player?.registrationCompleted, activeTab, activeRoomId, pendingMatchId, darkMode, wallpaperPresetState]);

  // Enforce remote device sign-out if another device revokes this session
  useEffect(() => {
    if (!authUser || deviceSessions.length === 0) return;
    if (Date.now() < loginGraceUntilRef.current) return;
    const localDeviceId = getOrCreateLocalDeviceId();
    const mySess = deviceSessions.find((s) => s.deviceId === localDeviceId);
    if (mySess?.status === 'revoked') {
      micAudioMonitor.stop();
      clearWorkspaceToken();
      signOut(auth)
        .then(() => {
          setSignInError('You were signed out remotely from another device.');
        })
        .catch(() => undefined);
    }
  }, [authUser, deviceSessions]);

  // Subscribe to recent DM messages per thread to compute distinct unread DM counts
  const dmThreadIdsKey = useMemo(
    () =>
      [...dmThreads]
        .sort((a, b) => getFirestoreTsMs(b.updatedAt) - getFirestoreTsMs(a.updatedAt))
        .slice(0, 15)
        .map((t) => t.id)
        .filter((id) => isValidFirestoreId(id))
        .join(','),
    [dmThreads]
  );

  useEffect(() => {
    if (!authUser || !isValidFirestoreId(authUser.uid) || !dmThreadIdsKey) {
      setDmMsgsByThread({});
      return;
    }
    const threadIds = dmThreadIdsKey.split(',').filter(Boolean);
    const unsubs = threadIds.map((tid) =>
      onSnapshot(
        query(
          collection(db, 'direct_messages', tid, 'messages'),
          where('participants', 'array-contains', authUser.uid),
          limit(20)
        ),
        (snap) => {
          const msgs = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DirectMessage, 'id'>),
          }));
          setDmMsgsByThread((prev) => ({ ...prev, [tid]: msgs }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `direct_messages/${tid}/messages`)
      )
    );
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authUser, dmThreadIdsKey]);

  useEffect(() => {
    const onDmReadChanged = () => setDmReadVersion((v) => v + 1);
    window.addEventListener(DM_READ_EVENT, onDmReadChanged);
    return () => window.removeEventListener(DM_READ_EVENT, onDmReadChanged);
  }, []);

  useEffect(() => {
    if (!authUser || !isValidFirestoreId(pendingMatchId)) return;
    getDoc(doc(db, 'game_matches', pendingMatchId))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data() as { gameType?: PartyGameType };
          if (data.gameType) {
            setQuickGame(data.gameType);
            setActiveTab('games');
          }
        }
      })
      .catch(() => {});
  }, [authUser, pendingMatchId]);

  // Lightweight online presence heartbeat using existing player.updatedAt field
  const lastPresencePingRef = useRef<number>(0);
  useEffect(() => {
    if (!authUser || !isValidFirestoreId(authUser.uid) || !player?.registrationCompleted || player.isBanned) {
      return;
    }

    const pingPresence = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const now = Date.now();
      if (now - lastPresencePingRef.current < 90_000) return;
      lastPresencePingRef.current = now;
      safeUpdatePlayerDoc(authUser.uid, {
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    };

    pingPresence();
    const timer = window.setInterval(pingPresence, 120_000);
    const onFocus = () => pingPresence();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [authUser, player?.registrationCompleted, player?.isBanned]);

  const handleRetryIncompleteSync = async () => {
    if (!authUser || !pendingSyncDraft || retryingSync) return;
    setRetryingSync(true);
    setSignInError('');
    try {
      const cleanedDraftUser = (draftUsernameEdit || pendingSyncDraft.username)
        .trim()
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 16);
      const updatedDraft: IncompleteRegistrationDraft = {
        ...pendingSyncDraft,
        username: cleanedDraftUser.length >= 3 ? cleanedDraftUser : pendingSyncDraft.username,
        savedAt: Date.now(),
      };
      saveIncompleteRegDraft(updatedDraft);
      setPendingSyncDraft(updatedDraft);

      const syncedProfile = await syncRegistrationDraftToFirestore(authUser, updatedDraft);
      setPlayer(syncedProfile);
      setPendingSyncDraft(null);
      audioFx.victory();
    } catch (err) {
      audioFx.error();
      const rawMsg = err instanceof Error ? err.message : '';
      if (rawMsg === 'CODE_TAKEN' && pendingSyncDraft.playerCode) {
        // Drop conflicting custom playerCode so next retry can auto-assign a unique PLAYERRK ID
        const autoCodeDraft: IncompleteRegistrationDraft = {
          ...pendingSyncDraft,
          playerCode: '',
          savedAt: Date.now(),
        };
        saveIncompleteRegDraft(autoCodeDraft);
        setPendingSyncDraft(autoCodeDraft);
      }
      setSignInError(
        formatReadableAuthError(
          err,
          'Cloud sync still failed. Check your connection and click Retry Sync.'
        )
      );
    } finally {
      setRetryingSync(false);
    }
  };

  const handlePasswordLogin = async (
    identifier: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    setSignInError('');
    setPendingAdminRedirect(false);
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(ADMIN_UNLOCK_SESSION_KEY);
    }
    setAdminUnlocked(false);

    try {
      const res = await loginWithPasswordCredentials(identifier, password);
      if (!res.ok) {
        const msg = res.error || 'User ID, Email, or Password does not match.';
        setSignInError(msg);
        audioFx.error();
        return { ok: false, error: msg };
      }
      audioFx.victory();
      return { ok: true };
    } catch (err) {
      const msg = formatReadableAuthError(
        err,
        'User ID, Email, or Password does not match your registration details.'
      );
      setSignInError(msg);
      audioFx.error();
      return { ok: false, error: msg };
    }
  };

  const handlePasswordRegisterWithDraft = async (
    draft: Omit<
      IncompleteRegistrationDraft,
      'uid' | 'authEmail' | 'passwordHash' | 'passwordSalt' | 'savedAt'
    >,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    setSignInError('');
    setPendingAdminRedirect(false);
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(ADMIN_UNLOCK_SESSION_KEY);
    }
    setAdminUnlocked(false);

    let releaseRestore!: () => void;
    const gatePromise = new Promise<void>((resolve) => {
      releaseRestore = resolve;
    });
    pendingPasswordRegPromiseRef.current = gatePromise;

    try {
      const res = await registerWithPasswordCredentials(draft, password);
      if (!res.ok || !res.profile) {
        const msg = res.error || 'Registration could not be completed.';
        setSignInError(msg);
        audioFx.error();
        return { ok: false, error: msg };
      }
      justRegisteredUidRef.current = res.profile.uid;
      setPlayer(res.profile);
      setPendingSyncDraft(null);
      setAuthReady(true);
      audioFx.victory();
      return { ok: true };
    } catch (err) {
      const msg = formatReadableAuthError(err, 'Registration could not be completed.');
      setSignInError(msg);
      audioFx.error();
      return { ok: false, error: msg };
    } finally {
      releaseRestore();
      pendingPasswordRegPromiseRef.current = null;
    }
  };

  const handleAdminPasswordLogin = async (
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    setSignInError('');
    try {
      if (password.trim() !== 'RAINAKSH') {
        const msg = 'Incorrect Admin Password. Enter RAINAKSH to open the Admin Panel.';
        setSignInError(msg);
        audioFx.error();
        return { ok: false, error: msg };
      }
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem(ADMIN_UNLOCK_SESSION_KEY, '1');
      }
      setAdminUnlocked(true);

      // Instant unlock if already signed in with Admin Firebase account
      if (authUser?.email?.toLowerCase() === RGS_ADMIN_AUTH_EMAIL) {
        setPendingAdminRedirect(true);
        if (player) {
          setActiveRoomId(null);
          setActiveTab('analytics');
        }
        audioFx.victory();
        return { ok: true };
      }

      const res = await unlockAdminWithPassword(password);
      if (!res.ok) {
        if (typeof window !== 'undefined') {
          window.sessionStorage.removeItem(ADMIN_UNLOCK_SESSION_KEY);
        }
        setAdminUnlocked(false);
        const msg = res.error || 'Unable to unlock Admin Panel.';
        setSignInError(msg);
        audioFx.error();
        return { ok: false, error: msg };
      }
      setPendingAdminRedirect(true);
      if (authUser && player) {
        setActiveRoomId(null);
        setActiveTab('analytics');
      }
      audioFx.victory();
      return { ok: true };
    } catch (err) {
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(ADMIN_UNLOCK_SESSION_KEY);
      }
      setAdminUnlocked(false);
      const msg = formatReadableAuthError(err, 'Unable to unlock Admin Panel.');
      setSignInError(msg);
      audioFx.error();
      return { ok: false, error: msg };
    }
  };

  const handleSignOut = async () => {
    micAudioMonitor.stop();
    clearWorkspaceToken();
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(ADMIN_UNLOCK_SESSION_KEY);
    }
    setAdminUnlocked(false);
    await signOut(auth);
    autoPromptedCheckInRef.current = false;
    setShowCheckInModal(false);
    setShowUpgradeModal(false);
    setShowWorkspaceModal(false);
    setShowWallpaperModal(false);
    setShowSystemsModal(false);
    setTrustModalTab(null);
    setShowRoarModal(false);
    setPendingAdminRedirect(false);
    setPendingSyncDraft(null);
    setRejectedDismissedForSession(false);
    setHomePromoDismissed(false);
    setPrivateInfo(null);
    setActiveRoomId(null);
    setActiveTab('games');
  };

  const handleSendRoar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!player || !roarText.trim() || player.isMuted || roarSending) return;
    setRoarSending(true);
    setRoarFeedback('');
    try {
      await addDoc(collection(db, 'global_chat'), {
        senderUid: player.uid,
        senderName: (player.displayName || player.username || 'Player').slice(0, 40),
        senderCode: (player.playerCode || 'PLAYER').slice(0, 16),
        senderLevel: Math.max(1, player.level || 1),
        senderFrame: (player.activeFrame || '').slice(0, 32),
        text: `[ROAR] ${roarText.trim().slice(0, 380)}`,
        type: 'brag',
        fileName: '',
        createdAt: serverTimestamp(),
      });
      audioFx.coin();
      setRoarText('');
      setRoarFeedback('Roar broadcasted to RAINAKSH GAMING SYSTEM (RGS) Global Chat!');
      window.setTimeout(() => {
        setShowRoarModal(false);
        setRoarFeedback('');
      }, 900);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'global_chat');
    } finally {
      setRoarSending(false);
    }
  };

  const isAuthorizedAdminAccount =
    authUser?.email?.toLowerCase() === RGS_ADMIN_AUTH_EMAIL ||
    authUser?.email?.toLowerCase() === 'santosh09patidar@gmail.com' ||
    player?.role === 'admin';
  const isAdmin = Boolean(adminUnlocked && isAuthorizedAdminAccount);

  useEffect(() => {
    if (pendingAdminRedirect && authUser && player) {
      if (isAdmin) {
        setActiveRoomId(null);
        setActiveTab('analytics');
      }
      setPendingAdminRedirect(false);
    }
  }, [pendingAdminRedirect, authUser, player, isAdmin]);

  const unreadNotifs = notifications.filter((n) => !n.read).length;

  // Watch subscribed rooms for friend / guildmate join spikes and trigger push + in-app alert
  useEffect(() => {
    if (!player) return;
    const watched = player.watchedRoomIds || [];
    if (watched.length === 0) {
      prevWatchedCountsRef.current = {};
      return;
    }
    const nextCounts: Record<string, number> = { ...prevWatchedCountsRef.current };
    for (const r of rooms) {
      if (!watched.includes(r.roomId)) continue;
      const prev = nextCounts[r.roomId];
      const cur = r.onlineCount || 0;
      if (prev !== undefined && cur > prev && activeRoomId !== r.roomId) {
        const msg = `Activity in watched Room #${r.roomId} ("${r.title}") — ${cur} online now!`;
        setRoomAlertBanner({
          roomId: r.roomId,
          roomTitle: r.title,
          message: msg,
        });
        audioFx.coin();
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification('RGS Voice Room Alert', { body: msg });
          } catch {
            // Browser prevented constructor notification
          }
        }
        window.setTimeout(() => {
          setRoomAlertBanner((curr) => (curr?.roomId === r.roomId ? null : curr));
        }, 6500);
      }
      nextCounts[r.roomId] = cur;
    }
    prevWatchedCountsRef.current = nextCounts;
  }, [rooms, player, activeRoomId]);

  const { unreadDmByThread, unreadDmTotal, dmThreadLastUpdated } = useMemo(() => {
    const uid = authUser?.uid || '';
    const lastReadMap = uid ? getDmLastReadMap(uid) : {};
    const unreadMap: Record<string, number> = {};
    const updatedMap: Record<string, number> = {};
    let total = 0;

    for (const thread of dmThreads) {
      const threadUpdatedMs = getFirestoreTsMs(thread.updatedAt);
      if (threadUpdatedMs > 0) {
        updatedMap[thread.id] = threadUpdatedMs;
      }
      const lastReadMs = lastReadMap[thread.id] || 0;
      const msgs = dmMsgsByThread[thread.id] || [];
      let count = 0;
      for (const m of msgs) {
        if (!m.senderUid || m.senderUid === uid) continue;
        const msgMs = getFirestoreTsMs(m.createdAt) || threadUpdatedMs;
        if (msgMs > lastReadMs) {
          count += 1;
        }
      }
      if (count > 0) {
        unreadMap[thread.id] = count;
        total += count;
      }
    }

    return {
      unreadDmByThread: unreadMap,
      unreadDmTotal: total,
      dmThreadLastUpdated: updatedMap,
    };
    // dmReadVersion triggers recalculation immediately when any DM thread is read
  }, [authUser?.uid, dmThreads, dmMsgsByThread, dmReadVersion]);

  const markNotifRead = async (notifId: string) => {
    if (!authUser || !isValidFirestoreId(authUser.uid) || !isValidFirestoreId(notifId)) return;
    try {
      await updateDoc(doc(db, 'notifications', authUser.uid, 'items', notifId), {
        read: true,
      });
    } catch {
      // Non-blocking
    }
  };

  const gmpQuotaBanner = gmpQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  const superAdminPlayer = useMemo(
    () => allPlayers.find((p) => p.role === 'admin') || allPlayers[0] || null,
    [allPlayers]
  );

  if (!authReady) {
    return (
      <>
        {gmpQuotaBanner}
        <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#0B0F19] rgs-app-watermark">
          <div className="relative z-10 text-center space-y-3 flex flex-col items-center">
            <RGSBrandLogo variant="hero" className="items-center text-center" />
            <p className="text-xs text-slate-500">Syncing your party stage...</p>
          </div>
        </div>
      </>
    );
  }

  // Prompt user to retry syncing an incomplete localStorage registration instead of silently logging out
  if (authUser && pendingSyncDraft && !player?.registrationCompleted) {
    return (
      <>
        {gmpQuotaBanner}
        <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-[#0B0F19]">
          <div className="max-w-md w-full rounded-3xl border border-amber-500/40 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                <RefreshCw className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Incomplete Registration Sync Pending
                </h2>
                <p className="text-xs text-slate-500">
                  Your details for @{pendingSyncDraft.username} ({pendingSyncDraft.email}) are safely stored on this device.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                Username (3–16 alphanumeric, edit if taken)
              </label>
              <input
                type="text"
                value={draftUsernameEdit || pendingSyncDraft.username}
                onChange={(e) =>
                  setDraftUsernameEdit(e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16))
                }
                maxLength={16}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
              />
            </div>

            {signInError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 rgs-wrap-safe">
                {signInError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={retryingSync}
                onClick={handleRetryIncompleteSync}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${retryingSync ? 'animate-spin' : ''}`} />
                <span>{retryingSync ? 'Syncing to Server...' : 'Retry Sync Now'}</span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (!authUser || !player) {
    return (
      <>
        {gmpQuotaBanner}
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#070B14]">
              <RGSBrandLogo variant="hero" className="items-center text-center" />
            </div>
          }
        >
          <RGSGatewayPortal
            systemConfig={systemConfig}
            promoSlides={promoSlides}
            superAdminPhoto={superAdminPlayer?.avatarConfig?.photoDataUrl}
            pendingSponsor={pendingSponsor}
            onChangePendingSponsor={setPendingSponsor}
            selectedPlanId={selectedGatewayPlan}
            onSelectPlanId={setSelectedGatewayPlan}
            signInError={signInError}
            onClearSignInError={() => setSignInError('')}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
            onPasswordLogin={handlePasswordLogin}
            onPasswordRegisterWithDraft={handlePasswordRegisterWithDraft}
            onAdminPasswordLogin={handleAdminPasswordLogin}
          />
        </Suspense>
      </>
    );
  }

  if (systemConfig.maintenanceMode && !isAdmin) {
    return (
      <>
        {gmpQuotaBanner}
        <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-[#0B0F19] rgs-app-watermark">
          <div className="relative z-10 max-w-md w-full p-6 rounded-3xl border border-amber-500/40 bg-white dark:bg-slate-900 text-center space-y-4 shadow-xl">
            <RGSBrandLogo variant="banner" className="justify-center" />
            <h2 className="text-xl font-bold text-amber-500">Maintenance Mode Active</h2>
            <p className="text-sm text-slate-500 dark:text-slate-300">
              RAINAKSH GAMING SYSTEM (RGS) is currently undergoing scheduled maintenance. Please check back shortly.
            </p>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-sm font-semibold"
            >
              Back to Gateway
            </button>
          </div>
        </div>
      </>
    );
  }

  if (player.isBanned) {
    return (
      <>
        {gmpQuotaBanner}
        <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-[#0B0F19]">
          <div className="max-w-md w-full p-6 rounded-2xl border border-rose-500/40 bg-white dark:bg-slate-900 text-center space-y-4">
            <h2 className="text-xl font-bold text-rose-500">Account Suspended</h2>
            <p className="text-sm text-slate-500">
              Your account ({player.playerCode}) has been restricted by RAINAKSH GAMING SYSTEM (RGS) moderation.
            </p>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium"
            >
              Sign Out
            </button>
          </div>
        </div>
      </>
    );
  }

  const enterRoom = (roomId: string) => {
    const cleanRoomId = roomId.trim();
    if (!isValidFirestoreId(cleanRoomId)) return;
    if (player) {
      recordDailyActivity(player.uid, 'voice_room');
    }
    setActiveRoomId(cleanRoomId);
    setActiveTab('lobby');
  };

  const checkInStatus = getDailyCheckInStatus(player, liveTime.nowMs);
  const weeklyClaimedOnce = hasClaimedWeeklyPopupOnce(player);
  const shardBalance = player.cosmeticShards ?? 0;

  const isGamesActive = !activeRoomId && (activeTab === 'games' || activeTab === 'tasks');
  const isVoiceRoomActive = Boolean(activeRoomId) || activeTab === 'lobby';
  const isChatsActive = !activeRoomId && activeTab === 'social';
  const isDiscoverActive =
    !activeRoomId && (activeTab === 'moments' || activeTab === 'store' || activeTab === 'map');
  const isMeActive =
    !activeRoomId && (activeTab === 'profile' || activeTab === 'ranks' || activeTab === 'analytics');

  const navigateFooter = (tab: 'games' | 'lobby' | 'social' | 'moments' | 'profile') => {
    audioFx.tap();
    if (tab !== 'social') {
      setSocialInitialTab('global');
    }
    setActiveRoomId(null);
    setQuickGame('NONE');
    setActiveTab(tab);
  };

  const activePromoSlides = promoSlides.filter((s) => s.active && Boolean(s.imageDataUrl));
  const isLoggedInHome = !activeRoomId && activeTab === 'games' && quickGame === 'NONE';
  const showHomePromoModal =
    isLoggedInHome &&
    activePromoSlides.length > 0 &&
    !homePromoDismissed &&
    !showCheckInModal &&
    !(player.approvalStatus === 'rejected' && !rejectedDismissedForSession);

  const handleSelectMenuDestination = (dest: MenuDestination) => {
    if (dest.kind === 'tab') {
      setActiveRoomId(null);
      setQuickGame('NONE');
      setActiveTab(dest.tab);
    } else if (dest.kind === 'game') {
      setActiveRoomId(null);
      setQuickGame(dest.game);
      setActiveTab('games');
    } else if (dest.kind === 'modal') {
      if (dest.modal === 'checkin') setShowCheckInModal(true);
      else if (dest.modal === 'wallpaper') setShowWallpaperModal(true);
      else if (dest.modal === 'workspace') setShowWorkspaceModal(true);
      else if (dest.modal === 'upgrade') setShowUpgradeModal(true);
      else if (dest.modal === 'roar') setShowRoarModal(true);
      else if (dest.modal === 'legal') setTrustModalTab('about');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 relative overflow-x-hidden">
      <LiveWallpaper subtle={true} darkMode={darkMode} />
      {gmpQuotaBanner}
      {/* Clean Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-100 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 min-h-[3.5rem] py-1 flex items-center justify-between gap-2">
          {/* Left Zone: Player Framed Avatar + Coins Pill */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigateFooter('profile')}
              className={`rounded-full p-0.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2] shrink-0 ${
                activeTab === 'profile'
                  ? 'ring-2 ring-[#1877F2] shadow-sm shadow-[#1877F2]/30'
                  : 'ring-1 ring-slate-200 dark:ring-slate-700 hover:ring-[#1877F2]/80'
              }`}
              aria-label="Open Profile"
            >
              <AvatarFrameBadge
                name={player.displayName}
                frameId={player.activeFrame}
                skinTone={player.avatarConfig?.skinTone}
                hairColor={player.avatarConfig?.hairColor}
                outfitColor={player.avatarConfig?.outfitColor}
                photoUrl={player.avatarConfig?.photoDataUrl}
                size="sm"
              />
            </button>

            <div className="inline-flex items-center gap-1 pl-2 pr-1 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shrink-0">
              <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 shrink-0" />
              <span className="text-xs sm:text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {player.coins.toLocaleString()}
              </span>
              <button
                type="button"
                onClick={() => {
                  audioFx.tap();
                  setActiveRoomId(null);
                  setActiveTab('store');
                }}
                className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-slate-200 dark:bg-slate-700 hover:bg-amber-400 hover:text-slate-950 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors"
                aria-label="Open Store"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Right Zone: Clean Compact Header Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-[10px] text-amber-500 font-medium px-1">
                <WifiOff className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Offline</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                audioFx.tap();
                setShowSystemsModal(true);
              }}
              className="flex flex-col items-center justify-center px-2 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="All Systems Menu"
            >
              <LayoutGrid className="w-4 h-4 text-cyan-500" />
              <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 leading-tight">
                Menu
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                audioFx.tap();
                setShowCheckInModal(true);
              }}
              className="relative flex flex-col items-center justify-center px-2 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Daily Events"
            >
              <Star className="w-4 h-4 text-emerald-500 fill-emerald-400" />
              <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300 leading-tight">
                Events
              </span>
              {!weeklyClaimedOnce && !checkInStatus.checkedInToday && (
                <span className="absolute top-0.5 right-1 w-2 h-2 rounded-full bg-rose-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifs((v) => !v)}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 relative"
                aria-label="Notifications"
              >
                <Bell className="w-3.5 h-3.5" />
                {unreadNotifs > 0 && (
                  <span className="absolute -top-1 -right-1 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-bold">
                    {unreadNotifs}
                  </span>
                )}
              </button>

              {showNotifs && (
                <div className="absolute right-0 mt-2 w-72 max-w-[90vw] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-3 space-y-2 z-40">
                  <div className="text-xs font-semibold">Alerts</div>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-500">No new alerts</p>
                  ) : (
                    notifications.slice(0, 6).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => markNotifRead(n.id)}
                        className={`w-full text-left p-2 rounded-xl text-xs ${n.read ? 'opacity-60' : 'bg-cyan-500/10'}`}
                      >
                        <div className="font-semibold rgs-wrap-safe">{n.title}</div>
                        <div className="text-slate-500 mt-0.5 rgs-wrap-safe">{n.body}</div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Sign out"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Steam-style Cross-Device Cloud Resume Banner */}
      {resumeBanner && (
        <div className="relative z-20 max-w-5xl w-full mx-auto px-3 sm:px-6 pt-3">
          <div className="p-3 rounded-2xl border border-cyan-500/45 bg-cyan-500/15 text-cyan-900 dark:text-cyan-100 flex flex-wrap items-center justify-between gap-2 text-xs shadow-md">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Cloud className="w-4 h-4 text-cyan-500 shrink-0" />
              <span className="font-bold rgs-wrap-safe">
                Cloud Save Restored — Resume{' '}
                {resumeBanner.roomId
                  ? `Voice Room #${resumeBanner.roomId}`
                  : `${resumeBanner.tab?.toUpperCase()} view`}{' '}
                from your last active device?
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const snap = resumeBanner;
                  setResumeBanner(null);
                  if (snap.roomId) {
                    enterRoom(snap.roomId);
                  } else if (snap.tab) {
                    setActiveRoomId(null);
                    setActiveTab(snap.tab);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-extrabold"
              >
                Resume Now
              </button>
              <button
                type="button"
                onClick={() => setResumeBanner(null)}
                className="p-1 rounded-lg hover:bg-cyan-500/20"
                aria-label="Dismiss resume prompt"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Room Join Notification Banner */}
      {roomAlertBanner && (
        <div className="relative z-20 max-w-5xl w-full mx-auto px-3 sm:px-6 pt-3">
          <div className="p-3 rounded-2xl border border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs shadow-md">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Bell className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="font-bold rgs-wrap-safe">{roomAlertBanner.message}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const rid = roomAlertBanner.roomId;
                  setRoomAlertBanner(null);
                  enterRoom(rid);
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-extrabold"
              >
                Join Room #{roomAlertBanner.roomId}
              </button>
              <button
                type="button"
                onClick={() => setRoomAlertBanner(null)}
                className="p-1 rounded-lg hover:bg-emerald-500/20"
                aria-label="Dismiss alert"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Scrollable Viewport (padded cleanly above locked footer) */}
      <main className="relative z-10 flex-1 max-w-5xl w-full mx-auto px-2.5 sm:px-6 pt-3 sm:pt-4 pb-24 overflow-x-hidden">
        {/* Live Plan Approval Status Strip */}
        {(player.approvalStatus === 'pending' || player.approvalStatus === 'rejected') && (
          <div
            className={`mb-4 px-3.5 py-2.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
              player.approvalStatus === 'pending'
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300'
            }`}
          >
            <div className="font-semibold rgs-wrap-safe flex-1 min-w-[180px]">
              {player.approvalStatus === 'pending' ? (
                <>
                  {(() => {
                    const req = RGS_PLANS_CATALOG.find((p) => p.id === player.requestedPlanId);
                    return `Pending Admin Verification for ${req ? `${req.code} (${req.name})` : 'RGS Plan'} — Free Gaming access remains active meanwhile.`;
                  })()}
                </>
              ) : (
                <>
                  Plan verification update needed
                  {player.adminNote ? `: ${player.adminNote}` : '.'}
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowUpgradeModal(true)}
              className="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-extrabold shrink-0"
            >
              {player.approvalStatus === 'rejected' ? 'Resubmit Plan' : 'Edit Payment Ref'}
            </button>
          </div>
        )}
        {/* Sub-navigation strip inside Discover / Me so Store, Map, Ranks & Analytics are 1-tap reachable */}
        {!activeRoomId && (activeTab === 'moments' || activeTab === 'store' || activeTab === 'map') && (
          <div className="flex flex-wrap items-center gap-2.5 mb-4 border-b border-slate-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setActiveTab('moments')}
              className={`rgs-btn-3d px-4 py-1.5 rounded-xl text-xs font-semibold ${
                activeTab === 'moments'
                  ? 'rgs-btn-3d-active bg-gradient-to-r from-cyan-500 to-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Moments Feed
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('store')}
              className={`rgs-btn-3d px-4 py-1.5 rounded-xl text-xs font-semibold ${
                activeTab === 'store'
                  ? 'rgs-btn-3d-active bg-gradient-to-r from-cyan-500 to-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              3D Avatar &amp; Store
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('map')}
              className={`rgs-btn-3d px-4 py-1.5 rounded-xl text-xs font-semibold ${
                activeTab === 'map'
                  ? 'rgs-btn-3d-active bg-gradient-to-r from-cyan-500 to-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Rainaksh Map
            </button>
          </div>
        )}

        {!activeRoomId && (activeTab === 'profile' || activeTab === 'ranks' || activeTab === 'analytics') && (
          <div className="flex flex-wrap items-center gap-2 mb-4 border-b border-slate-200 dark:border-slate-800 pb-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                activeTab === 'profile'
                  ? 'bg-cyan-500 text-slate-950 font-bold'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Profile
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ranks')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                activeTab === 'ranks'
                  ? 'bg-cyan-500 text-slate-950 font-bold'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Ranks &amp; Tasks
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                activeTab === 'analytics'
                  ? 'bg-cyan-500 text-slate-950 font-bold'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {isAdmin ? 'Admin Panel' : 'Analytics'}
            </button>
          </div>
        )}

        <Suspense
          fallback={
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
              <div className="w-8 h-8 rounded-full border-2 border-cyan-500 border-t-transparent animate-spin" />
              <span className="text-xs font-semibold">Loading RAINAKSH Gaming...</span>
            </div>
          }
        >
          {activeRoomId ? (
            <VoiceRoomView
              roomId={activeRoomId}
              player={player}
              allPlayers={allPlayers}
              onInspectPlayer={(target, tab = 'gift_wall') => setInspectedTarget({ player: target, tab })}
              onLeave={() => setActiveRoomId(null)}
              onJoinMatch={async (matchId) => {
                const cleanMatchId = matchId.trim();
                if (!isValidFirestoreId(cleanMatchId)) return;
                try {
                  const snap = await getDoc(doc(db, 'game_matches', cleanMatchId));
                  if (snap.exists()) {
                    const data = snap.data() as { gameType?: PartyGameType };
                    if (data.gameType) {
                      setActiveRoomId(null);
                      setPendingMatchId(cleanMatchId);
                      setQuickGame(data.gameType);
                      setActiveTab('games');
                    }
                  }
                } catch {
                  // Ignore missing table
                }
              }}
            />
          ) : activeTab === 'lobby' ? (
            <LobbyView
              player={player}
              rooms={rooms}
              allPlayers={allPlayers}
              onEnterRoom={enterRoom}
              onQuickGame={(g) => {
                setQuickGame(g);
                setActiveTab('games');
              }}
            />
          ) : activeTab === 'games' ? (
            <GamesHubView
              player={player}
              initialGame={quickGame}
              initialMatchId={pendingMatchId}
              onNavigateRanking={() => {
                setActiveRoomId(null);
                setActiveTab('ranks');
              }}
              onNavigateTasks={() => {
                setActiveRoomId(null);
                setActiveTab('tasks');
              }}
              onNavigateFriends={() => {
                setDmTargetPeer(null);
                setSocialInitialTab('friends');
                setActiveRoomId(null);
                setActiveTab('social');
              }}
              onOpenGameRoom={() => {
                setActiveRoomId(null);
                setActiveTab('lobby');
              }}
            />
          ) : activeTab === 'moments' ? (
            <MomentsView player={player} allPlayers={allPlayers} />
          ) : activeTab === 'social' ? (
            <SocialHubView
              player={player}
              allPlayers={allPlayers}
              rooms={rooms}
              initialPeer={dmTargetPeer}
              initialTab={dmTargetPeer ? 'dm' : socialInitialTab}
              unreadDmTotal={unreadDmTotal}
              unreadDmByThread={unreadDmByThread}
              dmThreadLastUpdated={dmThreadLastUpdated}
              onInspectPlayer={(target) => setInspectedTarget({ player: target, tab: 'overview' })}
              onEnterRoom={enterRoom}
              onJoinMatch={async (matchId) => {
                const cleanMatchId = matchId.trim();
                if (!isValidFirestoreId(cleanMatchId)) return;
                try {
                  const snap = await getDoc(doc(db, 'game_matches', cleanMatchId));
                  if (snap.exists()) {
                    const data = snap.data() as { gameType?: PartyGameType };
                    if (data.gameType) {
                      setPendingMatchId(cleanMatchId);
                      setQuickGame(data.gameType);
                      setActiveTab('games');
                    }
                  }
                } catch {
                  // Ignore missing/closed table
                }
              }}
            />
          ) : activeTab === 'store' ? (
            <StoreAndAvatarView player={player} allPlayers={allPlayers} />
          ) : activeTab === 'map' ? (
            <ArenaMapView darkMode={darkMode} />
          ) : activeTab === 'ranks' ? (
            <RewardsAndRanksView
              player={player}
              allPlayers={allPlayers}
              rooms={rooms}
              isAdmin={isAdmin}
              onInspectPlayer={(target) => setInspectedTarget({ player: target, tab: 'overview' })}
              onOpenAdminPanel={() => {
                setActiveRoomId(null);
                setActiveTab('analytics');
              }}
            />
          ) : activeTab === 'tasks' ? (
            <TasksView
              player={player}
              allPlayersCount={allPlayers.length}
              onBack={() => setActiveTab('games')}
              onGoToGame={(game) => {
                setQuickGame(game);
                setActiveTab('games');
              }}
              onGoToTab={(tab) => {
                setQuickGame('NONE');
                setActiveTab(tab);
              }}
            />
          ) : activeTab === 'profile' ? (
            <ProfileView
              player={player}
              privInfo={privateInfo}
              allPlayers={allPlayers}
              notifPrefs={notifPrefs}
              darkMode={darkMode}
              wallpaperPreset={wallpaperPresetState}
              currentActiveTab={activeTab}
              currentActiveRoomId={activeRoomId || ''}
              onUpdatePrefs={setNotifPrefs}
              onEnterMyRoom={enterRoom}
              onNavigateTab={(tab) => {
                setActiveRoomId(null);
                setActiveTab(tab);
              }}
              onOpenCheckIn={() => setShowCheckInModal(true)}
              onOpenUpgrade={() => setShowUpgradeModal(true)}
              onOpenWorkspace={() => setShowWorkspaceModal(true)}
            />
          ) : (
            <AdminAnalyticsView
              player={player}
              isAdmin={isAdmin}
              allPlayers={allPlayers}
              rooms={rooms}
              notifPrefs={notifPrefs}
              onUpdatePrefs={setNotifPrefs}
              systemConfig={systemConfig}
              onUnlockAdmin={handleAdminPasswordLogin}
            />
          )}
        </Suspense>

      </main>

      {/* Permanently Locked Bottom Footer Dock & Locked Buttons across ALL viewports */}
      <footer className="fixed bottom-0 inset-x-0 z-40 min-h-[4rem] pb-safe border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
        <nav
          aria-label="Primary Footer Navigation"
          className="max-w-3xl mx-auto h-16 grid grid-cols-5 items-center px-1.5 gap-1"
        >
          <button
            type="button"
            onClick={() => navigateFooter('games')}
            title="RAINAKSH GAMING SYSTEM (RGS)"
            aria-label="RAINAKSH GAMING SYSTEM (RGS)"
            className={`relative flex flex-col items-center justify-center h-[52px] rounded-2xl transition-all ${
              isGamesActive
                ? 'rgs-btn-3d rgs-btn-3d-active bg-gradient-to-b from-amber-400/20 to-amber-500/10 text-amber-500 dark:text-amber-300 font-bold border border-amber-400/40'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <RGSEmblem
              size={22}
              active={isGamesActive}
              className={`mb-0.5 transition-transform ${isGamesActive ? 'scale-110' : 'opacity-80'}`}
            />
            <span className="sm:hidden leading-none">
              <RGSWordmark size="xs" framed={false} />
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 leading-none">
              <RGSWordmark size="xs" framed={false} />
              <span className="text-[10px] font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                Rainaksh
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigateFooter('lobby')}
            className={`relative flex flex-col items-center justify-center h-[52px] rounded-2xl transition-all ${
              isVoiceRoomActive
                ? 'rgs-btn-3d rgs-btn-3d-active bg-gradient-to-b from-cyan-500/20 to-blue-600/15 text-cyan-500 font-bold border border-cyan-400/40'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Home className={`w-5 h-5 mb-0.5 ${isVoiceRoomActive ? 'fill-cyan-500/20 scale-110' : ''}`} />
            <span className="text-[11px] leading-none whitespace-nowrap">Voice Room</span>
          </button>

          <button
            type="button"
            onClick={() => navigateFooter('social')}
            aria-label={`Chats${unreadDmTotal > 0 ? `, ${unreadDmTotal} unread direct messages` : ''}${unreadNotifs > 0 ? `, ${unreadNotifs} alerts` : ''}`}
            className={`relative flex flex-col items-center justify-center h-[52px] rounded-2xl transition-all ${
              isChatsActive
                ? 'rgs-btn-3d rgs-btn-3d-active bg-gradient-to-b from-cyan-500/20 to-blue-600/15 text-cyan-500 font-bold border border-cyan-400/40'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span className="relative">
              <MessageSquare className={`w-5 h-5 mb-0.5 ${isChatsActive ? 'fill-cyan-500/20 scale-110' : ''}`} />
              {unreadDmTotal > 0 && (
                <span
                  title={`${unreadDmTotal} Unread Direct Messages`}
                  className="absolute -top-1.5 -right-2.5 px-1 min-w-[16px] h-[16px] rounded-full bg-emerald-500 text-slate-950 text-[9px] font-black flex items-center justify-center ring-2 ring-white dark:ring-slate-900 tabular-nums"
                >
                  {unreadDmTotal > 99 ? '99+' : unreadDmTotal}
                </span>
              )}
              {unreadNotifs > 0 && (
                <span
                  title={`${unreadNotifs} Global / System Alerts`}
                  className={`absolute -top-1 -left-2.5 px-1 min-w-[14px] h-[14px] rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums ${
                    unreadDmTotal === 0 ? '-right-2 left-auto' : ''
                  }`}
                >
                  {unreadNotifs > 99 ? '99+' : unreadNotifs}
                </span>
              )}
            </span>
            <span className="text-[11px] leading-none whitespace-nowrap">Chats</span>
          </button>

          <button
            type="button"
            onClick={() => navigateFooter('moments')}
            className={`relative flex flex-col items-center justify-center h-[52px] rounded-2xl transition-all ${
              isDiscoverActive
                ? 'rgs-btn-3d rgs-btn-3d-active bg-gradient-to-b from-cyan-500/20 to-blue-600/15 text-cyan-500 font-bold border border-cyan-400/40'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span className="relative">
              <Compass className={`w-5 h-5 mb-0.5 ${isDiscoverActive ? 'fill-cyan-500/20 scale-110' : ''}`} />
              {shardBalance > 0 && (
                <span className="absolute -top-1 -right-2 px-1 min-w-[14px] h-[14px] rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                  {Math.min(9, shardBalance)}
                </span>
              )}
            </span>
            <span className="text-[11px] leading-none whitespace-nowrap">Discover</span>
          </button>

          <button
            type="button"
            onClick={() => navigateFooter('profile')}
            className={`relative flex flex-col items-center justify-center h-[52px] rounded-2xl transition-all ${
              isMeActive
                ? 'rgs-btn-3d rgs-btn-3d-active bg-gradient-to-b from-cyan-500/20 to-blue-600/15 text-cyan-500 font-bold border border-cyan-400/40'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span className="relative">
              <UserIcon className={`w-5 h-5 mb-0.5 ${isMeActive ? 'fill-cyan-500/20 scale-110' : ''}`} />
              {!weeklyClaimedOnce && !checkInStatus.checkedInToday && (
                <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-rose-500" />
              )}
            </span>
            <span className="text-[11px] leading-none whitespace-nowrap">Me</span>
          </button>
        </nav>
      </footer>

      {/* World Roar Modal */}
      {showRoarModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Send World Roar"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <RGSEmblem size={22} />
                <h3 className="text-base font-bold inline-flex items-center gap-1.5 flex-wrap">
                  <span>RAINAKSH GAMING SYSTEM</span>
                  <RGSWordmark size="xs" />
                  <span>World Roar</span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRoarModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close Roar modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Broadcast a highlighted announcement across RAINAKSH GAMING SYSTEM (RGS) Global Chat to recruit players or invite friends to Room #{player.roomId}.
            </p>
            <form onSubmit={handleSendRoar} className="space-y-3">
              <textarea
                value={roarText}
                onChange={(e) => setRoarText(e.target.value)}
                rows={3}
                maxLength={240}
                placeholder={`Join my live party in Room #${player.roomId} or challenge me in Who's the Spy!`}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm resize-none"
              />
              {roarFeedback && (
                <div className="text-xs font-semibold text-emerald-500">{roarFeedback}</div>
              )}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowRoarModal(false);
                    navigateFooter('social');
                  }}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Open Chats
                </button>
                <button
                  type="submit"
                  disabled={roarSending || !roarText.trim() || player.isMuted}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {roarSending ? 'Sending...' : 'Send Roar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        {showCheckInModal && (
          <DailyCheckInModal
            player={player}
            open={showCheckInModal}
            onClose={() => setShowCheckInModal(false)}
            onGoToStore={() => {
              setActiveRoomId(null);
              setQuickGame('NONE');
              setActiveTab('store');
            }}
          />
        )}

        {inspectedTarget && (
          <GiftAndProfileModal
            open={true}
            viewer={player}
            target={inspectedTarget.player}
            allPlayers={allPlayers}
            initialTab={inspectedTarget.tab}
            roomIdContext={activeRoomId || ''}
            onClose={() => setInspectedTarget(null)}
            onStartChat={(peer) => {
              setInspectedTarget(null);
              setActiveRoomId(null);
              setDmTargetPeer(peer);
              setActiveTab('social');
            }}
            onEnterRoom={(rid) => {
              setInspectedTarget(null);
              enterRoom(rid);
            }}
            onJoinMatch={async (matchId) => {
              const cleanMatchId = matchId.trim();
              if (!isValidFirestoreId(cleanMatchId)) return;
              try {
                const snap = await getDoc(doc(db, 'game_matches', cleanMatchId));
                if (snap.exists()) {
                  const data = snap.data() as { gameType?: PartyGameType };
                  if (data.gameType) {
                    setInspectedTarget(null);
                    setActiveRoomId(null);
                    setPendingMatchId(cleanMatchId);
                    setQuickGame(data.gameType);
                    setActiveTab('games');
                  }
                }
              } catch {
                // Ignore
              }
            }}
          />
        )}
        {!isAdmin && player.registrationCompleted === false && (
          <RGSCompleteRegistrationModal
            player={player}
            privInfo={privateInfo}
            authEmail={authUser.email || ''}
            systemConfig={systemConfig}
            initialPlanId={selectedGatewayPlan}
            initialSponsor={pendingSponsor}
            onSignOut={handleSignOut}
          />
        )}

        {showUpgradeModal && (
          <RGSPlanUpgradeModal
            open={showUpgradeModal}
            player={player}
            privInfo={privateInfo}
            systemConfig={systemConfig}
            onClose={() => setShowUpgradeModal(false)}
          />
        )}

        {showWorkspaceModal && (
          <WorkspaceStudioModal
            open={showWorkspaceModal}
            player={player}
            onClose={() => setShowWorkspaceModal(false)}
          />
        )}

        {showWallpaperModal && (
          <WallpaperCustomizerModal
            open={showWallpaperModal}
            onClose={() => setShowWallpaperModal(false)}
          />
        )}

        {showSystemsModal && (
          <UnifiedSystemsMenuModal
            open={showSystemsModal}
            player={player}
            isAdmin={isAdmin}
            onClose={() => setShowSystemsModal(false)}
            onSelect={handleSelectMenuDestination}
          />
        )}

        {trustModalTab !== null && (
          <TrustAndLegalModal
            open={trustModalTab !== null}
            initialTab={trustModalTab || 'about'}
            systemConfig={systemConfig}
            player={player}
            superAdminPhoto={superAdminPlayer?.avatarConfig?.photoDataUrl}
            onClose={() => setTrustModalTab(null)}
          />
        )}

        {/* Home-only 7-Photo Slider Popup (only if Admin uploaded at least 1 photo) */}
        {showHomePromoModal && (
          <HomePromoSliderModal
            open={showHomePromoModal}
            slides={activePromoSlides}
            onClose={() => setHomePromoDismissed(true)}
          />
        )}
      </Suspense>

      {/* Rejected Member Login Reason Popup (persists user data & explains rejection on every login) */}
      {player.approvalStatus === 'rejected' && !rejectedDismissedForSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Plan Verification Rejected Notice"
        >
          <div className="w-full max-w-md rounded-2xl sm:rounded-3xl border border-rose-500/45 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-rose-600 dark:text-rose-400">
                    Membership Request Rejected
                  </h2>
                  <div className="text-[11px] font-mono-num text-slate-500">
                    ID: {player.playerCode} · @{player.username}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectedDismissedForSession(true)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Dismiss Notice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs space-y-1">
              <div className="font-bold text-rose-700 dark:text-rose-300">
                Admin Rejection Reason:
              </div>
              <p className="text-slate-800 dark:text-slate-100 font-semibold rgs-wrap-safe leading-relaxed">
                {player.adminNote ||
                  'Your payment reference / UPI details could not be verified. Please verify your UTR & UPI ID and resubmit.'}
              </p>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 rgs-wrap-safe">
              Your account details and gaming progress remain 100% safely saved. Correct your payment reference or UPI ID and resubmit anytime.
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setRejectedDismissedForSession(true);
                  setShowUpgradeModal(true);
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs"
              >
                Edit Details &amp; Resubmit
              </button>
              <button
                type="button"
                onClick={() => setRejectedDismissedForSession(true)}
                className="py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                Continue Free Play
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
};

export default App;
