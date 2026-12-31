'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  LayoutDashboard,
  Globe,
  Store,
  Package,
  Users,
  Wallet,
  User,
  Plus,
  Upload,
  Rocket,
  Share2,
  BarChart3,
  FolderTree,
  Settings,
  Smartphone,
  Sun,
  Moon,
  Monitor,
  ExternalLink,
  CornerDownLeft,
  Layers,
  ClipboardCheck,
} from 'lucide-react';
import { useAdminTheme } from './useAdminTheme';
import styles from './CommandPalette.module.css';

export const OPEN_PALETTE_EVENT = 'admin-command-open';

export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_PALETTE_EVENT));
}

const BASE_COMMANDS = [
  { group: 'Create', label: 'New app', href: '/admin/store/apps/new', icon: Plus, keywords: 'add create app game' },
  { group: 'Create', label: 'Publish a release', href: '/admin/store/releases', icon: Rocket, keywords: 'apk version upload build' },
  { group: 'Create', label: 'New share link', href: '/admin/store/share/new', icon: Share2, keywords: 'quick share file link' },
  { group: 'Create', label: 'Bulk import assets', href: '/admin/assets/bulk-import', icon: Upload, keywords: 'import upload zip itch csv' },
  { group: 'Navigate', label: 'Dashboard', href: '/admin', icon: LayoutDashboard },
  { group: 'Navigate', label: 'Studio Portfolio', href: '/admin/portfolio', icon: Globe, keywords: 'homepage website' },
  { group: 'Navigate', label: 'Asset Packs', href: '/admin/packs', icon: Layers, keywords: 'production sprites progress gui' },
  { group: 'Navigate', label: 'Review queue', href: '/admin/packs/review', icon: ClipboardCheck, keywords: 'packs sheets approve' },
  { group: 'Navigate', label: 'Freelancers', href: '/admin/packs/artists', icon: Users, keywords: 'artists invite assign team' },
  { group: 'Navigate', label: 'Freelancer payments', href: '/admin/packs/payments', icon: Wallet, keywords: 'owed paid bdt fee' },
  { group: 'Navigate', label: 'Mac connection', href: '/admin/packs/connect', icon: Monitor, keywords: 'sync key studio' },
  { group: 'Navigate', label: 'Store overview', href: '/admin/store', icon: Store },
  { group: 'Navigate', label: 'Apps', href: '/admin/store/apps', icon: Smartphone },
  { group: 'Navigate', label: 'Releases', href: '/admin/store/releases', icon: Rocket },
  { group: 'Navigate', label: 'Categories', href: '/admin/store/categories', icon: FolderTree },
  { group: 'Navigate', label: 'Analytics', href: '/admin/store/analytics', icon: BarChart3, keywords: 'stats downloads views' },
  { group: 'Navigate', label: 'Quick Share links', href: '/admin/store/share', icon: Share2 },
  { group: 'Navigate', label: 'Assets Store', href: '/admin/assets', icon: Package },
  { group: 'Navigate', label: 'Store settings', href: '/admin/store/settings', icon: Settings, keywords: 'config storage r2 email' },
  { group: 'Navigate', label: 'Profile', href: '/admin/profile', icon: User, keywords: 'account password' },
  { group: 'Navigate', label: 'Open storefront', href: '/appstore', icon: ExternalLink, external: true },
];

function score(cmd, q) {
  const hay = `${cmd.label} ${cmd.keywords || ''} ${cmd.group}`.toLowerCase();
  if (!q) return 1;
  if (cmd.label.toLowerCase().startsWith(q)) return 3;
  if (hay.includes(q)) return 2;
  // loose subsequence match
  let i = 0;
  for (const ch of hay) if (ch === q[i]) i++;
  return i === q.length ? 1 : 0;
}

export default function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [apps, setApps] = useState([]);
  const [, setTheme] = useAdminTheme();
  const inputRef = useRef(null);
  const listRef = useRef(null);

  // Global shortcuts: ⌘K / Ctrl+K, and "/" when not typing
  useEffect(() => {
    const show = () => {
      setQuery('');
      setActive(0);
      setOpen(true);
    };
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => {
          if (!o) {
            setQuery('');
            setActive(0);
          }
          return !o;
        });
      } else if (e.key === '/' && !typing) {
        e.preventDefault();
        show();
      }
    };
    const onOpen = show;
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  // Debounced live app search
  useEffect(() => {
    if (!open) return undefined;
    const q = query.trim();
    if (q.length < 2) return undefined;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/apps?status=ALL&limit=6&search=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const json = await res.json();
        setApps(json?.data?.apps || []);
      } catch {}
    }, 150);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query, open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const themeCmds = [
      { group: 'Appearance', label: 'Theme: Dark', icon: Moon, run: () => setTheme('dark'), keywords: 'mode' },
      { group: 'Appearance', label: 'Theme: Light', icon: Sun, run: () => setTheme('light'), keywords: 'mode' },
      { group: 'Appearance', label: 'Theme: System', icon: Monitor, run: () => setTheme('system'), keywords: 'mode auto' },
    ];
    const appCmds = (q.length < 2 ? [] : apps).map((a) => ({
      group: 'Apps',
      label: a.name,
      hint: a.status,
      href: `/admin/store/apps/${a.slug}/edit`,
      icon: Smartphone,
    }));
    const ranked = [...BASE_COMMANDS, ...themeCmds]
      .map((c) => ({ c, s: score(c, q) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.c);
    return q ? [...appCmds, ...ranked] : ranked;
  }, [query, apps, setTheme]);

  const run = (cmd) => {
    setOpen(false);
    if (cmd.run) return cmd.run();
    if (cmd.external) return window.open(cmd.href, '_blank', 'noopener');
    router.push(cmd.href);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') setOpen(false);
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && results[active]) {
      e.preventDefault();
      run(results[active]);
    }
  };

  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  return (
    <div className={styles.backdrop} onMouseDown={() => setOpen(false)}>
      <div
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className={styles.inputRow}>
          <Search size={18} className={styles.searchIcon} />
          <input
            ref={inputRef}
            className={styles.input}
            placeholder="Search pages, apps, or actions…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            aria-label="Search commands"
          />
          <kbd className={styles.kbd}>Esc</kbd>
        </div>
        <div className={styles.list} ref={listRef} role="listbox">
          {results.length === 0 && <div className={styles.empty}>No results for “{query}”</div>}
          {results.map((cmd, idx) => {
            const Icon = cmd.icon;
            const header = cmd.group !== results[idx - 1]?.group ? cmd.group : null;
            return (
              <React.Fragment key={`${cmd.group}-${cmd.label}-${idx}`}>
                {header && <div className={styles.group}>{header}</div>}
                <button
                  type="button"
                  data-idx={idx}
                  role="option"
                  aria-selected={idx === active}
                  className={`${styles.item} ${idx === active ? styles.active : ''}`}
                  onMouseMove={() => setActive(idx)}
                  onClick={() => run(cmd)}
                >
                  <span className={styles.itemIcon}>
                    <Icon size={16} />
                  </span>
                  <span className={styles.itemLabel}>{cmd.label}</span>
                  {cmd.hint && <span className={styles.hint}>{cmd.hint.toLowerCase()}</span>}
                  {idx === active && <CornerDownLeft size={14} className={styles.enter} />}
                </button>
              </React.Fragment>
            );
          })}
        </div>
        <div className={styles.footer}>
          <span><kbd className={styles.kbd}>↑</kbd><kbd className={styles.kbd}>↓</kbd> navigate</span>
          <span><kbd className={styles.kbd}>↵</kbd> open</span>
          <span><kbd className={styles.kbd}>⌘</kbd><kbd className={styles.kbd}>K</kbd> toggle</span>
        </div>
      </div>
    </div>
  );
}
