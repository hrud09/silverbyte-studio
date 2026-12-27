import { Inter, JetBrains_Mono } from 'next/font/google';
import AdminLayoutClient from './AdminLayoutClient';
import './admin-theme.css';

const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-admin-sans' });
const mono = JetBrains_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-admin-mono' });

export const metadata = {
  title: 'Admin Console',
  description: 'Manage the studio portfolio and Silver Red Store',
};

// Applies the saved admin theme before first paint (no flash).
const themeBootstrap = `(function(){try{var t=localStorage.getItem('admin.theme')||'dark';if(t==='system'){t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}document.documentElement.setAttribute('data-admin-theme',t)}catch(e){document.documentElement.setAttribute('data-admin-theme','dark')}})();`;

export default function AdminLayout({ children }) {
  return (
    <div className={`${inter.variable} ${mono.variable}`} style={{ display: 'contents' }}>
      <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      <AdminLayoutClient fontClass={`${inter.variable} ${mono.variable}`}>{children}</AdminLayoutClient>
    </div>
  );
}
