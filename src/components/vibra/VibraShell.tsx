import {
  Bell,
  Bookmark,
  Compass,
  Film,
  HelpCircle,
  Home,
  MessageSquare,
  PlusSquare,
  Search,
  Settings,
  User as UserIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { VibraProfile, VibraRoute } from '../../vibra/types';
import { Avatar } from './Avatar';
import { VibraLogo } from './VibraLogo';

interface VibraShellProps {
  activeRoute: VibraRoute;
  currentProfile: VibraProfile;
  unreadNotifications: number;
  onNavigate: (route: VibraRoute) => void;
  onOpenOwnProfile: () => void;
  children: ReactNode;
}

export function VibraShell({
  activeRoute,
  currentProfile,
  unreadNotifications,
  onNavigate,
  onOpenOwnProfile,
  children,
}: VibraShellProps) {
  const navItems: Array<{
    id: VibraRoute;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'reels', label: 'Reels', icon: Film },
    { id: 'create', label: 'Create Post', icon: PlusSquare },
    { id: 'messages', label: 'Messages', icon: MessageSquare },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadNotifications,
    },
    { id: 'saved', label: 'Saved', icon: Bookmark },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'help', label: 'Help Center', icon: HelpCircle },
  ];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 dark:bg-[#05060B] text-slate-900 dark:text-slate-100">
      {/* Ambient Electric Cyan + Violet Lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -top-40 left-1/4 h-[460px] w-[580px] rounded-full bg-cyan-500/10 blur-[150px]" />
        <div className="absolute top-1/3 right-1/6 h-[440px] w-[540px] rounded-full bg-violet-600/12 blur-[150px]" />
      </div>

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-white/10 bg-white/85 dark:bg-[#080A12]/90 backdrop-blur-xl px-4 py-5 z-30">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="px-2 pb-6 text-left cursor-pointer"
        >
          <VibraLogo size="md" showTagline />
        </button>

        <nav className="flex-1 space-y-1 overflow-y-auto pr-1" aria-label="Primary">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-cyan-500/15 to-violet-600/15 border border-cyan-400/35 text-cyan-600 dark:text-cyan-300 font-semibold shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-5 w-5 shrink-0 ${
                      active ? 'text-cyan-500' : ''
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="rounded-full bg-gradient-to-r from-cyan-500 to-violet-600 px-2 py-0.5 text-[10px] font-bold text-white font-mono">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Bottom Profile Pill */}
        <button
          type="button"
          onClick={onOpenOwnProfile}
          className={`mt-4 flex items-center gap-3 rounded-2xl border p-2.5 text-left transition-colors cursor-pointer ${
            activeRoute === 'profile'
              ? 'border-cyan-400/50 bg-cyan-500/10'
              : 'border-slate-200 dark:border-white/10 hover:border-cyan-400/30'
          }`}
        >
          <Avatar
            src={currentProfile.photoURL}
            name={currentProfile.fullName}
            size="sm"
            isOnline
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
              {currentProfile.fullName}
            </div>
            <div className="text-[11px] font-mono text-cyan-500 truncate">
              @{currentProfile.username}
            </div>
          </div>
        </button>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col lg:pl-64 min-h-screen">
        {/* Top Bar (Mobile + Compact Desktop Quick Bar) */}
        <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-white/10 bg-white/85 dark:bg-[#070911]/85 backdrop-blur-xl px-4 py-2.5">
          <div className="mx-auto max-w-5xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="lg:hidden cursor-pointer"
              >
                <VibraLogo size="sm" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('explore')}
                className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 px-3.5 py-2 text-xs text-slate-500 dark:text-slate-400 hover:border-cyan-400/40 cursor-pointer min-w-[210px]"
              >
                <Search className="h-3.5 w-3.5 text-cyan-400" />
                <span>Search VIBRA users &amp; #tags...</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                aria-label="Notifications"
                className="relative rounded-xl p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <Bell className="h-5 w-5" />
                {unreadNotifications > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-cyan-400" />
                )}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('messages')}
                aria-label="Messages"
                className="rounded-xl p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer lg:hidden"
              >
                <MessageSquare className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={onOpenOwnProfile}
                aria-label="Profile"
                className="rounded-full cursor-pointer lg:hidden"
              >
                <Avatar
                  src={currentProfile.photoURL}
                  name={currentProfile.fullName}
                  size="sm"
                />
              </button>
            </div>
          </div>
        </header>

        {/* Active Route Content */}
        <main className="flex-1 pb-20 lg:pb-8">{children}</main>

        {/* Subtle Brand Footer */}
        <footer className="hidden lg:block border-t border-slate-200 dark:border-white/10 px-6 py-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="mx-auto max-w-5xl flex items-center justify-between">
            <span>VIBRA · Connect. Share. Vibe.</span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('help')}
                className="hover:text-cyan-400 cursor-pointer"
              >
                Help &amp; Safety
              </button>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="hover:text-cyan-400 cursor-pointer"
              >
                Settings
              </button>
              <a
                href="/api/project-zip"
                download="vibra-project.zip"
                className="hover:text-cyan-400"
              >
                Download Project ZIP
              </a>
            </div>
          </div>
        </footer>
      </div>

      {/* Mobile Fixed Bottom Thumb Navigation (44x44px touch targets) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#070911]/95 backdrop-blur-xl px-2 py-1"
      >
        <div className="flex items-center justify-around">
          {(
            [
              { id: 'home', label: 'Home', icon: Home },
              { id: 'explore', label: 'Explore', icon: Search },
              { id: 'create', label: 'Create', icon: PlusSquare },
              { id: 'reels', label: 'Reels', icon: Film },
              { id: 'profile', label: 'Profile', icon: UserIcon },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  item.id === 'profile'
                    ? onOpenOwnProfile()
                    : onNavigate(item.id)
                }
                aria-label={item.label}
                className={`flex min-w-[44px] min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-1 text-[10px] font-semibold cursor-pointer ${
                  active
                    ? 'text-cyan-500'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
