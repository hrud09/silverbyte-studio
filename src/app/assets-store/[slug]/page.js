import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireAuth } from '@/lib/auth';
import { getPortfolioChrome } from '@/lib/portfolioChrome';
import { getGameAssetBySlug, getRelatedGameAssets } from '@/lib/storeData';
import { PortfolioHeader, PortfolioFooter } from '@/components/store/PortfolioChrome';
import { serializeGameAsset } from '@/lib/gameAssets';
import {
  AssetGallery,
  AssetCtaButton,
  ShareAssetButton,
  MobileStickyBar,
} from './AssetDetailClient';
import styles from './page.module.css';

export const revalidate = 60;

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let val = bytes;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i++;
  }
  return `${val.toFixed(val >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

function markAssetsStoreCurrent(headerHtml) {
  if (!headerHtml) return '';
  return headerHtml
    .replace(/\s+aria-current="page"/g, '')
    .replace(
      /<a href="\/assets-store" class="nav-cta nav-cta--assets"/,
      '<a href="/assets-store" class="nav-cta nav-cta--assets" aria-current="page"'
    );
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  try {
    const raw = await getGameAssetBySlug(slug);
    if (!raw) {
      return { title: 'Asset Pack Not Found | Silverbyte Studio' };
    }
    const asset = serializeGameAsset(raw);
    const title = `${asset.title} — ${asset.priceLabel || 'Asset Pack'} | Silverbyte Studio`;
    const description =
      asset.summary ||
      `${asset.title} (${asset.category}) game development asset pack on Silverbyte Studio Assets Store.`;

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: 'website',
        images: asset.thumbnailUrl ? [{ url: asset.thumbnailUrl, alt: asset.title }] : [],
      },
      twitter: {
        card: asset.thumbnailUrl ? 'summary_large_image' : 'summary',
        title,
        description,
        images: asset.thumbnailUrl ? [asset.thumbnailUrl] : [],
      },
    };
  } catch {
    return { title: 'Assets Store | Silverbyte Studio' };
  }
}

export default async function AssetPackDetailPage({ params }) {
  const { slug } = await params;

  const raw = await getGameAssetBySlug(slug);
  if (!raw) notFound();

  if (raw.status !== 'PUBLISHED') {
    const session = await requireAuth();
    if (!session) notFound();
  }

  const asset = serializeGameAsset(raw);
  const meta = asset.itchMeta || {};
  const isPaid = asset.pricing === 'PAID';
  const isItch = /itch\.io/i.test(asset.externalUrl || '');

  // Combine gallery screenshots (fallback to thumbnail if no gallery images)
  const showcaseImages = [];
  const seenUrls = new Set();
  const addImg = (url, thumbUrl, alt, caption) => {
    if (!url || seenUrls.has(url)) return;
    seenUrls.add(url);
    showcaseImages.push({
      url,
      thumbUrl: thumbUrl || url,
      alt: alt || asset.title,
      caption: caption || '',
    });
  };
  for (const g of asset.gallery || []) {
    addImg(g.url, g.thumbUrl, g.alt, g.caption);
  }
  if (showcaseImages.length === 0 && asset.thumbnailUrl) {
    addImg(asset.thumbnailUrl, asset.thumbnailUrl, asset.title, '');
  }

  const tags = (asset.tags || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  const files = Array.isArray(meta.files) ? meta.files : [];
  const hasFiles = files.length > 0 || Boolean(asset.fileName);

  const [related, chrome] = await Promise.all([
    getRelatedGameAssets(asset.id),
    getPortfolioChrome(),
  ]);
  const headerHtml = markAssetsStoreCurrent(chrome.header);

  const ctaHref = asset.downloadUrl || asset.externalUrl || '#';
  const ctaLabel = isItch
    ? isPaid
      ? `Get on itch.io (${asset.priceLabel || 'Paid'})`
      : 'Download Free on itch.io'
    : isPaid
    ? `Get Asset (${asset.priceLabel || 'Paid'})`
    : `Download Free${asset.fileSize ? ` (${formatBytes(asset.fileSize)})` : ''}`;

  const compactCtaLabel = isItch
    ? isPaid
      ? 'Get on itch.io'
      : 'Free on itch.io'
    : isPaid
    ? 'Get Asset'
    : 'Download Free';

  const specRows = [
    { label: 'Category', value: asset.category },
    { label: 'Version', value: `v${asset.version || '1.0'}` },
    asset.license ? { label: 'License', value: asset.license } : null,
    meta.status ? { label: 'Status', value: meta.status } : null,
    meta.genre ? { label: 'Genre', value: meta.genre } : null,
    meta.madeWith ? { label: 'Made With', value: meta.madeWith } : null,
    meta.platforms ? { label: 'Platforms', value: meta.platforms } : null,
    meta.updatedDate
      ? { label: 'Updated', value: meta.updatedDate }
      : meta.releaseDate
      ? { label: 'Published', value: meta.releaseDate }
      : null,
    asset.fileSize ? { label: 'File Size', value: formatBytes(asset.fileSize) } : null,
  ].filter(Boolean);

  const quickSpecs = [
    `v${asset.version || '1.0'}`,
    asset.fileSize ? formatBytes(asset.fileSize) : null,
    asset.license || null,
    meta.platforms || null,
  ].filter(Boolean);

  const quickNavLinks = [
    showcaseImages.length > 0 ? { href: '#previews', label: 'Previews' } : null,
    meta.videoEmbedUrl ? { href: '#video', label: 'Video' } : null,
    { href: '#about', label: 'About' },
    hasFiles ? { href: '#files', label: `Files (${files.length || 1})` } : null,
    { href: '#details', label: 'Details' },
  ].filter(Boolean);

  return (
    <>
      <link rel="stylesheet" href="/assets/css/style.css?v=2.11" precedence="portfolio" />

      <div className={styles.pageWrap}>
        <PortfolioHeader html={headerHtml} />

        <main className={styles.shell}>
          {asset.status === 'DRAFT' && (
            <div className={styles.draftBanner}>
              Draft Preview — Only visible to signed-in admins. Publish it in the Admin Dashboard to
              make it public.
            </div>
          )}

          {/* Breadcrumb */}
          <nav className={styles.breadcrumb} aria-label="Breadcrumb">
            <Link href="/assets-store">Assets Store</Link>
            <span aria-hidden="true">/</span>
            <Link href={`/assets-store?category=${encodeURIComponent(asset.category)}`}>
              {asset.category}
            </Link>
            <span aria-hidden="true">/</span>
            <span className={styles.breadcrumbCurrent}>{asset.title}</span>
          </nav>

          {/* Optional Hero Banner from itch.io */}
          {asset.bannerUrl && (
            <div className={styles.topBanner}>
              <img
                src={asset.bannerUrl}
                alt={`${asset.title} banner`}
                decoding="async"
                fetchPriority="high"
              />
            </div>
          )}

          {/* Streamlined Hero Header */}
          <section className={styles.heroCard}>
            <div className={styles.heroInfo}>
              <div className={styles.heroBadges}>
                <span className={`${styles.badge} ${styles.badgeCat}`}>{asset.category}</span>
                <span
                  className={`${styles.badge} ${isPaid ? styles.badgePaid : styles.badgeFree}`}
                >
                  {asset.priceLabel || (isPaid ? 'Paid' : 'Free')}
                </span>
                {meta.salePercent > 0 && (
                  <span className={`${styles.badge} ${styles.badgeSale}`}>
                    -{meta.salePercent}% SALE
                  </span>
                )}
                {meta.ratingValue && (
                  <span className={`${styles.badge} ${styles.badgeRating}`}>
                    ★ {Number(meta.ratingValue).toFixed(1)}
                    {meta.ratingCount ? ` (${meta.ratingCount})` : ''}
                  </span>
                )}
              </div>

              <h1 className={styles.heroTitle}>{asset.title}</h1>

              {meta.authorName && (
                <p className={styles.heroAuthor}>
                  Created by{' '}
                  {meta.authorUrl ? (
                    <a href={meta.authorUrl} target="_blank" rel="noopener noreferrer">
                      {meta.authorName}
                    </a>
                  ) : (
                    <strong>{meta.authorName}</strong>
                  )}
                </p>
              )}

              {asset.summary && <p className={styles.heroSummary}>{asset.summary}</p>}

              {quickSpecs.length > 0 && (
                <div className={styles.quickSpecs} aria-label="Quick specifications">
                  {quickSpecs.map((spec) => (
                    <span key={spec} className={styles.quickSpecPill}>
                      {spec}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Quick-Jump Section Nav (especially helpful on tablet & mobile) */}
          <nav className={styles.quickNav} aria-label="Page sections">
            {quickNavLinks.map((item) => (
              <a key={item.href} href={item.href} className={styles.quickNavLink}>
                {item.label}
              </a>
            ))}
          </nav>

          {/* Main Responsive Grid using Grid Areas */}
          <div className={styles.layoutGrid}>
            {/* Area: Media (Gallery + Video) */}
            <div className={styles.mediaArea}>
              {showcaseImages.length > 0 && (
                <section id="previews" className={styles.panel}>
                  <div className={styles.panelHeader}>
                    <h2>Graphics &amp; Previews</h2>
                    <span className={styles.countPill}>
                      {showcaseImages.length} {showcaseImages.length === 1 ? 'image' : 'images'}
                    </span>
                  </div>
                  <AssetGallery images={showcaseImages} title={asset.title} />
                </section>
              )}

              {meta.videoEmbedUrl && (
                <section id="video" className={styles.panel}>
                  <div className={styles.panelHeader}>
                    <h2>Video Preview</h2>
                  </div>
                  <div className={styles.videoWrap}>
                    <iframe
                      src={meta.videoEmbedUrl}
                      title={`${asset.title} video preview`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                </section>
              )}
            </div>

            {/* Area: Action & Pricing Card (Sticky on desktop, right below media on tablet/mobile) */}
            <aside id="primary-action-card" className={styles.actionArea}>
              <div className={styles.sideCard}>
                {asset.thumbnailUrl && (
                  <div className={styles.sideCover}>
                    <img
                      src={asset.thumbnailUrl}
                      alt={asset.title}
                      decoding="async"
                      fetchPriority="high"
                    />
                  </div>
                )}

                <div className={styles.priceBox}>
                  <div className={styles.priceRow}>
                    <span className={styles.priceMain}>
                      {asset.priceLabel || (isPaid ? 'Paid' : 'Free')}
                    </span>
                    {meta.originalPrice && meta.salePercent > 0 && (
                      <span className={styles.priceStrike}>{meta.originalPrice}</span>
                    )}
                    {meta.salePercent > 0 && (
                      <span className={`${styles.badge} ${styles.badgeSale}`}>
                        -{meta.salePercent}%
                      </span>
                    )}
                  </div>
                  {!isPaid && meta.suggestedPrice && (
                    <span className={styles.priceSub}>
                      Name your own price on itch.io (suggested {meta.suggestedPrice})
                    </span>
                  )}
                </div>

                <div className={styles.actionStack}>
                  <AssetCtaButton
                    assetId={asset.id}
                    href={ctaHref}
                    label={ctaLabel}
                    isPaid={isPaid}
                    fullWidth
                  />
                  <ShareAssetButton title={asset.title} fullWidth />
                </div>

                {isItch && asset.externalUrl && (
                  <p className={styles.itchAttrib}>
                    Hosted &amp; fulfilled via{' '}
                    <a href={asset.externalUrl} target="_blank" rel="noopener noreferrer">
                      itch.io ↗
                    </a>
                  </p>
                )}
              </div>
            </aside>

            {/* Area: Description & Files */}
            <div className={styles.bodyArea}>
              <section id="about" className={styles.panel}>
                <div className={styles.panelHeader}>
                  <h2>About This Asset Pack</h2>
                </div>
                {asset.richHtml ? (
                  <div
                    className={styles.richBody}
                    dangerouslySetInnerHTML={{ __html: asset.richHtml }}
                  />
                ) : asset.details ? (
                  <div className={styles.plainBody}>{asset.details}</div>
                ) : (
                  <p className={styles.plainBody}>
                    {asset.summary || 'Explore this game development asset pack.'}
                  </p>
                )}
              </section>

              {hasFiles && (
                <section id="files" className={styles.panel}>
                  <div className={styles.panelHeader}>
                    <h2>Included Files</h2>
                    <span className={styles.countPill}>
                      {files.length > 0
                        ? `${files.length} ${files.length === 1 ? 'file' : 'files'}`
                        : '1 file'}
                    </span>
                  </div>
                  <ul className={styles.fileList}>
                    {files.length > 0 ? (
                      files.map((file, idx) => (
                        <li key={`${file.name}-${idx}`} className={styles.fileRow}>
                          <span className={styles.fileName}>{file.name}</span>
                          {file.size && <span className={styles.fileSize}>{file.size}</span>}
                        </li>
                      ))
                    ) : (
                      <li className={styles.fileRow}>
                        <span className={styles.fileName}>{asset.fileName}</span>
                        {asset.fileSize > 0 && (
                          <span className={styles.fileSize}>{formatBytes(asset.fileSize)}</span>
                        )}
                      </li>
                    )}
                  </ul>
                </section>
              )}
            </div>

            {/* Area: Pack Details & Tags (Sidebar on desktop, 2-col sub-grid on tablet, stacked on mobile) */}
            <aside id="details" className={styles.metaArea}>
              <div className={styles.sideCard}>
                <h3 className={styles.sideHeading}>Pack Details</h3>
                <dl className={styles.specList}>
                  {specRows.map((row) => (
                    <div key={row.label} className={styles.specItem}>
                      <dt>{row.label}</dt>
                      <dd>{row.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              {tags.length > 0 && (
                <div className={styles.sideCard}>
                  <h3 className={styles.sideHeading}>Tags</h3>
                  <div className={styles.tagCloud}>
                    {tags.map((tag) => (
                      <Link
                        key={tag}
                        href={`/assets-store?q=${encodeURIComponent(tag)}`}
                        className={styles.tagChip}
                      >
                        #{tag}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          </div>

          {/* Related Packs */}
          {related.length > 0 && (
            <section className={styles.relatedSection}>
              <div className={styles.relatedHeader}>
                <h2>More from the Assets Store</h2>
                <Link href="/assets-store" className={styles.relatedAllLink}>
                  Browse all packs →
                </Link>
              </div>
              <div className={styles.relatedGrid}>
                {related.map((item) => (
                  <Link
                    key={item.id}
                    href={`/assets-store/${item.slug}`}
                    className={styles.relatedCard}
                  >
                    <div className={styles.relatedMedia}>
                      {item.thumbnailUrl ? (
                        <img src={item.thumbnailUrl} alt={item.title} loading="lazy" />
                      ) : (
                        <div className={styles.relatedFallback}>Pack</div>
                      )}
                      <span
                        className={`${styles.badge} ${
                          item.pricing === 'PAID' ? styles.badgePaid : styles.badgeFree
                        }`}
                      >
                        {item.priceLabel || (item.pricing === 'PAID' ? 'Paid' : 'Free')}
                      </span>
                    </div>
                    <div className={styles.relatedBody}>
                      <span className={styles.relatedCat}>{item.category}</span>
                      <h3>{item.title}</h3>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </main>

        <MobileStickyBar
          targetId="primary-action-card"
          assetId={asset.id}
          href={ctaHref}
          label={compactCtaLabel}
          priceLabel={asset.priceLabel || (isPaid ? 'Paid' : 'Free')}
          isPaid={isPaid}
          title={asset.title}
        />

        <PortfolioFooter html={chrome.footer} />
      </div>
    </>
  );
}
