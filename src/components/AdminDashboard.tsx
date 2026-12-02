import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  Film,
  FolderKanban,
  LayoutDashboard,
  Link2,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Tv,
  Upload,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { useApp } from '../contexts/AppContext';
import { XTRIO_ASSETS } from '../constants/assets';
import { formatNotifTime, getNotifCategoryMeta } from './NotificationBell';
import {
  fetchApiStatus,
  searchRapidApi,
  syncServerApiConfig,
  testRapidApiEndpoint,
  type ApiStatusResponse,
  type TestRapidApiResponse,
} from '../lib/api';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  clampGenres,
  clampStr,
  db,
  handleFirestoreError,
  OperationType,
  sanitizeId,
  storage,
} from '../lib/firebase';
import type {
  ApiConfigSettingsDoc,
  AvailabilityStatus,
  MembershipTier,
  MovieDoc,
  NotificationDoc,
  PlaybackType,
  RapidApiSearchResult,
  SeriesDoc,
  StreamingSourceDoc,
  UserProfile,
} from '../types/streaming';

type AdminTab =
  | 'overview'
  | 'catalog'
  | 'rapidapi'
  | 'sources'
  | 'users'
  | 'categories'
  | 'notifications'
  | 'diagnostics';

export function AdminDashboard() {
  const {
    firebaseUser,
    isAdmin,
    movies,
    series,
    episodes,
    categories,
    homepageSettings,
  } = useApp();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [sourcesList, setSourcesList] = useState<StreamingSourceDoc[]>([]);
  const [notificationsList, setNotificationsList] = useState<NotificationDoc[]>([]);
  const [apiStatus, setApiStatus] = useState<ApiStatusResponse | null>(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Movie Form State
  const [editingMovieId, setEditingMovieId] = useState<string | null>(null);
  const [movieTitle, setMovieTitle] = useState('');
  const [movieDesc, setMovieDesc] = useState('');
  const [moviePoster, setMoviePoster] = useState<string>(XTRIO_ASSETS.posterOrbital);
  const [movieBackdrop, setMovieBackdrop] = useState<string>(XTRIO_ASSETS.heroBackdrop1);
  const [movieRelease, setMovieRelease] = useState('2026-01-15');
  const [movieGenres, setMovieGenres] = useState('Sci-Fi, Thriller');
  const [movieDuration, setMovieDuration] = useState(118);
  const [movieRating, setMovieRating] = useState(8.4);
  const [movieTier, setMovieTier] = useState<MembershipTier>('free');
  const [movieFeatured, setMovieFeatured] = useState(true);
  const [notifyUsersOnMovie, setNotifyUsersOnMovie] = useState(true);
  const [uploadingPoster, setUploadingPoster] = useState(false);

  // Series & Episode Form State
  const [seriesTitle, setSeriesTitle] = useState('');
  const [seriesDesc, setSeriesDesc] = useState('');
  const [seriesPoster, setSeriesPoster] = useState<string>(XTRIO_ASSETS.posterCrimson);
  const [seriesSeasons, setSeriesSeasons] = useState(1);
  const [seriesTier, setSeriesTier] = useState<MembershipTier>('free');
  const [notifyUsersOnSeries, setNotifyUsersOnSeries] = useState(true);

  const [epSeriesId, setEpSeriesId] = useState('');
  const [epSeasonNum, setEpSeasonNum] = useState(1);
  const [epNumber, setEpNumber] = useState(1);
  const [epTitle, setEpTitle] = useState('');
  const [epDuration, setEpDuration] = useState(45);
  const [epTier, setEpTier] = useState<MembershipTier>('free');
  const [notifyUsersOnEpisode, setNotifyUsersOnEpisode] = useState(true);

  // RapidAPI Search & Import State
  const [rapidQuery, setRapidQuery] = useState('');
  const [rapidProvider, setRapidProvider] = useState<'auto' | 'rapidapi' | 'tmdb'>('auto');
  const [rapidResults, setRapidResults] = useState<RapidApiSearchResult[]>([]);
  const [searchingRapid, setSearchingRapid] = useState(false);
  const [notifyUsersOnImport, setNotifyUsersOnImport] = useState(true);

  // Streaming Source Form State
  const [srcContentId, setSrcContentId] = useState('');
  const [srcContentType, setSrcContentType] = useState<'movie' | 'episode'>('movie');
  const [srcProvider, setSrcProvider] = useState('Authorized HLS CDN');
  const [srcPlaybackType, setSrcPlaybackType] = useState<PlaybackType>('hls');
  const [srcUrl, setSrcUrl] = useState('');
  const [srcSubtitleUrl, setSrcSubtitleUrl] = useState('');
  const [srcQuality, setSrcQuality] = useState('1080p');
  const [srcAvailability, setSrcAvailability] = useState<AvailabilityStatus>('available');
  const [srcTier, setSrcTier] = useState<MembershipTier>('free');

  // Categories & Homepage State
  const [catName, setCatName] = useState('');
  const [heroHeadline, setHeroHeadline] = useState(homepageSettings?.heroHeadline || '');
  const [heroSubheadline, setHeroSubheadline] = useState(homepageSettings?.heroSubheadline || '');
  const [announcementBanner, setAnnouncementBanner] = useState(
    homepageSettings?.announcementBanner || ''
  );
  const [showAnnouncement, setShowAnnouncement] = useState(
    Boolean(homepageSettings?.showAnnouncement)
  );

  // Notification Form State
  const [notifTargetUid, setNotifTargetUid] = useState('all');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifCategory, setNotifCategory] = useState<'release' | 'membership' | 'system'>('release');

  // RapidAPI Endpoint Path Config
  const [rapidApiHostInput, setRapidApiHostInput] = useState('');
  const [searchPath, setSearchPath] = useState('');
  const [detailsPath, setDetailsPath] = useState('');
  const [seriesPath, setSeriesPath] = useState('');
  const [episodesPath, setEpisodesPath] = useState('');
  const [sourcesPath, setSourcesPath] = useState('');
  const [searchQueryParam, setSearchQueryParam] = useState('query');
  const [searchHttpMethod, setSearchHttpMethod] = useState<'GET' | 'POST'>('GET');
  const [searchBodyTemplate, setSearchBodyTemplate] = useState('');
  const [attachEmbedOnImport, setAttachEmbedOnImport] = useState(true);
  const [testQueryValue, setTestQueryValue] = useState('Inception');
  const [testingEndpoint, setTestingEndpoint] = useState(false);
  const [testResult, setTestResult] = useState<TestRapidApiResponse | null>(null);

  useEffect(() => {
    if (!isAdmin || !firebaseUser) return;
    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => setUsersList(snap.docs.map((d) => d.data() as UserProfile)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );
    const unsubSources = onSnapshot(
      collection(db, 'streamingSources'),
      (snap) => setSourcesList(snap.docs.map((d) => d.data() as StreamingSourceDoc)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'streamingSources')
    );
    const isBootstrap =
      Boolean(firebaseUser.emailVerified) &&
      (firebaseUser.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
    const notifsRef = isBootstrap
      ? collection(db, 'notifications')
      : query(collection(db, 'notifications'), where('targetUid', 'in', [firebaseUser.uid, 'all']));
    const unsubNotifications = onSnapshot(
      notifsRef,
      (snap) => {
        const items = snap.docs.map((d) => d.data() as NotificationDoc);
        items.sort((a, b) => {
          const getMs = (ts: unknown) => {
            if (!ts) return Date.now();
            if (typeof ts === 'object') {
              const r = ts as { toMillis?: () => number; seconds?: number };
              if (typeof r.toMillis === 'function') return r.toMillis();
              if (typeof r.seconds === 'number') return r.seconds * 1000;
            }
            return Date.now();
          };
          return getMs(b.createdAt) - getMs(a.createdAt);
        });
        setNotificationsList(items);
      },
      () => setNotificationsList([])
    );
    let cancelled = false;
    void (async () => {
      try {
        const snap = await getDoc(doc(db, 'settings', 'rapidapi_endpoints'));
        const fallbackSnap = snap.exists() ? snap : await getDoc(doc(db, 'settings', 'apiConfig'));
        if (!cancelled && fallbackSnap.exists()) {
          const d = fallbackSnap.data() as ApiConfigSettingsDoc;
          setRapidApiHostInput(d.rapidApiHost || '');
          setSearchPath(d.rapidApiSearchPath || '');
          setDetailsPath(d.rapidApiDetailsPath || '');
          setSeriesPath(d.rapidApiSeriesPath || '');
          setEpisodesPath(d.rapidApiEpisodesPath || '');
          setSourcesPath(d.rapidApiSourcesPath || '');
          setSearchQueryParam(d.searchQueryParam || 'query');
          setSearchHttpMethod(d.searchHttpMethod === 'POST' ? 'POST' : 'GET');
          setSearchBodyTemplate(d.searchBodyTemplate || '');
          await syncServerApiConfig({
            rapidApiHost: d.rapidApiHost || '',
            searchPath: d.rapidApiSearchPath || '',
            detailsPath: d.rapidApiDetailsPath || '',
            seriesPath: d.rapidApiSeriesPath || '',
            episodesPath: d.rapidApiEpisodesPath || '',
            sourcesPath: d.rapidApiSourcesPath || '',
            searchQueryParam: d.searchQueryParam || 'query',
            searchHttpMethod: d.searchHttpMethod === 'POST' ? 'POST' : 'GET',
            searchBodyTemplate: d.searchBodyTemplate || '',
          }).catch(() => undefined);
        }
      } catch {
        // ignore initial read error
      }
      if (!cancelled) {
        await refreshApiStatus();
      }
    })();
    return () => {
      cancelled = true;
      unsubUsers();
      unsubSources();
      unsubNotifications();
    };
  }, [isAdmin, firebaseUser]);

  const refreshApiStatus = async () => {
    try {
      const s = await fetchApiStatus();
      setApiStatus(s);
      if (s.rapidApiHost) {
        setRapidApiHostInput((prev) => prev || s.rapidApiHost || '');
      }
      if (s.endpointConfig) {
        setSearchPath((prev) => prev || s.endpointConfig.searchPath || '');
        setDetailsPath((prev) => prev || s.endpointConfig.detailsPath || '');
        setSeriesPath((prev) => prev || s.endpointConfig.seriesPath || '');
        setEpisodesPath((prev) => prev || s.endpointConfig.episodesPath || '');
        setSourcesPath((prev) => prev || s.endpointConfig.sourcesPath || '');
        if (s.endpointConfig.searchQueryParam) {
          setSearchQueryParam((prev) => (prev === 'query' || !prev ? s.endpointConfig.searchQueryParam : prev));
        }
        if (s.endpointConfig.searchHttpMethod) {
          setSearchHttpMethod((prev) => prev || s.endpointConfig.searchHttpMethod);
        }
        if (s.endpointConfig.searchBodyTemplate) {
          setSearchBodyTemplate((prev) => prev || s.endpointConfig.searchBodyTemplate);
        }
      }
    } catch {
      // ignore initial fetch errors
    }
  };

  const freeUsersCount = usersList.filter((u) => u.membership === 'free').length;
  const premiumUsersCount = usersList.filter((u) => u.membership === 'premium').length;

  const membershipChartData = useMemo(
    () => [
      { name: 'Free Members', value: freeUsersCount, fill: '#52525B' },
      { name: 'Premium Members', value: premiumUsersCount, fill: '#E50914' },
    ],
    [freeUsersCount, premiumUsersCount]
  );

  const genreChartData = useMemo(() => {
    const counts = new Map<string, number>();
    movies.forEach((m) => {
      m.genres.forEach((g) => counts.set(g, (counts.get(g) || 0) + 1));
    });
    return Array.from(counts.entries())
      .map(([genre, count]) => ({ genre, count }))
      .slice(0, 8);
  }, [movies]);

  if (!firebaseUser || !isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-6 py-20 text-center space-y-4">
        <ShieldAlert className="w-12 h-12 text-[#E50914] mx-auto" />
        <h1 className="text-2xl font-bold text-white">Administrator Authorization Required</h1>
        <p className="text-sm text-zinc-400">
          This area is protected by server-side Firebase Admin verification and Firestore security rules. Sign in with an authorized administrator account to continue.
        </p>
      </div>
    );
  }

  const showToast = (msg: string) => {
    setErrorMsg('');
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 4500);
  };

  const dispatchNotification = async ({
    targetUid,
    title,
    message,
    category,
  }: {
    targetUid: string;
    title: string;
    message: string;
    category: 'release' | 'membership' | 'system';
  }) => {
    const cleanTitle = clampStr(title, 140);
    const cleanMessage = clampStr(message, 1000);
    if (!cleanTitle || !cleanMessage) return;
    const id = sanitizeId(`notif_${Date.now()}_${Math.floor(Math.random() * 1000)}`);
    await setDoc(doc(db, 'notifications', id), {
      notifId: id,
      targetUid: sanitizeId(targetUid || 'all') || 'all',
      title: cleanTitle,
      message: cleanMessage,
      category,
      read: false,
      createdAt: serverTimestamp(),
    });
  };

  const handlePosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPoster(true);
    setErrorMsg('');
    try {
      const storageRef = ref(storage, `posters/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      setMoviePoster(url);
      showToast('Poster uploaded to Firebase Storage.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Storage upload failed. Ensure Firebase Storage is enabled or paste a direct image URL.'
      );
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleSaveMovie = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movieTitle.trim()) return;
    const id = editingMovieId || sanitizeId(`mov_${Date.now()}`);
    try {
      if (editingMovieId) {
        await updateDoc(doc(db, 'movies', id), {
          title: clampStr(movieTitle, 200),
          description: clampStr(movieDesc, 4000),
          posterUrl: clampStr(moviePoster, 1000),
          backdropUrl: clampStr(movieBackdrop, 1000),
          releaseDate: clampStr(movieRelease, 32),
          genres: clampGenres(movieGenres.split(',')),
          duration: Math.min(2000, Math.max(0, Math.round(Number(movieDuration) || 0))),
          rating: Math.min(10, Math.max(0, Number(movieRating) || 0)),
          membershipRequired: movieTier,
          featured: movieFeatured,
          updatedAt: serverTimestamp(),
        });
        showToast('Movie updated.');
      } else {
        await setDoc(doc(db, 'movies', id), {
          movieId: id,
          title: clampStr(movieTitle, 200),
          description: clampStr(movieDesc, 4000),
          posterUrl: clampStr(moviePoster, 1000),
          backdropUrl: clampStr(movieBackdrop, 1000),
          releaseDate: clampStr(movieRelease, 32),
          genres: clampGenres(movieGenres.split(',')),
          duration: Math.min(2000, Math.max(0, Math.round(Number(movieDuration) || 0))),
          rating: Math.min(10, Math.max(0, Number(movieRating) || 0)),
          membershipRequired: movieTier,
          featured: movieFeatured,
          sectionTag: 'catalog',
          sourceIds: [],
          metadataProvider: 'manual',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (notifyUsersOnMovie) {
          await dispatchNotification({
            targetUid: 'all',
            title: `New Movie: ${clampStr(movieTitle, 110)}`,
            message: `${movieTier === 'premium' ? 'Premium' : 'Free'} release is now streaming on XTRIO MOVIES.`,
            category: 'release',
          }).catch(() => undefined);
        }
        showToast('Movie added to Firestore catalog.');
      }
      setEditingMovieId(null);
      setMovieTitle('');
      setMovieDesc('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save movie.');
      handleFirestoreError(err, OperationType.WRITE, `movies/${id}`);
    }
  };

  const handleSeedOpenSourceCatalog = async () => {
    setErrorMsg('');
    try {
      const sampleMovies: Array<{
        movie: Omit<MovieDoc, 'createdAt' | 'updatedAt'>;
        source: Omit<StreamingSourceDoc, 'createdAt' | 'updatedAt'>;
      }> = [
        {
          movie: {
            movieId: 'mov_tears_of_steel',
            title: 'Tears of Steel',
            description:
              'In a dystopian Amsterdam, a group of warriors and scientists gather at the Oude Kerk to stage a desperate stand against robotic dominance.',
            posterUrl: XTRIO_ASSETS.posterOrbital,
            backdropUrl: XTRIO_ASSETS.heroBackdrop1,
            releaseDate: '2012-09-26',
            genres: ['Sci-Fi', 'Action'],
            duration: 12,
            rating: 7.9,
            membershipRequired: 'free',
            featured: true,
            sectionTag: 'trending',
            sourceIds: ['src_tears_hls'],
            metadataProvider: 'blender_open_movies',
            metadataProviderId: 'tears-of-steel',
          },
          source: {
            sourceId: 'src_tears_hls',
            movieId: 'mov_tears_of_steel',
            contentType: 'movie',
            provider: 'Blender Foundation (CC-BY)',
            playbackType: 'hls',
            sourceUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
            quality: 'Adaptive HLS',
            availability: 'available',
            membershipRequired: 'free',
          },
        },
        {
          movie: {
            movieId: 'mov_crimson_protocol',
            title: 'Big Buck Bunny',
            description:
              'A giant rabbit enjoys a peaceful morning in the forest until three mischievous rodents test his patience in this Creative Commons animated short.',
            posterUrl: XTRIO_ASSETS.posterCrimson,
            backdropUrl: XTRIO_ASSETS.heroBackdrop2,
            releaseDate: '2008-05-30',
            genres: ['Animation', 'Comedy'],
            duration: 10,
            rating: 8.2,
            membershipRequired: 'free',
            featured: true,
            sectionTag: 'popular',
            sourceIds: ['src_bbb_mp4'],
            metadataProvider: 'blender_open_movies',
            metadataProviderId: 'big-buck-bunny',
          },
          source: {
            sourceId: 'src_bbb_mp4',
            movieId: 'mov_crimson_protocol',
            contentType: 'movie',
            provider: 'Blender Foundation (CC-BY)',
            playbackType: 'mp4',
            sourceUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
            quality: '1080p MP4',
            availability: 'available',
            membershipRequired: 'free',
          },
        },
        {
          movie: {
            movieId: 'mov_deep_current',
            title: 'Sintel',
            description:
              'A lone wanderer embarks on a perilous quest across frozen peaks and ancient ruins to reunite with a young dragon she befriended.',
            posterUrl: XTRIO_ASSETS.posterDeepCurrent,
            backdropUrl: XTRIO_ASSETS.heroBackdrop1,
            releaseDate: '2010-09-27',
            genres: ['Fantasy', 'Adventure'],
            duration: 15,
            rating: 8.6,
            membershipRequired: 'premium',
            featured: false,
            sectionTag: 'latest',
            sourceIds: ['src_sintel_mp4'],
            metadataProvider: 'blender_open_movies',
            metadataProviderId: 'sintel',
          },
          source: {
            sourceId: 'src_sintel_mp4',
            movieId: 'mov_deep_current',
            contentType: 'movie',
            provider: 'Blender Foundation (CC-BY)',
            playbackType: 'mp4',
            sourceUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
            quality: '1080p MP4',
            availability: 'available',
            membershipRequired: 'premium',
          },
        },
      ];

      for (const entry of sampleMovies) {
        const srcRef = doc(db, 'streamingSources', entry.source.sourceId);
        const srcSnap = await getDoc(srcRef);
        if (srcSnap.exists()) {
          const { sourceId: _sid, ...srcUpdate } = entry.source;
          await updateDoc(srcRef, { ...srcUpdate, updatedAt: serverTimestamp() });
        } else {
          await setDoc(srcRef, {
            ...entry.source,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const movRef = doc(db, 'movies', entry.movie.movieId);
        const movSnap = await getDoc(movRef);
        if (movSnap.exists()) {
          const { movieId: _mid, ...movUpdate } = entry.movie;
          await updateDoc(movRef, { ...movUpdate, updatedAt: serverTimestamp() });
        } else {
          await setDoc(movRef, {
            ...entry.movie,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await dispatchNotification({
        targetUid: 'all',
        title: '3 Featured Movies Ready to Stream',
        message: 'Tears of Steel, Big Buck Bunny, and Sintel have been uploaded to XTRIO MOVIES.',
        category: 'release',
      }).catch(() => undefined);
      showToast('Synced 3 open-source Creative Commons titles with authorized HLS & MP4 streams.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to seed catalog.');
      handleFirestoreError(err, OperationType.WRITE, 'movies');
    }
  };

  const handleAddSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seriesTitle.trim()) return;
    const id = sanitizeId(`ser_${Date.now()}`);
    const cleanTitle = clampStr(seriesTitle, 200);
    try {
      await setDoc(doc(db, 'series', id), {
        seriesId: id,
        title: cleanTitle,
        description: clampStr(seriesDesc, 4000),
        posterUrl: clampStr(seriesPoster, 1000),
        releaseDate: '2026-01-01',
        genres: ['Drama'],
        rating: 8.1,
        seasonsCount: Math.min(100, Math.max(0, Math.round(Number(seriesSeasons) || 1))),
        membershipRequired: seriesTier,
        featured: false,
        metadataProvider: 'manual',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (notifyUsersOnSeries) {
        await dispatchNotification({
          targetUid: 'all',
          title: `New Series: ${clampStr(cleanTitle, 110)}`,
          message: `${seriesTier === 'premium' ? 'Premium' : 'Free'} series is now streaming on XTRIO MOVIES.`,
          category: 'release',
        }).catch(() => undefined);
      }
      setSeriesTitle('');
      setSeriesDesc('');
      showToast('TV Series added.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create series.');
      handleFirestoreError(err, OperationType.WRITE, `series/${id}`);
    }
  };

  const handleAddEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!epSeriesId || !epTitle.trim()) return;
    const id = sanitizeId(`ep_${Date.now()}`);
    const cleanEpTitle = clampStr(epTitle, 200);
    const seasonNum = Math.min(100, Math.max(1, Math.round(Number(epSeasonNum) || 1)));
    const episodeNum = Math.min(1000, Math.max(1, Math.round(Number(epNumber) || 1)));
    try {
      await setDoc(doc(db, 'episodes', id), {
        episodeId: id,
        seriesId: epSeriesId,
        seasonNumber: seasonNum,
        episodeNumber: episodeNum,
        title: cleanEpTitle,
        duration: Math.min(600, Math.max(0, Math.round(Number(epDuration) || 45))),
        membershipRequired: epTier,
        sourceIds: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (notifyUsersOnEpisode) {
        const parentSeries = series.find((s) => s.seriesId === epSeriesId);
        const seriesName = parentSeries?.title || 'TV Series';
        await dispatchNotification({
          targetUid: 'all',
          title: `New Episode: ${clampStr(seriesName, 90)} S${seasonNum}E${episodeNum}`,
          message: `"${cleanEpTitle}" is now available (${epTier === 'premium' ? 'Premium' : 'Free'}).`,
          category: 'release',
        }).catch(() => undefined);
      }
      setEpTitle('');
      showToast('Episode added.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add episode.');
      handleFirestoreError(err, OperationType.WRITE, `episodes/${id}`);
    }
  };

  const handleRapidSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rapidQuery.trim()) return;
    setSearchingRapid(true);
    setErrorMsg('');
    try {
      const resp = await searchRapidApi(rapidQuery.trim(), rapidProvider, 'multi');
      setRapidResults(resp.results);
      if (resp.results.length === 0) {
        showToast(
          resp.metadataOnlyNotice ||
            `0 results extracted from ${resp.provider} (${resp.endpointUsed}). Verify your Search Query Param Name (e.g. q, query, or title) in API Diagnostics.`
        );
      } else {
        showToast(`Found ${resp.results.length} results from ${resp.provider}.`);
      }
      void refreshApiStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'RapidAPI search failed.');
      void refreshApiStatus();
    } finally {
      setSearchingRapid(false);
    }
  };

  const handleImportRapidItem = async (item: RapidApiSearchResult, tier: MembershipTier) => {
    const isSeries = item.mediaType === 'series';
    const cleanId = sanitizeId(
      `${isSeries ? 'ser' : 'mov'}_${item.externalId || Date.now()}`
    );
    const collectionName = isSeries ? 'series' : 'movies';
    const docRef = doc(db, collectionName, cleanId);
    const safeTitle = clampStr(item.title, 200) || 'Untitled';
    const safeDesc = clampStr(item.description, 4000);
    const safePoster = clampStr(item.posterUrl, 1000);
    const safeBackdrop = clampStr(item.backdropUrl, 1000);
    const safeRelease = clampStr(item.releaseDate, 32);
    const safeGenres = clampGenres(item.genres || []);
    const safeRating = Math.min(10, Math.max(0, Number(item.rating) || 0));
    const safeDuration = Math.min(2000, Math.max(0, Math.round(Number(item.duration) || 90)));
    const safeProvider = clampStr(item.provider || 'rapidapi', 64) || 'rapidapi';
    const safeProviderId = clampStr(item.externalId || cleanId, 128);

    try {
      const existingSnap = await getDoc(docRef);
      if (isSeries) {
        if (existingSnap.exists()) {
          await updateDoc(docRef, {
            title: safeTitle,
            description: safeDesc,
            posterUrl: safePoster,
            backdropUrl: safeBackdrop,
            releaseDate: safeRelease,
            genres: safeGenres,
            rating: safeRating,
            membershipRequired: tier,
            metadataProvider: safeProvider,
            metadataProviderId: safeProviderId,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(docRef, {
            seriesId: cleanId,
            title: safeTitle,
            description: safeDesc,
            posterUrl: safePoster,
            backdropUrl: safeBackdrop,
            releaseDate: safeRelease,
            genres: safeGenres,
            rating: safeRating,
            seasonsCount: 1,
            membershipRequired: tier,
            featured: false,
            metadataProvider: safeProvider,
            metadataProviderId: safeProviderId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        const isYouTubeVideo =
          attachEmbedOnImport &&
          safeProvider.toLowerCase().includes('youtube') &&
          /^[a-zA-Z0-9_-]{11}$/.test(item.externalId);
        const embedSourceId = isYouTubeVideo ? sanitizeId(`src_yt_${item.externalId}`) : '';

        if (isYouTubeVideo && embedSourceId) {
          const srcRef = doc(db, 'streamingSources', embedSourceId);
          const srcSnap = await getDoc(srcRef);
          const embedPayload = {
            movieId: cleanId,
            contentType: 'movie' as const,
            provider: 'YouTube Official Embed',
            playbackType: 'embed' as const,
            sourceUrl: `https://www.youtube.com/embed/${item.externalId}`,
            quality: 'HD Embed',
            availability: 'available' as const,
            membershipRequired: tier,
            updatedAt: serverTimestamp(),
          };
          if (srcSnap.exists()) {
            await updateDoc(srcRef, embedPayload);
          } else {
            await setDoc(srcRef, {
              sourceId: embedSourceId,
              ...embedPayload,
              createdAt: serverTimestamp(),
            });
          }
        }

        if (existingSnap.exists()) {
          const existingSources = Array.isArray(existingSnap.data().sourceIds)
            ? (existingSnap.data().sourceIds as string[])
            : [];
          const nextSources = embedSourceId
            ? Array.from(new Set([...existingSources, embedSourceId])).slice(0, 10)
            : existingSources;
          await updateDoc(docRef, {
            title: safeTitle,
            description: safeDesc,
            posterUrl: safePoster,
            backdropUrl: safeBackdrop,
            releaseDate: safeRelease,
            genres: safeGenres,
            duration: safeDuration,
            rating: safeRating,
            membershipRequired: tier,
            sourceIds: nextSources,
            metadataProvider: safeProvider,
            metadataProviderId: safeProviderId,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(docRef, {
            movieId: cleanId,
            title: safeTitle,
            description: safeDesc,
            posterUrl: safePoster,
            backdropUrl: safeBackdrop,
            releaseDate: safeRelease,
            genres: safeGenres,
            duration: safeDuration,
            rating: safeRating,
            membershipRequired: tier,
            featured: false,
            sectionTag: 'catalog',
            sourceIds: embedSourceId ? [embedSourceId] : [],
            metadataProvider: safeProvider,
            metadataProviderId: safeProviderId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      if (notifyUsersOnImport) {
        const label = isSeries ? 'Series' : 'Movie';
        await dispatchNotification({
          targetUid: 'all',
          title: existingSnap.exists()
            ? `Updated ${label}: ${clampStr(safeTitle, 110)}`
            : `New ${label}: ${clampStr(safeTitle, 110)}`,
          message: `${tier === 'premium' ? 'Premium' : 'Free'} ${label.toLowerCase()} is now streaming on XTRIO MOVIES.`,
          category: 'release',
        }).catch(() => undefined);
      }
      showToast(`${existingSnap.exists() ? 'Updated' : 'Imported'} "${safeTitle}" in Firestore (${tier}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : `Failed to import ${safeTitle}`);
      handleFirestoreError(err, OperationType.WRITE, `${collectionName}/${cleanId}`);
    }
  };

  const handleAttachStreamingSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srcContentId || !srcUrl.trim()) return;
    const sourceId = sanitizeId(`src_${Date.now()}`);
    try {
      await setDoc(doc(db, 'streamingSources', sourceId), {
        sourceId,
        movieId: srcContentId,
        contentType: srcContentType,
        provider: clampStr(srcProvider, 100),
        playbackType: srcPlaybackType,
        sourceUrl: clampStr(srcUrl, 2000),
        subtitleUrl: clampStr(srcSubtitleUrl, 2000),
        quality: clampStr(srcQuality, 32),
        availability: srcAvailability,
        membershipRequired: srcTier,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const targetCollection = srcContentType === 'episode' ? 'episodes' : 'movies';
      const parentRef = doc(db, targetCollection, srcContentId);
      const parentSnap = await getDoc(parentRef);
      if (parentSnap.exists()) {
        const currentIds = Array.isArray(parentSnap.data().sourceIds)
          ? (parentSnap.data().sourceIds as string[])
          : [];
        await updateDoc(parentRef, {
          sourceIds: Array.from(new Set([...currentIds, sourceId])).slice(0, 10),
          updatedAt: serverTimestamp(),
        });
      }
      setSrcUrl('');
      setSrcSubtitleUrl('');
      showToast('Streaming source attached and protected by membership rules.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `streamingSources/${sourceId}`);
    }
  };

  const handleUpdateUserAccount = async (
    targetUser: UserProfile,
    updates: Partial<Pick<UserProfile, 'membership' | 'accountStatus' | 'role' | 'subscriptionExpiry'>>
  ) => {
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        ...updates,
        updatedAt: serverTimestamp(),
      });

      if (updates.membership) {
        const subId = sanitizeId(`sub_${targetUser.uid}`);
        const subRef = doc(db, 'subscriptions', subId);
        const subSnap = await getDoc(subRef);
        const subFields = {
          plan: updates.membership,
          status: updates.membership === 'premium' ? 'active' : 'cancelled',
          startedAt: new Date().toISOString().slice(0, 10),
          expiresAt: updates.subscriptionExpiry || new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
          grantedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        };
        if (subSnap.exists()) {
          await updateDoc(subRef, subFields);
        } else {
          await setDoc(subRef, {
            subscriptionId: subId,
            uid: targetUser.uid,
            ...subFields,
            createdAt: serverTimestamp(),
          });
        }

        await dispatchNotification({
          targetUid: targetUser.uid,
          title:
            updates.membership === 'premium'
              ? 'Premium Membership Activated'
              : 'Membership Plan Updated',
          message:
            updates.membership === 'premium'
              ? 'Your account now has full Premium access to all movies, series, and streams.'
              : 'Your membership tier has been updated to the Free plan.',
          category: 'membership',
        }).catch(() => undefined);
      }

      if (updates.role === 'admin') {
        const adminRef = doc(db, 'admins', targetUser.uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid: targetUser.uid,
            email: targetUser.email,
            grantedBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        }
      } else if (updates.role === 'user') {
        await deleteDoc(doc(db, 'admins', targetUser.uid)).catch(() => undefined);
      }

      showToast(`Updated account for ${targetUser.displayName}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
    }
  };

  const saveRapidConfigValues = async (cfg: {
    host: string;
    path: string;
    details: string;
    series: string;
    episodes: string;
    sources: string;
    queryParam: string;
    httpMethod: 'GET' | 'POST';
    bodyTemplate: string;
  }) => {
    setErrorMsg('');
    const normalizedPath =
      cfg.path.trim() && !cfg.path.trim().startsWith('/') && !/^https?:\/\//i.test(cfg.path.trim())
        ? `/${cfg.path.trim()}`
        : cfg.path.trim();
    try {
      await syncServerApiConfig({
        rapidApiHost: cfg.host,
        searchPath: normalizedPath,
        detailsPath: cfg.details,
        seriesPath: cfg.series,
        episodesPath: cfg.episodes,
        sourcesPath: cfg.sources,
        searchQueryParam: cfg.queryParam,
        searchHttpMethod: cfg.httpMethod,
        searchBodyTemplate: cfg.bodyTemplate,
      });
      const settingsRef = doc(db, 'settings', 'rapidapi_endpoints');
      const existingSettings = await getDoc(settingsRef);
      const settingsPayload = {
        rapidApiHost: clampStr(cfg.host.trim(), 253),
        rapidApiSearchPath: clampStr(normalizedPath, 200),
        rapidApiDetailsPath: clampStr(cfg.details.trim(), 200),
        rapidApiSeriesPath: clampStr(cfg.series.trim(), 200),
        rapidApiEpisodesPath: clampStr(cfg.episodes.trim(), 200),
        rapidApiSourcesPath: clampStr(cfg.sources.trim(), 200),
        searchQueryParam: clampStr(cfg.queryParam.trim(), 64),
        searchHttpMethod: cfg.httpMethod,
        searchBodyTemplate: clampStr(cfg.bodyTemplate, 1000),
        updatedAt: serverTimestamp(),
      };
      if (existingSettings.exists()) {
        await updateDoc(settingsRef, settingsPayload);
      } else {
        await setDoc(settingsRef, {
          settingId: 'rapidapi_endpoints',
          ...settingsPayload,
        });
      }
      await refreshApiStatus();
      showToast('RapidAPI host and endpoint mappings saved and synced with server.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save API config.');
    }
  };

  const applyYouTubePreset = async (mode: 'get_search' | 'post_channel', autoSave = true) => {
    const next =
      mode === 'post_channel'
        ? {
            host: 'youtube138.p.rapidapi.com',
            path: '/channel/videos/',
            details: detailsPath || '/video/details/?id={id}',
            series: seriesPath,
            episodes: episodesPath,
            sources: sourcesPath,
            queryParam: 'id',
            httpMethod: 'POST' as const,
            bodyTemplate:
              '{"id":"{{query}}","filter":"videos_latest","cursor":"","hl":"en","gl":"US"}',
            testQuery: 'UCJ5v_MCY6GNUBTO8-D3XoAg',
          }
        : {
            host: 'youtube138.p.rapidapi.com',
            path: '/search/',
            details: detailsPath || '/video/details/?id={id}',
            series: seriesPath,
            episodes: episodesPath,
            sources: sourcesPath,
            queryParam: 'q',
            httpMethod: 'GET' as const,
            bodyTemplate: '',
            testQuery: 'Inception official trailer',
          };

    setRapidApiHostInput(next.host);
    setSearchHttpMethod(next.httpMethod);
    setSearchPath(next.path);
    setDetailsPath(next.details);
    setSearchQueryParam(next.queryParam);
    setSearchBodyTemplate(next.bodyTemplate);
    setTestQueryValue(next.testQuery);

    if (autoSave) {
      await saveRapidConfigValues(next);
    }
  };

  const handleSaveApiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveRapidConfigValues({
      host: rapidApiHostInput || apiStatus?.rapidApiHost || '',
      path: searchPath,
      details: detailsPath,
      series: seriesPath,
      episodes: episodesPath,
      sources: sourcesPath,
      queryParam: searchQueryParam,
      httpMethod: searchHttpMethod,
      bodyTemplate: searchBodyTemplate,
    });
  };

  const handleTestEndpoint = async () => {
    setTestingEndpoint(true);
    setErrorMsg('');
    setTestResult(null);
    const normalizedPath =
      searchPath.trim() && !searchPath.trim().startsWith('/') && !/^https?:\/\//i.test(searchPath.trim())
        ? `/${searchPath.trim()}`
        : searchPath.trim();
    try {
      await syncServerApiConfig({
        rapidApiHost: rapidApiHostInput || apiStatus?.rapidApiHost || '',
        searchPath: normalizedPath,
        detailsPath,
        seriesPath,
        episodesPath,
        sourcesPath,
        searchQueryParam,
        searchHttpMethod,
        searchBodyTemplate,
      });
      const res = await testRapidApiEndpoint({
        testPath: normalizedPath,
        httpMethod: searchHttpMethod,
        queryParamName: searchQueryParam,
        queryParamValue: testQueryValue,
        bodyTemplate: searchBodyTemplate,
      });
      setTestResult(res);
      await refreshApiStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Endpoint test failed.');
    } finally {
      setTestingEndpoint(false);
    }
  };

  const sidebarItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'catalog', label: 'Movies & Series', icon: <Film className="w-4 h-4" /> },
    { id: 'rapidapi', label: 'RapidAPI Import', icon: <Search className="w-4 h-4" /> },
    { id: 'sources', label: 'Streaming Sources', icon: <Link2 className="w-4 h-4" /> },
    { id: 'users', label: 'Users & Plans', icon: <Users className="w-4 h-4" /> },
    { id: 'categories', label: 'Categories & Home', icon: <FolderKanban className="w-4 h-4" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
    { id: 'diagnostics', label: 'API Diagnostics', icon: <Activity className="w-4 h-4" /> },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8 flex flex-col lg:flex-row gap-8">
      {/* Admin Sidebar */}
      <aside className="lg:w-64 shrink-0">
        <div className="bg-[#111115] border border-white/10 rounded-xl p-3 space-y-1 sticky top-20">
          <div className="px-3 py-2 mb-1">
            <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
              Admin Control Panel
            </p>
          </div>
          {sidebarItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[#E50914] text-white'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </aside>

      {/* Main Admin Workspace */}
      <main className="flex-1 min-w-0 space-y-6">
        {feedback && (
          <div className="p-3.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-200">
            {feedback}
          </div>
        )}
        {errorMsg && (
          <div className="p-3.5 rounded-lg bg-[#E50914]/15 border border-[#E50914]/40 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-white">Platform Overview</h1>
                <p className="text-sm text-zinc-400">
                  Real-time metrics across Firebase Auth users, Firestore catalog, and RapidAPI proxy.
                </p>
              </div>
              {movies.length === 0 && (
                <button
                  onClick={() => void handleSeedOpenSourceCatalog()}
                  className="px-4 py-2.5 bg-[#E50914] hover:bg-[#F40612] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  Seed Sample Open-Source Streams
                </button>
              )}
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              {[
                { label: 'Total Users', value: usersList.length },
                { label: 'Free Users', value: freeUsersCount },
                { label: 'Premium Users', value: premiumUsersCount },
                { label: 'Total Movies', value: movies.length },
                { label: 'Total Series', value: series.length },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-[#111115] border border-white/10 rounded-xl p-4"
                >
                  <p className="text-xs text-zinc-400">{stat.label}</p>
                  <p className="text-2xl font-bold text-white mt-1 font-mono-tabular">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#111115] border border-white/10 rounded-xl p-5">
                <h2 className="text-sm font-bold text-white mb-4">Membership Distribution</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={membershipChartData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={55}
                        outerRadius={85}
                        paddingAngle={3}
                      >
                        {membershipChartData.map((entry) => (
                          <Cell key={entry.name} fill={entry.fill} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#111115',
                          borderColor: 'rgba(255,255,255,0.1)',
                          color: '#fff',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-[#111115] border border-white/10 rounded-xl p-5">
                <h2 className="text-sm font-bold text-white mb-4">Catalog by Genre</h2>
                <div className="h-64">
                  {genreChartData.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-zinc-500">
                      Add or seed movies to view genre distribution.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={genreChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                        <XAxis dataKey="genre" stroke="#A1A1AA" fontSize={11} />
                        <YAxis stroke="#A1A1AA" fontSize={11} allowDecimals={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#111115',
                            borderColor: 'rgba(255,255,255,0.1)',
                            color: '#fff',
                            fontSize: '12px',
                          }}
                        />
                        <Bar dataKey="count" fill="#E50914" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MOVIES & SERIES CRUD */}
        {tab === 'catalog' && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h1 className="text-2xl font-bold text-white">Movies, TV Series & Episodes</h1>
              <button
                onClick={() => void handleSeedOpenSourceCatalog()}
                className="px-4 py-2 bg-[#18181D] hover:bg-[#222229] border border-white/10 text-zinc-200 text-xs font-medium rounded-lg inline-flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#E50914]" />
                Seed Sample Open-Source Streams
              </button>
            </div>

            <form
              onSubmit={handleSaveMovie}
              className="bg-[#111115] border border-white/10 rounded-xl p-6 space-y-4"
            >
              <h2 className="text-base font-bold text-white">
                {editingMovieId ? 'Edit Movie' : 'Add New Movie'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={movieTitle}
                    onChange={(e) => setMovieTitle(e.target.value)}
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Genres (comma-separated)</label>
                  <input
                    type="text"
                    value={movieGenres}
                    onChange={(e) => setMovieGenres(e.target.value)}
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Poster URL or Upload</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={moviePoster}
                      onChange={(e) => setMoviePoster(e.target.value)}
                      className="flex-1 px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                    />
                    <label className="px-3 py-2 bg-[#18181D] hover:bg-[#222229] border border-white/10 rounded-lg text-xs text-zinc-200 flex items-center gap-1.5 cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingPoster ? '...' : 'Upload'}
                      <input type="file" accept="image/*" onChange={handlePosterUpload} className="hidden" />
                    </label>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Backdrop URL</label>
                  <input
                    type="text"
                    value={movieBackdrop}
                    onChange={(e) => setMovieBackdrop(e.target.value)}
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Release Date</label>
                    <input
                      type="text"
                      value={movieRelease}
                      onChange={(e) => setMovieRelease(e.target.value)}
                      className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Duration (m)</label>
                    <input
                      type="number"
                      value={movieDuration}
                      onChange={(e) => setMovieDuration(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Rating (0-10)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={movieRating}
                      onChange={(e) => setMovieRating(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                    />
                  </div>
                </div>
                <div className="flex items-end gap-4">
                  <div className="flex-1">
                    <label className="block text-xs text-zinc-400 mb-1">Membership Tier</label>
                    <select
                      value={movieTier}
                      onChange={(e) => setMovieTier(e.target.value as MembershipTier)}
                      className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                    >
                      <option value="free">Free</option>
                      <option value="premium">Premium</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-zinc-300 pb-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={movieFeatured}
                      onChange={(e) => setMovieFeatured(e.target.checked)}
                      className="accent-[#E50914]"
                    />
                    Featured Slider
                  </label>
                  {!editingMovieId && (
                    <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notifyUsersOnMovie}
                        onChange={(e) => setNotifyUsersOnMovie(e.target.checked)}
                        className="accent-[#E50914]"
                      />
                      Notify All Users
                    </label>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={movieDesc}
                  onChange={(e) => setMovieDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                />
              </div>
              <div className="flex gap-3">
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#E50914] hover:bg-[#F40612] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  {editingMovieId ? 'Update Movie' : 'Add Movie'}
                </button>
                {editingMovieId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMovieId(null);
                      setMovieTitle('');
                      setMovieDesc('');
                    }}
                    className="px-4 py-2 bg-[#18181D] text-zinc-300 text-xs rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            {/* Movies List Table */}
            <div className="bg-[#111115] border border-white/10 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Catalog Movies ({movies.length})</h3>
              </div>
              <div className="divide-y divide-white/10">
                {movies.map((m) => (
                  <div key={m.movieId} className="px-5 py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{m.title}</p>
                      <p className="text-xs text-zinc-400 tabular-nums">
                        {m.membershipRequired} · {m.duration}m · {m.featured ? 'Featured' : 'Standard'} · {m.sourceIds?.length || 0} sources
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => {
                          setEditingMovieId(m.movieId);
                          setMovieTitle(m.title);
                          setMovieDesc(m.description);
                          setMoviePoster(m.posterUrl);
                          setMovieBackdrop(m.backdropUrl || '');
                          setMovieRelease(m.releaseDate);
                          setMovieGenres(m.genres.join(', '));
                          setMovieDuration(m.duration);
                          setMovieRating(m.rating);
                          setMovieTier(m.membershipRequired);
                          setMovieFeatured(m.featured);
                        }}
                        className="px-3 py-1.5 bg-[#18181D] hover:bg-[#222229] text-xs text-zinc-200 rounded-md cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => void deleteDoc(doc(db, 'movies', m.movieId))}
                        className="p-1.5 text-zinc-400 hover:text-[#E50914] cursor-pointer"
                        aria-label={`Delete ${m.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Series & Episodes */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={handleAddSeries}
                className="bg-[#111115] border border-white/10 rounded-xl p-5 space-y-3"
              >
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Tv className="w-4 h-4 text-[#E50914]" />
                  Add TV Series
                </h3>
                <input
                  type="text"
                  required
                  placeholder="Series title"
                  value={seriesTitle}
                  onChange={(e) => setSeriesTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                />
                <input
                  type="text"
                  placeholder="Poster URL"
                  value={seriesPoster}
                  onChange={(e) => setSeriesPoster(e.target.value)}
                  className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                />
                <textarea
                  rows={2}
                  placeholder="Synopsis"
                  value={seriesDesc}
                  onChange={(e) => setSeriesDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                />
                <div className="flex gap-3">
                  <input
                    type="number"
                    min={1}
                    value={seriesSeasons}
                    onChange={(e) => setSeriesSeasons(Number(e.target.value))}
                    className="w-24 px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  />
                  <select
                    value={seriesTier}
                    onChange={(e) => setSeriesTier(e.target.value as MembershipTier)}
                    className="flex-1 px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  >
                    <option value="free">Free</option>
                    <option value="premium">Premium</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyUsersOnSeries}
                    onChange={(e) => setNotifyUsersOnSeries(e.target.checked)}
                    className="accent-[#E50914]"
                  />
                  Send release notification on upload
                </label>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#E50914] hover:bg-[#F40612] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Create Series
                </button>
              </form>

              <form
                onSubmit={handleAddEpisode}
                className="bg-[#111115] border border-white/10 rounded-xl p-5 space-y-3"
              >
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#E50914]" />
                  Add Episode ({episodes.length} total)
                </h3>
                <select
                  required
                  value={epSeriesId}
                  onChange={(e) => setEpSeriesId(e.target.value)}
                  className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                >
                  <option value="">Select parent TV Series...</option>
                  {series.map((s) => (
                    <option key={s.seriesId} value={s.seriesId}>
                      {s.title}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Episode title"
                  value={epTitle}
                  onChange={(e) => setEpTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={1}
                    value={epSeasonNum}
                    onChange={(e) => setEpSeasonNum(Number(e.target.value))}
                    placeholder="Season"
                    className="px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    value={epNumber}
                    onChange={(e) => setEpNumber(Number(e.target.value))}
                    placeholder="Ep #"
                    className="px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    value={epDuration}
                    onChange={(e) => setEpDuration(Number(e.target.value))}
                    placeholder="Mins"
                    className="px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  />
                </div>
                <select
                  value={epTier}
                  onChange={(e) => setEpTier(e.target.value as MembershipTier)}
                  className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                >
                  <option value="free">Free</option>
                  <option value="premium">Premium</option>
                </select>
                <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyUsersOnEpisode}
                    onChange={(e) => setNotifyUsersOnEpisode(e.target.checked)}
                    className="accent-[#E50914]"
                  />
                  Send release notification on upload
                </label>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#E50914] hover:bg-[#F40612] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Add Episode
                </button>
              </form>
            </div>
          </div>
        )}

        {/* RAPIDAPI IMPORT */}
        {tab === 'rapidapi' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-white">RapidAPI Search & Metadata Import</h1>
                <p className="text-sm text-zinc-400">
                  Query your configured RapidAPI host or TMDB metadata API through the secure backend proxy and import titles into Firestore.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('diagnostics')}
                className="px-3.5 py-2 bg-[#18181D] hover:bg-[#222229] border border-white/10 text-xs font-medium text-white rounded-lg shrink-0 cursor-pointer"
              >
                Configure RapidAPI Endpoints
              </button>
            </div>

            {apiStatus &&
              (!apiStatus.rapidApiKeyConfigured ||
                !apiStatus.rapidApiHostConfigured ||
                !(searchPath || apiStatus.endpointConfig?.searchPath)) && (
                <div className="bg-[#111115] border border-amber-500/30 rounded-xl p-4 space-y-3 text-xs">
                  <p className="font-semibold text-amber-300">RapidAPI Setup Checklist</p>
                  <ul className="space-y-1 text-zinc-300">
                    <li>
                      1. Server secret <code className="text-white">RAPIDAPI_KEY</code>:{' '}
                      {apiStatus.rapidApiKeyConfigured ? (
                        <span className="text-emerald-400">Configured</span>
                      ) : (
                        <span className="text-amber-300">Missing — add in AI Studio Settings → Secrets</span>
                      )}
                    </li>
                    <li>
                      2. Provider host <code className="text-white">RAPIDAPI_HOST</code>:{' '}
                      {apiStatus.rapidApiHostConfigured ? (
                        <span className="text-emerald-400">{apiStatus.rapidApiHost}</span>
                      ) : (
                        <span className="text-amber-300">Missing — set in API Diagnostics or Secrets</span>
                      )}
                    </li>
                    <li>
                      3. Search endpoint path:{' '}
                      {searchPath || apiStatus.endpointConfig?.searchPath ? (
                        <span className="text-emerald-400 font-mono-tabular">
                          {searchPath || apiStatus.endpointConfig?.searchPath}
                        </span>
                      ) : (
                        <span className="text-amber-300">Missing — configure in API Diagnostics</span>
                      )}
                    </li>
                  </ul>
                  {!(searchPath || apiStatus.endpointConfig?.searchPath) && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => applyYouTubePreset('get_search', true)}
                        className="px-3 py-1.5 bg-[#E50914] hover:bg-[#F40612] text-white rounded-md font-medium cursor-pointer"
                      >
                        Save YouTube138 GET /search/ (q)
                      </button>
                      <button
                        type="button"
                        onClick={() => applyYouTubePreset('post_channel', true)}
                        className="px-3 py-1.5 bg-[#18181D] hover:bg-[#222229] border border-white/10 text-zinc-200 rounded-md font-medium cursor-pointer"
                      >
                        Save YouTube138 POST /channel/videos/
                      </button>
                    </div>
                  )}
                </div>
              )}

            <form onSubmit={handleRapidSearch} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={rapidQuery}
                  onChange={(e) => setRapidQuery(e.target.value)}
                  placeholder={
                    searchHttpMethod === 'POST'
                      ? 'Channel ID or query (replaces {{query}} in POST JSON body)...'
                      : 'Search movie, video, or series title...'
                  }
                  className="flex-1 px-4 py-2.5 bg-[#111115] border border-white/10 rounded-lg text-sm text-white"
                />
                <select
                  value={rapidProvider}
                  onChange={(e) => setRapidProvider(e.target.value as 'auto' | 'rapidapi' | 'tmdb')}
                  className="px-3 py-2.5 bg-[#111115] border border-white/10 rounded-lg text-sm text-white"
                >
                  <option value="auto">Auto (RapidAPI → TMDB)</option>
                  <option value="rapidapi">RapidAPI Only</option>
                  <option value="tmdb">TMDB Only</option>
                </select>
                <button
                  type="submit"
                  disabled={searchingRapid}
                  className="px-5 py-2.5 bg-[#E50914] hover:bg-[#F40612] text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {searchingRapid ? 'Searching...' : 'Search Provider'}
                </button>
              </div>
              <div className="flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-2 text-xs text-zinc-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={attachEmbedOnImport}
                    onChange={(e) => setAttachEmbedOnImport(e.target.checked)}
                    className="accent-[#E50914]"
                  />
                  Attach official YouTube embed source (https://www.youtube.com/embed/...) when a YouTube videoId is imported
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyUsersOnImport}
                    onChange={(e) => setNotifyUsersOnImport(e.target.checked)}
                    className="accent-[#E50914]"
                  />
                  Send notification when importing movies or series
                </label>
              </div>
            </form>

            {rapidResults.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {rapidResults.map((item, idx) => (
                  <div
                    key={`${item.externalId}_${idx}`}
                    className="bg-[#111115] border border-white/10 rounded-xl p-4 flex gap-4"
                  >
                    {item.posterUrl ? (
                      <img
                        src={item.posterUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-20 h-28 object-cover rounded-lg shrink-0 bg-[#08080A]"
                      />
                    ) : (
                      <div className="w-20 h-28 rounded-lg bg-[#08080A] flex items-center justify-center shrink-0">
                        <Film className="w-6 h-6 text-zinc-600" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0 space-y-2">
                      <h3 className="text-sm font-bold text-white truncate">{item.title}</h3>
                      <p className="text-xs text-zinc-400">
                        {item.mediaType} · {item.releaseDate || 'N/A'} · {item.rating.toFixed(1)}/10
                      </p>
                      <p className="text-xs text-zinc-500 line-clamp-2">{item.description}</p>
                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={() => void handleImportRapidItem(item, 'free')}
                          className="px-3 py-1 bg-[#18181D] hover:bg-[#222229] text-xs text-white rounded-md cursor-pointer"
                        >
                          Import Free
                        </button>
                        <button
                          onClick={() => void handleImportRapidItem(item, 'premium')}
                          className="px-3 py-1 bg-[#E50914] hover:bg-[#F40612] text-xs text-white rounded-md cursor-pointer"
                        >
                          Import Premium
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STREAMING SOURCES */}
        {tab === 'sources' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-white">Authorized Streaming Sources</h1>
              <p className="text-sm text-zinc-400">
                Attach verified HLS (.m3u8), MP4, embed, or external provider links to catalog titles. Protected by server-side membership checks.
              </p>
            </div>

            <form
              onSubmit={handleAttachStreamingSource}
              className="bg-[#111115] border border-white/10 rounded-xl p-6 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Content Type</label>
                  <select
                    value={srcContentType}
                    onChange={(e) => {
                      setSrcContentType(e.target.value as 'movie' | 'episode');
                      setSrcContentId('');
                    }}
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  >
                    <option value="movie">Movie</option>
                    <option value="episode">Episode</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-zinc-400 mb-1">Target Title</label>
                  <select
                    required
                    value={srcContentId}
                    onChange={(e) => setSrcContentId(e.target.value)}
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  >
                    <option value="">Select title...</option>
                    {srcContentType === 'movie'
                      ? movies.map((m) => (
                          <option key={m.movieId} value={m.movieId}>
                            {m.title}
                          </option>
                        ))
                      : episodes.map((ep) => (
                          <option key={ep.episodeId} value={ep.episodeId}>
                            S{ep.seasonNumber}E{ep.episodeNumber} — {ep.title}
                          </option>
                        ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Provider Label</label>
                  <input
                    type="text"
                    required
                    value={srcProvider}
                    onChange={(e) => setSrcProvider(e.target.value)}
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Playback Type</label>
                  <select
                    value={srcPlaybackType}
                    onChange={(e) => setSrcPlaybackType(e.target.value as PlaybackType)}
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  >
                    <option value="hls">HLS (.m3u8)</option>
                    <option value="mp4">Direct MP4</option>
                    <option value="embed">Authorized Embed</option>
                    <option value="external">External Service Link</option>
                    <option value="metadata_only">Metadata Only</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Tier & Availability</label>
                  <div className="flex gap-2">
                    <select
                      value={srcTier}
                      onChange={(e) => setSrcTier(e.target.value as MembershipTier)}
                      className="flex-1 px-2 py-2 bg-[#08080A] border border-white/10 rounded-lg text-xs text-white"
                    >
                      <option value="free">Free</option>
                      <option value="premium">Premium</option>
                    </select>
                    <select
                      value={srcAvailability}
                      onChange={(e) => setSrcAvailability(e.target.value as AvailabilityStatus)}
                      className="flex-1 px-2 py-2 bg-[#08080A] border border-white/10 rounded-lg text-xs text-white"
                    >
                      <option value="available">Available</option>
                      <option value="restricted">Restricted</option>
                      <option value="unavailable">Unavailable</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs text-zinc-400 mb-1">Authorized Source URL</label>
                  <input
                    type="url"
                    required
                    value={srcUrl}
                    onChange={(e) => setSrcUrl(e.target.value)}
                    placeholder="https://.../playlist.m3u8 or https://.../video.mp4"
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Quality / Subtitle VTT (optional)</label>
                  <input
                    type="text"
                    value={srcQuality}
                    onChange={(e) => setSrcQuality(e.target.value)}
                    placeholder="1080p"
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-[#E50914] hover:bg-[#F40612] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Attach Authorized Source
              </button>
            </form>

            <div className="bg-[#111115] border border-white/10 rounded-xl divide-y divide-white/10">
              {sourcesList.map((s) => (
                <div key={s.sourceId} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">
                      {s.provider} · {s.playbackType.toUpperCase()} ({s.membershipRequired})
                    </p>
                    <p className="text-xs text-zinc-400 truncate font-mono-tabular">
                      Target: {s.movieId} · {s.availability} · {s.sourceUrl}
                    </p>
                  </div>
                  <button
                    onClick={() => void deleteDoc(doc(db, 'streamingSources', s.sourceId))}
                    className="p-1.5 text-zinc-400 hover:text-[#E50914] cursor-pointer"
                    aria-label="Delete source"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* USERS & MEMBERSHIPS */}
        {tab === 'users' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-white">Registered Users & Memberships</h1>
              <p className="text-sm text-zinc-400">
                Inspect Firebase UIDs, suspend or activate accounts, and grant server-verified Premium memberships.
              </p>
            </div>

            <div className="bg-[#111115] border border-white/10 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-zinc-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">User</th>
                    <th className="px-4 py-3 font-medium">Firebase UID</th>
                    <th className="px-4 py-3 font-medium">Tier</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {usersList.map((u) => (
                    <tr key={u.uid} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <p className="font-medium text-white">{u.displayName}</p>
                        <p className="text-zinc-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-zinc-400">{u.uid}</td>
                      <td className="px-4 py-3 text-zinc-200">{u.membership}</td>
                      <td className="px-4 py-3 text-zinc-200">{u.accountStatus}</td>
                      <td className="px-4 py-3 text-zinc-200">{u.role}</td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          onClick={() =>
                            void handleUpdateUserAccount(u, {
                              membership: u.membership === 'premium' ? 'free' : 'premium',
                            })
                          }
                          className="px-2.5 py-1 bg-[#18181D] hover:bg-[#222229] text-zinc-200 rounded cursor-pointer"
                        >
                          {u.membership === 'premium' ? 'Set Free' : 'Grant Premium'}
                        </button>
                        <button
                          onClick={() =>
                            void handleUpdateUserAccount(u, {
                              accountStatus: u.accountStatus === 'active' ? 'suspended' : 'active',
                            })
                          }
                          className="px-2.5 py-1 bg-[#18181D] hover:bg-[#E50914] text-zinc-200 rounded cursor-pointer"
                        >
                          {u.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CATEGORIES & HOMEPAGE */}
        {tab === 'categories' && (
          <div className="space-y-8">
            <h1 className="text-2xl font-bold text-white">Categories & Homepage Content</h1>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!catName.trim()) return;
                const rawSlug = catName
                  .trim()
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')
                  .replace(/^-+|-+$/g, '');
                const slug = clampStr(rawSlug || `cat-${Date.now()}`, 64);
                const id = sanitizeId(`cat_${slug}`);
                try {
                  const catRef = doc(db, 'categories', id);
                  const catSnap = await getDoc(catRef);
                  if (catSnap.exists()) {
                    await updateDoc(catRef, {
                      name: clampStr(catName, 64),
                      slug,
                      displayOrder: Math.min(1000, Math.max(0, categories.length + 1)),
                    });
                  } else {
                    await setDoc(catRef, {
                      categoryId: id,
                      name: clampStr(catName, 64),
                      slug,
                      displayOrder: Math.min(1000, Math.max(0, categories.length + 1)),
                      createdAt: serverTimestamp(),
                    });
                  }
                  setCatName('');
                  showToast(catSnap.exists() ? 'Category updated.' : 'Category added.');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Failed to save category.');
                  handleFirestoreError(err, OperationType.WRITE, `categories/${id}`);
                }
              }}
              className="bg-[#111115] border border-white/10 rounded-xl p-5 flex gap-3"
            >
              <input
                type="text"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="New category name (e.g., Sci-Fi)"
                className="flex-1 px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-[#E50914] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Add Category
              </button>
            </form>

            <div className="bg-[#111115] border border-white/10 rounded-xl divide-y divide-white/10">
              {categories.map((c) => (
                <div key={c.categoryId} className="px-5 py-3 flex items-center justify-between">
                  <span className="text-sm text-white">{c.name}</span>
                  <button
                    onClick={() => void deleteDoc(doc(db, 'categories', c.categoryId))}
                    className="text-zinc-400 hover:text-[#E50914] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await setDoc(doc(db, 'settings', 'homepage'), {
                    settingId: 'homepage',
                    heroHeadline: clampStr(heroHeadline, 160),
                    heroSubheadline: clampStr(heroSubheadline, 400),
                    announcementBanner: clampStr(announcementBanner, 300),
                    showAnnouncement,
                    updatedAt: serverTimestamp(),
                  });
                  showToast('Homepage editorial settings saved.');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Failed to save homepage settings.');
                  handleFirestoreError(err, OperationType.WRITE, 'settings/homepage');
                }
              }}
              className="bg-[#111115] border border-white/10 rounded-xl p-6 space-y-4"
            >
              <h2 className="text-base font-bold text-white">Homepage Settings</h2>
              <input
                type="text"
                value={heroHeadline}
                onChange={(e) => setHeroHeadline(e.target.value)}
                placeholder="Fallback hero headline"
                className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
              />
              <textarea
                rows={2}
                value={heroSubheadline}
                onChange={(e) => setHeroSubheadline(e.target.value)}
                placeholder="Fallback hero subheadline"
                className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
              />
              <input
                type="text"
                value={announcementBanner}
                onChange={(e) => setAnnouncementBanner(e.target.value)}
                placeholder="Announcement banner text"
                className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
              />
              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAnnouncement}
                  onChange={(e) => setShowAnnouncement(e.target.checked)}
                  className="accent-[#E50914]"
                />
                Display announcement banner at top of storefront
              </label>
              <button
                type="submit"
                className="px-4 py-2 bg-[#E50914] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Save Homepage Settings
              </button>
            </form>
          </div>
        )}

        {/* NOTIFICATIONS */}
        {tab === 'notifications' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-white">Broadcast & User Notifications</h1>
              <p className="text-sm text-zinc-400">
                Send real-time release alerts, membership updates, or announcements to everyone or a specific member.
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!notifTitle.trim() || !notifMessage.trim()) return;
                try {
                  await dispatchNotification({
                    targetUid: notifTargetUid || 'all',
                    title: notifTitle,
                    message: notifMessage,
                    category: notifCategory,
                  });
                  setNotifTitle('');
                  setNotifMessage('');
                  showToast('Notification dispatched in real time.');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Failed to send notification.');
                  handleFirestoreError(err, OperationType.WRITE, 'notifications');
                }
              }}
              className="bg-[#111115] border border-white/10 rounded-xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-zinc-400 mr-1">Quick Templates:</span>
                <button
                  type="button"
                  onClick={() => {
                    setNotifCategory('release');
                    setNotifTitle('New Premiere Tonight');
                    setNotifMessage('A brand new title just dropped on XTRIO MOVIES. Stream it now in HD.');
                  }}
                  className="px-2.5 py-1 bg-[#18181D] hover:bg-[#222229] border border-white/10 text-xs text-zinc-200 rounded-md cursor-pointer"
                >
                  New Release
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNotifCategory('membership');
                    setNotifTitle('Weekend Premium Showcase');
                    setNotifMessage('Explore our latest Premium movies and series collections unlocked for Premium members.');
                  }}
                  className="px-2.5 py-1 bg-[#18181D] hover:bg-[#222229] border border-white/10 text-xs text-zinc-200 rounded-md cursor-pointer"
                >
                  Membership Perk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNotifCategory('system');
                    setNotifTitle('Platform Update');
                    setNotifMessage('Phone View and real-time notifications are now live across XTRIO MOVIES.');
                  }}
                  className="px-2.5 py-1 bg-[#18181D] hover:bg-[#222229] border border-white/10 text-xs text-zinc-200 rounded-md cursor-pointer"
                >
                  System Update
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Target Audience</label>
                  <select
                    value={notifTargetUid}
                    onChange={(e) => setNotifTargetUid(e.target.value)}
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  >
                    <option value="all">All Users (Broadcast)</option>
                    {usersList.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Category</label>
                  <select
                    value={notifCategory}
                    onChange={(e) =>
                      setNotifCategory(e.target.value as 'release' | 'membership' | 'system')
                    }
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  >
                    <option value="release">New Release</option>
                    <option value="membership">Membership</option>
                    <option value="system">System</option>
                  </select>
                </div>
              </div>
              <input
                type="text"
                required
                maxLength={140}
                placeholder="Notification title"
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
              />
              <textarea
                rows={3}
                required
                maxLength={1000}
                placeholder="Notification message"
                value={notifMessage}
                onChange={(e) => setNotifMessage(e.target.value)}
                className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-[#E50914] hover:bg-[#F40612] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Send Notification
              </button>
            </form>

            {/* Sent Notifications History */}
            <div className="bg-[#111115] border border-white/10 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">
                  Sent Notifications ({notificationsList.length})
                </h3>
              </div>
              {notificationsList.length === 0 ? (
                <p className="px-5 py-6 text-xs text-zinc-500">No notifications dispatched yet.</p>
              ) : (
                <div className="divide-y divide-white/10">
                  {notificationsList.map((n) => {
                    const meta = getNotifCategoryMeta(n.category);
                    const Icon = meta.Icon;
                    const targetUser = usersList.find((u) => u.uid === n.targetUid);
                    return (
                      <div key={n.notifId} className="px-5 py-3.5 flex items-start justify-between gap-4">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="mt-0.5 p-2 rounded-lg bg-[#18181D] border border-white/10 shrink-0">
                            <Icon className={`w-4 h-4 ${meta.accent}`} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                              <span className="font-semibold uppercase tracking-wider">{meta.label}</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                Target:{' '}
                                {n.targetUid === 'all'
                                  ? 'All Users'
                                  : targetUser
                                    ? `${targetUser.displayName} (${targetUser.email})`
                                    : n.targetUid}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{formatNotifTime(n.createdAt)}</span>
                            </div>
                            <p className="text-sm font-semibold text-white mt-0.5">{n.title}</p>
                            <p className="text-xs text-zinc-400 mt-0.5">{n.message}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void deleteDoc(doc(db, 'notifications', n.notifId))}
                          className="p-1.5 text-zinc-400 hover:text-[#E50914] shrink-0 cursor-pointer"
                          aria-label={`Delete notification ${n.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* API DIAGNOSTICS & RAPIDAPI ENDPOINT MAPPING */}
        {tab === 'diagnostics' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-white">RapidAPI Integration & Diagnostics</h1>
                <p className="text-sm text-zinc-400">
                  Secret keys stay strictly in server environment variables. Configure your subscribed RapidAPI endpoint paths below without hardcoding provider guesses.
                </p>
              </div>
              <button
                onClick={() => void refreshApiStatus()}
                className="px-3 py-2 bg-[#18181D] hover:bg-[#222229] text-xs text-white rounded-lg cursor-pointer"
              >
                Refresh Status
              </button>
            </div>

            {apiStatus && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="bg-[#111115] border border-white/10 rounded-xl p-4">
                    <p className="text-xs text-zinc-400">RAPIDAPI_KEY Secret</p>
                    <p
                      className={`text-sm font-semibold mt-1 ${
                        apiStatus.rapidApiKeyConfigured ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {apiStatus.rapidApiKeyConfigured ? 'Configured (Server)' : 'Not Set'}
                    </p>
                  </div>
                  <div className="bg-[#111115] border border-white/10 rounded-xl p-4">
                    <p className="text-xs text-zinc-400">RAPIDAPI_HOST</p>
                    <p className="text-sm font-semibold text-white mt-1 truncate">
                      {apiStatus.rapidApiHost || 'Not Set'}
                    </p>
                  </div>
                  <div className="bg-[#111115] border border-white/10 rounded-xl p-4">
                    <p className="text-xs text-zinc-400">TMDB_API_KEY Fallback</p>
                    <p className="text-sm font-semibold text-white mt-1">
                      {apiStatus.tmdbConfigured ? 'Configured (Server)' : 'Not Set'}
                    </p>
                  </div>
                  <div className="bg-[#111115] border border-white/10 rounded-xl p-4">
                    <p className="text-xs text-zinc-400">Cached Responses</p>
                    <p className="text-sm font-semibold text-white mt-1 font-mono-tabular">
                      {apiStatus.cacheEntries}
                    </p>
                  </div>
                </div>

                {!apiStatus.rapidApiKeyConfigured && (
                  <div className="bg-[#111115] border border-amber-500/35 rounded-xl p-4 text-xs text-amber-200 space-y-1">
                    <p className="font-semibold text-amber-300">
                      Server Secret Required: RAPIDAPI_KEY is not set in the server environment
                    </p>
                    <p className="text-zinc-300">
                      Open AI Studio <strong className="text-white">Settings → Secrets</strong> and add a secret named{' '}
                      <code className="text-white">RAPIDAPI_KEY</code> with your RapidAPI subscription key, then restart or refresh. Keys are never stored in browser code or Firestore.
                    </p>
                  </div>
                )}
              </div>
            )}

            <form
              onSubmit={handleSaveApiConfig}
              className="bg-[#111115] border border-white/10 rounded-xl p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="text-base font-bold text-white">Host & Endpoint Path Templates (From Your RapidAPI Docs)</h2>
                <span className="text-xs text-zinc-500">Never paste your RAPIDAPI_KEY here; keys stay in Secrets.</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void applyYouTubePreset('post_channel', true)}
                  className="px-3 py-1.5 bg-[#18181D] hover:bg-[#222229] border border-white/10 rounded-lg text-xs text-zinc-200 cursor-pointer"
                >
                  Save &amp; Use YouTube138 POST /channel/videos/
                </button>
                <button
                  type="button"
                  onClick={() => void applyYouTubePreset('get_search', true)}
                  className="px-3 py-1.5 bg-[#18181D] hover:bg-[#222229] border border-white/10 rounded-lg text-xs text-zinc-200 cursor-pointer"
                >
                  Save &amp; Use YouTube138 GET /search/ (q)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">X-RapidAPI-Host (Domain Only)</label>
                  <input
                    type="text"
                    value={rapidApiHostInput}
                    onChange={(e) => setRapidApiHostInput(e.target.value)}
                    placeholder="e.g. youtube138.p.rapidapi.com"
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Search HTTP Method</label>
                  <select
                    value={searchHttpMethod}
                    onChange={(e) => setSearchHttpMethod(e.target.value === 'POST' ? 'POST' : 'GET')}
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                  >
                    <option value="GET">GET (Query String)</option>
                    <option value="POST">POST (JSON Body)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Search / Fetch Endpoint Path</label>
                  <input
                    type="text"
                    value={searchPath}
                    onChange={(e) => setSearchPath(e.target.value)}
                    placeholder="/channel/videos/ or /search/"
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    {searchHttpMethod === 'POST' ? 'Fallback Body Key Name' : 'Search Query Param Name'}
                  </label>
                  <input
                    type="text"
                    value={searchQueryParam}
                    onChange={(e) => setSearchQueryParam(e.target.value)}
                    placeholder="q, query, or title"
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white font-mono-tabular"
                  />
                </div>
                {searchHttpMethod === 'POST' && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-zinc-400 mb-1">
                      POST JSON Body Template (use <code className="text-white">{'{{query}}'}</code> for dynamic search input)
                    </label>
                    <textarea
                      rows={2}
                      value={searchBodyTemplate}
                      onChange={(e) => setSearchBodyTemplate(e.target.value)}
                      placeholder='{"id":"{{query}}","filter":"videos_latest","cursor":"","hl":"en","gl":"US"}'
                      className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-xs text-white font-mono-tabular"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Movie / Video Details Path</label>
                  <input
                    type="text"
                    value={detailsPath}
                    onChange={(e) => setDetailsPath(e.target.value)}
                    placeholder="/video/details/?id={id}"
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Series Details Path</label>
                  <input
                    type="text"
                    value={seriesPath}
                    onChange={(e) => setSeriesPath(e.target.value)}
                    placeholder="/series/{id}"
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Episodes Path</label>
                  <input
                    type="text"
                    value={episodesPath}
                    onChange={(e) => setEpisodesPath(e.target.value)}
                    placeholder="/series/{id}/episodes"
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Streaming Sources Path</label>
                  <input
                    type="text"
                    value={sourcesPath}
                    onChange={(e) => setSourcesPath(e.target.value)}
                    placeholder="/sources/{id}"
                    className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white font-mono-tabular"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#E50914] hover:bg-[#F40612] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Save & Sync Endpoint Mappings
                </button>
              </div>
            </form>

            {/* Live RapidAPI Endpoint Tester */}
            <div className="bg-[#111115] border border-white/10 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-bold text-white">Test Live RapidAPI Endpoint</h2>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={testQueryValue}
                  onChange={(e) => setTestQueryValue(e.target.value)}
                  placeholder="Sample search query (e.g. Inception)"
                  className="flex-1 px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white"
                />
                <button
                  type="button"
                  onClick={() => void handleTestEndpoint()}
                  disabled={testingEndpoint}
                  className="px-4 py-2 bg-[#18181D] hover:bg-[#222229] border border-white/10 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {testingEndpoint ? 'Testing...' : 'Run Live API Test'}
                </button>
              </div>
              {testResult && (
                <div className="space-y-3 text-xs">
                  <p className={testResult.ok ? 'text-emerald-400' : 'text-[#E50914]'}>
                    {testResult.ok ? 'Success' : 'Error'} · HTTP {testResult.status} · {testResult.latencyMs}ms · {testResult.host}{testResult.endpoint}
                  </p>
                  {testResult.ok && testResult.normalizedPreview && testResult.normalizedPreview.length > 0 && (
                    <div className="bg-[#08080A] border border-emerald-500/30 rounded-lg p-3 space-y-1.5">
                      <p className="text-emerald-300 font-semibold">
                        Extracted {testResult.normalizedPreview.length} Normalized Item Preview(s):
                      </p>
                      <ul className="space-y-1 text-zinc-300">
                        {testResult.normalizedPreview.map((preview, idx) => (
                          <li key={`${preview.externalId}_${idx}`} className="truncate">
                            <span className="text-white font-medium">{preview.title}</span>{' '}
                            <span className="text-zinc-500 font-mono-tabular">
                              ({preview.mediaType} · id: {preview.externalId || 'none'})
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {testResult.ok && (!testResult.normalizedPreview || testResult.normalizedPreview.length === 0) && (
                    <p className="text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">
                      The endpoint returned HTTP {testResult.status} with 0 extracted items. If your API requires a different query parameter (for example <code className="text-white">q</code> instead of <code className="text-white">query</code>, or a <code className="text-white">UC...</code> Channel ID for <code className="text-white">/channel/videos/</code>), update Search Query Param Name or switch to <code className="text-white">GET /search/</code> above and re-test.
                    </p>
                  )}
                  <pre className="p-3 bg-[#08080A] border border-white/10 rounded-lg overflow-x-auto max-h-60 text-zinc-300 font-mono-tabular">
                    {JSON.stringify(testResult.rawSample, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            {/* Recent API Logs */}
            <div className="bg-[#111115] border border-white/10 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/10">
                <h2 className="text-sm font-bold text-white">Recent API Requests & Errors</h2>
              </div>
              {!apiStatus?.recentLogs.length ? (
                <p className="p-5 text-xs text-zinc-500">No backend RapidAPI/TMDB requests logged yet.</p>
              ) : (
                <div className="divide-y divide-white/10">
                  {apiStatus.recentLogs.map((log) => (
                    <div key={log.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                      <div className="min-w-0">
                        <p className="text-white font-mono-tabular truncate">
                          {log.provider} · {log.endpoint}
                        </p>
                        {log.errorMessage && (
                          <p className="text-red-300 truncate mt-0.5">{log.errorMessage}</p>
                        )}
                      </div>
                      <div className="text-right shrink-0 font-mono-tabular text-zinc-400">
                        <span className={log.status >= 400 ? 'text-[#E50914]' : 'text-emerald-400'}>
                          HTTP {log.status}
                        </span>
                        <span className="ml-3">{log.latencyMs}ms</span>
                        {log.cached && <span className="ml-2 text-zinc-500">(cached)</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
