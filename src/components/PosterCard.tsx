import { Film, Play } from 'lucide-react';
import { useState } from 'react';
import type { MembershipTier } from '../types/streaming';

interface PosterCardProps {
  title: string;
  posterUrl: string;
  releaseDate: string;
  rating: number;
  genres: string[];
  membershipRequired: MembershipTier;
  progressPercent?: number;
  onSelect: () => void;
}

export function PosterCard({
  title,
  posterUrl,
  releaseDate,
  rating,
  genres,
  membershipRequired,
  progressPercent,
  onSelect,
}: PosterCardProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group text-left w-full focus:outline-none cursor-pointer"
    >
      <div className="relative aspect-[3/4] w-full rounded-lg overflow-hidden bg-[#141419] border border-white/10 transition-transform duration-200 group-hover:scale-[1.02] group-focus-visible:ring-2 group-focus-visible:ring-[#E50914]">
        {posterUrl && !imgError ? (
          <img
            src={posterUrl}
            alt={title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-gradient-to-b from-[#1A1A22] to-[#0B0B0F] text-center">
            <Film className="w-8 h-8 text-zinc-600 mb-2" />
            <span className="text-xs font-medium text-zinc-400 line-clamp-2">{title}</span>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          <span className="w-11 h-11 rounded-full bg-[#E50914] text-white flex items-center justify-center shadow-lg">
            <Play className="w-5 h-5 fill-white ml-0.5" />
          </span>
        </div>

        {typeof progressPercent === 'number' && progressPercent > 0 && (
          <div className="absolute bottom-0 inset-x-0 h-1 bg-white/20">
            <div
              className="h-full bg-[#E50914]"
              style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
            />
          </div>
        )}
      </div>

      <div className="mt-2.5 px-0.5">
        <h3 className="text-sm font-semibold text-zinc-100 truncate group-hover:text-white">
          {title}
        </h3>
        <p className="text-xs text-zinc-400 mt-0.5 truncate tabular-nums">
          <span>{releaseDate ? releaseDate.slice(0, 4) : '—'}</span>
          <span aria-hidden="true"> · </span>
          <span>{genres[0] || 'Cinema'}</span>
          {rating > 0 && (
            <>
              <span aria-hidden="true"> · </span>
              <span>{rating.toFixed(1)}</span>
            </>
          )}
          <span aria-hidden="true"> · </span>
          <span className={membershipRequired === 'premium' ? 'text-[#E50914] font-medium' : ''}>
            {membershipRequired === 'premium' ? 'Premium' : 'Free'}
          </span>
        </p>
      </div>
    </button>
  );
}
