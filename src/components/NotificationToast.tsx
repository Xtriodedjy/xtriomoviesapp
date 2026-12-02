import { useEffect } from 'react';
import { Bell, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { getNotifCategoryMeta } from './NotificationBell';

interface NotificationToastProps {
  phoneView?: boolean;
}

export function NotificationToast({ phoneView = false }: NotificationToastProps) {
  const { liveNotification, dismissLiveNotification, markNotificationRead } = useApp();

  useEffect(() => {
    if (!liveNotification) return;
    const timer = window.setTimeout(() => {
      dismissLiveNotification();
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [liveNotification, dismissLiveNotification]);

  if (!liveNotification) return null;

  const meta = getNotifCategoryMeta(liveNotification.category);
  const Icon = meta.Icon || Bell;

  return (
    <div
      role="status"
      aria-live="polite"
      className={
        phoneView
          ? 'sticky top-16 z-50 mx-3 mt-2 bg-[#14141A]/95 backdrop-blur-md border border-[#E50914]/50 rounded-xl p-3 shadow-[0_14px_40px_rgba(0,0,0,0.85)]'
          : 'fixed top-20 right-4 z-50 w-[calc(100%-2rem)] max-w-sm bg-[#14141A]/95 backdrop-blur-md border border-[#E50914]/50 rounded-xl p-3.5 shadow-[0_14px_40px_rgba(0,0,0,0.85)]'
      }
    >
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-lg bg-[#E50914]/15 border border-[#E50914]/30 shrink-0">
          <Icon className={`w-4 h-4 ${meta.accent}`} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#E50914]">
              {meta.label}
            </span>
            <button
              type="button"
              onClick={dismissLiveNotification}
              aria-label="Dismiss notification"
              className="text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs font-bold text-white mt-0.5">{liveNotification.title}</p>
          <p className="text-xs text-zinc-300 mt-0.5 line-clamp-2">{liveNotification.message}</p>
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                void markNotificationRead(liveNotification.notifId);
                dismissLiveNotification();
              }}
              className="text-[11px] font-semibold text-white hover:text-[#E50914] cursor-pointer"
            >
              Mark as read
            </button>
            <button
              type="button"
              onClick={dismissLiveNotification}
              className="text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
