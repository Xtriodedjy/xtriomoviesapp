import { useState } from 'react';
import { Bookmark, Film, Home, Search, Tv } from 'lucide-react';
import { AppProvider, useApp } from './contexts/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar, type AppView } from './components/Navbar';
import { AuthView } from './components/AuthView';
import { UserDashboard } from './components/UserDashboard';
import { MediaDetailModal } from './components/MediaDetailModal';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { AccountPanel } from './components/AccountPanel';
import { AdminDashboard } from './components/AdminDashboard';
import { NotificationToast } from './components/NotificationToast';
import { XTRIO_ASSETS } from './constants/assets';
import type { EpisodeDoc, MovieDoc, SeriesDoc } from './types/streaming';

function XtrioShell() {
  const { authReady, firebaseUser } = useApp();
  const [activeView, setActiveView] = useState<AppView>('home');
  const [phoneView, setPhoneView] = useState(false);
  const [detailItem, setDetailItem] = useState<
    { type: 'movie'; data: MovieDoc } | { type: 'series'; data: SeriesDoc } | null
  >(null);
  const [playingItem, setPlayingItem] = useState<{
    contentId: string;
    contentType: 'movie' | 'episode';
    title: string;
    posterUrl: string;
  } | null>(null);

  const handlePlayMovie = (movie: MovieDoc) => {
    if (!firebaseUser) {
      setDetailItem(null);
      setActiveView('auth');
      return;
    }
    setDetailItem(null);
    setPlayingItem({
      contentId: movie.movieId,
      contentType: 'movie',
      title: movie.title,
      posterUrl: movie.posterUrl,
    });
  };

  const handlePlayEpisode = (episode: EpisodeDoc, series: SeriesDoc) => {
    if (!firebaseUser) {
      setDetailItem(null);
      setActiveView('auth');
      return;
    }
    setDetailItem(null);
    setPlayingItem({
      contentId: episode.episodeId,
      contentType: 'episode',
      title: `${series.title} — S${episode.seasonNumber}E${episode.episodeNumber}: ${episode.title}`,
      posterUrl: episode.thumbnailUrl || series.posterUrl,
    });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#08080A] flex items-center justify-center">
        <div className="text-center space-y-3">
          <img
            src={XTRIO_ASSETS.appLogo}
            alt="XTRIO MOVIES logo"
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-2xl object-cover border border-white/15 shadow-lg mx-auto"
          />
          <div className="font-display text-2xl font-extrabold text-white tracking-tight">
            XTRIO <span className="text-[#E50914]">MOVIES</span>
          </div>
          <p className="text-xs text-zinc-500">Connecting to Firebase...</p>
        </div>
      </div>
    );
  }

  const bottomTabs: { id: AppView; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'movies', label: 'Movies', icon: Film },
    { id: 'series', label: 'Series', icon: Tv },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'mylist', label: 'My List', icon: Bookmark },
  ];

  const showMobileTabBar = activeView !== 'admin' && activeView !== 'auth';

  return (
    <div className={phoneView ? 'min-h-screen bg-[#040406] sm:py-4 flex flex-col items-center' : 'min-h-screen bg-[#08080A] flex flex-col'}>
      <div
        className={
          phoneView
            ? 'w-full max-w-[430px] flex-1 bg-[#08080A] text-zinc-100 flex flex-col sm:rounded-[30px] sm:border-[3px] sm:border-white/15 sm:shadow-[0_24px_80px_rgba(0,0,0,0.95)] overflow-x-clip relative'
            : 'min-h-screen w-full bg-[#08080A] text-zinc-100 flex flex-col'
        }
      >
        <Navbar
          activeView={activeView}
          onNavigate={setActiveView}
          phoneView={phoneView}
          onTogglePhoneView={() => setPhoneView((prev) => !prev)}
        />

        <NotificationToast phoneView={phoneView} />

        <main className={`flex-1 ${showMobileTabBar ? (phoneView ? 'pb-20' : 'pb-20 md:pb-0') : ''}`}>
          {activeView === 'auth' && <AuthView onSuccess={() => setActiveView('home')} />}
          {activeView === 'account' && (
            firebaseUser ? <AccountPanel /> : <AuthView onSuccess={() => setActiveView('account')} />
          )}
          {activeView === 'admin' && <AdminDashboard />}
          {(activeView === 'home' ||
            activeView === 'movies' ||
            activeView === 'series' ||
            activeView === 'search' ||
            activeView === 'mylist') && (
            <UserDashboard
              mode={activeView}
              phoneView={phoneView}
              onSelectMovie={(movie) => setDetailItem({ type: 'movie', data: movie })}
              onSelectSeries={(series) => setDetailItem({ type: 'series', data: series })}
              onPlayMovie={handlePlayMovie}
              onRequireAuth={() => setActiveView('auth')}
              onOpenAdmin={() => setActiveView('admin')}
            />
          )}
        </main>

        <footer
          className={`border-t border-white/10 py-6 px-4 sm:px-8 text-xs text-zinc-500 ${
            showMobileTabBar ? (phoneView ? 'mb-16' : 'mb-16 md:mb-0') : ''
          }`}
        >
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
            <span className="inline-flex items-center gap-2 font-semibold text-zinc-300">
              <img
                src={XTRIO_ASSETS.appLogo}
                alt="XTRIO MOVIES logo"
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded object-cover border border-white/15"
              />
              XTRIO MOVIES
            </span>
            <span>Authorized Streaming Platform · Free & Premium Memberships</span>
          </div>
        </footer>

        {/* Mobile App Bottom Tab Navigation */}
        {showMobileTabBar && (
          <nav
            aria-label="Mobile navigation"
            className={`${
              phoneView ? 'sticky bottom-0 flex' : 'fixed bottom-0 inset-x-0 flex md:hidden'
            } z-40 bg-[#0B0B0F]/95 backdrop-blur-md border-t border-white/10 px-2 py-1.5 items-center justify-around`}
          >
            {bottomTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveView(tab.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    isActive ? 'text-[#E50914]' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {detailItem && (
        <MediaDetailModal
          item={detailItem}
          phoneView={phoneView}
          onClose={() => setDetailItem(null)}
          onPlayMovie={handlePlayMovie}
          onPlayEpisode={handlePlayEpisode}
          onUpgradePrompt={() => {
            setDetailItem(null);
            setActiveView('account');
          }}
        />
      )}

      {playingItem && (
        <VideoPlayerModal
          contentId={playingItem.contentId}
          contentType={playingItem.contentType}
          title={playingItem.title}
          posterUrl={playingItem.posterUrl}
          phoneView={phoneView}
          onClose={() => setPlayingItem(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <XtrioShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
