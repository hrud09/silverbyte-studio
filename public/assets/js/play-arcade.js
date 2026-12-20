(function () {
    'use strict';

    const GAMES = [
        {
            slug: 'swords-and-spells',
            title: 'Swords & Spells',
            tagline: 'Forge weapons, cast elemental spells, and raid dungeons in a tactical fantasy prototype.',
            genre: 'Strategy',
            controls: 'Mouse / Touch',
            hint: 'Click to forge gear & battle through dungeon waves',
            status: 'Playable',
            desktopRecommended: false,
            thumbnail: '/assets/images/games/swords-and-spells.png',
            url: '/games/swords-and-spells/index.html',
        },
        {
            slug: 'crease',
            title: 'CREASE',
            tagline: 'Fold and crease an origami grid to align matching patterns with tactile precision.',
            genre: 'Puzzle',
            controls: 'Mouse / Touch',
            hint: 'Click or drag across the origami grid to fold',
            status: 'Playable',
            desktopRecommended: false,
            thumbnail: '/assets/images/games/crease.png',
            url: '/games/crease/index.html',
        },
        {
            slug: 'keyflow',
            title: 'KeyFlow',
            tagline: 'Dark industrial typing pipe puzzle — route power under pressure with fast, accurate keystrokes.',
            genre: 'Typing',
            controls: 'Keyboard + Mouse',
            hint: 'Type the displayed keys to route flow through pipes',
            status: 'Playable',
            desktopRecommended: true,
            thumbnail: '/assets/images/games/keyflow.png',
            url: '/games/keyflow/index.html',
        },
        {
            slug: 'over-stacked',
            title: 'Over Stacked',
            tagline: '1989 arcade overclock — stack, balance, and survive escalating retro speed tiers.',
            genre: 'Arcade',
            controls: 'Keyboard / Touch',
            hint: 'Time your drops to stack cleanly and build combos',
            status: 'Playable',
            desktopRecommended: false,
            thumbnail: '/assets/images/games/over-stacked.png',
            url: '/games/over-stacked/index.html',
        },
        {
            slug: 'revenge-of-the-pawn',
            title: 'Revenge of The Pawn',
            tagline: 'Turn the chessboard upside down as a lone pawn fighting back against the royal ranks.',
            genre: 'Strategy',
            controls: 'Mouse / Keyboard',
            hint: 'Move strategically and outmaneuver enemy pieces',
            status: 'Playable',
            desktopRecommended: false,
            thumbnail: '/assets/images/games/revenge-of-the-pawn.png',
            url: '/games/revenge-of-the-pawn/index.html',
        },
        {
            slug: 'sequence-urn',
            title: 'Sequence Urn',
            tagline: 'Isometric desert puzzle — unlock ancient urns by solving spatial sequence logic.',
            genre: 'Puzzle',
            controls: 'Mouse / Touch',
            hint: 'Click tiles and urns in the right order to clear the board',
            status: 'Playable',
            desktopRecommended: false,
            thumbnail: '/assets/images/games/sequence-urn.png',
            url: '/games/sequence-urn/index.html',
        },
        {
            slug: 'tide-and-towel',
            title: 'Tide & Towel',
            tagline: 'Cozy beach puzzle — arrange towels and keep sunbathers happy before the tide rolls in.',
            genre: 'Puzzle',
            controls: 'Mouse / Touch',
            hint: 'Place and organize beachgoers to satisfy every need',
            status: 'Playable',
            desktopRecommended: false,
            thumbnail: '/assets/images/games/tide-and-towel.png',
            url: '/games/tide-and-towel/index.html',
        },
    ];

    const GENRES = ['All', 'Puzzle', 'Strategy', 'Arcade', 'Typing'];

    let activeGenre = 'All';
    let activeGame = null;

    const root = document.getElementById('play-root');
    if (!root) return;

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function renderShell() {
        root.innerHTML = `
            <section class="arcade-section">
                <div class="container">
                    <header class="arcade-hero">
                        <span class="eyebrow">Play in Browser</span>
                        <h1 class="arcade-title">Silverbyte Arcade</h1>
                        <p class="arcade-subtitle">
                            Instant-play web games and playable prototypes crafted in the Silverbyte Workshop.
                            No downloads, no installs — pick a cartridge and jump right in.
                        </p>
                    </header>

                    <div class="arcade-toolbar" role="region" aria-label="Filter games by genre">
                        <div class="arcade-filters" id="arcade-filters"></div>
                        <span class="arcade-count" id="arcade-count"></span>
                    </div>

                    <div class="arcade-grid" id="arcade-grid"></div>
                </div>
            </section>

            <div class="theater-backdrop" id="theater-backdrop" aria-hidden="true" role="dialog" aria-modal="true" aria-labelledby="theater-title">
                <div class="theater-stage" id="theater-stage">
                    <div class="theater-bar">
                        <div class="theater-info">
                            <h2 class="theater-title" id="theater-title"></h2>
                            <span class="theater-hint" id="theater-hint"></span>
                        </div>
                        <div class="theater-controls">
                            <button type="button" class="theater-btn" id="theater-restart" title="Restart game">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
                                <span>Restart</span>
                            </button>
                            <button type="button" class="theater-btn" id="theater-fullscreen" title="Toggle fullscreen">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>
                                <span>Fullscreen</span>
                            </button>
                            <a href="#" target="_blank" rel="noopener noreferrer" class="theater-btn" id="theater-newtab" title="Open in new tab">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" x2="21" y1="14" y2="3"/></svg>
                                <span>New Tab</span>
                            </a>
                            <button type="button" class="theater-btn theater-btn--close" id="theater-close" title="Back to Arcade (Esc)">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                                <span>Close</span>
                            </button>
                        </div>
                    </div>
                    <div class="theater-viewport">
                        <div class="theater-loading" id="theater-loading">Loading game...</div>
                        <iframe
                            id="theater-iframe"
                            class="theater-iframe"
                            title="Playable Game"
                            allow="fullscreen; autoplay; gamepad"
                            sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-popups"
                        ></iframe>
                    </div>
                </div>
            </div>
        `;
    }

    function renderFilters() {
        const filtersEl = document.getElementById('arcade-filters');
        filtersEl.innerHTML = GENRES.map((genre) => {
            const isActive = genre === activeGenre;
            return `<button type="button" class="arcade-chip${isActive ? ' is-active' : ''}" data-genre="${escapeHtml(genre)}" aria-pressed="${isActive}">${escapeHtml(genre)}</button>`;
        }).join('');

        filtersEl.querySelectorAll('.arcade-chip').forEach((btn) => {
            btn.addEventListener('click', () => {
                activeGenre = btn.getAttribute('data-genre') || 'All';
                renderFilters();
                renderGrid();
            });
        });
    }

    function renderGrid() {
        const gridEl = document.getElementById('arcade-grid');
        const countEl = document.getElementById('arcade-count');

        const filtered = activeGenre === 'All'
            ? GAMES
            : GAMES.filter((g) => g.genre === activeGenre);

        countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'Game' : 'Games'}`;

        gridEl.innerHTML = filtered.map((game) => `
            <article class="game-card" data-slug="${escapeHtml(game.slug)}">
                <div class="game-card-media" role="button" tabindex="0" aria-label="Play ${escapeHtml(game.title)}" data-play="${escapeHtml(game.slug)}">
                    <img
                        class="game-card-thumb"
                        src="${escapeHtml(game.thumbnail)}"
                        alt="${escapeHtml(game.title)} gameplay preview"
                        loading="lazy"
                    >
                    <div class="game-card-badges">
                        <span class="game-badge game-badge--genre">${escapeHtml(game.genre)}</span>
                        ${game.desktopRecommended
                            ? '<span class="game-badge game-badge--desktop">Keyboard</span>'
                            : `<span class="game-badge game-badge--status">${escapeHtml(game.status)}</span>`
                        }
                    </div>
                    <div class="game-card-overlay">
                        <span class="game-card-play-pill">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>
                            Play Now
                        </span>
                    </div>
                </div>
                <div class="game-card-body">
                    <h2 class="game-card-title">${escapeHtml(game.title)}</h2>
                    <p class="game-card-desc">${escapeHtml(game.tagline)}</p>
                    <div class="game-card-meta">
                        <span class="game-meta-chip">${escapeHtml(game.controls)}</span>
                        <span class="game-meta-chip">Instant Web Play</span>
                    </div>
                    <div class="game-card-actions">
                        <button type="button" class="game-play-btn" data-play="${escapeHtml(game.slug)}">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>
                            Play Now
                        </button>
                        <a href="${escapeHtml(game.url)}" target="_blank" rel="noopener noreferrer" class="game-ext-btn" title="Open ${escapeHtml(game.title)} in new tab" aria-label="Open ${escapeHtml(game.title)} in new tab">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" x2="21" y1="14" y2="3"/></svg>
                        </a>
                    </div>
                </div>
            </article>
        `).join('');

        gridEl.querySelectorAll('[data-play]').forEach((el) => {
            const trigger = () => {
                const slug = el.getAttribute('data-play');
                const game = GAMES.find((g) => g.slug === slug);
                if (game) openTheater(game);
            };
            el.addEventListener('click', trigger);
            if (el.getAttribute('role') === 'button') {
                el.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        trigger();
                    }
                });
            }
        });
    }

    function updateUrlParam(slug) {
        const url = new URL(window.location.href);
        if (slug) {
            url.searchParams.set('game', slug);
        } else {
            url.searchParams.delete('game');
        }
        window.history.replaceState({}, '', url.toString());
    }

    function openTheater(game, syncUrl = true) {
        activeGame = game;
        const backdrop = document.getElementById('theater-backdrop');
        const titleEl = document.getElementById('theater-title');
        const hintEl = document.getElementById('theater-hint');
        const newTabEl = document.getElementById('theater-newtab');
        const iframe = document.getElementById('theater-iframe');
        const loadingEl = document.getElementById('theater-loading');

        titleEl.textContent = game.title;
        hintEl.textContent = game.hint;
        newTabEl.href = game.url;
        iframe.title = `${game.title} — Silverbyte Arcade`;

        loadingEl.classList.remove('is-hidden');
        iframe.onload = () => {
            loadingEl.classList.add('is-hidden');
            try {
                iframe.contentWindow && iframe.contentWindow.focus();
            } catch (_) {
                // ignore cross-origin focus errors
            }
        };
        iframe.src = game.url;

        backdrop.classList.add('is-open');
        backdrop.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';

        if (syncUrl) updateUrlParam(game.slug);
    }

    function closeTheater() {
        const backdrop = document.getElementById('theater-backdrop');
        const iframe = document.getElementById('theater-iframe');
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
        }
        backdrop.classList.remove('is-open');
        backdrop.setAttribute('aria-hidden', 'true');
        iframe.src = 'about:blank';
        document.body.style.overflow = '';
        activeGame = null;
        updateUrlParam(null);
    }

    function bindTheaterControls() {
        const backdrop = document.getElementById('theater-backdrop');
        const stage = document.getElementById('theater-stage');
        const closeBtn = document.getElementById('theater-close');
        const restartBtn = document.getElementById('theater-restart');
        const fullscreenBtn = document.getElementById('theater-fullscreen');
        const iframe = document.getElementById('theater-iframe');
        const loadingEl = document.getElementById('theater-loading');

        closeBtn.addEventListener('click', closeTheater);

        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) closeTheater();
        });

        restartBtn.addEventListener('click', () => {
            if (!activeGame) return;
            loadingEl.classList.remove('is-hidden');
            iframe.src = activeGame.url + (activeGame.url.includes('?') ? '&' : '?') + 't=' + Date.now();
        });

        fullscreenBtn.addEventListener('click', () => {
            if (!document.fullscreenElement) {
                stage.requestFullscreen && stage.requestFullscreen().catch(() => {});
            } else {
                document.exitFullscreen && document.exitFullscreen().catch(() => {});
            }
        });

        window.addEventListener('keydown', (e) => {
            if (!activeGame) return;
            if (e.key === 'Escape' && !document.fullscreenElement) {
                closeTheater();
            }
        });
    }

    renderShell();
    renderFilters();
    renderGrid();
    bindTheaterControls();

    // Deep-link support: /play?game=<slug>
    const initialSlug = new URLSearchParams(window.location.search).get('game');
    if (initialSlug) {
        const matched = GAMES.find((g) => g.slug === initialSlug);
        if (matched) openTheater(matched, false);
    }
})();
