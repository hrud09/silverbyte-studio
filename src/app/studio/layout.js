import { Inter } from 'next/font/google';
import PortalTheme from '@/components/studio/PortalTheme';
import '../admin/admin-theme.css';

const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-admin-sans' });

export const metadata = {
  title: { default: 'Freelancer studio', template: '%s | Silver Byte Studio' },
  description: 'Tasks, uploads and payments for Silver Byte Studio freelancers.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

// Sets the theme before first paint, from the device setting.
const bootstrap = `document.documentElement.setAttribute('data-admin-theme',matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')`;

export default function StudioLayout({ children }) {
  return (
    <div className={inter.variable} style={{ display: 'contents' }}>
      <script dangerouslySetInnerHTML={{ __html: bootstrap }} />
      <PortalTheme fontClass={inter.variable}>{children}</PortalTheme>
    </div>
  );
}
