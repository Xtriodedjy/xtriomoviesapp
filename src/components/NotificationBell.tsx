import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Crown, Film, Info, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { NotificationDoc } from '../types/streaming';

interface NotificationBellProps {
  phoneView?: boolean;
  onOpenAuth: () => void;
  onOpenAccount: () => void;
}

export function formatNotifTime(ts: unknown): string {
  let ms = 0;
  if (ts && typeof ts === 'object') {
    const rec = ts as { toMillis?: () => number; seconds?: number };
    if (typeof rec.toMillis === 'function') ms = rec.toMillis();
    else if (typeof rec.seconds === 'number') ms = rec.seconds * 1000;
  }
  if (!ms) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ms).toLocaleDateString();
}

export function getNotifCategoryMeta(category: NotificationDoc['category']) {
  switch (category) {
    case 'release':
      return { label: 'New Release', Icon: Film, accent: 'text-[#E50914]' };
    case 'membership':
      return { label: 'Membership', Icon: Crown, accent: 'text-amber-400' };
    default:
      return { label: 'System', Icon: Info, accent: 'text-sky-400' };
  }
}

export function NotificationBell({
  phoneView = false,
  onOpenAuth,
  onOpenAccount,
}: NotificationBellProps) {
  const {
    firebaseUser,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApp();

  const [open, setOpen] = useState(false);
  const [browserPermission, setBrowserPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported'
  );
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleEnableBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await window.Notification.requestPermission();
      setBrowserPermission(perm);
    } catch {
      // Ignore permission request errors
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications${unreadNotificationCount > 0 ? ` (${unreadNotificationCount} unread)` : ''}`}
        aria-expanded={open}
        className={`relative p-2 rounded-lg border transition-colors cursor-pointer ${
          open
            ? 'bg-[#222229] border-white/20 text-white'
            : 'bg-[#18181D] hover:bg-[#222229] border-white/10 text-zinc-300 hover:text-white'
        }`}
      >
        <Bell className="w-4 h-4" />
        {firebaseUser && unreadNotificationCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-[#E50914] text-white text-[10px] font-bold rounded-md flex items-center justify-center tabular-nums shadow">
            {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className={
            phoneView
              ? 'fixed inset-x-3 top-16 z-50 max-w-[404px] mx-auto bg-[#111115] border border-white/15 rounded-xl shadow-[0_20px_60px_rgba(0,0,0,0.9)] overflow-hidden'
              : 'fixed sm:absolute inset-x-3 sm:inset-x-auto sm:right-0 top-16 sm:top-auto sm:mt-2 z-50 sm:w-96 bg-[#111115] border border-white/15 rounded-xl shadow-[0_20px_60px_rgba(0,0,0,0.9)] overflow-hidden'
          }
        >
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 bg-[#0D0D11]">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#E50914]" />
              <h3 className="text-sm font-bold text-white">Notifications</h3>
              {firebaseUser && unreadNotificationCount > 0 && (
                <span className="text-[11px] font-semibold text-[#E50914] tabular-nums">
                  ({unreadNotificationCount} new)
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {firebaseUser && unreadNotificationCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllNotificationsRead()}
                  className="px-2 py-1 text-[11px] font-medium text-zinc-300 hover:text-white bg-[#18181D] hover:bg-[#24242D] rounded-md flex items-center gap-1 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark all
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!firebaseUser ? (
            <div className="p-5 text-center space-y-3">
              <p className="text-xs text-zinc-400 leading-relaxed">
                Sign in to receive real-time alerts for new movie & series releases and membership updates.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenAuth();
                }}
                className="px-4 py-2 bg-[#E50914] hover:bg-[#F40612] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Sign In
              </button>
            </div>
          ) : (
            <>
              {browserPermission === 'default' && (
                <div className="px-4 py-2.5 bg-[#16161D] border-b border-white/10 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-zinc-300">
                    Enable device pop-up alerts for new drops?
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleEnableBrowserAlerts()}
                    className="px-2.5 py-1 bg-[#E50914] hover:bg-[#F40612] text-white text-[11px] font-semibold rounded-md shrink-0 cursor-pointer"
                  >
                    Enable
                  </button>
                </div>
              )}

              <div className="max-h-[340px] overflow-y-auto divide-y divide-white/10">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <p className="text-xs text-zinc-500">No notifications yet.</p>
                  </div>
                ) : (
                  notifications.slice(0, 20).map((n) => {
                    const meta = getNotifCategoryMeta(n.category);
                    const Icon = meta.Icon;
                    return (
                      <button
                        key={n.notifId}
                        type="button"
                        onClick={() => void markNotificationRead(n.notifId)}
                        className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                          n.read ? 'bg-transparent hover:bg-white/[0.02]' : 'bg-[#E50914]/[0.06] hover:bg-[#E50914]/[0.1]'
                        }`}
                      >
                        <div className="mt-0.5 p-1.5 rounded-lg bg-[#18181D] border border-white/10 shrink-0">
                          <Icon className={`w-3.5 h-3.5 ${meta.accent}`} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                              {meta.label}
                            </span>
                            <span className="text-[10px] text-zinc-500 shrink-0 tabular-nums">
                              {formatNotifTime(n.createdAt)}
                            </span>
                          </div>
                          <p
                            className={`text-xs font-semibold mt-0.5 ${
                              n.read ? 'text-zinc-300' : 'text-white'
                            }`}
                          >
                            {n.title}
                          </p>
                          <p className="text-xs text-zinc-400 mt-0.5 line-clamp-2">{n.message}</p>
                        </div>
                        {!n.read && (
                          <span
                            aria-label="Unread"
                            className="w-2 h-2 rounded-full bg-[#E50914] mt-1.5 shrink-0"
                          />
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="px-4 py-2.5 border-t border-white/10 bg-[#0D0D11] flex items-center justify-between">
                <span className="text-[11px] text-zinc-500">
                  {browserPermission === 'granted' ? 'Device alerts active' : 'Real-time inbox'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenAccount();
                  }}
                  className="text-[11px] font-medium text-zinc-300 hover:text-white cursor-pointer"
                >
                  Manage in Account
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
