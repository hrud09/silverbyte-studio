'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Smartphone, Layers, Share2, FolderTree, BarChart3, Settings } from 'lucide-react';
import styles from './storeLayout.module.css';

const TABS = [
  { label: 'Overview', href: '/admin/store', icon: LayoutDashboard, exact: true },
  { label: 'Apps', href: '/admin/store/apps', icon: Smartphone },
  { label: 'Releases', href: '/admin/store/releases', icon: Layers },
  { label: 'Quick Share', href: '/admin/store/share', icon: Share2 },
  { label: 'Categories', href: '/admin/store/categories', icon: FolderTree },
  { label: 'Analytics', href: '/admin/store/analytics', icon: BarChart3 },
  { label: 'Settings', href: '/admin/store/settings', icon: Settings },
];

export default function StoreTabs() {
  const pathname = usePathname();
  const isActive = (t) => (t.exact ? pathname === t.href : pathname === t.href || pathname.startsWith(`${t.href}/`));
  const navRef = useRef(null);

  // Keep the active tab visible when the strip scrolls horizontally (phones)
  useEffect(() => {
    const nav = navRef.current;
    const el = nav?.querySelector('[aria-current="page"]');
    if (!nav || !el || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollTo({ left: el.offsetLeft - (nav.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' });
  }, [pathname]);

  return (
    <nav ref={navRef} className={styles.tabs} aria-label="Silver Red Store sections">
      {TABS.map(({ label, href, icon: Icon, ...t }) => {
        const active = isActive({ href, ...t });
        return (
          <Link
            key={href}
            href={href}
            className={`${styles.tab} ${active ? styles.active : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            <Icon size={16} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
