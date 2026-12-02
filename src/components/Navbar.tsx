import { Menu, Monitor, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { XTRIO_ASSETS } from '../constants/assets';
import { NotificationBell } from './NotificationBell';

export type AppView =
  | 'home'
  | 'movies'
  | 'series'
  | 'search'
  | 'mylist'
  | 'account'
  | 'admin'
  | 'auth';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  phoneView?: boolean;
  onTogglePhoneView?: () => void;
}

export function Navbar({
  activeView,
  onNavigate,
  phoneView = false,
  onTogglePhoneView,
}: NavbarProps) {
  const { firebaseUser, profile, isAdmin } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { id: AppView; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'movies', label: 'Movies' },
    { id: 'series', label: 'Series' },
    { id: 'search', label: 'Search' },
    { id: 'mylist', label: 'My List' },
  ];

  if (isAdmin) {
    navItems.push({ id: 'admin', label: 'Admin' });
  }

  return (
    <header className="sticky top-0 z-40 bg-[#08080A]/90 backdrop-blur-md border-b border-white/10">
      <div
        className={`max-w-[1440px] mx-auto h-14 sm:h-16 flex items-center justify-between ${
          phoneView ? 'px-3 gap-2' : 'px-4 sm:px-8 gap-4'
        }`}
      >
        {/* Zone 1: Clean brand icon + wordmark */}
        <button
          onClick={() => onNavigate('home')}
          className={`flex items-center gap-2 font-display font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer ${
            phoneView ? 'text-base' : 'text-base sm:text-xl'
          }`}
        >
          <img
            src={XTRIO_ASSETS.appLogo}
            alt="XTRIO MOVIES logo"
            referrerPolicy="no-referrer"
            className={`rounded-lg object-cover border border-white/15 shrink-0 ${
              phoneView ? 'w-7 h-7' : 'w-7 h-7 sm:w-8 sm:h-8'
            }`}
          />
          <span>
            XTRIO <span className="text-[#E50914]">MOVIES</span>
          </span>
        </button>

        {/* Zone 2: Single-line navigation links (desktop only when not in phone view) */}
        {!phoneView && (
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onNavigate(item.id)}
                  className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer ${
                    active
                      ? 'text-white border-b-2 border-[#E50914]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        )}

        {/* Zone 3: Phone View Switch + Primary Action */}
        <div className={`flex items-center shrink-0 ${phoneView ? 'gap-1.5' : 'gap-2 sm:gap-3'}`}>
          {onTogglePhoneView && (
            <button
              type="button"
              onClick={onTogglePhoneView}
              title={phoneView ? 'Switch to Full Width View' : 'Switch to Phone View'}
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                phoneView
                  ? 'bg-[#E50914] border-[#E50914] text-white'
                  : 'bg-[#18181D] hover:bg-[#222229] text-zinc-200 border-white/10'
              }`}
            >
              {phoneView ? (
                <>
                  <Monitor className="w-3.5 h-3.5" />
                  Full View
                </>
              ) : (
                <>
                  <Smartphone className="w-3.5 h-3.5" />
                  Phone View
                </>
              )}
            </button>
          )}

          <NotificationBell
            phoneView={phoneView}
            onOpenAuth={() => onNavigate('auth')}
            onOpenAccount={() => onNavigate('account')}
          />

          {firebaseUser ? (
            <button
              onClick={() => onNavigate('account')}
              className={`font-medium bg-[#18181D] hover:bg-[#222229] text-white border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer truncate ${
                phoneView
                  ? 'px-2.5 py-1.5 text-xs max-w-[84px]'
                  : 'px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm max-w-[120px]'
              }`}
            >
              {profile?.displayName || 'Account'}
            </button>
          ) : (
            <button
              onClick={() => onNavigate('auth')}
              className="px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold bg-[#E50914] hover:bg-[#F40612] text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}

          <button
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle menu"
            className={`${phoneView ? 'inline-flex' : 'md:hidden'} p-1.5 text-zinc-300 hover:text-white cursor-pointer`}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          className={`${
            phoneView ? 'block' : 'md:hidden'
          } border-t border-white/10 bg-[#0D0D11] px-4 py-3 flex flex-wrap gap-2`}
        >
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                activeView === item.id ? 'bg-[#E50914] text-white' : 'text-zinc-300 hover:bg-white/5'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}
