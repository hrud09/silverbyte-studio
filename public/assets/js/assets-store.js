(function () {
    'use strict';

    const CATEGORIES = ['All', '2D', '3D', 'UI', 'Plugins', 'AI Agent Skills', 'Game Templates', 'Audio', 'Shaders', 'Other'];
    const PRICING_OPTS = [
        { key: 'ALL', label: 'All' },
        { key: 'FREE', label: 'Free' },
        { key: 'PAID', label: 'Paid' },
    ];

    const root = document.getElementById('assets-store-root');
    if (!root) return;

    const params = new URLSearchParams(window.location.search);
    const initialCategory = params.get('category');
    const initialQuery = params.get('q') || '';

    const state = {
        assets: [],
        loading: true,
        category: initialCategory && CATEGORIES.includes(initialCategory) ? initialCategory : 'All',
        pricing: 'ALL',
        search: initialQuery,
        activeAsset: null,
    };

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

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

    function getFilteredAssets() {
        return state.assets.filter((item) => {
            if (state.category !== 'All' && item.category !== state.category) return false;
            if (state.pricing !== 'ALL' && item.pricing !== state.pricing) return false;
            if (state.search.trim()) {
                const q = state.search.trim().toLowerCase();
                const hay = `${item.title} ${item.summary} ${item.details} ${item.tags} ${item.category}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }

    function trackClick(id) {
        if (!id) return;
        fetch(`/api/assets-store/${encodeURIComponent(id)}`, { method: 'POST' }).catch(() => {});
    }

    function renderModal() {
        const existing = document.getElementById('as-modal-backdrop');
        if (existing) existing.remove();
        const asset = state.activeAsset;
        if (!asset) return;

        const isPaid = asset.pricing === 'PAID';
        const ctaLabel = isPaid
            ? `Get on itch.io (${asset.priceLabel || 'Paid'}) ↗`
            : `Download Free${asset.fileSize ? ` (${formatBytes(asset.fileSize)})` : ''}`;
        const href = asset.downloadUrl || asset.externalUrl || '#';
        const tags = (asset.tags || '')
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);

        const backdrop = document.createElement('div');
        backdrop.id = 'as-modal-backdrop';
        backdrop.className = 'as-modal-backdrop';
        backdrop.innerHTML = `
            <div class="as-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(asset.title)}">
                <div class="as-modal-media">
                    ${
                        asset.thumbnailUrl
                            ? `<img src="${escapeHtml(asset.thumbnailUrl)}" alt="${escapeHtml(asset.title)}">`
                            : `<svg class="as-card-fallback" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>`
                    }
                    <button type="button" class="as-modal-close" aria-label="Close">&times;</button>
                </div>
                <div class="as-modal-body">
                    <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
                        <span class="as-badge as-badge--cat">${escapeHtml(asset.category)}</span>
                        <span class="as-badge ${isPaid ? 'as-badge--paid' : 'as-badge--free'}">${escapeHtml(asset.priceLabel || (isPaid ? 'Paid' : 'Free'))}</span>
                    </div>
                    <h2 class="as-modal-title">${escapeHtml(asset.title)}</h2>
                    ${asset.summary ? `<p style="margin:0;font-weight:700;color:#533b2c;">${escapeHtml(asset.summary)}</p>` : ''}
                    ${asset.details ? `<div class="as-modal-desc">${escapeHtml(asset.details)}</div>` : ''}
                    <div class="as-modal-meta">
                        <div><strong>Version</strong>v${escapeHtml(asset.version || '1.0')}</div>
                        <div><strong>Hosting</strong>${asset.deliveryType === 'EXTERNAL_URL' ? 'itch.io / External' : 'Cloudflare R2'}</div>
                        ${asset.fileSize ? `<div><strong>File Size</strong>${escapeHtml(formatBytes(asset.fileSize))}</div>` : ''}
                        ${asset.license ? `<div><strong>License</strong>${escapeHtml(asset.license)}</div>` : ''}
                    </div>
                    ${
                        tags.length
                            ? `<div class="as-card-tags" style="margin-bottom:1.15rem;">${tags.map((t) => `<span class="as-tag">${escapeHtml(t)}</span>`).join('')}</div>`
                            : ''
                    }
                    <a
                        href="${escapeHtml(href)}"
                        class="as-cta-btn ${isPaid ? 'as-cta-btn--paid' : 'as-cta-btn--free'}"
                        target="_blank"
                        rel="noopener noreferrer"
                        id="as-modal-cta"
                    >${escapeHtml(ctaLabel)}</a>
                </div>
            </div>
        `;

        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) {
                state.activeAsset = null;
                renderModal();
            }
        });
        backdrop.querySelector('.as-modal-close').addEventListener('click', () => {
            state.activeAsset = null;
            renderModal();
        });
        const cta = backdrop.querySelector('#as-modal-cta');
        if (cta) {
            cta.addEventListener('click', () => trackClick(asset.id));
        }

        document.body.appendChild(backdrop);
    }

    function render() {
        const filtered = getFilteredAssets();
        const total = state.assets.length;

        root.innerHTML = `
            <div class="as-shell">
                <section class="as-hero">
                    <div>
                        <h1 class="as-hero-title">Assets Store</h1>
                        <p class="as-hero-sub">
                            Game development resources by Silverbyte Studio — 2D, 3D, UI packs, Plugins, AI Agent Skills &amp; Game Templates.
                        </p>
                    </div>
                    <div class="as-hero-stat">
                        ${total} ${total === 1 ? 'Asset' : 'Assets'}
                    </div>
                </section>

                <section class="as-controls" aria-label="Filter assets">
                    <div class="as-controls-row">
                        <div class="as-pills" id="as-cat-pills">
                            ${CATEGORIES.map(
                                (cat) =>
                                    `<button type="button" class="as-pill ${state.category === cat ? 'is-active' : ''}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
                            ).join('')}
                        </div>
                    </div>
                    <div class="as-controls-row">
                        <div class="as-pills" id="as-price-pills">
                            ${PRICING_OPTS.map(
                                (opt) =>
                                    `<button type="button" class="as-pill ${state.pricing === opt.key ? 'is-active' : ''}" data-price="${opt.key}">${opt.label}</button>`
                            ).join('')}
                        </div>
                        <input
                            type="search"
                            id="as-search-input"
                            class="as-search"
                            placeholder="Search assets, engines, tags..."
                            value="${escapeHtml(state.search)}"
                        />
                    </div>
                </section>

                ${
                    state.loading
                        ? `<div class="as-empty"><h2>Loading Assets Store...</h2><p>Fetching the latest game development packs.</p></div>`
                        : filtered.length === 0
                        ? `<div class="as-empty">
                                <svg class="as-empty-icon" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>
                                <h2>${total === 0 ? 'No assets published yet' : 'No matching assets'}</h2>
                                <p>${
                                    total === 0
                                        ? 'New 2D, 3D, UI, Plugins, AI Agent Skills, and Game Templates will appear here as soon as they are published.'
                                        : 'Try clearing your search or switching category and pricing filters.'
                                }</p>
                           </div>`
                        : `<div class="as-grid" id="as-grid">
                                ${filtered
                                    .map((asset) => {
                                        const isPaid = asset.pricing === 'PAID';
                                        const tags = (asset.tags || '')
                                            .split(',')
                                            .map((t) => t.trim())
                                            .filter(Boolean)
                                            .slice(0, 4);
                                        const galleryCount = Array.isArray(asset.gallery) ? asset.gallery.length : 0;
                                        const ratingVal = asset.itchMeta && asset.itchMeta.ratingValue;
                                        const pageHref = asset.pageUrl || `/assets-store/${encodeURIComponent(asset.slug)}`;
                                        return `
                                            <a class="as-card" href="${escapeHtml(pageHref)}" style="text-decoration:none;color:inherit;">
                                                <div class="as-card-media">
                                                    ${
                                                        asset.thumbnailUrl
                                                            ? `<img src="${escapeHtml(asset.thumbnailUrl)}" alt="${escapeHtml(asset.title)}" loading="lazy">`
                                                            : `<svg class="as-card-fallback" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>`
                                                    }
                                                    <div class="as-card-badges">
                                                        <span class="as-badge as-badge--cat">${escapeHtml(asset.category)}</span>
                                                        <span class="as-badge ${isPaid ? 'as-badge--paid' : 'as-badge--free'}">${escapeHtml(asset.priceLabel || (isPaid ? 'Paid' : 'Free'))}</span>
                                                    </div>
                                                </div>
                                                <div class="as-card-body">
                                                    <h3 class="as-card-title">${escapeHtml(asset.title)}</h3>
                                                    <p class="as-card-summary">${escapeHtml(asset.summary || 'View details and download options.')}</p>
                                                    ${
                                                        tags.length
                                                            ? `<div class="as-card-tags">${tags.map((t) => `<span class="as-tag">${escapeHtml(t)}</span>`).join('')}</div>`
                                                            : ''
                                                    }
                                                    <div class="as-card-footer">
                                                        <span>${ratingVal ? `★ ${Number(ratingVal).toFixed(1)}` : `v${escapeHtml(asset.version || '1.0')}`}${galleryCount > 1 ? ` · ${galleryCount} imgs` : asset.fileSize ? ` · ${escapeHtml(formatBytes(asset.fileSize))}` : ''}</span>
                                                        <span>Open Pack Page &rarr;</span>
                                                    </div>
                                                </div>
                                            </a>
                                        `;
                                    })
                                    .join('')}
                           </div>`
                }
            </div>
        `;

        root.querySelectorAll('#as-cat-pills [data-cat]').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.category = btn.getAttribute('data-cat');
                render();
            });
        });

        root.querySelectorAll('#as-price-pills [data-price]').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.pricing = btn.getAttribute('data-price');
                render();
            });
        });

        const searchEl = root.querySelector('#as-search-input');
        if (searchEl) {
            searchEl.addEventListener('input', (e) => {
                state.search = e.target.value;
                render();
                const nextInput = root.querySelector('#as-search-input');
                if (nextInput) {
                    nextInput.focus();
                    nextInput.setSelectionRange(state.search.length, state.search.length);
                }
            });
        }

        root.querySelectorAll('.as-card[data-id]').forEach((card) => {
            const open = () => {
                const id = card.getAttribute('data-id');
                state.activeAsset = state.assets.find((a) => a.id === id) || null;
                renderModal();
            };
            card.addEventListener('click', open);
            card.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    open();
                }
            });
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && state.activeAsset) {
            state.activeAsset = null;
            renderModal();
        }
    });

    render();

    fetch('/api/assets-store', { cache: 'no-store' })
        .then((res) => res.json())
        .then((json) => {
            if (json && json.success && Array.isArray(json.data)) {
                state.assets = json.data;
            }
        })
        .catch(() => {})
        .finally(() => {
            state.loading = false;
            render();
        });
})();
