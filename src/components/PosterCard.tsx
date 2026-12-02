import { Film, Play } from 'lucide-react';
import React, { useRef, useState } from 'react';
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
  const cardRef = useRef<HTMLDivElement | null>(null);

  const applyTilt = (clientX: number, clientY: number, container: HTMLElement) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    const rotateY = (px - 0.5) * 20;
    const rotateX = (0.5 - py) * 20;

    el.classList.add('is-tilting');
    el.style.setProperty('--rx', `${rotateX.toFixed(2)}deg`);
    el.style.setProperty('--ry', `${rotateY.toFixed(2)}deg`);
    el.style.setProperty('--tz', '16px');
    el.style.setProperty('--sc', '1.05');
    el.style.setProperty('--sx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--sy', `${(py * 100).toFixed(1)}%`);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    applyTilt(e.clientX, e.clientY, e.currentTarget);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'touch') return;
    applyTilt(e.clientX, e.clientY, e.currentTarget);
  };

  const resetTilt = () => {
    const el = cardRef.current;
    if (!el) return;
    el.classList.remove('is-tilting');
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--tz', '0px');
    el.style.setProperty('--sc', '1');
    el.style.setProperty('--sx', '50%');
    el.style.setProperty('--sy', '35%');
  };

  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseMove={handleMouseMove}
      onMouseLeave={resetTilt}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      onBlur={resetTilt}
      className="group poster-3d-wrap text-left w-full focus:outline-none cursor-pointer"
    >
      <div
        ref={cardRef}
        className="poster-3d-card relative aspect-[3/4] w-full rounded-lg bg-[#141419] border border-white/10 group-hover:border-[#E50914]/60 group-hover:shadow-[0_22px_40px_-10px_rgba(0,0,0,0.9),0_0_26px_-6px_rgba(229,9,20,0.32)] group-focus-visible:ring-2 group-focus-visible:ring-[#E50914]"
      >
        {/* Clipped inner media plane so outer .poster-3d-card preserves true 3D child depth */}
        <div className="relative w-full h-full rounded-[7px] overflow-hidden">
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

          {/* Dynamic specular light sweep */}
          <div className="poster-3d-sheen pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200" />

          {/* Dark gradient scrim */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

          {typeof progressPercent === 'number' && progressPercent > 0 && (
            <div className="absolute bottom-0 inset-x-0 h-1 bg-white/20">
              <div
                className="h-full bg-[#E50914]"
                style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
              />
            </div>
          )}
        </div>

        {/* Elevated 3D Play trigger layer */}
        <div className="poster-3d-depth pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          <span className="w-11 h-11 rounded-full bg-[#E50914] text-white flex items-center justify-center shadow-xl">
            <Play className="w-5 h-5 fill-white ml-0.5" />
          </span>
        </div>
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
