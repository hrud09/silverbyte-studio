'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { SessionProvider } from 'next-auth/react';
import { ToastProvider } from '@/components/admin/ToastContext';
import AdminSidebar from '@/components/admin/AdminSidebar';
import AdminHeader from '@/components/admin/AdminHeader';
import styles from './adminLayout.module.css';

const MOBILE_QUERY = '(max-width: 1024px)';
const COLLAPSE_KEY = 'admin.sidebarCollapsed';

function subscribeMedia(cb) {
  const mq = window.matchMedia(MOBILE_QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

function subscribeCollapse(cb) {
  window.addEventListener('admin-sidebar-collapse', cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener('admin-sidebar-collapse', cb);
    window.removeEventListener('storage', cb);
  };
}

function readCollapse() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}

export default function AdminLayoutClient({ children }) {
  const pathname = usePathname();
  const isMobile = useSyncExternalStore(
    subscribeMedia,
    () => window.matchMedia(MOBILE_QUERY).matches,
    () => false
  );
  const isSidebarCollapsed = useSyncExternalStore(subscribeCollapse, readCollapse, () => false);

  // The drawer is tied to the route it was opened on, so navigating closes it
  const [drawerPath, setDrawerPath] = useState(null);
  const isMobileMenuOpen = isMobile && drawerPath === pathname;
  const closeDrawer = () => setDrawerPath(null);
  const toggleDrawer = () => setDrawerPath((p) => (p === pathname ? null : pathname));

  // While the drawer is open: lock page scroll and let Escape close it
  useEffect(() => {
    if (!isMobileMenuOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => e.key === 'Escape' && setDrawerPath(null);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [isMobileMenuOpen]);

  const toggleCollapse = () => {
    try {
      localStorage.setItem(COLLAPSE_KEY, readCollapse() ? '0' : '1');
    } catch {}
    window.dispatchEvent(new Event('admin-sidebar-collapse'));
  };

  // Do not wrap login page with admin shell (sidebar/header)
  if (pathname === '/admin/login') {
    return (
      <SessionProvider>
        <ToastProvider>{children}</ToastProvider>
      </SessionProvider>
    );
  }

  return (
    <SessionProvider>
      <ToastProvider>
        <div className={styles.adminShell}>
          <AdminSidebar
            // The mobile drawer always shows full labels
            isCollapsed={isSidebarCollapsed && !isMobile}
            onToggleCollapse={isMobile ? closeDrawer : toggleCollapse}
            isMobile={isMobile}
            isMobileOpen={isMobileMenuOpen}
            onCloseMobile={closeDrawer}
          />

          <div
            className={`${styles.mainArea} ${
              isSidebarCollapsed && !isMobile ? styles.collapsed : ''
            }`}
          >
            <AdminHeader
              isMobileMenuOpen={isMobileMenuOpen}
              onToggleMobile={toggleDrawer}
            />
            <main className={styles.contentContainer}>{children}</main>
          </div>
        </div>
      </ToastProvider>
    </SessionProvider>
  );
}
