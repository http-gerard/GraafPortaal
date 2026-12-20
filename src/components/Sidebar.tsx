import * as React from 'react';
import { Bell, LogOut, Menu, Search, Settings, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { cn } from '../lib/utils';
import { agencyNavItems, clientNavItems, parentTab } from './navItems';
import { EmptyState, PanelRow, focusRing } from './kit';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  viewMode: 'agency' | 'client';
  onSearch?: () => void;
}

const useSessionUser = () => {
  const [user, setUser] = React.useState({ name: 'Gebruiker', email: '' });

  React.useEffect(() => {
    const load = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) return;
      const { email = '', user_metadata: meta } = session.user;
      const fallback = email.split('@')[0];
      setUser({
        name: meta?.full_name || meta?.name || fallback.charAt(0).toUpperCase() + fallback.slice(1) || 'Gebruiker',
        email,
      });
    };
    load();
    window.addEventListener('profileUpdated', load);
    return () => window.removeEventListener('profileUpdated', load);
  }, []);

  return user;
};

const useNotifications = (enabled: boolean) => {
  const [notifications, setNotifications] = React.useState<any[]>([]);

  React.useEffect(() => {
    if (!enabled) return;
    const load = () =>
      fetch('/api/notifications')
        .then(res => res.json())
        .then(data => {
          if (data.success && data.notifications) setNotifications(data.notifications);
        })
        .catch(() => {});
    load();
    const interval = setInterval(load, 10000);
    return () => clearInterval(interval);
  }, [enabled]);

  return notifications;
};

interface NavButtonProps {
  key?: React.Key;
  icon: React.ElementType;
  label: string;
  active?: boolean;
  count?: number;
  onClick: () => void;
  expanded?: boolean;
}

const NavButton = ({ icon: Icon, label, active, count, onClick, expanded }: NavButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    aria-current={active ? 'page' : undefined}
    aria-expanded={expanded}
    className={cn(
      'flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-control px-2 text-sm font-medium transition-colors duration-150 lg:h-9',
      focusRing,
      active || expanded ? 'bg-selected text-ink' : 'text-ink-muted hover:bg-selected/60 hover:text-ink'
    )}
  >
    <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-md', active && 'bg-accent text-ink')}>
      <Icon size={16} aria-hidden />
    </span>
    <span className="truncate">{label}</span>
    {!!count && <span className="ml-auto text-xs tabular-nums text-ink-subtle">{count}</span>}
  </button>
);

export const Sidebar = ({ activeTab, setActiveTab, viewMode, onSearch }: SidebarProps) => {
  const navItems = viewMode === 'agency' ? agencyNavItems : clientNavItems;
  const currentTab = parentTab[activeTab] || activeTab;
  const user = useSessionUser();
  const notifications = useNotifications(viewMode === 'agency');
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [showNotifications, setShowNotifications] = React.useState(false);
  const notificationsRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setShowNotifications(false);
      setMenuOpen(false);
    };
    const onMouseDown = (event: MouseEvent) => {
      if (!notificationsRef.current?.contains(event.target as Node)) setShowNotifications(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, []);

  const go = (tab: string) => {
    setActiveTab(tab);
    setMenuOpen(false);
    setShowNotifications(false);
  };

  const iconButton = cn(
    'flex size-11 cursor-pointer items-center justify-center rounded-control text-ink-muted transition-colors duration-150 hover:bg-selected hover:text-ink',
    focusRing
  );

  return (
    <>
      {/* Mobiele balk */}
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-canvas px-4 lg:hidden">
        <img src="/logo.png" alt="Studio Graaf" className="h-6 object-contain" />
        <div className="-mr-2 flex">
          {onSearch && (
            <button type="button" aria-label="Zoeken" onClick={onSearch} className={iconButton}>
              <Search size={20} aria-hidden />
            </button>
          )}
          <button type="button" aria-label="Menu openen" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className={iconButton}>
            <Menu size={20} aria-hidden />
          </button>
        </div>
      </div>

      {menuOpen && <div className="fixed inset-0 z-40 bg-ink/50 lg:hidden" onClick={() => setMenuOpen(false)} />}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-72 flex-col border-r border-line bg-canvas p-3',
          'lg:sticky lg:top-0 lg:z-30 lg:flex lg:h-dvh lg:w-60 lg:shrink-0',
          menuOpen ? 'flex' : 'hidden'
        )}
      >
        <div className="mb-4 flex h-11 items-center justify-between px-1">
          <img src="/logo.png" alt="Studio Graaf" className="h-6 object-contain" />
          <button type="button" aria-label="Menu sluiten" onClick={() => setMenuOpen(false)} className={cn(iconButton, 'lg:hidden')}>
            <X size={20} aria-hidden />
          </button>
        </div>

        {onSearch && (
          <button
            type="button"
            onClick={onSearch}
            aria-keyshortcuts="Meta+K Control+K"
            className={cn(
              'mx-0.5 mb-3 hidden h-9 shrink-0 cursor-pointer items-center gap-2.5 rounded-control border border-line-strong bg-panel px-2.5 text-sm text-ink-muted transition-colors duration-150 hover:bg-hover lg:flex',
              focusRing
            )}
          >
            <Search size={16} aria-hidden />
            Zoeken
            <kbd className="ml-auto font-body text-xs text-ink-subtle">{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</kbd>
          </button>
        )}

        <nav aria-label="Hoofdmenu" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-0.5">
          {navItems.map(item => (
            <NavButton key={item.id} icon={item.icon} label={item.label} active={currentTab === item.id} onClick={() => go(item.id)} />
          ))}
        </nav>

        <div className="space-y-0.5 p-0.5 pt-3">
          {viewMode === 'agency' && <div ref={notificationsRef} className="relative">
            <NavButton
              icon={Bell}
              label="Meldingen"
              count={notifications.length}
              expanded={showNotifications}
              onClick={() => setShowNotifications(open => !open)}
            />
            {showNotifications && (
              <div className="absolute bottom-full left-0 z-50 mb-2 w-full overflow-hidden rounded-card border border-line bg-panel shadow-overlay lg:bottom-0 lg:left-full lg:mb-0 lg:ml-4 lg:w-80">
                <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Meldingen</h2>
                <div className="max-h-96 divide-y divide-line overflow-y-auto">
                  {notifications.length === 0 && <EmptyState>Je bent helemaal bij.</EmptyState>}
                  {notifications.map(notification => (
                    <PanelRow
                      key={notification.id}
                      onClick={() => (notification.targetTab ? go(notification.targetTab) : setShowNotifications(false))}
                    >
                      <span className="block text-sm font-medium">{notification.title}</span>
                      <span className="mt-0.5 block text-xs text-ink-muted">{notification.description}</span>
                      <span className="mt-1 block text-xs text-ink-subtle">{notification.time}</span>
                    </PanelRow>
                  ))}
                </div>
              </div>
            )}
          </div>}
          <NavButton icon={Settings} label="Instellingen" active={activeTab === 'settings'} onClick={() => go('settings')} />
        </div>

        <div className="mt-3 flex items-center gap-2.5 border-t border-line pl-2 pt-3">
          <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-medium text-white">
            {user.name.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-ink-subtle" title={user.email}>{user.email}</p>
          </div>
          <button type="button" aria-label="Afmelden" title="Afmelden" onClick={() => supabase.auth.signOut()} className={cn(iconButton, 'lg:size-9')}>
            <LogOut size={16} aria-hidden />
          </button>
        </div>
      </aside>
    </>
  );
};
