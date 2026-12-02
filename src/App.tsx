import { useState } from 'react';
import { AppProvider, useApp } from './contexts/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar, type AppView } from './components/Navbar';
import { AuthView } from './components/AuthView';
import { UserDashboard } from './components/UserDashboard';
import { MediaDetailModal } from './components/MediaDetailModal';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { AccountPanel } from './components/AccountPanel';
import { AdminDashboard } from './components/AdminDashboard';
import type { EpisodeDoc, MovieDoc, SeriesDoc } from './types/streaming';

function XtrioShell() {
  const { authReady, firebaseUser } = useApp();
  const [activeView, setActiveView] = useState<AppView>('home');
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
        <div className="text-center space-y-2">
          <div className="font-display text-2xl font-extrabold text-white tracking-tight">
            XTRIO <span className="text-[#E50914]">MOVIES</span>
          </div>
          <p className="text-xs text-zinc-500">Connecting to Firebase...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#08080A] text-zinc-100 flex flex-col">
      <Navbar activeView={activeView} onNavigate={setActiveView} />

      <main className="flex-1">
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
            onSelectMovie={(movie) => setDetailItem({ type: 'movie', data: movie })}
            onSelectSeries={(series) => setDetailItem({ type: 'series', data: series })}
            onPlayMovie={handlePlayMovie}
            onRequireAuth={() => setActiveView('auth')}
            onOpenAdmin={() => setActiveView('admin')}
          />
        )}
      </main>

      <footer className="border-t border-white/10 py-6 px-4 sm:px-8 text-xs text-zinc-500">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>XTRIO MOVIES</span>
          <span>Authorized Streaming Platform · Free & Premium Memberships</span>
        </div>
      </footer>

      {detailItem && (
        <MediaDetailModal
          item={detailItem}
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
