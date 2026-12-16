import Link from 'next/link';
import { ArrowRight, Globe, Smartphone } from 'lucide-react';
import styles from './dashboard.module.css';

const destinations = [
  {
    href: '/admin/portfolio',
    title: 'Studio Portfolio',
    description: 'Edit the homepage and featured products.',
    icon: Globe,
    shortcuts: [
      { href: '/admin/portfolio', label: 'Homepage & products' },
      { href: '/', label: 'View site', external: true },
    ],
  },
  {
    href: '/admin/store',
    title: 'Silver Red Store',
    description: 'Manage apps, publish releases and review downloads.',
    icon: Smartphone,
    shortcuts: [
      { href: '/admin/store/apps/new', label: 'New app' },
      { href: '/admin/store/releases', label: 'Releases' },
      { href: '/admin/store/share/new', label: 'New share link' },
      { href: '/admin/store/analytics', label: 'Analytics' },
    ],
  },
];

export default function AdminDashboard() {
  return (
    <div className={styles.dashboard}>
      <h1 className={styles.welcomeTitle}>Studio dashboard</h1>
      <div className={styles.destinations}>
        {destinations.map(({ href, title, description, icon: Icon, shortcuts }) => (
          <section key={href} className={styles.destination}>
            <Link href={href} className={styles.destinationMain}>
              <Icon size={24} aria-hidden="true" />
              <h2 className={styles.cardTitle}>{title}</h2>
              <p className={styles.welcomeSubtitle}>{description}</p>
              <span className={styles.openLink}>Open <ArrowRight size={16} aria-hidden="true" /></span>
            </Link>
            <div className={styles.shortcuts}>
              {shortcuts.map((s) => (
                <Link
                  key={s.href}
                  href={s.href}
                  className={styles.shortcut}
                  {...(s.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                >
                  {s.label}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
