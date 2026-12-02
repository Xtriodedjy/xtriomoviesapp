import React, { createContext, useContext, useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  deleteDoc,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  clampStr,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  sanitizeId,
  testConnection,
} from '../lib/firebase';
import { fetchMembershipStatus } from '../lib/api';
import { XTRIO_ASSETS } from '../constants/assets';
import type {
  CategoryDoc,
  EpisodeDoc,
  FavoriteDoc,
  HomepageSettingsDoc,
  MovieDoc,
  NotificationDoc,
  SeriesDoc,
  UserProfile,
  WatchHistoryDoc,
} from '../types/streaming';

interface AppContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  movies: MovieDoc[];
  series: SeriesDoc[];
  episodes: EpisodeDoc[];
  categories: CategoryDoc[];
  watchHistory: WatchHistoryDoc[];
  favorites: FavoriteDoc[];
  notifications: NotificationDoc[];
  unreadNotificationCount: number;
  liveNotification: NotificationDoc | null;
  dismissLiveNotification: () => void;
  homepageSettings: HomepageSettingsDoc | null;
  catalogLoading: boolean;
  signInWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (displayName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  toggleFavorite: (
    contentId: string,
    contentType: 'movie' | 'series',
    listType: 'mylist' | 'favorite',
    title: string,
    posterUrl: string
  ) => Promise<void>;
  saveWatchProgress: (params: {
    contentId: string;
    contentType: 'movie' | 'episode';
    title: string;
    posterUrl: string;
    progressSeconds: number;
    durationSeconds: number;
  }) => Promise<void>;
  markNotificationRead: (notifId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [movies, setMovies] = useState<MovieDoc[]>([]);
  const [series, setSeries] = useState<SeriesDoc[]>([]);
  const [episodes, setEpisodes] = useState<EpisodeDoc[]>([]);
  const [categories, setCategories] = useState<CategoryDoc[]>([]);
  const [homepageSettings, setHomepageSettings] = useState<HomepageSettingsDoc | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);

  const [watchHistory, setWatchHistory] = useState<WatchHistoryDoc[]>([]);
  const [favorites, setFavorites] = useState<FavoriteDoc[]>([]);
  const [rawNotifications, setRawNotifications] = useState<NotificationDoc[]>([]);
  const [readBroadcastIds, setReadBroadcastIds] = useState<string[]>([]);
  const [liveNotification, setLiveNotification] = useState<NotificationDoc | null>(null);
  const initialNotifsLoadedRef = useRef(false);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    void testConnection();
  }, []);

  const ensureUserProfile = useCallback(async (user: User): Promise<UserProfile | null> => {
    const userPath = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);
    try {
      const snap = await getDoc(userRef);
      const isBootstrap =
        Boolean(user.emailVerified) &&
        (user.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;

      if (!snap.exists()) {
        const newProfile: UserProfile = {
          uid: user.uid,
          displayName: clampStr(user.displayName || user.email?.split('@')[0] || 'Member', 100),
          email: clampStr(user.email || `${user.uid}@xtrio.local`, 254),
          photoURL: clampStr(user.photoURL || '', 1000),
          role: isBootstrap ? 'admin' : 'user',
          membership: 'free',
          accountStatus: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, newProfile);
        const createdSnap = await getDoc(userRef);
        return createdSnap.exists() ? (createdSnap.data() as UserProfile) : newProfile;
      }
      return snap.data() as UserProfile;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, userPath);
    }
  }, []);

  const checkAdminRole = useCallback(async (user: User, userProf: UserProfile | null) => {
    const emailMatch =
      Boolean(user.emailVerified) &&
      (user.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
    if (emailMatch) {
      setIsAdmin(true);
      return true;
    }
    if (user.emailVerified) {
      try {
        const adminSnap = await getDoc(doc(db, 'admins', user.uid));
        if (adminSnap.exists()) {
          setIsAdmin(true);
          return true;
        }
      } catch {
        // Ignore if not admin
      }
    }
    try {
      const status = await fetchMembershipStatus();
      setIsAdmin(status.isAdmin);
      return status.isAdmin;
    } catch {
      const fallback = userProf?.role === 'admin' && Boolean(user.emailVerified);
      setIsAdmin(fallback);
      return fallback;
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    try {
      const snap = await getDoc(doc(db, 'users', user.uid));
      if (snap.exists()) {
        const prof = snap.data() as UserProfile;
        setProfile(prof);
        await checkAdminRole(user, prof);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
    }
  }, [checkAdminRole]);

  // Public Catalog Listeners
  useEffect(() => {
    let loadedMovies = false;
    const unsubMovies = onSnapshot(
      collection(db, 'movies'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as MovieDoc);
        list.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
        setMovies(list);
        loadedMovies = true;
        if (loadedMovies) setCatalogLoading(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'movies')
    );

    const unsubSeries = onSnapshot(
      collection(db, 'series'),
      (snap) => {
        setSeries(snap.docs.map((d) => d.data() as SeriesDoc));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'series')
    );

    const unsubEpisodes = onSnapshot(
      collection(db, 'episodes'),
      (snap) => {
        setEpisodes(snap.docs.map((d) => d.data() as EpisodeDoc));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'episodes')
    );

    const unsubCategories = onSnapshot(
      query(collection(db, 'categories'), orderBy('displayOrder', 'asc')),
      (snap) => {
        setCategories(snap.docs.map((d) => d.data() as CategoryDoc));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'categories')
    );

    const unsubHomepage = onSnapshot(
      doc(db, 'settings', 'homepage'),
      (snap) => {
        setHomepageSettings(snap.exists() ? (snap.data() as HomepageSettingsDoc) : null);
      },
      () => {
        setHomepageSettings(null);
      }
    );

    return () => {
      unsubMovies();
      unsubSeries();
      unsubEpisodes();
      unsubCategories();
      unsubHomepage();
    };
  }, []);

  // Auth State & User-Scoped Listeners
  useEffect(() => {
    let unsubProfile: (() => void) | null = null;
    let unsubHistory: (() => void) | null = null;
    let unsubFavs: (() => void) | null = null;
    let unsubNotifs: (() => void) | null = null;

    const cleanupUserListeners = () => {
      unsubProfile?.();
      unsubHistory?.();
      unsubFavs?.();
      unsubNotifs?.();
      unsubProfile = null;
      unsubHistory = null;
      unsubFavs = null;
      unsubNotifs = null;
    };

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      cleanupUserListeners();
      setFirebaseUser(user);

      if (!user) {
        setProfile(null);
        setIsAdmin(false);
        setWatchHistory([]);
        setFavorites([]);
        setRawNotifications([]);
        setReadBroadcastIds([]);
        setLiveNotification(null);
        initialNotifsLoadedRef.current = false;
        seenNotifIdsRef.current = new Set();
        setAuthReady(true);
        return;
      }

      try {
        try {
          const saved = window.localStorage.getItem(`xtrio_read_notifs_${user.uid}`);
          const parsed = saved ? JSON.parse(saved) : [];
          setReadBroadcastIds(Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []);
        } catch {
          setReadBroadcastIds([]);
        }
        initialNotifsLoadedRef.current = false;
        seenNotifIdsRef.current = new Set();

        const ensured = await ensureUserProfile(user);
        setProfile(ensured);
        await checkAdminRole(user, ensured);

        unsubProfile = onSnapshot(
          doc(db, 'users', user.uid),
          (snap) => {
            if (snap.exists()) {
              setProfile(snap.data() as UserProfile);
            }
          },
          (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}`)
        );

        unsubHistory = onSnapshot(
          query(collection(db, 'watchHistory'), where('uid', '==', user.uid)),
          (snap) => {
            setWatchHistory(snap.docs.map((d) => d.data() as WatchHistoryDoc));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'watchHistory')
        );

        unsubFavs = onSnapshot(
          query(collection(db, 'favorites'), where('uid', '==', user.uid)),
          (snap) => {
            setFavorites(snap.docs.map((d) => d.data() as FavoriteDoc));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'favorites')
        );

        unsubNotifs = onSnapshot(
          query(collection(db, 'notifications'), where('targetUid', 'in', [user.uid, 'all'])),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as NotificationDoc);
            setRawNotifications(list);

            if (!initialNotifsLoadedRef.current) {
              initialNotifsLoadedRef.current = true;
              seenNotifIdsRef.current = new Set(list.map((n) => n.notifId));
            } else {
              let newestIncoming: NotificationDoc | null = null;
              for (const n of list) {
                if (!seenNotifIdsRef.current.has(n.notifId)) {
                  seenNotifIdsRef.current.add(n.notifId);
                  if (!n.read) {
                    newestIncoming = n;
                  }
                }
              }
              if (newestIncoming) {
                setLiveNotification(newestIncoming);
                if (
                  typeof window !== 'undefined' &&
                  'Notification' in window &&
                  window.Notification.permission === 'granted'
                ) {
                  try {
                    new window.Notification(newestIncoming.title, {
                      body: newestIncoming.message,
                      icon: XTRIO_ASSETS.appLogo,
                    });
                  } catch {
                    // Ignore browser notification errors in restricted iframes
                  }
                }
              }
            }
          },
          () => {
            setRawNotifications([]);
          }
        );
      } catch (e) {
        console.error('Auth initialization error:', e);
      } finally {
        setAuthReady(true);
      }
    });

    return () => {
      cleanupUserListeners();
      unsubAuth();
    };
  }, [checkAdminRole, ensureUserProfile]);

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const loginWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const registerWithEmail = async (displayName: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (displayName.trim()) {
      await updateProfile(cred.user, { displayName: clampStr(displayName, 100) });
    }
    await ensureUserProfile(cred.user);
  };

  const logout = async () => {
    await signOut(auth);
  };

  const toggleFavorite = async (
    contentId: string,
    contentType: 'movie' | 'series',
    listType: 'mylist' | 'favorite',
    title: string,
    posterUrl: string
  ) => {
    if (!firebaseUser) return;
    const favId = sanitizeId(`${firebaseUser.uid}_${listType}_${contentId}`);
    const existing = favorites.find((f) => f.favId === favId);
    const path = `favorites/${favId}`;
    try {
      if (existing) {
        await deleteDoc(doc(db, 'favorites', favId));
      } else {
        await setDoc(doc(db, 'favorites', favId), {
          favId,
          uid: firebaseUser.uid,
          contentId: sanitizeId(contentId),
          contentType,
          listType,
          title: clampStr(title, 200),
          posterUrl: clampStr(posterUrl, 1000),
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const saveWatchProgress = async ({
    contentId,
    contentType,
    title,
    posterUrl,
    progressSeconds,
    durationSeconds,
  }: {
    contentId: string;
    contentType: 'movie' | 'episode';
    title: string;
    posterUrl: string;
    progressSeconds: number;
    durationSeconds: number;
  }) => {
    if (!firebaseUser) return;
    const entryId = sanitizeId(`${firebaseUser.uid}_${contentId}`);
    const ref = doc(db, 'watchHistory', entryId);
    const completed = durationSeconds > 0 && progressSeconds / durationSeconds >= 0.92;
    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await updateDoc(ref, {
          progressSeconds: Math.max(0, Math.min(86400, Math.floor(progressSeconds))),
          durationSeconds: Math.max(0, Math.min(86400, Math.floor(durationSeconds))),
          completed,
          title: clampStr(title, 200),
          posterUrl: clampStr(posterUrl, 1000),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          entryId,
          uid: firebaseUser.uid,
          contentId: sanitizeId(contentId),
          contentType,
          title: clampStr(title, 200),
          posterUrl: clampStr(posterUrl, 1000),
          progressSeconds: Math.max(0, Math.min(86400, Math.floor(progressSeconds))),
          durationSeconds: Math.max(0, Math.min(86400, Math.floor(durationSeconds))),
          completed,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `watchHistory/${entryId}`);
    }
  };

  const getTimestampMs = (ts: unknown): number => {
    if (!ts) return Date.now();
    if (typeof ts === 'object' && ts !== null) {
      const rec = ts as { toMillis?: () => number; seconds?: number };
      if (typeof rec.toMillis === 'function') return rec.toMillis();
      if (typeof rec.seconds === 'number') return rec.seconds * 1000;
    }
    return Date.now();
  };

  const notifications = useMemo(() => {
    const readSet = new Set(readBroadcastIds);
    return rawNotifications
      .map((n) => ({
        ...n,
        read: n.read || (n.targetUid === 'all' && readSet.has(n.notifId)),
      }))
      .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
  }, [rawNotifications, readBroadcastIds]);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const persistReadBroadcastIds = useCallback(
    (uid: string, ids: string[]) => {
      try {
        window.localStorage.setItem(`xtrio_read_notifs_${uid}`, JSON.stringify(ids.slice(-200)));
      } catch {
        // Ignore storage quota errors
      }
    },
    []
  );

  const markNotificationRead = async (notifId: string) => {
    if (!firebaseUser) return;
    const target = notifications.find((n) => n.notifId === notifId);
    if (!target || target.read) return;
    if (target.targetUid === 'all') {
      setReadBroadcastIds((prev) => {
        if (prev.includes(notifId)) return prev;
        const next = [...prev, notifId];
        persistReadBroadcastIds(firebaseUser.uid, next);
        return next;
      });
      return;
    }
    try {
      await updateDoc(doc(db, 'notifications', notifId), { read: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
    }
  };

  const markAllNotificationsRead = async () => {
    if (!firebaseUser) return;
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;

    const broadcastIds = unread.filter((n) => n.targetUid === 'all').map((n) => n.notifId);
    if (broadcastIds.length > 0) {
      setReadBroadcastIds((prev) => {
        const next = Array.from(new Set([...prev, ...broadcastIds]));
        persistReadBroadcastIds(firebaseUser.uid, next);
        return next;
      });
    }

    const personalUnread = unread.filter((n) => n.targetUid === firebaseUser.uid);
    await Promise.all(
      personalUnread.map((n) =>
        updateDoc(doc(db, 'notifications', n.notifId), { read: true }).catch((err) => {
          handleFirestoreError(err, OperationType.UPDATE, `notifications/${n.notifId}`);
        })
      )
    );
  };

  const dismissLiveNotification = useCallback(() => {
    setLiveNotification(null);
  }, []);

  return (
    <AppContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        isAdmin,
        movies,
        series,
        episodes,
        categories,
        watchHistory,
        favorites,
        notifications,
        unreadNotificationCount,
        liveNotification,
        dismissLiveNotification,
        homepageSettings,
        catalogLoading,
        signInWithGoogle,
        loginWithEmail,
        registerWithEmail,
        logout,
        refreshProfile,
        toggleFavorite,
        saveWatchProgress,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
