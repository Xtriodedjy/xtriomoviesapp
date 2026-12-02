import React, { useMemo, useState } from 'react';
import { Box, ChevronRight, Info, Layers, Play, Search as SearchIcon } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { XTRIO_ASSETS } from '../constants/assets';
import type { MovieDoc, SeriesDoc } from '../types/streaming';
import { CinemaStage3D, type Stage3DItem } from './CinemaStage3D';
import { PosterCard } from './PosterCard';

interface UserDashboardProps {
  mode: 'home' | 'movies' | 'series' | 'search' | 'mylist';
  onSelectMovie: (movie: MovieDoc) => void;
  onSelectSeries: (series: SeriesDoc) => void;
  onPlayMovie: (movie: MovieDoc) => void;
  onRequireAuth: () => void;
  onOpenAdmin?: () => void;
  phoneView?: boolean;
}

export function UserDashboard({
  mode,
  onSelectMovie,
  onSelectSeries,
  onPlayMovie,
  onRequireAuth,
  onOpenAdmin,
  phoneView = false,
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
  const [stageViewMode, setStageViewMode] = useState<'3d' | 'classic'>('3d');

  // Search state
  const [searchQuery, setSearchQuery] = useState('');

  const featuredMovies = useMemo(() => {
    const f = movies.filter((m) => m.featured);
    return f.length > 0 ? f : movies.slice(0, 3);
  }, [movies]);

  const stageItems = useMemo<Stage3DItem[]>(() => {
    const orderedMovies = [
      ...movies.filter((m) => m.featured),
      ...movies.filter((m) => !m.featured),
    ];
    const movieItems: Stage3DItem[] = orderedMovies.slice(0, 6).map((m) => ({
      id: m.movieId,
      kind: 'movie',
      title: m.title,
      description: m.description,
      genre: m.genres[0] || 'Movie',
      rating: m.rating,
      year: m.releaseDate ? m.releaseDate.slice(0, 4) : '—',
      durationLabel: m.duration > 0 ? `${m.duration}m` : undefined,
      membershipRequired: m.membershipRequired,
      posterUrl: m.posterUrl || m.backdropUrl || '',
      movie: m,
    }));

    const seriesItems: Stage3DItem[] = series.slice(0, 3).map((s) => ({
      id: s.seriesId,
      kind: 'series',
      title: s.title,
      description: s.description,
      genre: s.genres[0] || 'Series',
      rating: s.rating,
      year: s.releaseDate ? s.releaseDate.slice(0, 4) : '—',
      durationLabel: s.seasonsCount > 0 ? `${s.seasonsCount} Season${s.seasonsCount > 1 ? 's' : ''}` : undefined,
      membershipRequired: s.membershipRequired,
      posterUrl: s.posterUrl || s.backdropUrl || '',
      series: s,
    }));

    return [...movieItems, ...seriesItems].slice(0, 8);
  }, [movies, series]);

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
      <div className={`max-w-[1440px] mx-auto py-8 sm:py-10 space-y-10 ${phoneView ? 'px-4' : 'px-4 sm:px-8'}`}>
        <section>
          <h1 className="text-xl sm:text-2xl font-bold text-white mb-5">My List</h1>
          {myListFavs.length === 0 ? (
            <p className="text-sm text-zinc-500">
              No titles in My List yet. Open any movie or series and click My List to save it here.
            </p>
          ) : (
            <div
              className={
                phoneView
                  ? 'grid grid-cols-2 gap-3.5'
                  : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5'
              }
            >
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
          <h2 className="text-lg sm:text-xl font-bold text-white mb-5">Favourite Titles</h2>
          {starFavs.length === 0 ? (
            <p className="text-sm text-zinc-500">No favourite titles marked yet.</p>
          ) : (
            <div
              className={
                phoneView
                  ? 'grid grid-cols-2 gap-3.5'
                  : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5'
              }
            >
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

      {/* Home 3D Cinema Stage / Classic Hero */}
      {mode === 'home' && (
        <section className="relative w-full border-b border-white/10">
          {/* Top-right Hero View Switcher */}
          <div className="absolute top-4 right-4 sm:right-8 z-20 flex items-center gap-1 bg-[#111116]/95 border border-white/12 rounded-lg p-1 shadow-lg">
            <button
              type="button"
              onClick={() => setStageViewMode('3d')}
              className={`px-2.5 py-1 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                stageViewMode === '3d'
                  ? 'bg-[#E50914] text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              3D Stage
            </button>
            <button
              type="button"
              onClick={() => setStageViewMode('classic')}
              className={`px-2.5 py-1 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                stageViewMode === 'classic'
                  ? 'bg-[#E50914] text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Classic
            </button>
          </div>

          {stageViewMode === '3d' ? (
            <CinemaStage3D
              items={stageItems}
              activeIndex={heroIdx}
              onChangeIndex={setHeroIdx}
              compact={phoneView}
              onSelectItem={(item) => {
                if (item.movie) onSelectMovie(item.movie);
                else if (item.series) onSelectSeries(item.series);
              }}
              onPlayItem={(item) => {
                if (item.movie) onPlayMovie(item.movie);
                else if (item.series) onSelectSeries(item.series);
              }}
              emptyAction={
                !firebaseUser ? (
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="px-5 py-2.5 bg-[#E50914] hover:bg-[#F40612] text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    Sign In to Stream
                  </button>
                ) : isAdmin && onOpenAdmin ? (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="px-5 py-2.5 bg-[#E50914] hover:bg-[#F40612] text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
                  >
                    Open Admin Catalog Setup
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : null
              }
            />
          ) : (
            <div
              className={`relative w-full flex items-end overflow-hidden ${
                phoneView ? 'min-h-[420px]' : 'min-h-[440px] sm:min-h-[540px] lg:min-h-[600px]'
              }`}
            >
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
                          'Stream curated cinema and series with Free and Premium memberships in one unified platform.'}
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
            </div>
          )}
        </section>
      )}

      {/* Search Bar */}
      {mode === 'search' && (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-8 space-y-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">Search Movies & Series</h1>
            <p className="text-sm text-zinc-400 mt-1">
              Find movies, TV series, and genres across the XTRIO MOVIES catalog.
            </p>
          </div>

          <div className="relative max-w-2xl">
            <SearchIcon className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search movies, series, or genres..."
              className="w-full pl-10 pr-4 py-3 bg-[#111115] border border-white/10 rounded-lg text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#E50914]"
            />
          </div>
        </section>
      )}

      {/* Category Filter Toolbar */}
      <div className={`max-w-[1440px] mx-auto pt-6 sm:pt-8 ${phoneView ? 'px-4' : 'px-4 sm:px-8'}`}>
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
      <div className={`max-w-[1440px] mx-auto pt-6 sm:pt-8 space-y-10 sm:space-y-12 ${phoneView ? 'px-4' : 'px-4 sm:px-8'}`}>
        {/* Continue Watching */}
        {mode === 'home' && firebaseUser && watchHistory.filter((w) => !w.completed).length > 0 && (
          <section>
            <h2 className="text-lg sm:text-xl font-bold text-white mb-4">Continue Watching</h2>
            <div
              className={
                phoneView
                  ? 'flex gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2'
                  : 'flex gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2 sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 sm:gap-5 sm:overflow-visible'
              }
            >
              {watchHistory
                .filter((w) => !w.completed)
                .map((entry) => {
                  const pct =
                    entry.durationSeconds > 0
                      ? Math.round((entry.progressSeconds / entry.durationSeconds) * 100)
                      : 0;
                  const mv = movies.find((m) => m.movieId === entry.contentId);
                  return (
                    <div
                      key={entry.entryId}
                      className={phoneView ? 'w-[138px] shrink-0 snap-start' : 'w-[142px] sm:w-auto shrink-0 snap-start'}
                    >
                      <PosterCard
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
                    </div>
                  );
                })}
            </div>
          </section>
        )}

        {/* Loading Skeletons */}
        {catalogLoading ? (
          <div
            className={
              phoneView
                ? 'grid grid-cols-2 gap-3.5'
                : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5'
            }
          >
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
            {/* Movies Grid / Swipeable Phone Row */}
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
                  <div className="bg-[#111115] border border-white/10 rounded-xl p-6 sm:p-8 text-center space-y-3">
                    <p className="text-sm text-zinc-300">
                      No movies in the catalog yet.
                    </p>
                    <p className="text-xs text-zinc-500 max-w-md mx-auto">
                      Titles published to the catalog will appear here for streaming.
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
                ) : mode === 'home' ? (
                  <div
                    className={
                      phoneView
                        ? 'flex gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2'
                        : 'flex gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2 sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 sm:gap-5 sm:overflow-visible'
                    }
                  >
                    {filteredMovies.map((movie) => (
                      <div
                        key={movie.movieId}
                        className={phoneView ? 'w-[138px] shrink-0 snap-start' : 'w-[142px] sm:w-auto shrink-0 snap-start'}
                      >
                        <PosterCard
                          title={movie.title}
                          posterUrl={movie.posterUrl}
                          releaseDate={movie.releaseDate}
                          rating={movie.rating}
                          genres={movie.genres}
                          membershipRequired={movie.membershipRequired}
                          onSelect={() => onSelectMovie(movie)}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    className={
                      phoneView
                        ? 'grid grid-cols-2 gap-3.5'
                        : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5'
                    }
                  >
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
                ) : mode === 'home' ? (
                  <div
                    className={
                      phoneView
                        ? 'flex gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2'
                        : 'flex gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2 sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 sm:gap-5 sm:overflow-visible'
                    }
                  >
                    {filteredSeries.map((s) => (
                      <div
                        key={s.seriesId}
                        className={phoneView ? 'w-[138px] shrink-0 snap-start' : 'w-[142px] sm:w-auto shrink-0 snap-start'}
                      >
                        <PosterCard
                          title={s.title}
                          posterUrl={s.posterUrl}
                          releaseDate={s.releaseDate}
                          rating={s.rating}
                          genres={s.genres}
                          membershipRequired={s.membershipRequired}
                          onSelect={() => onSelectSeries(s)}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    className={
                      phoneView
                        ? 'grid grid-cols-2 gap-3.5'
                        : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5'
                    }
                  >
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
