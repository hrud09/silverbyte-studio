// Tide & Towel — Cozy Portrait Beach Puzzle Prototype
// Uses sliced transparent watercolor/gouache sprites from assets/sprites/

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const trayEl = document.getElementById("tray-items");
const sunSlider = document.getElementById("sun-slider");
const levelBadge = document.getElementById("level-badge");
const levelTitle = document.getElementById("level-title");
const happyCounter = document.getElementById("happy-counter");
const hintToast = document.getElementById("hint-toast");
const sidebarHint = document.getElementById("sidebar-hint");
const trayCountPill = document.getElementById("tray-count-pill");
const winModal = document.getElementById("win-modal");
const polaroidImg = document.getElementById("polaroid-img");
const winTitle = document.getElementById("win-title");
const winSub = document.getElementById("win-sub");
const btnNext = document.getElementById("btn-next");
const btnReset = document.getElementById("btn-reset");
const btnSound = document.getElementById("btn-sound");

// ---- Audio (Procedural Web Audio SFX) ----
let audioCtx = null;
let soundOn = true;

function initAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
}

function playTone(freq, dur = 0.12, type = "sine", vol = 0.12, slide = 1) {
  if (!soundOn) return;
  initAudio();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slide !== 1) osc.frequency.exponentialRampToValueAtTime(freq * slide, now + dur);
  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + dur);
}

function playDropSfx(kind, inWater) {
  if (inWater) {
    playTone(320, 0.16, "sine", 0.14, 1.8);
    setTimeout(() => playTone(520, 0.12, "triangle", 0.08, 1.3), 50);
  } else if (kind === "umbrella") {
    playTone(220, 0.11, "triangle", 0.16, 1.9);
  } else {
    playTone(160, 0.09, "sine", 0.14, 0.7);
  }
}

function playWinChime() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    setTimeout(() => playTone(f, 0.28, "triangle", 0.12, 1), i * 90);
  });
}

btnSound.addEventListener("click", () => {
  soundOn = !soundOn;
  btnSound.textContent = soundOn ? "🔊" : "🔇";
});

// ---- Sprite Preloader ----
const SPRITE_NAMES = [
  "umbrella_coral", "umbrella_teal", "umbrella_yellow", "umbrella_pink_stripe", "umbrella_blue_stripe",
  "umbrella_pink_pin", "umbrella_blue_pin",
  "towel_green_h", "towel_red_h", "towel_yellow_h", "towel_blue_h", "towel_pink_h",
  "towel_green_v", "towel_red_v", "towel_yellow_v", "towel_blue_v", "towel_pink_v",
  "char_sunbather_f", "char_sunbather_m", "char_reader_m", "char_reader_f",
  "char_griller_1", "char_volleyball_1", "char_sandkid_1", "char_sandkid_2",
  "char_floatie_f", "char_floatie_m",
  "prop_grill_1", "prop_cooler_1", "prop_ball_1", "prop_castle_1", "prop_bag_1",
  "prop_seagull_sit", "prop_seagull_fly",
  "icon_sun", "icon_shade", "icon_wave", "icon_check", "icon_grumpy",
  "badge_sun", "badge_shade", "badge_wave", "badge_check", "badge_grumpy"
];

const sprites = {};
let loadedCount = 0;

SPRITE_NAMES.forEach((name) => {
  const img = new Image();
  img.src = `assets/sprites/${name}.png`;
  img.onload = () => {
    loadedCount++;
  };
  sprites[name] = img;
});

// ---- Levels ----
const LEVELS = [
  {
    time: "9:00 AM",
    title: "Morning Cove",
    winTitle: "Morning Bliss!",
    winSub: "The early birds have the whole cove to themselves.",
    tideY: 0.24,      // water ends at 24% height
    wetBand: 0.11,    // wet sand band thickness
    sunAngle: -32,
    hint: "Sunbather wants Sun • Reader wants Shade • Floatie wants Water",
    preset: [
      { kind: "prop", sprite: "prop_bag_1", label: "Tote", x: 0.16, y: 0.84, size: 54, locked: true },
      { kind: "towel", sprite: "towel_yellow_h", label: "Towel", x: 0.78, y: 0.68, size: 78, locked: true },
    ],
    tray: [
      { kind: "umbrella", sprite: "umbrella_coral", label: "Umbrella", size: 96, shadowR: 46 },
      { kind: "char", role: "sun", sprite: "char_sunbather_f", label: "Sunbather", size: 68, needIcon: "badge_sun" },
      { kind: "char", role: "shade", sprite: "char_reader_m", label: "Reader", size: 68, needIcon: "badge_shade" },
      { kind: "char", role: "water", sprite: "char_floatie_f", label: "Swimmer", size: 62, needIcon: "badge_wave" },
    ],
  },
  {
    time: "1:00 PM",
    title: "Midday Rush",
    winTitle: "Sun-Drenched Harmony!",
    winSub: "Tip: One umbrella can shade two readers if placed just right!",
    tideY: 0.27,
    wetBand: 0.12,
    sunAngle: 12,
    hint: "Sandcastle Kid loves the wet shoreline sand!",
    preset: [
      { kind: "prop", sprite: "prop_castle_1", label: "Castle", x: 0.22, y: 0.34, size: 58, locked: true },
      { kind: "prop", sprite: "prop_ball_1", label: "Ball", x: 0.82, y: 0.56, size: 42, locked: true },
    ],
    tray: [
      { kind: "umbrella", sprite: "umbrella_teal", label: "Teal Umb.", size: 96, shadowR: 48 },
      { kind: "umbrella", sprite: "umbrella_yellow", label: "Sun Umb.", size: 94, shadowR: 46 },
      { kind: "char", role: "shade", sprite: "char_reader_f", label: "Reader", size: 66, needIcon: "badge_shade" },
      { kind: "char", role: "shade", sprite: "char_reader_m", label: "Napper", size: 68, needIcon: "badge_shade" },
      { kind: "char", role: "wet", sprite: "char_sandkid_1", label: "Builder", size: 64, needIcon: "badge_wave" },
      { kind: "char", role: "sun", sprite: "char_sunbather_m", label: "Sunbather", size: 68, needIcon: "badge_sun" },
      { kind: "char", role: "water", sprite: "char_floatie_m", label: "Swimmer", size: 62, needIcon: "badge_wave" },
    ],
  },
  {
    time: "4:00 PM",
    title: "High Tide & BBQ",
    winTitle: "Golden Hour Complete!",
    winSub: "You mastered the sun, the tide, and the summer crowd!",
    tideY: 0.31,
    wetBand: 0.12,
    sunAngle: 44,
    hint: "Keep the Griller on dry sand — away from Readers!",
    preset: [
      { kind: "prop", sprite: "prop_grill_1", label: "BBQ", x: 0.78, y: 0.78, size: 62, locked: true },
      { kind: "prop", sprite: "prop_cooler_1", label: "Cooler", x: 0.64, y: 0.84, size: 50, locked: true },
    ],
    tray: [
      { kind: "umbrella", sprite: "umbrella_pink_stripe", label: "Pink Umb.", size: 98, shadowR: 48 },
      { kind: "umbrella", sprite: "umbrella_blue_pin", label: "Blue Umb.", size: 96, shadowR: 48 },
      { kind: "char", role: "griller", sprite: "char_griller_1", label: "Griller", size: 70, needIcon: "badge_sun" },
      { kind: "char", role: "shade", sprite: "char_reader_f", label: "Reader", size: 66, needIcon: "badge_shade" },
      { kind: "char", role: "sun", sprite: "char_sunbather_f", label: "Sunbather", size: 68, needIcon: "badge_sun" },
      { kind: "char", role: "wet", sprite: "char_sandkid_2", label: "Builder", size: 62, needIcon: "badge_wave" },
      { kind: "char", role: "water", sprite: "char_floatie_f", label: "Swimmer", size: 60, needIcon: "badge_wave" },
    ],
  },
];

// ---- Game State ----
let currentLevelIdx = 0;
let placedItems = [];
let trayItems = [];
let dragging = null; // { item, fromTrayIdx, x, y, offsetX, offsetY }
let hoveredItem = null;
let particles = [];
let sandSpecks = [];
let gull = { x: -80, y: 180, vx: 38, vy: -8, active: true };
let winTriggered = false;
let animTime = 0;

let W = 390;
let H = 640;

function getWorldScale() {
  return Math.max(0.82, Math.min(1.35, Math.min(W / 420, H / 560)));
}

function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = rect.width;
  H = rect.height;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Re-project placed items from normalized coordinates so resizing never breaks layouts
  for (const it of placedItems) {
    if (typeof it.nx === "number" && typeof it.ny === "number") {
      it.x = it.nx * W;
      it.y = it.ny * H;
    }
  }

  generateSandSpecks();
  evaluateBeach();
}

function generateSandSpecks() {
  sandSpecks = [];
  for (let i = 0; i < 160; i++) {
    sandSpecks.push({
      x: Math.random() * W,
      y: H * 0.25 + Math.random() * H * 0.75,
      r: 0.8 + Math.random() * 1.8,
      color: Math.random() > 0.5 ? "rgba(186, 152, 108, 0.28)" : "rgba(255, 252, 240, 0.45)",
    });
  }
}

function loadLevel(idx) {
  currentLevelIdx = idx % LEVELS.length;
  const lvl = LEVELS[currentLevelIdx];
  winTriggered = false;
  winModal.classList.add("hidden");

  levelBadge.textContent = lvl.time;
  levelTitle.textContent = lvl.title;
  sunSlider.value = lvl.sunAngle;

  hintToast.textContent = lvl.hint;
  if (sidebarHint) sidebarHint.textContent = lvl.hint;
  hintToast.classList.remove("fade");
  clearTimeout(hintToast._t);
  hintToast._t = setTimeout(() => hintToast.classList.add("fade"), 4500);

  placedItems = lvl.preset.map((p, i) => ({
    id: `pre_${i}`,
    ...p,
    nx: p.x,
    ny: p.y,
    x: p.x * W,
    y: p.y * H,
    scale: 1,
    scaleVel: 0,
    happy: true,
  }));

  trayItems = lvl.tray.map((t, i) => ({
    id: `tray_${idx}_${i}`,
    ...t,
    scale: 1,
    scaleVel: 0,
    happy: false,
  }));

  renderTray();
  evaluateBeach();
}

function renderTray() {
  trayEl.innerHTML = "";
  if (trayCountPill) {
    trayCountPill.textContent = trayItems.length === 0 ? "All placed" : `${trayItems.length} left`;
  }
  if (trayItems.length === 0) {
    const msg = document.createElement("div");
    msg.className = "tray-empty";
    msg.textContent = "All placed! Adjust items or the sun slider ☀️";
    trayEl.appendChild(msg);
    return;
  }

  trayItems.forEach((item, index) => {
    const slot = document.createElement("div");
    slot.className = "tray-slot";
    slot.innerHTML = `
      <img src="assets/sprites/${item.sprite}.png" alt="${item.label}" />
      <span class="slot-tag">${item.label}</span>
      ${item.needIcon ? `<span class="need-pip"><img src="assets/sprites/${item.needIcon}.png" alt="" /></span>` : ""}
    `;
    slot.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      initAudio();
      const rect = canvas.getBoundingClientRect();
      dragging = {
        item,
        fromTrayIdx: index,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        offsetX: 0,
        offsetY: e.pointerType === "touch" ? -24 : 0,
      };
      slot.style.opacity = "0.35";
      canvas.style.cursor = "grabbing";
    });
    trayEl.appendChild(slot);
  });
}

// ---- Shadow & Zone Math ----
function getSunOffset() {
  const s = getWorldScale();
  const angleDeg = parseFloat(sunSlider.value);
  const rad = (angleDeg * Math.PI) / 180;
  const dist = (34 + Math.abs(angleDeg) * 0.45) * s;
  return {
    dx: Math.sin(rad) * dist,
    dy: (Math.cos(rad) * 26 + 16) * s,
  };
}

function getShorelineY(x, t) {
  const lvl = LEVELS[currentLevelIdx];
  const base = H * lvl.tideY;
  const wave = Math.sin(x * 0.018 + t * 1.6) * 7 + Math.sin(t * 0.9) * 6;
  return base + wave;
}

function getZoneAt(x, y) {
  const lvl = LEVELS[currentLevelIdx];
  const shoreY = getShorelineY(x, animTime);
  const wetEndY = H * (lvl.tideY + lvl.wetBand);
  if (y < shoreY + 6) return "water";
  if (y < wetEndY) return "wet";
  return "dry";
}

function isInUmbrellaShade(x, y) {
  const sun = getSunOffset();
  const s = getWorldScale();
  for (const it of placedItems) {
    if (it.kind !== "umbrella") continue;
    const sx = it.x + sun.dx;
    const sy = it.y + sun.dy;
    const r = (it.shadowR || 46) * 1.08 * s;
    const dist = Math.hypot(x - sx, y - sy);
    if (dist <= r) return true;
  }
  return false;
}

function evaluateBeach() {
  const chars = placedItems.filter((it) => it.kind === "char");
  const totalChars =
    chars.length + trayItems.filter((it) => it.kind === "char").length;

  let happyCount = 0;

  const grillerDist = 105 * getWorldScale();

  for (const c of chars) {
    const zone = getZoneAt(c.x, c.y);
    const shaded = isInUmbrellaShade(c.x, c.y);

    if (c.role === "sun") {
      c.happy = zone === "dry" && !shaded;
      c.statusIcon = c.happy ? "icon_check" : "icon_sun";
    } else if (c.role === "shade") {
      // Check if griller is too close
      const nearGriller = placedItems.some(
        (o) => o.role === "griller" && Math.hypot(o.x - c.x, o.y - c.y) < grillerDist
      );
      c.happy = zone === "dry" && shaded && !nearGriller;
      c.statusIcon = c.happy ? "icon_check" : nearGriller ? "icon_grumpy" : "icon_shade";
    } else if (c.role === "water") {
      c.happy = zone === "water";
      c.statusIcon = c.happy ? "icon_check" : "icon_wave";
    } else if (c.role === "wet") {
      c.happy = zone === "wet";
      c.statusIcon = c.happy ? "icon_check" : zone === "water" ? "icon_grumpy" : "icon_wave";
    } else if (c.role === "griller") {
      const nearReader = placedItems.some(
        (o) => o.role === "shade" && Math.hypot(o.x - c.x, o.y - c.y) < grillerDist
      );
      c.happy = zone === "dry" && !nearReader;
      c.statusIcon = c.happy ? "icon_check" : "icon_grumpy";
    }

    if (c.happy) happyCount++;
  }

  happyCounter.textContent = `${happyCount} / ${totalChars}`;

  if (!winTriggered && totalChars > 0 && happyCount === totalChars && trayItems.filter((t) => t.kind === "char").length === 0) {
    winTriggered = true;
    setTimeout(triggerWin, 550);
  }
}

function triggerWin() {
  playWinChime();
  const lvl = LEVELS[currentLevelIdx];
  winTitle.textContent = lvl.winTitle;
  winSub.textContent = lvl.winSub;
  btnNext.textContent = currentLevelIdx < LEVELS.length - 1 ? "Next Hour →" : "Play Again ☀️";

  // Capture canvas snapshot for the Polaroid
  try {
    polaroidImg.src = canvas.toDataURL("image/png");
  } catch (e) {
    // ignore if tainted
  }
  winModal.classList.remove("hidden");
}

// ---- Particles ----
function spawnParticles(x, y, inWater) {
  const count = inWater ? 14 : 10;
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const spd = 25 + Math.random() * 55;
    particles.push({
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      r: 2.5 + Math.random() * 3.5,
      life: 0.45 + Math.random() * 0.25,
      maxLife: 0.65,
      color: inWater ? "rgba(255,255,255,0.85)" : "rgba(222,193,144,0.85)",
    });
  }
}

// ---- Pointer Input on Canvas ----
function getCanvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function findMovableAt(pos) {
  const s = getWorldScale();
  for (let i = placedItems.length - 1; i >= 0; i--) {
    const it = placedItems[i];
    if (it.locked) continue;
    const hitR = it.size * 0.48 * s;
    if (Math.hypot(pos.x - it.x, pos.y - it.y) <= hitR) {
      return { item: it, index: i };
    }
  }
  return null;
}

canvas.addEventListener("pointerdown", (e) => {
  initAudio();
  const pos = getCanvasPos(e);
  const hit = findMovableAt(pos);
  if (hit) {
    const it = hit.item;
    dragging = {
      item: it,
      fromTrayIdx: -1,
      x: pos.x,
      y: pos.y,
      offsetX: it.x - pos.x,
      offsetY: it.y - pos.y,
    };
    placedItems.splice(hit.index, 1);
    hoveredItem = null;
    canvas.style.cursor = "grabbing";
  }
});

canvas.addEventListener("pointermove", (e) => {
  if (dragging) return;
  const pos = getCanvasPos(e);
  const hit = findMovableAt(pos);
  hoveredItem = hit ? hit.item : null;
  canvas.style.cursor = hoveredItem ? "grab" : "default";
});

canvas.addEventListener("pointerleave", () => {
  if (!dragging) {
    hoveredItem = null;
    canvas.style.cursor = "default";
  }
});

window.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  const pos = getCanvasPos(e);
  dragging.x = pos.x;
  dragging.y = pos.y;
});

window.addEventListener("pointerup", () => {
  if (!dragging) return;
  const { item, fromTrayIdx, x, y, offsetX, offsetY } = dragging;
  const dropX = Math.max(28, Math.min(W - 28, x + offsetX));
  const dropY = Math.max(28, Math.min(H - 28, y + offsetY));

  const droppedInside = x >= 0 && x <= W && y >= 0 && y <= H;
  if (droppedInside) {
    item.x = dropX;
    item.y = dropY;
    item.nx = dropX / W;
    item.ny = dropY / H;
    item.scale = 1.24; // squash & stretch pop
    item.scaleVel = 0;
    placedItems.push(item);
    if (fromTrayIdx >= 0) {
      trayItems.splice(fromTrayIdx, 1);
    }
    const inWater = getZoneAt(dropX, dropY) === "water";
    playDropSfx(item.kind, inWater);
    spawnParticles(dropX, dropY, inWater);
  } else if (fromTrayIdx < 0) {
    // Returned to tray if dragged outside canvas (bottom dock or right sidebar)
    trayItems.push(item);
  }

  dragging = null;
  canvas.style.cursor = "default";
  renderTray();
  evaluateBeach();
});

// ---- Keyboard Shortcuts (Desktop) ----
window.addEventListener("keydown", (e) => {
  if (e.target && e.target.tagName === "INPUT" && e.key !== "r" && e.key !== "R" && e.key !== "m" && e.key !== "M") {
    return;
  }
  if (!winModal.classList.contains("hidden")) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      btnNext.click();
    }
    return;
  }
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    sunSlider.value = Math.max(-55, parseFloat(sunSlider.value) - 5);
    evaluateBeach();
  } else if (e.key === "ArrowRight") {
    e.preventDefault();
    sunSlider.value = Math.min(55, parseFloat(sunSlider.value) + 5);
    evaluateBeach();
  } else if (e.key === "r" || e.key === "R") {
    btnReset.click();
  } else if (e.key === "m" || e.key === "M") {
    btnSound.click();
  }
});

sunSlider.addEventListener("input", () => {
  evaluateBeach();
});

btnReset.addEventListener("click", () => {
  playTone(300, 0.08, "sine", 0.08, 0.8);
  loadLevel(currentLevelIdx);
});

btnNext.addEventListener("click", () => {
  playTone(440, 0.1, "triangle", 0.1, 1.2);
  loadLevel(currentLevelIdx + 1);
});

// ---- Render Loop ----
function drawBeach(t) {
  const lvl = LEVELS[currentLevelIdx];
  const wetEndY = H * (lvl.tideY + lvl.wetBand);

  // 1. Dry Sand base
  const sandGrad = ctx.createLinearGradient(0, wetEndY - 20, 0, H);
  sandGrad.addColorStop(0, "#f5e3be");
  sandGrad.addColorStop(1, "#faeed6");
  ctx.fillStyle = sandGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. Wet Sand band
  const wetGrad = ctx.createLinearGradient(0, H * lvl.tideY - 20, 0, wetEndY + 14);
  wetGrad.addColorStop(0, "#d7b47c");
  wetGrad.addColorStop(0.75, "#e2c491");
  wetGrad.addColorStop(1, "rgba(245, 227, 190, 0)");
  ctx.fillStyle = wetGrad;
  ctx.fillRect(0, 0, W, wetEndY + 14);

  // Sand grain specks
  for (const s of sandSpecks) {
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Turquoise Ocean + Animated Foam Waves
  const seaGrad = ctx.createLinearGradient(0, 0, 0, H * (lvl.tideY + 0.06));
  seaGrad.addColorStop(0, "#0b7c94");
  seaGrad.addColorStop(0.55, "#1fb3ba");
  seaGrad.addColorStop(1, "#72dfd6");

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  for (let x = W; x >= 0; x -= 12) {
    ctx.lineTo(x, getShorelineY(x, t));
  }
  ctx.lineTo(0, getShorelineY(0, t));
  ctx.closePath();
  ctx.fillStyle = seaGrad;
  ctx.fill();

  // Subtle sunbeam shimmer on water/sand driven by sun slider
  const sunAngle = parseFloat(sunSlider.value) || 0;
  const sunX = W * (0.5 - (sunAngle / 55) * 0.42);
  const sunGlow = ctx.createRadialGradient(sunX, 0, 10, sunX, 0, W * 0.72);
  sunGlow.addColorStop(0, "rgba(255, 246, 200, 0.28)");
  sunGlow.addColorStop(0.5, "rgba(255, 238, 175, 0.10)");
  sunGlow.addColorStop(1, "rgba(255, 238, 175, 0)");
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, W, H);

  // White sea foam crest
  ctx.beginPath();
  for (let x = 0; x <= W; x += 10) {
    const y = getShorelineY(x, t);
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = "rgba(255, 255, 255, 0.88)";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.stroke();

  // Secondary gentle ripple line in shallow water
  ctx.beginPath();
  for (let x = 0; x <= W; x += 12) {
    const y = getShorelineY(x, t + 1.2) - 24;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawSprite(item, x, y, scale = 1, alpha = 1) {
  const img = sprites[item.sprite];
  if (!img || !img.complete || img.naturalWidth === 0) return;
  const ws = getWorldScale();
  const aspect = img.naturalWidth / img.naturalHeight;
  let dw = item.size * ws * scale;
  let dh = item.size * ws * scale;
  if (aspect > 1) dh = dw / aspect;
  else dw = dh * aspect;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (item === hoveredItem && !dragging) {
    ctx.beginPath();
    ctx.arc(0, 0, item.size * ws * 0.44, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  if (item.role === "water" && getZoneAt(x, y) === "water") {
    ctx.translate(0, Math.sin(animTime * 2.6 + x) * 2.5);
  }
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

function drawShadows() {
  const sun = getSunOffset();
  const ws = getWorldScale();
  const allUmbrellas = placedItems.filter((it) => it.kind === "umbrella");
  if (dragging && dragging.item.kind === "umbrella") {
    allUmbrellas.push({
      ...dragging.item,
      x: dragging.x + dragging.offsetX,
      y: dragging.y + dragging.offsetY,
      preview: true,
    });
  }

  for (const u of allUmbrellas) {
    const sx = u.x + sun.dx;
    const sy = u.y + sun.dy;
    const r = (u.shadowR || 46) * ws;

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(sx, sy, r * 1.05, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fillStyle = u.preview ? "rgba(31, 95, 110, 0.28)" : "rgba(58, 46, 36, 0.24)";
    ctx.fill();
    if (u.preview) {
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawThoughtBubbles() {
  const ws = getWorldScale();
  for (const it of placedItems) {
    if (it.kind !== "char" || !it.statusIcon) continue;
    const img = sprites[it.statusIcon];
    if (!img || !img.complete) continue;
    const bob = Math.sin(animTime * 3.2 + it.x) * 2.5;
    const bx = it.x + 18 * ws;
    const by = it.y - it.size * ws * 0.56 + bob;
    const bSize = (it.happy ? 28 : 34) * ws;
    ctx.drawImage(img, bx - bSize / 2, by - bSize / 2, bSize, bSize);
  }
}

function updateAndDrawParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function updateAndDrawSeagull(dt) {
  gull.x += gull.vx * dt;
  gull.y += Math.sin(animTime * 2) * 14 * dt;
  if (gull.x > W + 120) {
    gull.x = -100;
    gull.y = 120 + Math.random() * (H * 0.55);
  }
  const img = sprites["prop_seagull_fly"];
  if (img && img.complete) {
    // Soft ground shadow
    ctx.save();
    ctx.fillStyle = "rgba(58,46,36,0.12)";
    ctx.beginPath();
    ctx.ellipse(gull.x + 18, gull.y + 42, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(gull.x, gull.y);
    ctx.rotate(Math.PI * 0.42);
    ctx.drawImage(img, -22, -22, 44, 44);
    ctx.restore();
  }
}

let lastTs = performance.now();
function loop(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  animTime += dt;

  // Spring scale physics for juicy drop bounce
  for (const it of placedItems) {
    if (Math.abs(it.scale - 1) > 0.002 || Math.abs(it.scaleVel) > 0.002) {
      const force = (1 - it.scale) * 180;
      it.scaleVel = (it.scaleVel + force * dt) * 0.78;
      it.scale += it.scaleVel * dt;
    } else {
      it.scale = 1;
      it.scaleVel = 0;
    }
  }

  ctx.clearRect(0, 0, W, H);
  drawBeach(animTime);

  // Layer 1: Towels & Props
  for (const it of placedItems) {
    if (it.kind === "towel" || it.kind === "prop") drawSprite(it, it.x, it.y, it.scale);
  }

  // Layer 2: Dynamic Umbrella Shadows
  drawShadows();

  // Layer 3: Characters
  for (const it of placedItems) {
    if (it.kind === "char") drawSprite(it, it.x, it.y, it.scale);
  }

  // Layer 4: Umbrellas (above characters!)
  for (const it of placedItems) {
    if (it.kind === "umbrella") drawSprite(it, it.x, it.y, it.scale);
  }

  // Layer 5: Thought bubbles & Particles
  drawThoughtBubbles();
  updateAndDrawParticles(dt);

  // Layer 6: Currently dragged item
  if (dragging) {
    const ws = getWorldScale();
    const dx = dragging.x + dragging.offsetX;
    const dy = dragging.y + dragging.offsetY;
    ctx.save();
    ctx.beginPath();
    ctx.arc(dx, dy, dragging.item.size * ws * 0.42, 0, Math.PI * 2);
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
    drawSprite(dragging.item, dx, dy - 6, 1.12, 0.95);
  }

  // Layer 7: Ambient flying seagull
  updateAndDrawSeagull(dt);

  requestAnimationFrame(loop);
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
loadLevel(0);
requestAnimationFrame(loop);
