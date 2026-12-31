'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut, useSession } from 'next-auth/react';
import {
  Menu,
  Search,
  Plus,
  Bell,
  User,
  Settings,
  LogOut,
  ChevronDown,
  Download,
  TrendingUp,
  ExternalLink,
  Zap,
  Smartphone,
  Rocket,
  Share2,
  Upload,
} from 'lucide-react';
import { openCommandPalette } from './CommandPalette';

const CREATE_ITEMS = [
  { href: '/admin/store/apps/new', label: 'New app', desc: 'Add an app or game listing', icon: Smartphone },
  { href: '/admin/store/releases', label: 'Publish release', desc: 'Upload an APK / build', icon: Rocket },
  { href: '/admin/store/share/new', label: 'Share a file', desc: 'Private download link', icon: Share2 },
  { href: '/admin/assets/bulk-import', label: 'Import assets', desc: 'Bulk import game assets', icon: Upload },
];
import { formatRelativeTime } from '@/lib/utils';
import styles from './AdminHeader.module.css';

const SEGMENT_LABELS = {
  store: 'Silver Red Store',
  portfolio: 'Studio Portfolio',
  share: 'Quick Share',
  packs: 'Asset Packs',
  review: 'Review queue',
  connect: 'Mac connection',
  artists: 'Freelancers',
  payments: 'Payments',
};

export default function AdminHeader({
  onToggleMobile = () => {},
  isMobileMenuOpen = false,
  title,
  breadcrumbs = [],
}) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [hasUnread, setHasUnread] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const createRef = useRef(null);
  const userMenuRef = useRef(null);
  const notificationRef = useRef(null);

  // Close menus on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setShowUserMenu(false);
      }
      if (createRef.current && !createRef.current.contains(event.target)) {
        setShowCreate(false);
      }
      if (notificationRef.current && !notificationRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch recent system events for notifications
  useEffect(() => {
    async function loadNotifications() {
      try {
        const res = await fetch('/api/stats');
        const json = await res.json();
        if (json.success && json.data?.recentEvents) {
          setNotifications(json.data.recentEvents.slice(0, 5));
        }
      } catch {
        // Silently keep default
      }
    }
    loadNotifications();
  }, []);

  const handleToggleNotifications = () => {
    setShowNotifications(!showNotifications);
    if (!showNotifications) {
      setHasUnread(false);
    }
  };

  // Generate automatic breadcrumbs if not explicitly passed
  const getBreadcrumbs = () => {
    if (breadcrumbs && breadcrumbs.length > 0) return breadcrumbs;

    const segments = pathname.replace('/admin', '').split('/').filter(Boolean);
    if (segments.length === 0) {
      return [{ label: 'Console Dashboard' }];
    }

    const items = [{ label: 'Dashboard', href: '/admin' }];
    let pathAcc = '/admin';

    segments.forEach((seg, index) => {
      pathAcc += `/${seg}`;
      const isLast = index === segments.length - 1;
      const formatted = SEGMENT_LABELS[seg] || seg.charAt(0).toUpperCase() + seg.slice(1).replace(/[-_]/g, ' ');
      items.push({
        label: formatted,
        href: isLast ? undefined : pathAcc,
      });
    });

    return items;
  };

  const activeBreadcrumbs = getBreadcrumbs();
  const userInitial = session?.user?.name ? session.user.name.charAt(0).toUpperCase() : 'A';
  const userName = session?.user?.name || 'Administrator';
  const userEmail = session?.user?.email || 'admin@silverbytestudios.com';

  return (
    <header className={styles.header}>
      {/* Left: Mobile Toggle & Breadcrumbs */}
      <div className={styles.leftSection}>
        <button
          type="button"
          className={styles.mobileMenuToggle}
          onClick={onToggleMobile}
          aria-label={isMobileMenuOpen ? 'Close sidebar menu' : 'Open sidebar menu'}
          aria-expanded={isMobileMenuOpen}
        >
          <Menu size={20} />
        </button>

        <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
          {activeBreadcrumbs.map((crumb, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <span className={styles.breadcrumbSep}>/</span>}
              {crumb.href ? (
                <Link href={crumb.href} className={styles.breadcrumbLink}>
                  {crumb.label}
                </Link>
              ) : (
                <span className={styles.breadcrumbCurrent} title={title || crumb.label}>{title || crumb.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
      </div>

      {/* Right: Search, Quick Action, Notifications, User Profile */}
      <div className={styles.rightSection}>
        {/* Command palette trigger */}
        <button type="button" onClick={openCommandPalette} className={styles.searchTrigger} aria-label="Search (Ctrl K)">
          <Search size={15} />
          <span className={styles.searchTriggerText}>Search or jump to…</span>
          <kbd className={styles.searchKbd}>⌘K</kbd>
        </button>

        {/* Quick create menu */}
        <div ref={createRef} className={styles.userMenuContainer}>
          <button
            type="button"
            className={styles.newAppBtn}
            onClick={() => setShowCreate((s) => !s)}
            aria-expanded={showCreate}
            aria-label="Create new"
          >
            <Plus size={16} />
            <span className={styles.newAppLabel}>New</span>
          </button>
          {showCreate && (
            <div className={styles.userDropdown}>
              {CREATE_ITEMS.map(({ href, label, desc, icon: Icon }) => (
                <Link key={href} href={href} className={styles.dropdownItem} onClick={() => setShowCreate(false)}>
                  <Icon size={16} />
                  <span className={styles.createText}>
                    <span>{label}</span>
                    <small>{desc}</small>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Notification Bell */}
        <div ref={notificationRef} style={{ position: 'relative' }}>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={handleToggleNotifications}
            aria-label="Notifications"
            title="System events & activity"
          >
            <Bell size={18} />
            {hasUnread && <span className={styles.notificationBadge} />}
          </button>

          {showNotifications && (
            <div className={`${styles.userDropdown} ${styles.notificationDropdown}`}>
              <div className={styles.dropdownHeader} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className={styles.dropdownUserName}>Recent Activity</span>
                <Link href="/admin/store/analytics" style={{ fontSize: '0.75rem', color: 'var(--color-primary)' }} onClick={() => setShowNotifications(false)}>
                  View All
                </Link>
              </div>

              <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
                {notifications.length > 0 ? (
                  notifications.map((ev) => (
                    <div
                      key={ev.id}
                      style={{
                        padding: '10px 14px',
                        borderBottom: '1px solid var(--color-divider)',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 10,
                        fontSize: '0.8125rem',
                      }}
                    >
                      <div
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 6,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: ev.type === 'DOWNLOAD' ? 'var(--color-success-bg)' : 'var(--color-info-bg)',
                          color: ev.type === 'DOWNLOAD' ? 'var(--color-success)' : 'var(--color-info)',
                          flexShrink: 0,
                          marginTop: 2,
                        }}
                      >
                        {ev.type === 'DOWNLOAD' ? <Download size={13} /> : <TrendingUp size={13} />}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 500, color: 'var(--color-text)' }}>
                          <strong>{ev.app?.name || 'Store'}</strong> {ev.type === 'DOWNLOAD' ? 'download started' : 'page viewed'}
                        </div>
                        <div style={{ fontSize: '0.6875rem', color: 'var(--color-text-tertiary)', marginTop: 2 }}>
                          {formatRelativeTime(ev.createdAt)}
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div style={{ padding: '16px', fontSize: '0.8125rem', color: 'var(--color-text-secondary)', textAlign: 'center' }}>
                    All services operational. No new alerts.
                  </div>
                )}
              </div>

              <div style={{ padding: '8px 14px', backgroundColor: 'var(--color-gray-50)', borderTop: '1px solid var(--color-divider)', fontSize: '0.75rem', textAlign: 'center', color: 'var(--color-text-tertiary)' }}>
                System online • Edge CDN active
              </div>
            </div>
          )}
        </div>

        {/* User Profile Dropdown */}
        <div ref={userMenuRef} className={styles.userMenuContainer}>
          <button
            type="button"
            className={styles.userBtn}
            onClick={() => setShowUserMenu(!showUserMenu)}
            aria-expanded={showUserMenu}
          >
            <div className={styles.userAvatar}>{userInitial}</div>
            <span className={styles.userDisplayName}>{userName}</span>
            <ChevronDown size={14} color="var(--color-text-secondary)" />
          </button>

          {showUserMenu && (
            <div className={styles.userDropdown}>
              <div className={styles.dropdownHeader}>
                <div className={styles.dropdownUserName}>{userName}</div>
                <div className={styles.dropdownUserEmail}>{userEmail}</div>
              </div>

              <Link
                href="/admin/profile"
                className={styles.dropdownItem}
                onClick={() => setShowUserMenu(false)}
              >
                <User size={16} />
                <span>Profile</span>
              </Link>

              <Link
                href="/admin/store/settings"
                className={styles.dropdownItem}
                onClick={() => setShowUserMenu(false)}
              >
                <Settings size={16} />
                <span>Platform Settings</span>
              </Link>

              <Link
                href="/appstore"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.dropdownItem}
                onClick={() => setShowUserMenu(false)}
              >
                <ExternalLink size={16} />
                <span>View Storefront</span>
              </Link>

              <div style={{ height: 1, backgroundColor: 'var(--color-divider)', margin: '4px 0' }} />

              <button
                type="button"
                className={`${styles.dropdownItem} ${styles.danger}`}
                onClick={() => signOut({ callbackUrl: '/admin/login' })}
              >
                <LogOut size={16} />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
