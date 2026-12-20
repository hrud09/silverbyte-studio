(() => {
  "use strict";

  // =========================================================================
  // 1. SPRITE SHEET CONFIGURATION (4x4 grid, Assets/spritesheet.png)
  // =========================================================================
  const SPRITE = {
    SAND:         { col: 0, row: 0 },
    COBBLE:       { col: 1, row: 0 },
    BRIDGE:       { col: 2, row: 0 },
    GOAL:         { col: 3, row: 0 },

    STAIRS:       { col: 0, row: 1 },
    SPIKES:       { col: 1, row: 1 },
    STAR:         { col: 2, row: 1 },
    GIFT:         { col: 3, row: 1 },

    URN_IDLE:     { col: 0, row: 2 },
    URN_SQUASH:   { col: 1, row: 2 },
    URN_STRETCH:  { col: 2, row: 2 },
    URN_LAND:     { col: 3, row: 2 },

    PLATE_DIM:    { col: 0, row: 3 },
    PLATE_ORANGE: { col: 1, row: 3 },
    PLATE_GREEN:  { col: 2, row: 3 },
    PLATE_PURPLE: { col: 3, row: 3 },
  };

  const LIT_PLATES = [SPRITE.PLATE_ORANGE, SPRITE.PLATE_GREEN, SPRITE.PLATE_PURPLE];

  // =========================================================================
  // 2. LEVELS (Escalating Level Design Beats)
  // Legend:
  //   '.' = empty void
  //   'S' = sandstone tile
  //   'C' = cobblestone tile
  //   'B' = wooden plank bridge (collapses after hopping off)
  //   'X' = blue crystal spikes (impassable hazard)
  //   'G' = gold-rimmed goal socket
  //   '1'..'9' = numbered sequence tile (on sandstone)
  // =========================================================================
  const LEVELS = [
    {
      title: "Sunlit Steps",
      hint: "Hop on tiles 1 → 4 in order, then land on the Gold Socket!",
      start: { r: 3, c: 0 },
      grid: [
        ".C3G",
        ".2CS",
        "S1S.",
        "SS4.",
      ],
      stars: [
        { r: 0, c: 1 },
        { r: 2, c: 2 },
        { r: 1, c: 3 },
      ],
      gift: { r: 3, c: 1 },
    },
    {
      title: "Wooden Crossing",
      hint: "Wooden bridges crumble into the sky once you hop off them!",
      start: { r: 3, c: 0 },
      grid: [
        ".4BG",
        ".C.5",
        "2B3S",
        "S1S.",
      ],
      stars: [
        { r: 1, c: 1 },
        { r: 2, c: 3 },
        { r: 3, c: 2 },
      ],
      gift: { r: 1, c: 3 },
    },
    {
      title: "Crystal Spikes",
      hint: "Avoid the sharp blue crystal spikes and light 1 → 6!",
      start: { r: 4, c: 0 },
      grid: [
        "..56G",
        ".4XCS",
        ".3B2.",
        "SXS1.",
        "SCC..",
      ],
      stars: [
        { r: 1, c: 4 },
        { r: 3, c: 0 },
        { r: 4, c: 2 },
      ],
      gift: { r: 1, c: 3 },
    },
    {
      title: "Twin Bridges",
      hint: "Plan your route carefully—both bridges only hold you once.",
      start: { r: 4, c: 1 },
      grid: [
        ".67G.",
        ".BXS.",
        "5C43.",
        "SXB2.",
        ".S1C.",
      ],
      stars: [
        { r: 2, c: 1 },
        { r: 1, c: 3 },
        { r: 4, c: 3 },
      ],
      gift: { r: 3, c: 0 },
    },
    {
      title: "Pharaoh's Vault",
      hint: "Master the 1 → 8 sequence to unlock the final desert vault!",
      start: { r: 4, c: 0 },
      grid: [
        ".78BG",
        ".6XCS",
        "5B43.",
        "CXS2.",
        "SS1C.",
      ],
      stars: [
        { r: 1, c: 4 },
        { r: 2, c: 3 },
        { r: 4, c: 3 },
      ],
      gift: { r: 3, c: 0 },
    },
  ];

  // =========================================================================
  // 3. WEB AUDIO SYNTHESIZER (Zero external audio files)
  // =========================================================================
  class SoundFX {
    constructor() {
      this.enabled = true;
      this.ctx = null;
    }
    ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
      return this.ctx;
    }
    tone(freq, duration = 0.12, type = "triangle", gainVal = 0.15, delay = 0) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(gainVal, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }
    hop() {
      this.tone(240, 0.09, "sine", 0.12);
      this.tone(330, 0.07, "triangle", 0.08, 0.04);
    }
    numberHit(num) {
      const scale = [392, 440, 493.88, 523.25, 587.33, 659.25, 739.99, 783.99, 880];
      const f = scale[(num - 1) % scale.length];
      this.tone(f, 0.22, "triangle", 0.18);
      this.tone(f * 1.5, 0.16, "sine", 0.08, 0.03);
    }
    star() {
      this.tone(784, 0.12, "sine", 0.14);
      this.tone(1046.5, 0.18, "triangle", 0.14, 0.07);
    }
    gift() {
      this.tone(523.25, 0.12, "triangle", 0.14, 0);
      this.tone(659.25, 0.12, "triangle", 0.14, 0.06);
      this.tone(783.99, 0.16, "triangle", 0.14, 0.12);
      this.tone(1046.5, 0.24, "sine", 0.16, 0.18);
    }
    crumble() {
      this.tone(150, 0.14, "sawtooth", 0.08);
      this.tone(105, 0.18, "sawtooth", 0.06, 0.06);
    }
    blocked() {
      this.tone(160, 0.1, "square", 0.07);
    }
    victory() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.tone(f, 0.28, "triangle", 0.16, i * 0.09);
      });
    }
  }

  // =========================================================================
  // 4. GAME STATE & RENDERER
  // =========================================================================
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const sfx = new SoundFX();

  const sheet = new Image();
  sheet.src = "Assets/spritesheet.png";
  let sheetReady = false;
  sheet.onload = () => {
    sheetReady = true;
  };

  // UI Refs
  const elLevelNum = document.getElementById("level-num");
  const elLevelTitle = document.getElementById("level-title");
  const elLevelHint = document.getElementById("level-hint");
  const elMoves = document.getElementById("moves-count");
  const elSeqBar = document.getElementById("sequence-bar");
  const elGiftPill = document.getElementById("gift-pill");
  const elGiftStatus = document.getElementById("gift-status");
  const elHudStars = [
    document.getElementById("hud-star-1"),
    document.getElementById("hud-star-2"),
    document.getElementById("hud-star-3"),
  ];
  const elVictory = document.getElementById("victory-overlay");
  const elVictoryTitle = document.getElementById("victory-title");
  const elVictoryStars = document.getElementById("victory-stars");
  const elVictoryStats = document.getElementById("victory-stats");
  const elVictoryGift = document.getElementById("victory-gift");
  const btnNext = document.getElementById("btn-next");

  // Runtime state
  let currentLevelIdx = 0;
  let state = null;
  let undoStack = [];
  let particles = [];
  let fallingTiles = [];
  let hoverTile = null;
  let shakeTime = 0;

  // Hop animation state
  let anim = {
    active: false,
    fromR: 0,
    fromC: 0,
    toR: 0,
    toC: 0,
    t: 0,
    duration: 240, // ms
    landTimer: 0,
  };

  // Isometric layout metrics (recalculated on resize)
  let iso = {
    tileW: 96,
    tileH: 48,
    originX: 0,
    originY: 0,
  };

  function loadLevel(idx) {
    currentLevelIdx = idx % LEVELS.length;
    const def = LEVELS[currentLevelIdx];
    const rows = def.grid.length;
    const cols = def.grid[0].length;

    let maxNum = 0;
    const tiles = [];
    for (let r = 0; r < rows; r++) {
      const rowArr = [];
      for (let c = 0; c < cols; c++) {
        const ch = def.grid[r][c];
        let type = "void";
        let num = 0;
        if (ch === "S") type = "sand";
        else if (ch === "C") type = "cobble";
        else if (ch === "B") type = "bridge";
        else if (ch === "X") type = "spikes";
        else if (ch === "G") type = "goal";
        else if (ch >= "1" && ch <= "9") {
          type = "number";
          num = parseInt(ch, 10);
          if (num > maxNum) maxNum = num;
        }
        rowArr.push({ type, num, lit: false, collapsed: false });
      }
      tiles.push(rowArr);
    }

    state = {
      rows,
      cols,
      tiles,
      player: { r: def.start.r, c: def.start.c },
      nextNum: 1,
      maxNum,
      moves: 0,
      stars: def.stars.map((s) => ({ r: s.r, c: s.c, collected: false })),
      gift: def.gift ? { r: def.gift.r, c: def.gift.c, collected: false } : null,
      won: false,
    };

    undoStack = [];
    particles = [];
    fallingTiles = [];
    anim.active = false;
    anim.landTimer = 0;

    elVictory.classList.add("hidden");
    elLevelNum.textContent = String(currentLevelIdx + 1);
    elLevelTitle.textContent = def.title;
    elLevelHint.textContent = def.hint;

    updateHUD();
    computeIsoMetrics();
  }

  function cloneStateForUndo() {
    return JSON.stringify({
      player: state.player,
      nextNum: state.nextNum,
      moves: state.moves,
      tiles: state.tiles,
      stars: state.stars,
      gift: state.gift,
    });
  }

  function undoMove() {
    if (anim.active || state.won || undoStack.length === 0) return;
    const snap = JSON.parse(undoStack.pop());
    state.player = snap.player;
    state.nextNum = snap.nextNum;
    state.moves = snap.moves;
    state.tiles = snap.tiles;
    state.stars = snap.stars;
    state.gift = snap.gift;
    sfx.hop();
    updateHUD();
  }

  function updateHUD() {
    elMoves.textContent = String(state.moves);

    const collectedStars = state.stars.filter((s) => s.collected).length;
    elHudStars.forEach((el, i) => {
      el.classList.toggle("earned", i < collectedStars);
    });

    if (state.gift) {
      elGiftStatus.textContent = state.gift.collected ? "1/1" : "0/1";
      elGiftPill.classList.toggle("found", state.gift.collected);
    }

    // Sequence progress bar
    elSeqBar.innerHTML = "";
    for (let n = 1; n <= state.maxNum; n++) {
      const dot = document.createElement("div");
      dot.className = "seq-dot";
      dot.textContent = String(n);
      if (n < state.nextNum) {
        dot.classList.add("lit", `c${(n - 1) % 3}`);
      } else if (n === state.nextNum) {
        dot.classList.add("next");
      }
      elSeqBar.appendChild(dot);
    }
  }

  // =========================================================================
  // 5. ISOMETRIC PROJECTION & HIT TESTING
  // =========================================================================
  function computeIsoMetrics() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!state) return;
    const span = state.rows + state.cols;
    const maxW = (rect.width * 0.86) / (span * 0.5);
    const maxH = (rect.height * 0.72) / (span * 0.5);
    iso.tileW = Math.min(110, Math.max(58, Math.min(maxW, maxH * 2)));
    iso.tileH = iso.tileW * 0.5;

    // Center the grid nicely
    const centerR = (state.rows - 1) / 2;
    const centerC = (state.cols - 1) / 2;
    const rawCenterX = (centerC - centerR) * (iso.tileW / 2);
    const rawCenterY = (centerC + centerR) * (iso.tileH / 2);

    iso.originX = rect.width / 2 - rawCenterX;
    iso.originY = rect.height / 2 - rawCenterY + 12;
  }

  function gridToScreen(r, c) {
    return {
      x: iso.originX + (c - r) * (iso.tileW / 2),
      y: iso.originY + (c + r) * (iso.tileH / 2),
    };
  }

  function screenToGrid(sx, sy) {
    const dx = sx - iso.originX;
    const dy = sy - iso.originY;
    const c = Math.round((dx / (iso.tileW / 2) + dy / (iso.tileH / 2)) / 2);
    const r = Math.round((dy / (iso.tileH / 2) - dx / (iso.tileW / 2)) / 2);
    if (r >= 0 && r < state.rows && c >= 0 && c < state.cols) {
      return { r, c };
    }
    return null;
  }

  // =========================================================================
  // 6. MOVEMENT & GAME RULES
  // =========================================================================
  function isWalkable(r, c) {
    if (r < 0 || r >= state.rows || c < 0 || c >= state.cols) return false;
    const t = state.tiles[r][c];
    if (t.type === "void" || t.collapsed || t.type === "spikes") return false;
    return true;
  }

  function tryMoveTo(targetR, targetC) {
    if (anim.active || state.won) return;
    const dr = Math.abs(targetR - state.player.r);
    const dc = Math.abs(targetC - state.player.c);
    if (dr + dc !== 1) return;

    if (!isWalkable(targetR, targetC)) {
      sfx.blocked();
      shakeTime = 160;
      return;
    }

    // Save undo snapshot
    undoStack.push(cloneStateForUndo());

    const prevTile = state.tiles[state.player.r][state.player.c];
    if (prevTile.type === "bridge") {
      prevTile.collapsed = true;
      sfx.crumble();
      const pos = gridToScreen(state.player.r, state.player.c);
      fallingTiles.push({ x: pos.x, y: pos.y, vy: 0, alpha: 1 });
      spawnParticles(pos.x, pos.y, "#c97a3a", 8);
    }

    // Start hop animation
    anim.active = true;
    anim.fromR = state.player.r;
    anim.fromC = state.player.c;
    anim.toR = targetR;
    anim.toC = targetC;
    anim.t = 0;

    state.moves += 1;
    sfx.hop();
    updateHUD();
  }

  function finishHop() {
    state.player.r = anim.toR;
    state.player.c = anim.toC;
    anim.active = false;
    anim.landTimer = 90;

    const pos = gridToScreen(state.player.r, state.player.c);
    spawnParticles(pos.x, pos.y + 4, "#f4d6a0", 6);

    const tile = state.tiles[state.player.r][state.player.c];

    // Check numbered sequence tile
    if (tile.type === "number" && !tile.lit && tile.num === state.nextNum) {
      tile.lit = true;
      sfx.numberHit(state.nextNum);
      spawnParticles(pos.x, pos.y - 6, "#ffcf40", 12);
      state.nextNum += 1;
    }

    // Check star collectibles
    for (const s of state.stars) {
      if (!s.collected && s.r === state.player.r && s.c === state.player.c) {
        s.collected = true;
        sfx.star();
        spawnParticles(pos.x, pos.y - 16, "#ffd700", 14);
      }
    }

    // Check gift box
    if (state.gift && !state.gift.collected && state.gift.r === state.player.r && state.gift.c === state.player.c) {
      state.gift.collected = true;
      sfx.gift();
      spawnParticles(pos.x, pos.y - 16, "#c084fc", 18);
    }

    updateHUD();

    // Check Goal Socket win condition
    if (tile.type === "goal" && state.nextNum > state.maxNum) {
      state.won = true;
      sfx.victory();
      spawnParticles(pos.x, pos.y - 18, "#ffcf40", 26);
      setTimeout(showVictoryModal, 420);
    }
  }

  function showVictoryModal() {
    const def = LEVELS[currentLevelIdx];
    const earned = state.stars.filter((s) => s.collected).length;
    elVictoryTitle.textContent = def.title;
    elVictoryStats.textContent = `Completed in ${state.moves} moves`;

    const spans = elVictoryStars.querySelectorAll("span");
    spans.forEach((sp, i) => {
      sp.classList.toggle("earned", i < earned);
    });

    elVictoryGift.classList.toggle("hidden", !(state.gift && state.gift.collected));
    btnNext.textContent =
      currentLevelIdx === LEVELS.length - 1 ? "Play Again ↻" : "Next Level ➜";
    elVictory.classList.remove("hidden");
  }

  // =========================================================================
  // 7. PARTICLES
  // =========================================================================
  function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.6 + Math.random() * 2.2;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.4,
        r: 2.5 + Math.random() * 3.5,
        color,
        life: 1,
      });
    }
  }

  // =========================================================================
  // 8. SPRITE DRAWING HELPERS
  // =========================================================================
  function drawSprite(sp, cx, cy, size) {
    if (!sheetReady) return;
    const cellW = sheet.width / 4;
    const cellH = sheet.height / 4;
    ctx.drawImage(
      sheet,
      sp.col * cellW,
      sp.row * cellH,
      cellW,
      cellH,
      cx - size / 2,
      cy - size / 2,
      size,
      size
    );
  }

  function drawIsoNumber(cx, cy, num, isLit, isNext) {
    ctx.save();
    ctx.translate(cx, cy - iso.tileH * 0.08);
    ctx.scale(1, 0.58);
    ctx.rotate(-Math.PI / 4);
    ctx.font = `900 ${Math.round(iso.tileW * 0.28)}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    if (isLit) {
      ctx.fillStyle = "rgba(60, 36, 21, 0.45)";
      ctx.fillText(String(num), 1.5, 2.5);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(String(num), 0, 0);
    } else {
      ctx.fillStyle = isNext ? "#fff6d6" : "rgba(60, 36, 21, 0.72)";
      ctx.fillText(String(num), 0, 0);
    }
    ctx.restore();
  }

  // =========================================================================
  // 9. MAIN RENDER LOOP
  // =========================================================================
  let lastTime = performance.now();

  function frame(now) {
    const dt = Math.min(50, now - lastTime);
    lastTime = now;

    // Update animations
    if (anim.active) {
      anim.t += dt;
      if (anim.t >= anim.duration) {
        finishHop();
      }
    } else if (anim.landTimer > 0) {
      anim.landTimer = Math.max(0, anim.landTimer - dt);
    }

    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.08;
      p.life -= dt / 520;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Update falling bridges
    for (let i = fallingTiles.length - 1; i >= 0; i--) {
      const f = fallingTiles[i];
      f.vy += 0.35;
      f.y += f.vy;
      f.alpha -= dt / 450;
      if (f.alpha <= 0) fallingTiles.splice(i, 1);
    }

    render(now);
    requestAnimationFrame(frame);
  }

  function render(now) {
    const rect = canvas.parentElement.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    if (!state) return;

    ctx.save();
    if (shakeTime > 0) {
      const mag = (shakeTime / 160) * 5;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    const tileSize = iso.tileW * 1.12;
    const goalUnlocked = state.nextNum > state.maxNum;

    // Draw falling bridges behind active island
    for (const f of fallingTiles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.alpha);
      drawSprite(SPRITE.BRIDGE, f.x, f.y + iso.tileH * 0.15, tileSize * 0.92);
      ctx.restore();
    }

    // Draw isometric tiles back-to-front (painter's algorithm)
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const tile = state.tiles[r][c];
        if (tile.type === "void" || tile.collapsed) continue;

        const pos = gridToScreen(r, c);

        // Base terrain block
        if (tile.type === "cobble") {
          drawSprite(SPRITE.COBBLE, pos.x, pos.y + iso.tileH * 0.35, tileSize);
        } else if (tile.type === "bridge") {
          drawSprite(SPRITE.BRIDGE, pos.x, pos.y + iso.tileH * 0.18, tileSize * 0.96);
        } else if (tile.type === "goal") {
          drawSprite(SPRITE.SAND, pos.x, pos.y + iso.tileH * 0.35, tileSize);
          ctx.save();
          if (!goalUnlocked) ctx.globalAlpha = 0.65;
          drawSprite(SPRITE.GOAL, pos.x, pos.y - iso.tileH * 0.04, tileSize * 0.86);
          ctx.restore();

          if (goalUnlocked) {
            const pulse = 0.5 + 0.5 * Math.sin(now / 220);
            ctx.save();
            ctx.strokeStyle = `rgba(255, 235, 120, ${0.45 + pulse * 0.45})`;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(pos.x, pos.y - iso.tileH * 0.12, iso.tileW * 0.3, iso.tileH * 0.3, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        } else {
          drawSprite(SPRITE.SAND, pos.x, pos.y + iso.tileH * 0.35, tileSize);
        }

        // Hover highlight for valid adjacent move
        if (
          hoverTile &&
          hoverTile.r === r &&
          hoverTile.c === c &&
          !anim.active &&
          Math.abs(r - state.player.r) + Math.abs(c - state.player.c) === 1 &&
          isWalkable(r, c)
        ) {
          ctx.save();
          ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
          ctx.beginPath();
          ctx.moveTo(pos.x, pos.y - iso.tileH * 0.46);
          ctx.lineTo(pos.x + iso.tileW * 0.46, pos.y);
          ctx.lineTo(pos.x, pos.y + iso.tileH * 0.46);
          ctx.lineTo(pos.x - iso.tileW * 0.46, pos.y);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Numbered plate overlay
        if (tile.type === "number") {
          const plateSprite = tile.lit
            ? LIT_PLATES[(tile.num - 1) % LIT_PLATES.length]
            : SPRITE.PLATE_DIM;
          const yOff = tile.lit ? -iso.tileH * 0.08 : -iso.tileH * 0.03;
          drawSprite(plateSprite, pos.x, pos.y + yOff, tileSize * 0.82);
          drawIsoNumber(pos.x, pos.y + yOff, tile.num, tile.lit, tile.num === state.nextNum);
        }

        // Spikes hazard
        if (tile.type === "spikes") {
          drawSprite(SPRITE.SPIKES, pos.x, pos.y - iso.tileH * 0.28, tileSize * 0.72);
        }

        // Floating Star collectible
        const star = state.stars.find((s) => !s.collected && s.r === r && s.c === c);
        if (star) {
          const bob = Math.sin(now / 260 + r + c) * 4;
          drawSprite(SPRITE.STAR, pos.x, pos.y - iso.tileH * 0.55 + bob, tileSize * 0.5);
        }

        // Gift Box collectible
        if (state.gift && !state.gift.collected && state.gift.r === r && state.gift.c === c) {
          const bob = Math.sin(now / 300) * 3;
          drawSprite(SPRITE.GIFT, pos.x, pos.y - iso.tileH * 0.52 + bob, tileSize * 0.62);
        }
      }
    }

    function getSurfaceOffset(r, c) {
      const t = state.tiles[r] && state.tiles[r][c];
      if (!t) return 0;
      if (t.type === "number") return t.lit ? -iso.tileH * 0.28 : -iso.tileH * 0.14;
      if (t.type === "goal") return -iso.tileH * 0.08;
      if (t.type === "bridge") return -iso.tileH * 0.04;
      return 0;
    }

    // Draw Player Urn
    let px, py, surfY = 0, jumpHeight = 0, urnSprite = SPRITE.URN_IDLE;
    if (anim.active) {
      const p = Math.min(1, anim.t / anim.duration);
      const from = gridToScreen(anim.fromR, anim.fromC);
      const to = gridToScreen(anim.toR, anim.toC);
      px = from.x + (to.x - from.x) * p;
      py = from.y + (to.y - from.y) * p;
      const fromSurf = getSurfaceOffset(anim.fromR, anim.fromC);
      const toSurf = getSurfaceOffset(anim.toR, anim.toC);
      surfY = fromSurf + (toSurf - fromSurf) * p;
      jumpHeight = Math.sin(p * Math.PI) * (iso.tileW * 0.44);

      if (p < 0.18) urnSprite = SPRITE.URN_SQUASH;
      else if (p < 0.85) urnSprite = SPRITE.URN_STRETCH;
      else urnSprite = SPRITE.URN_LAND;
    } else {
      const pos = gridToScreen(state.player.r, state.player.c);
      px = pos.x;
      py = pos.y;
      surfY = getSurfaceOffset(state.player.r, state.player.c);
      urnSprite = anim.landTimer > 0 ? SPRITE.URN_LAND : SPRITE.URN_IDLE;
    }

    // Dynamic oval ground shadow (Norman spatial depth signifier)
    const groundY = py + surfY - iso.tileH * 0.14;
    const shadowScale = Math.max(0.5, 1 - jumpHeight / (iso.tileW * 0.9));
    ctx.save();
    ctx.fillStyle = "rgba(42, 22, 10, 0.36)";
    ctx.beginPath();
    ctx.ellipse(
      px,
      groundY,
      iso.tileW * 0.2 * shadowScale,
      iso.tileH * 0.2 * shadowScale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    // Urn sprite grounded cleanly on the platform center
    drawSprite(urnSprite, px, groundY - iso.tileH * 0.56 - jumpHeight, tileSize * 0.74);

    // Draw particles
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  // =========================================================================
  // 10. INPUT HANDLERS (Mouse, Touch, Keyboard)
  // =========================================================================
  function getCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  canvas.addEventListener("pointermove", (e) => {
    if (!state) return;
    const { x, y } = getCanvasCoords(e);
    hoverTile = screenToGrid(x, y);
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (!state) return;
    const { x, y } = getCanvasCoords(e);
    const cell = screenToGrid(x, y);
    if (cell) tryMoveTo(cell.r, cell.c);
  });

  window.addEventListener("keydown", (e) => {
    if (!state) return;
    const k = e.key.toLowerCase();
    if (k === "arrowup" || k === "w") {
      e.preventDefault();
      tryMoveTo(state.player.r - 1, state.player.c);
    } else if (k === "arrowdown" || k === "s") {
      e.preventDefault();
      tryMoveTo(state.player.r + 1, state.player.c);
    } else if (k === "arrowleft" || k === "a") {
      e.preventDefault();
      tryMoveTo(state.player.r, state.player.c - 1);
    } else if (k === "arrowright" || k === "d") {
      e.preventDefault();
      tryMoveTo(state.player.r, state.player.c + 1);
    } else if (k === "z") {
      undoMove();
    } else if (k === "r") {
      loadLevel(currentLevelIdx);
    } else if (k === "m") {
      toggleSound();
    }
  });

  function toggleSound() {
    sfx.enabled = !sfx.enabled;
    document.getElementById("btn-sound").textContent = sfx.enabled ? "🔊" : "🔇";
  }

  document.getElementById("btn-undo").addEventListener("click", undoMove);
  document.getElementById("btn-restart").addEventListener("click", () => loadLevel(currentLevelIdx));
  document.getElementById("btn-sound").addEventListener("click", toggleSound);
  document.getElementById("btn-replay").addEventListener("click", () => loadLevel(currentLevelIdx));
  btnNext.addEventListener("click", () => loadLevel(currentLevelIdx + 1));

  window.addEventListener("resize", computeIsoMetrics);

  // Boot
  loadLevel(0);
  requestAnimationFrame(frame);
})();
