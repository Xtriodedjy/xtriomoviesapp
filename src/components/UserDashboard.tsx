import React, { useMemo, useState } from 'react';
import { ChevronRight, Info, Play, RefreshCw, Search as SearchIcon } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { XTRIO_ASSETS } from '../constants/assets';
import { searchRapidApi } from '../lib/api';
import type { MovieDoc, RapidApiSearchResult, SeriesDoc } from '../types/streaming';
import { PosterCard } from './PosterCard';

interface UserDashboardProps {
  mode: 'home' | 'movies' | 'series' | 'search' | 'mylist';
  onSelectMovie: (movie: MovieDoc) => void;
  onSelectSeries: (series: SeriesDoc) => void;
  onPlayMovie: (movie: MovieDoc) => void;
  onRequireAuth: () => void;
  onOpenAdmin?: () => void;
}

export function UserDashboard({
  mode,
  onSelectMovie,
  onSelectSeries,
  onPlayMovie,
  onRequireAuth,
  onOpenAdmin,
}: UserDashboardProps) {
  const {
    firebaseUser,
    isAdmin,
    movies,
    series,
    categories,
    watchHistory,
    favorites,
    homepageSettings,
    catalogLoading,
  } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [heroIdx, setHeroIdx] = useState(0);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [apiResults, setApiResults] = useState<RapidApiSearchResult[]>([]);
  const [apiNotice, setApiNotice] = useState('');
  const [apiError, setApiError] = useState('');
  const [searchingApi, setSearchingApi] = useState(false);

  const featuredMovies = useMemo(() => {
    const f = movies.filter((m) => m.featured);
    return f.length > 0 ? f : movies.slice(0, 3);
  }, [movies]);

  const activeHero = featuredMovies[heroIdx % Math.max(1, featuredMovies.length)] || null;

  const filteredMovies = useMemo(() => {
    let list = movies;
    if (selectedCategory !== 'all') {
      list = list.filter((m) =>
        m.genres.some((g) => g.toLowerCase() === selectedCategory.toLowerCase())
      );
    }
    if (mode === 'search' && searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.genres.some((g) => g.toLowerCase().includes(q))
      );
    }
    return list;
  }, [movies, selectedCategory, mode, searchQuery]);

  const filteredSeries = useMemo(() => {
    let list = series;
    if (selectedCategory !== 'all') {
      list = list.filter((s) =>
        s.genres.some((g) => g.toLowerCase() === selectedCategory.toLowerCase())
      );
    }
    if (mode === 'search' && searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q)
      );
    }
    return list;
  }, [series, selectedCategory, mode, searchQuery]);

  const genreTabs = useMemo(() => {
    const fromCats = categories.map((c) => c.name);
    const fromMovies = movies.flatMap((m) => m.genres);
    const fromSeries = series.flatMap((s) => s.genres);
    return Array.from(new Set([...fromCats, ...fromMovies, ...fromSeries])).slice(0, 10);
  }, [categories, movies, series]);

  const handleLiveRapidApiSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!searchQuery.trim()) return;
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }
    setSearchingApi(true);
    setApiError('');
    setApiNotice('');
    try {
      const resp = await searchRapidApi(searchQuery.trim(), 'auto', 'multi');
      setApiResults(resp.results);
      if (resp.metadataOnlyNotice) {
        setApiNotice(resp.metadataOnlyNotice);
      } else {
        setApiNotice(
          `Loaded ${resp.results.length} results via ${resp.provider} (${resp.cached ? 'cached' : 'live request'}).`
        );
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'RapidAPI search request failed.');
    } finally {
      setSearchingApi(false);
    }
  };

  // MY LIST VIEW
  if (mode === 'mylist') {
    if (!firebaseUser) {
      return (
        <div className="max-w-2xl mx-auto px-6 py-20 text-center space-y-4">
          <h1 className="text-2xl font-bold text-white">Your Personal Watchlist</h1>
          <p className="text-sm text-zinc-400">
            Sign in to save movies and series to My List, mark favourites, and sync watch history across devices.
          </p>
          <button
            onClick={onRequireAuth}
            className="px-5 py-2.5 bg-[#E50914] hover:bg-[#F40612] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Sign In to Continue
          </button>
        </div>
      );
    }

    const myListFavs = favorites.filter((f) => f.listType === 'mylist');
    const starFavs = favorites.filter((f) => f.listType === 'favorite');

    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 space-y-12">
        <section>
          <h1 className="text-2xl font-bold text-white mb-6">My List</h1>
          {myListFavs.length === 0 ? (
            <p className="text-sm text-zinc-500">
              No titles in My List yet. Open any movie or series and click My List to save it here.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
              {myListFavs.map((item) => {
                const m = movies.find((mv) => mv.movieId === item.contentId);
                const s = series.find((sr) => sr.seriesId === item.contentId);
                return (
                  <PosterCard
                    key={item.favId}
                    title={item.title}
                    posterUrl={item.posterUrl || ''}
                    releaseDate={m?.releaseDate || s?.releaseDate || ''}
                    rating={m?.rating || s?.rating || 0}
                    genres={m?.genres || s?.genres || [item.contentType]}
                    membershipRequired={m?.membershipRequired || s?.membershipRequired || 'free'}
                    onSelect={() => {
                      if (m) onSelectMovie(m);
                      else if (s) onSelectSeries(s);
                    }}
                  />
                );
              })}
            </div>
          )}
        </section>

        <section>
          <h2 className="text-xl font-bold text-white mb-6">Favourite Titles</h2>
          {starFavs.length === 0 ? (
            <p className="text-sm text-zinc-500">No favourite titles marked yet.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
              {starFavs.map((item) => {
                const m = movies.find((mv) => mv.movieId === item.contentId);
                const s = series.find((sr) => sr.seriesId === item.contentId);
                return (
                  <PosterCard
                    key={item.favId}
                    title={item.title}
                    posterUrl={item.posterUrl || ''}
                    releaseDate={m?.releaseDate || s?.releaseDate || ''}
                    rating={m?.rating || s?.rating || 0}
                    genres={m?.genres || s?.genres || [item.contentType]}
                    membershipRequired={m?.membershipRequired || s?.membershipRequired || 'free'}
                    onSelect={() => {
                      if (m) onSelectMovie(m);
                      else if (s) onSelectSeries(s);
                    }}
                  />
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="pb-16">
      {/* Announcement Banner (optional editorial notice) */}
      {homepageSettings?.showAnnouncement && homepageSettings.announcementBanner && (
        <div className="bg-[#141419] border-b border-white/10 px-4 py-2 text-center text-xs text-zinc-300">
          {homepageSettings.announcementBanner}
        </div>
      )}

      {/* Hero Featured Slider on Home */}
      {mode === 'home' && (
        <section className="relative w-full min-h-[520px] lg:min-h-[600px] flex items-end overflow-hidden border-b border-white/10">
          <img
            src={
              activeHero?.backdropUrl ||
              activeHero?.posterUrl ||
              (heroIdx % 2 === 0 ? XTRIO_ASSETS.heroBackdrop1 : XTRIO_ASSETS.heroBackdrop2)
            }
            alt={activeHero?.title || 'XTRIO MOVIES Featured Cinema'}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#08080A] via-[#08080A]/60 to-black/25" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#08080A]/90 via-[#08080A]/45 to-transparent" />

          <div className="relative z-10 max-w-[1440px] w-full mx-auto px-4 sm:px-8 py-12 sm:py-16">
            <div className="max-w-2xl space-y-4">
              {activeHero ? (
                <>
                  <p className="text-xs font-semibold tracking-wider text-[#E50914] uppercase">
                    Featured · {activeHero.membershipRequired === 'premium' ? 'Premium' : 'Free'}
                  </p>
                  <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white tracking-tight text-balance">
                    {activeHero.title}
                  </h1>
                  <p className="text-sm sm:text-base text-zinc-300 line-clamp-3 leading-relaxed">
                    {activeHero.description}
                  </p>
                  <p className="text-xs text-zinc-400 tabular-nums">
                    {activeHero.releaseDate} · {activeHero.genres.join(' · ')} · {activeHero.duration}m
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      onClick={() => onPlayMovie(activeHero)}
                      className="px-6 py-3 bg-[#E50914] hover:bg-[#F40612] text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      Watch Now
                    </button>
                    <button
                      onClick={() => onSelectMovie(activeHero)}
                      className="px-5 py-3 bg-white/10 hover:bg-white/20 text-white text-sm font-medium rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Info className="w-4 h-4" />
                      More Details
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white tracking-tight text-balance">
                    {homepageSettings?.heroHeadline || 'Authorized Streaming. Curated Cinema.'}
                  </h1>
                  <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
                    {homepageSettings?.heroSubheadline ||
                      'Connect your RapidAPI catalog, manage Free and Premium memberships, and stream authorized HLS and MP4 titles in one unified platform.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    {!firebaseUser ? (
                      <button
                        onClick={onRequireAuth}
                        className="px-6 py-3 bg-[#E50914] hover:bg-[#F40612] text-white text-sm font-semibold rounded-lg cursor-pointer"
                      >
                        Sign In to Stream
                      </button>
                    ) : isAdmin && onOpenAdmin ? (
                      <button
                        onClick={onOpenAdmin}
                        className="px-6 py-3 bg-[#E50914] hover:bg-[#F40612] text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
                      >
                        Open Admin Catalog Setup
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    ) : null}
                  </div>
                </>
              )}

              {featuredMovies.length > 1 && (
                <div className="flex items-center gap-2 pt-4">
                  {featuredMovies.map((fm, idx) => (
                    <button
                      key={fm.movieId}
                      onClick={() => setHeroIdx(idx)}
                      aria-label={`Show slide ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        idx === heroIdx % featuredMovies.length
                          ? 'w-8 bg-[#E50914]'
                          : 'w-4 bg-white/30 hover:bg-white/50'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Search Bar (Search view or compact discovery) */}
      {mode === 'search' && (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-8 space-y-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">Search Catalog & RapidAPI</h1>
            <p className="text-sm text-zinc-400 mt-1">
              Search local Firestore titles or query your configured RapidAPI / TMDB backend integration.
            </p>
          </div>

          <form onSubmit={handleLiveRapidApiSearch} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <SearchIcon className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search movies, series, or genres..."
                className="w-full pl-10 pr-4 py-3 bg-[#111115] border border-white/10 rounded-lg text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <button
              type="submit"
              disabled={searchingApi || !searchQuery.trim()}
              className="px-5 py-3 bg-[#E50914] hover:bg-[#F40612] text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {searchingApi ? 'Querying Provider...' : 'Query RapidAPI Backend'}
            </button>
          </form>

          {apiNotice && (
            <p className="text-xs text-zinc-400 bg-[#111115] border border-white/10 rounded-lg px-4 py-3">
              {apiNotice}
            </p>
          )}

          {apiError && (
            <div className="flex items-center justify-between gap-4 bg-[#E50914]/15 border border-[#E50914]/40 rounded-lg px-4 py-3 text-xs text-red-200">
              <span>{apiError}</span>
              <button
                onClick={() => void handleLiveRapidApiSearch()}
                className="px-3 py-1 bg-white/10 hover:bg-white/20 text-white rounded flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Retry
              </button>
            </div>
          )}

          {apiResults.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white">Live Provider Results</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
                {apiResults.map((r, i) => (
                  <PosterCard
                    key={`${r.externalId}_${i}`}
                    title={r.title}
                    posterUrl={r.posterUrl}
                    releaseDate={r.releaseDate}
                    rating={r.rating}
                    genres={r.genres}
                    membershipRequired="free"
                    onSelect={() => {
                      const existing = movies.find(
                        (m) => m.metadataProviderId === r.externalId || m.title === r.title
                      );
                      if (existing) onSelectMovie(existing);
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Category Filter Toolbar */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-8">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-[#E50914] text-white'
                : 'bg-[#111115] text-zinc-400 hover:text-white border border-white/10'
            }`}
          >
            All Categories
          </button>
          {genreTabs.map((genre) => (
            <button
              key={genre}
              onClick={() => setSelectedCategory(genre)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === genre
                  ? 'bg-[#E50914] text-white'
                  : 'bg-[#111115] text-zinc-400 hover:text-white border border-white/10'
              }`}
            >
              {genre}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Rows */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-8 space-y-12">
        {/* Continue Watching */}
        {mode === 'home' && firebaseUser && watchHistory.filter((w) => !w.completed).length > 0 && (
          <section>
            <h2 className="text-lg sm:text-xl font-bold text-white mb-4">Continue Watching</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
              {watchHistory
                .filter((w) => !w.completed)
                .map((entry) => {
                  const pct =
                    entry.durationSeconds > 0
                      ? Math.round((entry.progressSeconds / entry.durationSeconds) * 100)
                      : 0;
                  const mv = movies.find((m) => m.movieId === entry.contentId);
                  return (
                    <PosterCard
                      key={entry.entryId}
                      title={entry.title}
                      posterUrl={entry.posterUrl || mv?.posterUrl || ''}
                      releaseDate={mv?.releaseDate || ''}
                      rating={mv?.rating || 0}
                      genres={mv?.genres || [entry.contentType]}
                      membershipRequired={mv?.membershipRequired || 'free'}
                      progressPercent={pct}
                      onSelect={() => {
                        if (mv) onPlayMovie(mv);
                      }}
                    />
                  );
                })}
            </div>
          </section>
        )}

        {/* Loading Skeletons */}
        {catalogLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="space-y-2.5 animate-pulse">
                <div className="aspect-[3/4] rounded-lg bg-[#141419]" />
                <div className="h-4 w-3/4 bg-[#141419] rounded" />
                <div className="h-3 w-1/2 bg-[#141419] rounded" />
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* Movies Grid / Rows */}
            {mode !== 'series' && (
              <section>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg sm:text-xl font-bold text-white">
                    {mode === 'movies' ? 'Movies Catalog' : 'Trending & Latest Movies'}
                  </h2>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    {filteredMovies.length} titles
                  </span>
                </div>

                {filteredMovies.length === 0 ? (
                  <div className="bg-[#111115] border border-white/10 rounded-xl p-8 text-center space-y-3">
                    <p className="text-sm text-zinc-300">
                      No movies in the catalog yet.
                    </p>
                    <p className="text-xs text-zinc-500 max-w-md mx-auto">
                      Administrators can import movies via RapidAPI, add titles manually, or seed authorized open-source sample streams in the Admin Control Panel.
                    </p>
                    {isAdmin && onOpenAdmin && (
                      <button
                        onClick={onOpenAdmin}
                        className="px-4 py-2 bg-[#E50914] hover:bg-[#F40612] text-white text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Go to Admin Control Panel
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
                    {filteredMovies.map((movie) => (
                      <PosterCard
                        key={movie.movieId}
                        title={movie.title}
                        posterUrl={movie.posterUrl}
                        releaseDate={movie.releaseDate}
                        rating={movie.rating}
                        genres={movie.genres}
                        membershipRequired={movie.membershipRequired}
                        onSelect={() => onSelectMovie(movie)}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* TV Series Section */}
            {mode !== 'movies' && (
              <section>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg sm:text-xl font-bold text-white">TV Series</h2>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    {filteredSeries.length} series
                  </span>
                </div>

                {filteredSeries.length === 0 ? (
                  <p className="text-sm text-zinc-500">
                    No TV series added yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
                    {filteredSeries.map((s) => (
                      <PosterCard
                        key={s.seriesId}
                        title={s.title}
                        posterUrl={s.posterUrl}
                        releaseDate={s.releaseDate}
                        rating={s.rating}
                        genres={s.genres}
                        membershipRequired={s.membershipRequired}
                        onSelect={() => onSelectSeries(s)}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
