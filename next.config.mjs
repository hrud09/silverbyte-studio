/** @type {import('next').NextConfig} */
const PORTFOLIO_HTML_PAGES = [
  'play',
  'audiox',
  'bariwala',
  'clipr',
  'fallinko',
  'gif-maker',
  'linko',
  'loaney',
  'prompter',
  'realigator',
  'triple-tiles',
  'video-downloader',
];

// Legal URLs already submitted to store consoles. These must never 404:
// Google Play re-crawls the policy URL on every review.
const LEGAL_REDIRECTS = {
  '/privacy-policy': '/legal/privacy/triple-tiles',
  '/gif-maker-privacy-policy': '/legal/privacy/gif-maker',
  '/clipr-privacy-policy': '/legal/privacy/clipr',
  '/loaney-privacy-policy': '/legal/privacy/loaney',
  '/linko-privacy-policy': '/legal/privacy/linko',
  '/nubtk-student-privacy-policy': '/legal/privacy/nubtk-student',
  '/battle-fishing-privacy-policy': '/legal/privacy/battle-fishing',
  '/terms': '/legal/terms',
  '/legal.html': '/legal',
  '/legal-doc.html': '/legal',
};

const nextConfig = {
  // Document converters for uploaded privacy policies; pdf.js must load from node_modules, not the bundle.
  serverExternalPackages: ['pdf-parse', 'pdfjs-dist', 'mammoth', 'word-extractor'],
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 2592000,
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
      },
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '500mb',
    },
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/javascript; charset=utf-8',
          },
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
        ],
      },
      {
        source: '/assets/images/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/icons/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/Common UI Assets/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/assets/css/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        source: '/assets/js/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      ...['/admin/index.html', '/portfolio-admin/index.html'].map((source) => ({
        source,
        destination: '/admin/portfolio',
        permanent: false,
      })),
      // Store pages moved under /admin/store; keep old console links working.
      ...['apps', 'releases', 'share', 'categories', 'analytics', 'settings'].flatMap((section) => [
        { source: `/admin/${section}`, destination: `/admin/store/${section}`, permanent: true },
        { source: `/admin/${section}/:path*`, destination: `/admin/store/${section}/:path*`, permanent: true },
      ]),
      {
        source: '/assets-store.html',
        destination: '/assets-store',
        permanent: true,
      },
      {
        source: '/business',
        destination: '/#business-space',
        permanent: true,
      },
      {
        source: '/business.html',
        destination: '/#business-space',
        permanent: true,
      },
      {
        source: '/portfolio-admin',
        destination: '/admin/portfolio',
        permanent: false,
      },
      ...Object.entries(LEGAL_REDIRECTS).flatMap(([source, destination]) =>
        source.endsWith('.html')
          ? [{ source, destination, permanent: true }]
          : [
              { source, destination, permanent: true },
              { source: `${source}.html`, destination, permanent: true },
            ]
      ),
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/', destination: '/api/portfolio/render/index' },
        { source: '/index.html', destination: '/api/portfolio/render/index' },
        ...PORTFOLIO_HTML_PAGES.flatMap((slug) => [
          { source: `/${slug}`, destination: `/api/portfolio/render/${slug}` },
          { source: `/${slug}.html`, destination: `/api/portfolio/render/${slug}` },
        ]),
        { source: '/legal', destination: '/api/legal/index' },
        { source: '/legal/:path*', destination: '/api/legal/:path*' },
      ],
    };
  },
};

export default nextConfig;
