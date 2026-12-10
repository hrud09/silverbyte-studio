/** @type {import('next').NextConfig} */
const PORTFOLIO_HTML_PAGES = [
  'business',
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
  images: {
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
    unoptimized: true,
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '500mb',
    },
  },
  async redirects() {
    return [
      ...['/admin/index.html', '/portfolio-admin/index.html'].map((source) => ({
        source,
        destination: '/admin/portfolio',
        permanent: false,
      })),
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
