import React, { useState } from 'react';
import { Bell, CheckCheck, CheckCircle2, Clock, Crown, LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { useApp } from '../contexts/AppContext';
import { clampStr, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { XTRIO_ASSETS } from '../constants/assets';
import { formatNotifTime, getNotifCategoryMeta } from './NotificationBell';

export function AccountPanel() {
  const {
    firebaseUser,
    profile,
    isAdmin,
    watchHistory,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    logout,
    refreshProfile,
  } = useApp();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [browserPermission, setBrowserPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported'
  );

  if (!firebaseUser || !profile) return null;

  const handleEnableBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await window.Notification.requestPermission();
      setBrowserPermission(perm);
    } catch {
      // Ignore permission request errors
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    setSaveMessage('');
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        displayName: clampStr(displayName, 100),
        updatedAt: serverTimestamp(),
      });
      await refreshProfile();
      setSaveMessage('Profile updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-10 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/10">
        <div className="flex items-center gap-4">
          <img
            src={profile.photoURL || XTRIO_ASSETS.emblemAvatar}
            alt={profile.displayName}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-xl object-cover border border-white/10"
          />
          <div>
            <h1 className="text-2xl font-bold text-white">{profile.displayName}</h1>
            <p className="text-sm text-zinc-400">{profile.email}</p>
            <p className="text-xs text-zinc-500 font-mono-tabular mt-1">
              Firebase UID: {profile.uid}
            </p>
          </div>
        </div>

        <button
          onClick={() => void logout()}
          className="px-4 py-2 bg-[#18181D] hover:bg-[#222229] border border-white/10 text-zinc-200 text-sm font-medium rounded-lg flex items-center gap-2 self-start sm:self-auto cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      {/* Membership & Subscription */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#111115] border border-white/10 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Crown className="w-5 h-5 text-[#E50914]" />
              Membership Plan
            </h2>
            <span className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
              {profile.membership}
            </span>
          </div>

          <p className="text-sm text-zinc-400 leading-relaxed">
            {profile.membership === 'premium'
              ? 'You have active Premium access to all authorized Free and Premium movies, series, and adaptive streams.'
              : 'You are on the Free membership tier. Free tier includes user account, catalog browsing, watch history, and authorized Free content.'}
          </p>

          <div className="pt-3 border-t border-white/10 text-xs text-zinc-400 space-y-1.5 tabular-nums">
            <div>
              Account Status:{' '}
              <span className="text-zinc-200 font-medium">{profile.accountStatus}</span>
            </div>
            <div>
              Role:{' '}
              <span className="text-zinc-200 font-medium">
                {isAdmin ? 'Administrator' : profile.role}
              </span>
            </div>
            <div>
              Subscription Expiry:{' '}
              <span className="text-zinc-200 font-medium">
                {profile.subscriptionExpiry || (profile.membership === 'premium' ? 'Active' : 'N/A (Free Plan)')}
              </span>
            </div>
          </div>

          {profile.membership !== 'premium' && (
            <div className="p-3 rounded-lg bg-[#08080A] border border-white/10 text-xs text-zinc-400">
              Membership upgrades are verified server-side. Contact an administrator or configure your payment provider credentials to activate Premium billing.
            </div>
          )}
        </div>

        {/* Account Settings */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-[#111115] border border-white/10 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <UserIcon className="w-5 h-5 text-zinc-400" />
            Account Settings
          </h2>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={100}
              className="w-full px-3 py-2 bg-[#08080A] border border-white/10 rounded-lg text-sm text-white focus:outline-none focus:border-[#E50914]"
            />
          </div>

          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>
              Email Verified: {firebaseUser.emailVerified ? 'Verified' : 'Pending Verification'}
            </span>
          </div>

          {saveMessage && (
            <p className="text-xs text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {saveMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-[#E50914] hover:bg-[#F40612] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </section>

      {/* Notifications */}
      <section className="bg-[#111115] border border-white/10 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#E50914]" />
            Notifications
            {unreadNotificationCount > 0 && (
              <span className="text-xs font-semibold text-[#E50914] tabular-nums">
                ({unreadNotificationCount} unread)
              </span>
            )}
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {browserPermission === 'default' && (
              <button
                type="button"
                onClick={() => void handleEnableBrowserAlerts()}
                className="px-3 py-1.5 bg-[#18181D] hover:bg-[#222229] border border-white/10 text-xs text-zinc-200 rounded-lg cursor-pointer"
              >
                Enable Device Alerts
              </button>
            )}
            {browserPermission === 'granted' && (
              <span className="text-xs text-emerald-400">Device Alerts Active</span>
            )}
            {unreadNotificationCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllNotificationsRead()}
                className="px-3 py-1.5 bg-[#18181D] hover:bg-[#222229] border border-white/10 text-xs text-zinc-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>
        </div>

        {notifications.length === 0 ? (
          <p className="text-sm text-zinc-500">No notifications at this time.</p>
        ) : (
          <div className="divide-y divide-white/10">
            {notifications.map((n) => {
              const meta = getNotifCategoryMeta(n.category);
              const Icon = meta.Icon;
              return (
                <div
                  key={n.notifId}
                  className={`py-3.5 flex items-start justify-between gap-4 ${
                    n.read ? 'opacity-80' : ''
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 p-2 rounded-lg bg-[#18181D] border border-white/10 shrink-0">
                      <Icon className={`w-4 h-4 ${meta.accent}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                          {meta.label}
                        </span>
                        <span className="text-[11px] text-zinc-500 tabular-nums">
                          {formatNotifTime(n.createdAt)}
                        </span>
                        {!n.read && (
                          <span className="w-2 h-2 rounded-full bg-[#E50914]" aria-label="Unread" />
                        )}
                      </div>
                      <p className="text-sm font-semibold text-white mt-0.5">{n.title}</p>
                      <p className="text-xs text-zinc-400 mt-0.5">{n.message}</p>
                    </div>
                  </div>
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => void markNotificationRead(n.notifId)}
                      className="px-3 py-1 bg-[#18181D] hover:bg-[#222229] border border-white/10 text-xs text-zinc-200 rounded-md shrink-0 cursor-pointer"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Watch History */}
      <section className="bg-[#111115] border border-white/10 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Clock className="w-5 h-5 text-zinc-400" />
          Watch History
        </h2>
        {watchHistory.length === 0 ? (
          <p className="text-sm text-zinc-500">
            Titles you watch will appear here with saved resume timestamps.
          </p>
        ) : (
          <div className="divide-y divide-white/10">
            {watchHistory.map((item) => {
              const pct =
                item.durationSeconds > 0
                  ? Math.round((item.progressSeconds / item.durationSeconds) * 100)
                  : 0;
              return (
                <div key={item.entryId} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{item.title}</p>
                    <p className="text-xs text-zinc-400 tabular-nums">
                      {item.contentType} · {Math.floor(item.progressSeconds / 60)}m{' '}
                      {item.progressSeconds % 60}s watched ({pct}%)
                    </p>
                  </div>
                  <span className="text-xs text-zinc-500">
                    {item.completed ? 'Completed' : 'In Progress'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
