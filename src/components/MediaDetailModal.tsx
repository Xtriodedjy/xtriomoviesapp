import { Bookmark, Check, Heart, Lock, Play, X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../contexts/AppContext';
import type { EpisodeDoc, MovieDoc, SeriesDoc } from '../types/streaming';

interface MediaDetailModalProps {
  item: { type: 'movie'; data: MovieDoc } | { type: 'series'; data: SeriesDoc };
  onClose: () => void;
  onPlayMovie: (movie: MovieDoc) => void;
  onPlayEpisode: (episode: EpisodeDoc, series: SeriesDoc) => void;
  onUpgradePrompt: () => void;
  phoneView?: boolean;
}

export function MediaDetailModal({
  item,
  onClose,
  onPlayMovie,
  onPlayEpisode,
  onUpgradePrompt,
  phoneView = false,
}: MediaDetailModalProps) {
  const { firebaseUser, profile, isAdmin, episodes, favorites, toggleFavorite } = useApp();
  const [selectedSeason, setSelectedSeason] = useState(1);

  const isMovie = item.type === 'movie';
  const id = isMovie ? item.data.movieId : item.data.seriesId;
  const title = item.data.title;
  const description = item.data.description;
  const backdropUrl = item.data.backdropUrl || item.data.posterUrl;
  const genres = item.data.genres || [];
  const rating = item.data.rating || 0;
  const releaseDate = item.data.releaseDate || '';
  const membershipRequired = item.data.membershipRequired;

  const userHasAccess =
    membershipRequired === 'free' || profile?.membership === 'premium' || isAdmin;

  const inMyList = favorites.some(
    (f) => f.contentId === id && f.listType === 'mylist'
  );
  const inFavorites = favorites.some(
    (f) => f.contentId === id && f.listType === 'favorite'
  );

  const seriesEpisodes = !isMovie
    ? episodes
        .filter((e) => e.seriesId === item.data.seriesId)
        .sort((a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber)
    : [];

  const availableSeasons = Array.from(new Set(seriesEpisodes.map((e) => e.seasonNumber))).sort(
    (a, b) => a - b
  );
  const seasonEpisodes = seriesEpisodes.filter((e) => e.seasonNumber === selectedSeason);

  return (
    <div
      className={`fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center overflow-y-auto ${
        phoneView ? 'p-2' : 'p-2 sm:p-4'
      }`}
    >
      <div
        className={`relative w-full bg-[#111115] border border-white/10 rounded-xl overflow-hidden ${
          phoneView ? 'max-w-[410px] my-3' : 'max-w-3xl my-4 sm:my-8'
        }`}
      >
        <button
          onClick={onClose}
          aria-label="Close details"
          className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Backdrop banner */}
        <div className="relative aspect-video w-full bg-[#08080A]">
          {backdropUrl ? (
            <img
              src={backdropUrl}
              alt={title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-[#111115] via-[#111115]/40 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {title}
            </h2>
            <p className="text-xs sm:text-sm text-zinc-300 mt-1.5 tabular-nums">
              <span>{releaseDate || 'Release N/A'}</span>
              {isMovie && item.data.duration > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{item.data.duration}m</span>
                </>
              )}
              {!isMovie && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{item.data.seasonsCount} Seasons</span>
                </>
              )}
              {rating > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{rating.toFixed(1)} / 10</span>
                </>
              )}
              <span aria-hidden="true"> · </span>
              <span className={membershipRequired === 'premium' ? 'text-[#E50914] font-semibold' : ''}>
                {membershipRequired === 'premium' ? 'Premium Tier' : 'Free Tier'}
              </span>
            </p>
          </div>
        </div>

        <div className={phoneView ? 'p-4 space-y-4' : 'p-4 sm:p-6 space-y-5 sm:space-y-6'}>
          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-3">
            {isMovie && (
              <>
                {userHasAccess ? (
                  <button
                    onClick={() => onPlayMovie(item.data)}
                    className="px-5 py-2.5 bg-[#E50914] hover:bg-[#F40612] text-white text-sm font-semibold rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    Watch Movie
                  </button>
                ) : (
                  <button
                    onClick={onUpgradePrompt}
                    className="px-5 py-2.5 bg-[#1D1D24] hover:bg-[#262630] border border-[#E50914]/60 text-white text-sm font-semibold rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Lock className="w-4 h-4 text-[#E50914]" />
                    Premium Membership Required
                  </button>
                )}
              </>
            )}

            {firebaseUser && (
              <>
                <button
                  onClick={() =>
                    void toggleFavorite(
                      id,
                      item.type,
                      'mylist',
                      title,
                      item.data.posterUrl
                    )
                  }
                  className="px-4 py-2.5 bg-[#18181D] hover:bg-[#222229] border border-white/10 text-zinc-100 text-sm font-medium rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
                >
                  {inMyList ? <Check className="w-4 h-4 text-[#E50914]" /> : <Bookmark className="w-4 h-4" />}
                  {inMyList ? 'In My List' : 'My List'}
                </button>

                <button
                  onClick={() =>
                    void toggleFavorite(
                      id,
                      item.type,
                      'favorite',
                      title,
                      item.data.posterUrl
                    )
                  }
                  className="px-4 py-2.5 bg-[#18181D] hover:bg-[#222229] border border-white/10 text-zinc-100 text-sm font-medium rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Heart className={`w-4 h-4 ${inFavorites ? 'fill-[#E50914] text-[#E50914]' : ''}`} />
                  {inFavorites ? 'Favourited' : 'Favourite'}
                </button>
              </>
            )}
          </div>

          {/* Description & Genres */}
          <div>
            <p className="text-sm text-zinc-300 leading-relaxed">
              {description || 'No description provided yet.'}
            </p>
            {genres.length > 0 && (
              <p className="text-xs text-zinc-400 mt-3">
                Genres: {genres.join(' · ')}
              </p>
            )}
          </div>

          {/* Series Episodes */}
          {!isMovie && (
            <div className="pt-4 border-t border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-base font-bold text-white">Episodes</h3>
                {availableSeasons.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-[#08080A] rounded-lg border border-white/10">
                    {availableSeasons.map((season) => (
                      <button
                        key={season}
                        onClick={() => setSelectedSeason(season)}
                        className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                          selectedSeason === season
                            ? 'bg-[#E50914] text-white'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        Season {season}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {seasonEpisodes.length === 0 ? (
                <p className="text-sm text-zinc-500 py-4">
                  No episodes attached to this series yet. Administrators can add episodes in the Admin Panel.
                </p>
              ) : (
                <div className="divide-y divide-white/10">
                  {seasonEpisodes.map((ep) => (
                    <div
                      key={ep.episodeId}
                      className="py-3 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate tabular-nums">
                          E{ep.episodeNumber}. {ep.title}
                        </p>
                        <p className="text-xs text-zinc-400 mt-0.5 line-clamp-1">
                          {ep.duration}m · {ep.membershipRequired === 'premium' ? 'Premium' : 'Free'}
                          {ep.description ? ` · ${ep.description}` : ''}
                        </p>
                      </div>
                      <button
                        onClick={() =>
                          ep.membershipRequired === 'free' ||
                          profile?.membership === 'premium' ||
                          isAdmin
                            ? onPlayEpisode(ep, item.data)
                            : onUpgradePrompt()
                        }
                        className="px-3.5 py-1.5 bg-[#18181D] hover:bg-[#E50914] text-white text-xs font-medium rounded-lg shrink-0 transition-colors cursor-pointer"
                      >
                        {ep.membershipRequired === 'premium' &&
                        profile?.membership !== 'premium' &&
                        !isAdmin
                          ? 'Premium'
                          : 'Play'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
