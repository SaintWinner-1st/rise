/* Rise — offline goal app. All data in localStorage. No AI, no network, no accounts. */
(function () {
  "use strict";

  const KEY = "rise.v1";
  const AREAS = {
    purity: { name: "Purity", icon: "🛡️", color: "#a78bfa", streakName: "Clean streak" },
    mood:   { name: "Mood", icon: "🌤️", color: "#fbbf24", streakName: "Check-in streak" },
    social: { name: "Courage", icon: "💬", color: "#38bdf8", streakName: "Courage streak" },
    prayer: { name: "Prayer", icon: "🙏", color: "#34d399", streakName: "Prayer streak" }
  };
  const AREA_KEYS = ["purity", "mood", "social", "prayer"];
  const GOAL_XP = 10, MOOD_XP = 5, BONUS_XP = 25;
  const CH_XP = { easy: 10, medium: 15, hard: 25 };
  const MOODS = [["😞", "Rough"], ["😕", "Low"], ["😐", "Okay"], ["🙂", "Good"], ["😄", "Great"]];
  const MOOD_NOTES = ["", "Rough days count too. Be gentle with yourself.", "Low is okay. One small thing is enough today.", "Okay is a solid place to be.", "Good day. Notice what's working.", "Great day! Soak it in."];
  const LEVELS = [
    [0, "Seed"], [40, "Sprout"], [100, "Sapling"], [180, "Young Tree"], [300, "Growing Strong"],
    [450, "Full Tree"], [650, "Blossoming"], [900, "Fruit Bearer"], [1200, "Flourishing"], [1600, "Mighty Oak"],
    [2100, "Ancient Oak"], [2700, "Evergreen Legend"]
  ];
  const STAGES = [
    { min: 1, name: "Seed", desc: "Every tree starts here." },
    { min: 2, name: "Sprout", desc: "Your first leaves are showing." },
    { min: 3, name: "Sapling", desc: "Growing taller every day." },
    { min: 4, name: "Young Tree", desc: "Branches are reaching out." },
    { min: 6, name: "Full Tree", desc: "A strong, full canopy." },
    { min: 7, name: "Blossoming", desc: "Your effort is blooming." },
    { min: 8, name: "Fruit-Bearing", desc: "Your tree is bearing fruit." }
  ];
  const MILESTONES = [3, 7, 14, 30, 90];
  const RESET_MSGS = [
    "Hey, it's okay. Starting over isn't failing. Every restart is proof you haven't given up.",
    "No shame here. You're still the same person working toward something good. Day one starts now.",
    "Slipping doesn't erase the progress you made. Take a breath, be kind to yourself, and keep going.",
    "You're not starting from zero. You're starting from experience. You've got this.",
    "Everyone stumbles. What matters is that you're here, trying again. Proud of you for not quitting."
  ];

  // ---------- utils ----------
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = () => Math.random().toString(36).slice(2, 9);
  const pad = n => String(n).padStart(2, "0");
  const dkey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const today = () => dkey(new Date());
  const parseD = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = parseD(k); d.setDate(d.getDate() + n); return dkey(d); };
  const diffDays = (a, b) => Math.round((parseD(b) - parseD(a)) / 86400000);
  const dayOfYear = () => { const d = new Date(); return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000); };
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const clone = o => JSON.parse(JSON.stringify(o));

  // ---------- state ----------
  function defaultGoals() {
    return {
      purity: [
        { id: uid(), text: "No scrolling in bed before sleep" },
        { id: uid(), text: "Phone charges outside my bedroom" },
        { id: uid(), text: "Clean today" }
      ],
      mood: [
        { id: uid(), text: "10-minute walk" },
        { id: uid(), text: "Drink enough water" },
        { id: uid(), text: "Get some sunlight" },
        { id: uid(), text: "Message one person" }
      ],
      social: [
        { id: uid(), text: "Said hi or smiled at someone" }
      ],
      prayer: [
        { id: uid(), text: "Morning prayer" },
        { id: uid(), text: "Night prayer" }
      ]
    };
  }
  function defaults() {
    const t = today();
    return {
      version: 1, created: t, xp: 0,
      goals: defaultGoals(),
      days: {},
      clean: { start: t, best: 0, lastResetMsg: -1 },
      courageTotal: 0, courageDone: [],
      badges: {},
      messages: clone(window.RISE_DEFAULTS),
      challenges: clone(window.RISE_CHALLENGES),
      settings: { haptics: true, name: "" },
      seenLevel: 1
    };
  }
  let S = load();
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaults();
      return migrate(JSON.parse(raw));
    } catch (e) { return defaults(); }
  }
  function migrate(o) {
    const d = defaults();
    const s = Object.assign(d, o || {});
    s.goals = Object.assign(defaultGoals(), o.goals || {});
    s.messages = Object.assign(clone(window.RISE_DEFAULTS), o.messages || {});
    s.settings = Object.assign(d.settings, o.settings || {});
    s.clean = Object.assign(d.clean, o.clean || {});
    if (!Array.isArray(s.challenges) || !s.challenges.length) s.challenges = clone(window.RISE_CHALLENGES);
    return s;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast("⚠️", "Couldn't save", "Storage is full or blocked."); } }

  function day(k = today()) {
    if (!S.days[k]) S.days[k] = { done: {}, mood: 0, ch: null, chDone: [], bonus: false };
    const d = S.days[k];
    d.done = d.done || {}; d.chDone = d.chDone || [];
    return d;
  }

  // ---------- scoring ----------
  function levelInfo(xp = S.xp) {
    let lvl = 1;
    for (let i = 0; i < LEVELS.length; i++) if (xp >= LEVELS[i][0]) lvl = i + 1;
    const cur = LEVELS[lvl - 1][0];
    const next = LEVELS[lvl] ? LEVELS[lvl][0] : null;
    return { lvl, title: LEVELS[lvl - 1][1], cur, next, pct: next ? Math.min(100, (xp - cur) / (next - cur) * 100) : 100 };
  }
  function stageFor(lvl) { let s = STAGES[0], i = 0; STAGES.forEach((st, j) => { if (lvl >= st.min) { s = st; i = j; } }); return Object.assign({ idx: i }, s); }

  function allGoals() { const out = []; AREA_KEYS.forEach(a => S.goals[a].forEach(g => out.push({ area: a, g }))); return out; }
  function completionsOn(k) {
    const d = S.days[k]; if (!d) return 0;
    let n = 0;
    allGoals().forEach(({ g }) => { if (d.done && d.done[g.id]) n++; });
    // goals deleted later still count in history
    if (d.done) Object.keys(d.done).forEach(id => { if (d.done[id] && !allGoals().some(x => x.g.id === id)) n++; });
    n += (d.chDone || []).length;
    if (d.mood) n++;
    return n;
  }
  function areaActive(k, area) {
    const d = S.days[k]; if (!d) return false;
    if (area === "mood" && d.mood) return true;
    if (area === "social" && (d.chDone || []).length) return true;
    return S.goals[area].some(g => d.done && d.done[g.id]);
  }
  function anyActive(k) { return completionsOn(k) > 0; }
  function streakOf(fn) {
    let k = today();
    if (!fn(k)) k = addDays(k, -1); // today not done yet doesn't break the streak
    let n = 0;
    while (fn(k) && n < 3650) { n++; k = addDays(k, -1); }
    return n;
  }
  const areaStreak = a => streakOf(k => areaActive(k, a));
  const dailyStreak = () => streakOf(anyActive);
  function cleanDays() { return Math.max(0, diffDays(S.clean.start, today())); }
  function bestClean() { return Math.max(S.clean.best || 0, cleanDays()); }
  function daysSinceActive() {
    const ks = Object.keys(S.days).filter(anyActive).sort();
    if (!ks.length) return 0;
    return diffDays(ks[ks.length - 1], today());
  }
  function areaTotals() {
    const t = { purity: 0, mood: 0, social: 0, prayer: 0 };
    Object.values(S.days).forEach(d => {
      AREA_KEYS.forEach(a => S.goals[a].forEach(g => { if (d.done && d.done[g.id]) t[a]++; }));
      if (d.mood) t.mood++;
      t.social += (d.chDone || []).length;
    });
    return t;
  }
  function totalCompletions() { return Object.keys(S.days).reduce((n, k) => n + completionsOn(k), 0); }
  function allDoneToday() {
    const d = day(); const gs = allGoals();
    return gs.length > 0 && gs.every(({ g }) => d.done[g.id]);
  }

  // ---------- challenges ----------
  function ensureChallenge() {
    const d = day();
    if (!d.ch || !S.challenges[d.ch.i]) {
      const i = (dayOfYear() * 7 + 3) % S.challenges.length;
      d.ch = { i, list: [i] };
    }
    return d.ch;
  }
  function newChallenge() {
    const d = day(); const c = ensureChallenge();
    const pool = S.challenges.map((_, i) => i).filter(i => !c.list.includes(i));
    const from = pool.length ? pool : S.challenges.map((_, i) => i).filter(i => i !== c.i);
    if (!from.length) return;
    c.i = pick(from); c.list.push(c.i);
    if (!pool.length) c.list = [c.i];
    save(); haptic(8); renderHome();
  }

  // ---------- feedback ----------
  function haptic(p) { if (S.settings.haptics && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } }
  function xpPop(x, y, text) {
    const el = document.createElement("div");
    el.className = "xp-pop"; el.textContent = text;
    el.style.left = x + "px"; el.style.top = y + "px";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1150);
  }
  let toastTimer;
  function toast(icon, title, sub) {
    document.querySelectorAll(".toast").forEach(t => t.remove());
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = '<span class="ti">' + icon + '</span><span>' + esc(title) + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span>";
    document.body.appendChild(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 320); }, 3200);
  }
  function levelUpFx(lvl, title) {
    const el = document.createElement("div");
    el.className = "levelup";
    el.innerHTML = '<div class="box"><div style="font-size:54px">🌳</div><div class="big">Level ' + lvl + '</div><div class="t">' + esc(title) + '</div><div class="s">Your tree grew! Keep going.</div></div>';
    document.body.appendChild(el);
    haptic([30, 40, 30, 40, 80]);
    confetti(160);
    setTimeout(() => el.remove(), 2700);
  }

  // confetti
  const fx = $("#fx"); const fxc = fx.getContext("2d");
  let parts = [], raf = null;
  function sizeFx() { fx.width = innerWidth * devicePixelRatio; fx.height = innerHeight * devicePixelRatio; fxc.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); }
  addEventListener("resize", sizeFx); sizeFx();
  function confetti(n = 120, originY = 0.35) {
    const colors = ["#8b7cff", "#ff7ab8", "#fbbf24", "#34d399", "#38bdf8", "#fda4af", "#fff"];
    for (let i = 0; i < n; i++) {
      parts.push({
        x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * originY,
        vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4,
        s: Math.random() * 7 + 4, r: Math.random() * Math.PI, vr: (Math.random() - .5) * .3,
        c: pick(colors), life: 1, shape: Math.random() < .5 ? 0 : 1
      });
    }
    if (!raf) raf = requestAnimationFrame(tickFx);
  }
  function tickFx() {
    fxc.clearRect(0, 0, innerWidth, innerHeight);
    parts.forEach(p => {
      p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.life -= 0.008;
      fxc.save(); fxc.globalAlpha = Math.max(0, p.life); fxc.translate(p.x, p.y); fxc.rotate(p.r); fxc.fillStyle = p.c;
      if (p.shape) fxc.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); else { fxc.beginPath(); fxc.arc(0, 0, p.s / 2, 0, 7); fxc.fill(); }
      fxc.restore();
    });
    parts = parts.filter(p => p.life > 0 && p.y < innerHeight + 30);
    if (parts.length) raf = requestAnimationFrame(tickFx); else { raf = null; fxc.clearRect(0, 0, innerWidth, innerHeight); }
  }

  // ---------- rewards after actions ----------
  let pendingFx = [];
  function afterChange(prevLevel, prevBadges) {
    const li = levelInfo();
    if (li.lvl > prevLevel) { S.seenLevel = li.lvl; pendingFx.push(() => levelUpFx(li.lvl, li.title)); }
    const fresh = checkBadges();
    fresh.forEach(b => pendingFx.push(() => { toast(b.icon, "Badge unlocked: " + b.name, b.desc); haptic([20, 30, 60]); if (b.celebrate) confetti(110); }));
    save();
    renderAll();
    const q = pendingFx; pendingFx = [];
    q.forEach((f, i) => setTimeout(f, i * 900));
    if (treeAnim) { const a = treeAnim; treeAnim = null; setTimeout(() => animateTree(a), 30); }
  }

  const BADGES = (() => {
    const b = [{ id: "first", icon: "🌱", name: "First Step", desc: "Complete your first goal", test: () => totalCompletions() >= 1 }];
    const meta = {
      daily: ["🔥", "On Fire"], purity: ["🛡️", "Clean"], mood: ["🌤️", "Mood"], social: ["💬", "Courage"], prayer: ["🙏", "Prayer"]
    };
    ["daily", ...AREA_KEYS].forEach(a => MILESTONES.forEach(m => {
      b.push({
        id: a + m, icon: meta[a][0], name: meta[a][1] + " " + m, desc: m + "-day " + (a === "daily" ? "daily" : AREAS[a].streakName.toLowerCase()),
        celebrate: true,
        test: () => (a === "daily" ? dailyStreak() : a === "purity" ? bestClean() : areaStreak(a)) >= m
      });
    }));
    b.push({ id: "c10", icon: "🦁", name: "Brave x10", desc: "Finish 10 courage challenges", test: () => S.courageTotal >= 10 });
    b.push({ id: "c25", icon: "🦸", name: "Brave x25", desc: "Finish 25 courage challenges", test: () => S.courageTotal >= 25 });
    b.push({ id: "bonus1", icon: "⭐", name: "Perfect Day", desc: "Finish every goal in a day", test: () => Object.values(S.days).some(d => d.bonus) });
    b.push({ id: "bonus7", icon: "🌟", name: "Perfect Week", desc: "7 perfect days", test: () => Object.values(S.days).filter(d => d.bonus).length >= 7 });
    b.push({ id: "lvl5", icon: "🌳", name: "Growing Strong", desc: "Reach level 5", test: () => levelInfo().lvl >= 5 });
    b.push({ id: "lvl8", icon: "🍎", name: "Fruit Bearer", desc: "Reach level 8", test: () => levelInfo().lvl >= 8 });
    b.push({ id: "all4", icon: "🌈", name: "Balanced", desc: "Do something in all 4 areas in one day", test: () => Object.keys(S.days).some(k => AREA_KEYS.every(a => areaActive(k, a))) });
    return b;
  })();
  function checkBadges() {
    const fresh = [];
    BADGES.forEach(b => { if (!S.badges[b.id] && b.test()) { S.badges[b.id] = today(); fresh.push(b); } });
    return fresh;
  }

  // ---------- actions ----------
  let treeAnim = null;
  function toggleGoal(area, id, ev) {
    const d = day(); const prevLevel = levelInfo().lvl;
    const wasDone = !!d.done[id];
    if (wasDone) { delete d.done[id]; S.xp = Math.max(0, S.xp - GOAL_XP); haptic(6); treeAnim = null; }
    else {
      d.done[id] = true; S.xp += GOAL_XP; haptic(15);
      if (ev) xpPop(ev.clientX, ev.clientY - 10, "+" + GOAL_XP + " XP");
      treeAnim = { area };
      checkBonus(ev);
    }
    afterChange(prevLevel);
    const el = document.querySelector('[data-goal="' + id + '"]'); if (el && !wasDone) el.classList.add("pop");
  }
  function checkBonus(ev) {
    const d = day();
    if (!d.bonus && allDoneToday()) {
      d.bonus = true; S.xp += BONUS_XP;
      setTimeout(() => { toast("⭐", "All goals done! +" + BONUS_XP + " XP bonus", "Perfect day. Your tree is proud of you."); confetti(140); haptic([20, 40, 20, 40, 60]); }, 300);
    }
  }
  function setMood(v, ev) {
    const d = day(); const prevLevel = levelInfo().lvl;
    if (d.mood === v) return;
    if (!d.mood) { S.xp += MOOD_XP; if (ev) xpPop(ev.clientX, ev.clientY - 10, "+" + MOOD_XP + " XP"); treeAnim = { area: "mood" }; }
    d.mood = v; haptic(12);
    afterChange(prevLevel);
  }
  function toggleChallenge(ev) {
    const d = day(); const c = ensureChallenge(); const prevLevel = levelInfo().lvl;
    const ch = S.challenges[c.i]; const xp = CH_XP[ch.level] || 10;
    const idx = d.chDone.findIndex(x => x.i === c.i);
    if (idx >= 0) {
      d.chDone.splice(idx, 1); S.xp = Math.max(0, S.xp - xp); S.courageTotal = Math.max(0, S.courageTotal - 1); haptic(6);
    } else {
      d.chDone.push({ i: c.i, text: ch.text, level: ch.level }); S.xp += xp; S.courageTotal++; haptic([15, 30, 25]);
      if (ev) xpPop(ev.clientX, ev.clientY - 10, "+" + xp + " XP");
      treeAnim = { area: "social" };
      setTimeout(() => toast("🦁", "Brave move!", "That's " + S.courageTotal + " courage challenge" + (S.courageTotal === 1 ? "" : "s") + " done."), 200);
    }
    save(); afterChange(prevLevel);
  }
  function resetClean() {
    const cur = cleanDays();
    S.clean.best = Math.max(S.clean.best || 0, cur);
    let i = Math.floor(Math.random() * RESET_MSGS.length);
    if (i === S.clean.lastResetMsg) i = (i + 1) % RESET_MSGS.length;
    S.clean.lastResetMsg = i;
    if (!Array.isArray(S.clean.log)) S.clean.log = [];
    S.clean.log.push({ day: today(), days: cur });
    if (S.clean.log.length > 50) S.clean.log = S.clean.log.slice(-50);
    S.clean.start = today();
    S.clean.startAt = Date.now();
    save(); haptic(10);
    showModal('<div style="font-size:46px">🌱</div><h2>Fresh start</h2><p class="muted" style="font-size:15px;color:#d6d9e8">' + esc(RESET_MSGS[i]) + '</p>' +
      (S.clean.best ? '<p class="muted">Your best streak so far: <b>' + S.clean.best + ' day' + (S.clean.best === 1 ? "" : "s") + '</b>. You can get there again.</p>' : "") +
      '<div class="actions"><button class="btn primary" data-close>Keep going</button></div>');
    renderAll();
  }

  // ---------- TREE (flat illustration) ----------
  // Deterministic layout from level + per-area totals. Layered flat shapes only.
  function mulberry(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const f1 = n => (+n).toFixed(1);
  // rounded, slightly lobed canopy outline
  function blobPath(cx, cy, rx, ry, seed, lobes) {
    const rnd = mulberry(seed), n = lobes * 2, pts = [];
    const phase = rnd() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + i / n * Math.PI * 2;
      const k = 1 + 0.07 * Math.cos(lobes * (a + phase)) + (rnd() - .5) * 0.03;
      pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    const mids = pts.map((p, i) => { const q = pts[(i + 1) % n]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; });
    let d = 'M' + f1(mids[n - 1][0]) + ' ' + f1(mids[n - 1][1]);
    for (let i = 0; i < n; i++) d += 'Q' + f1(pts[i][0]) + ' ' + f1(pts[i][1]) + ' ' + f1(mids[i][0]) + ' ' + f1(mids[i][1]);
    return d + 'Z';
  }
  function inBlob(x, y, c, m) { const dx = (x - c.x) / (c.rx * m), dy = (y - c.y) / (c.ry * m); return dx * dx + dy * dy <= 1; }
  // flat leaf pointing up from its base
  function flatLeaf(x, y, rot, s, fill, i, cls) {
    return '<g transform="translate(' + f1(x) + ' ' + f1(y) + ') rotate(' + f1(rot) + ')"><g class="' + (cls || "leaf") + '" style="animation-delay:' + ((i % 10) * .05) + 's"><path d="M0 0C' + f1(-s * .62) + ' ' + f1(-s * .38) + ' ' + f1(-s * .5) + ' ' + f1(-s * 1.05) + ' 0 ' + f1(-s * 1.35) + 'C' + f1(s * .5) + ' ' + f1(-s * 1.05) + ' ' + f1(s * .62) + ' ' + f1(-s * .38) + ' 0 0Z" fill="' + fill + '"/></g></g>';
  }
  function flatFlower(x, y, i, dull) {
    let p = '<g transform="translate(' + f1(x) + ' ' + f1(y) + ')"><g class="flower" style="animation-delay:' + (i * .06) + 's">';
    for (let k = 0; k < 5; k++) { const a = (k * 72 - 90) * Math.PI / 180; p += '<circle cx="' + f1(Math.cos(a) * 3.1) + '" cy="' + f1(Math.sin(a) * 3.1) + '" r="2.7" fill="var(--fl-petal)"/>'; }
    p += '<circle r="1.9" fill="var(--fl-center)"/></g></g>';
    return p;
  }
  function flatFruit(x, y, i) {
    return '<g transform="translate(' + f1(x) + ' ' + f1(y) + ')"><g class="fruit" style="animation-delay:' + (i * .08) + 's"><path d="M0 -5.2q1.5 -2.6 3.6 -3" stroke="var(--trunk-dk)" stroke-width="1.4" fill="none" stroke-linecap="round"/><circle r="6.6" fill="var(--fr-a)"/><path d="M-4.2 -2.6a4.6 4.6 0 0 1 2.6 -2.6" stroke="#fff" stroke-width="1.3" stroke-linecap="round" fill="none" opacity=".55"/></g></g>';
  }
  // tapered trunk / branch with rounded ends, flat fill
  function taper(x0, y0, x1, y1, w0, w1, bend) {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L, ny = dx / L;
    const mx = (x0 + x1) / 2 + nx * bend, my = (y0 + y1) / 2 + ny * bend;
    return 'M' + f1(x0 + nx * w0 / 2) + ' ' + f1(y0 + ny * w0 / 2) +
      'Q' + f1(mx + nx * (w0 + w1) / 4) + ' ' + f1(my + ny * (w0 + w1) / 4) + ' ' + f1(x1 + nx * w1 / 2) + ' ' + f1(y1 + ny * w1 / 2) +
      'Q' + f1(x1 + dx / L * w1 * .5) + ' ' + f1(y1 + dy / L * w1 * .5) + ' ' + f1(x1 - nx * w1 / 2) + ' ' + f1(y1 - ny * w1 / 2) +
      'Q' + f1(mx - nx * (w0 + w1) / 4) + ' ' + f1(my - ny * (w0 + w1) / 4) + ' ' + f1(x0 - nx * w0 / 2) + ' ' + f1(y0 - ny * w0 / 2) +
      'Q' + f1(x0 - dx / L * w0 * .35) + ' ' + f1(y0 - dy / L * w0 * .35) + ' ' + f1(x0 + nx * w0 / 2) + ' ' + f1(y0 + ny * w0 / 2) + 'Z';
  }

  function treeSVG(animate) {
    const li = levelInfo(); const st = stageFor(li.lvl);
    const totals = areaTotals();
    const dull = daysSinceActive() >= 2;
    const rnd = mulberry(4242);
    const W = 320, H = 290, cx = 160, ground = 246;
    const stage = st.idx; // 0..6
    let s = '';

    // ---- scenery: faint floating particles (flat) ----
    const prnd = mulberry(99);
    for (let i = 0; i < 16; i++) {
      const x = 14 + prnd() * 292, y = 16 + prnd() * 190, rr = prnd() * 1.3 + .7;
      s += '<circle class="particle" style="animation-delay:' + f1(-prnd() * 6) + 's;animation-duration:' + f1(5 + prnd() * 4) + 's" cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + f1(rr) + '" fill="var(--pt)" opacity="' + f1(prnd() * .35 + .15) + '"/>';
    }

    let tree = '';
    const gnd = () => {
      let g = '<defs><radialGradient id="gglow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="var(--glow)" stop-opacity=".55"/><stop offset=".55" stop-color="var(--glow)" stop-opacity=".18"/><stop offset="1" stop-color="var(--glow)" stop-opacity="0"/></radialGradient></defs>';
      g += '<ellipse cx="160" cy="' + (ground + 4) + '" rx="128" ry="30" fill="url(#gglow)"/>';
      g += '<ellipse cx="160" cy="' + (ground + 2) + '" rx="78" ry="11" fill="var(--glow)" opacity=".16"/>';
      g += '<ellipse cx="160" cy="' + (ground + 1) + '" rx="52" ry="6.5" fill="var(--glow-core)" opacity=".28"/>';
      return g;
    };
    const tufts = () => {
      let g = '';
      const T = [[104, 1], [214, -1], [84, -1], [236, 1], [126, -1], [196, 1]];
      T.forEach(([x, dir], i) => {
        if (stage < 2 && i > 3) return;
        const y = ground + 3 + (i % 2) * 2;
        g += '<g class="tuft" fill="' + (i % 2 ? 'var(--grass-b)' : 'var(--grass-a)') + '">' +
          '<path d="M' + x + ' ' + y + 'q' + (-3 * dir) + ' -8 ' + (-7 * dir) + ' -13q' + (6 * dir) + ' 3 ' + (8 * dir) + ' 13Z"/>' +
          '<path d="M' + (x + 1) + ' ' + y + 'q0 -10 1 -16q3 6 2 16Z"/>' +
          '<path d="M' + (x + 2) + ' ' + y + 'q' + (3 * dir) + ' -7 ' + (8 * dir) + ' -10q' + (-5 * dir) + ' 4 ' + (-6 * dir) + ' 10Z"/></g>';
      });
      return g;
    };

    if (stage === 0) {
      // seed resting on the glowing ground, with a tiny first shoot
      tree += '<ellipse cx="160" cy="' + (ground + 1) + '" rx="17" ry="3.5" fill="#000" opacity=".18"/>';
      tree += '<g class="seed"><path d="M160 ' + (ground - 1) + 'c-8 0-11-6-9-12c1.5-5 6-8 9-8s7.5 3 9 8c2 6-1 12-9 12Z" fill="var(--seed)"/>' +
        '<path d="M156 ' + (ground - 15) + 'q2 -3 4 -3.5" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".4" fill="none"/>' +
        '<path d="M160 ' + (ground - 20) + 'q0 -6 3 -9" stroke="var(--leaf-b)" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
        flatLeaf(163, ground - 28, 50, 6, 'var(--leaf-a)', 0, 'leaf') +
        flatLeaf(160, ground - 22, -60, 5, 'var(--leaf-b)', 2, 'leaf') + '</g>';
      // sparkles
      tree += '<g fill="var(--fl-center)"><path d="M132 214l1.6 3.6 3.6 1.6-3.6 1.6-1.6 3.6-1.6-3.6-3.6-1.6 3.6-1.6z"/><path d="M190 204l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2z"/></g>';
    } else if (stage === 1) {
      // sprout
      tree += '<ellipse cx="160" cy="' + (ground + 1) + '" rx="14" ry="3" fill="#000" opacity=".16"/>';
      tree += '<g class="trunk"><path d="' + taper(160, ground, 161, ground - 62, 4, 2.4, 1.4) + '" fill="var(--leaf-b)"/></g>';
      tree += flatLeaf(159, ground - 56, -62, 22, 'var(--leaf-a)', 0);
      tree += flatLeaf(161, ground - 57, 58, 19, 'var(--leaf-b)', 2);
      tree += '<circle cx="160" cy="' + (ground - 61) + '" r="2.6" fill="var(--leaf-b)"/>';
    } else {
      // ---- trunk + branches ----
      const heights = [0, 0, 58, 86, 112, 122, 126];
      const widths  = [0, 0, 6.5, 9, 12, 14, 15];
      const th = heights[stage], tw = widths[stage];
      const top = ground - th;
      const canopy = [];
      // canopy geometry per stage
      const G = {
        2: { rx: 30, ry: 27, cy: top - 16, lobes: 6 },
        3: { rx: 46, ry: 39, cy: top - 24, lobes: 7 },
        4: { rx: 64, ry: 52, cy: top - 34, lobes: 8 },
        5: { rx: 70, ry: 56, cy: top - 37, lobes: 8 },
        6: { rx: 72, ry: 58, cy: top - 38, lobes: 8 }
      }[stage];
      const main = { x: cx, y: G.cy, rx: G.rx, ry: G.ry, seed: 11 + stage, lobes: G.lobes };
      canopy.push(main);
      if (stage >= 3) {
        canopy.push({ x: cx - G.rx * .62, y: G.cy + G.ry * .42, rx: G.rx * .46, ry: G.ry * .46, seed: 31, lobes: 6 });
        canopy.push({ x: cx + G.rx * .64, y: G.cy + G.ry * .40, rx: G.rx * .44, ry: G.ry * .44, seed: 47, lobes: 6 });
      }
      if (stage >= 4) canopy.push({ x: cx + G.rx * .08, y: G.cy - G.ry * .62, rx: G.rx * .5, ry: G.ry * .46, seed: 59, lobes: 6 });

      // branches (under canopy)
      let branches = '';
      const tips = [];
      if (stage >= 3) {
        const branchDefs = [
          { area: "purity", side: -1, y: 0.66, len: 1.0 },
          { area: "mood", side: 1, y: 0.72, len: 1.0 },
          { area: "social", side: -1, y: 0.86, len: 0.8 },
          { area: "prayer", side: 1, y: 0.9, len: 0.8 }
        ];
        const reach = [0, 0, 0, 40, 56, 62, 64][stage];
        branchDefs.forEach(b => {
          const effort = totals[b.area];
          const grow = Math.min(1, 0.6 + effort * 0.025);
          const by = ground - th * b.y;
          const len = reach * b.len * grow;
          const ex = cx + b.side * len, ey = by - len * 0.7;
          branches += '<path class="branch" d="' + taper(cx, by + 4, ex, ey, Math.max(4, tw * .42), Math.max(2.5, tw * .2), b.side * 3) + '" fill="var(--trunk)"/>';
          tips.push({ x: ex, y: ey, area: b.area });
        });
      }
      // trunk with flat root flare
      const flare = tw * .55 + 3;
      let trunk = '<path class="trunk" d="M' + f1(cx - tw / 2 - flare) + ' ' + ground + 'Q' + f1(cx - tw / 2 - 1) + ' ' + (ground - 2) + ' ' + f1(cx - tw / 2) + ' ' + f1(ground - th * .18) +
        'Q' + f1(cx - tw * .42) + ' ' + f1(ground - th * .6) + ' ' + f1(cx - tw * .34 - 1) + ' ' + f1(top + 6) +
        'L' + f1(cx + tw * .34 + 1) + ' ' + f1(top + 6) +
        'Q' + f1(cx + tw * .42) + ' ' + f1(ground - th * .6) + ' ' + f1(cx + tw / 2) + ' ' + f1(ground - th * .18) +
        'Q' + f1(cx + tw / 2 + 1) + ' ' + (ground - 2) + ' ' + f1(cx + tw / 2 + flare) + ' ' + ground + 'Z" fill="var(--trunk)"/>';
      // flat darker stripe on the trunk (graphic, not shading)
      if (false) trunk += '<path d="M' + f1(cx + tw * .12) + ' ' + f1(top + 10) + 'Q' + f1(cx + tw * .2) + ' ' + f1(ground - th * .5) + ' ' + f1(cx + tw * .22) + ' ' + f1(ground - 4) + '" stroke="var(--trunk-dk)" stroke-width="' + f1(Math.max(1.6, tw * .16)) + '" stroke-linecap="round" fill="none" opacity=".55"/>';

      tree += '<g class="sway">' + branches + trunk;

      // canopy: back layer (offset down) then front layer
      const backOff = stage >= 3 ? 7 : 5;
      canopy.forEach((c, i) => {
        tree += '<path class="cluster" style="animation-delay:' + (i * .08) + 's" d="' + blobPath(c.x, c.y + backOff, c.rx, c.ry, c.seed, c.lobes) + '" fill="var(--leaf-b)"/>';
      });
      canopy.forEach((c, i) => {
        tree += '<path class="cluster" style="animation-delay:' + (i * .08 + .05) + 's" d="' + blobPath(c.x, c.y, c.rx, c.ry, c.seed, c.lobes) + '" fill="var(--leaf-a)"/>';
      });
      // flat graphic leaf-texture marks inside canopy (few, calm)
      const marks = stage === 2 ? 3 : stage === 3 ? 5 : 8;
      for (let i = 0; i < marks; i++) {
        const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * .62;
        const x = main.x + Math.cos(a) * main.rx * rr, y = main.y + Math.sin(a) * main.ry * rr - main.ry * .08;
        tree += flatLeaf(x, y + 4, (rnd() - .5) * 90, 5.5 + rnd() * 2, 'var(--leaf-b)', i, 'mark');
      }

      // area-colored accent leaves: count grows with completions
      const total = AREA_KEYS.reduce((n, a) => n + totals[a], 0);
      const leafCount = Math.min(stage >= 4 ? 22 : 12, Math.round(total * 0.35) + stage * 2);
      for (let i = 0, tries = 0; i < leafCount && tries < 400; tries++) {
        const c = canopy[Math.floor(rnd() * canopy.length)];
        const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * .9;
        const x = c.x + Math.cos(a) * c.rx * rr, y = c.y + Math.sin(a) * c.ry * rr;
        if (!canopy.some(k => inBlob(x, y, k, .9))) continue;
        const area = AREA_KEYS[i % 4];
        tree += flatLeaf(x, y + 4, (rnd() - .5) * 120, 5 + rnd() * 2, AREAS[area].color, i, 'leaf accent');
        i++;
      }

      // flowers: blossoming stage or streak milestones
      const flowers = (stage >= 5 ? 9 : 0) + milestoneFlowers();
      for (let i = 0, tries = 0; i < Math.min(flowers, 24) && tries < 400; tries++) {
        const c = canopy[Math.floor(rnd() * canopy.length)];
        const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * .88;
        const x = c.x + Math.cos(a) * c.rx * rr, y = c.y + Math.sin(a) * c.ry * rr;
        if (!canopy.some(k => inBlob(x, y, k, .86))) continue;
        tree += flatFlower(x, y, i, dull);
        i++;
      }
      // fruit
      if (stage >= 6) {
        const fruits = 6 + Math.min(6, Math.floor(bestClean() / 7));
        for (let i = 0, tries = 0; i < fruits && tries < 400; tries++) {
          const c = canopy[Math.floor(rnd() * canopy.length)];
          const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * .85;
          const x = c.x + Math.cos(a) * c.rx * rr, y = c.y + Math.sin(a) * c.ry * rr + 2;
          if (!canopy.some(k => inBlob(x, y, k, .82))) continue;
          tree += flatFruit(x, y, i);
          i++;
        }
      }
      tree += '</g>';
    }
    s += gnd();
    s += tufts();
    s += tree;
    return '<svg viewBox="0 24 ' + W + ' ' + (H - 24) + '" class="tree-svg' + (dull ? " dull" : "") + (animate ? " anim" : "") + '" role="img" aria-label="Your growing tree: ' + st.name + '">' + s + '</svg>';
  }

  function milestoneFlowers() {
    let n = 0;
    ["daily", ...AREA_KEYS].forEach(a => MILESTONES.forEach(m => { if (S.badges[a + m]) n++; }));
    return n;
  }
  function animateTree(a) {
    const svg = $(".tree-svg"); if (!svg) return;
    svg.classList.add("grow-pulse");
    const leaves = svg.querySelectorAll(".leaf");
    if (leaves.length) {
      const pool = Array.from(leaves).slice(-Math.min(leaves.length, 8));
      const el = pick(pool);
      el.classList.add("new-leaf");
      const p = el.querySelector("path") || el;
      if (a && a.area) p.setAttribute("fill", AREAS[a.area].color);
    }
    const wrap = $(".tree-wrap"); if (wrap) { wrap.classList.remove("flash"); void wrap.offsetWidth; wrap.classList.add("flash"); }
  }

  // ---------- line icons ----------
  const svgI = (d, extra) => '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + (extra || "") + '</svg>';
  const IC = {
    flame: svgI('<path d="M12 3c.6 3.2 3.8 4.6 3.8 8.6A3.8 3.8 0 0 1 12 15.4a3.8 3.8 0 0 1-3.8-3.8c0-1.6.8-2.7 1.6-3.6.2 1.2.8 1.9 1.5 2.2C11 7.8 11.2 5.4 12 3Z"/><path d="M7.2 12.8A6.5 6.5 0 0 0 12 21a6.5 6.5 0 0 0 4.8-8.2"/>'),
    bell: svgI('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15l1.5-2Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
    arrowUp: svgI('<path d="M7 17 17 7"/><path d="M9 7h8v8"/>'),
    cal: svgI('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    restart: svgI('<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4.2h4.2"/>'),
    chev: svgI('<path d="m9 6 6 6-6 6"/>'),
    chevL: svgI('<path d="m15 6-6 6 6 6"/>'),
    shield: svgI('<path d="M12 3 5 6v5.5c0 4.3 2.9 7.6 7 9.5 4.1-1.9 7-5.2 7-9.5V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>'),
    sun: svgI('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M5.3 18.7l1.5-1.5M17.2 6.8l1.5-1.5"/>'),
    chat: svgI('<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5v-7Z"/>'),
    pray: svgI('<path d="M12 3v9"/><path d="M8.5 6.5c0 4 .8 6.5 3.5 8.5 2.7-2 3.5-4.5 3.5-8.5"/><path d="M6 21c1.5-2.5 3.5-3.5 6-3.5s4.5 1 6 3.5"/>'),
    target: svgI('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>'),
    bolt: svgI('<path d="M13 3 5 13.5h6L10.5 21 19 10h-6l0-7Z"/>'),
    chatq: svgI('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5.1A8 8 0 1 1 21 12Z"/>'),
    save: svgI('<path d="M12 4v11m0 0-4-4m4 4 4-4"/><path d="M5 19h14"/>'),
    phone: svgI('<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>'),
    trash: svgI('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>'),
    leaf: svgI('<path d="M5 19c0-8 5-13 14-14 0 9-5 14-14 14Z"/><path d="M5 19c3-4 6-7 10-9"/>'),
    heart: svgI('<path d="M12 20s-7.5-4.4-7.5-10A4 4 0 0 1 12 7.5 4 4 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"/>')
  };
  // replace emoji area icons with line icons
  AREAS.purity.icon = IC.shield; AREAS.mood.icon = IC.sun; AREAS.social.icon = IC.chat; AREAS.prayer.icon = IC.pray;

  // ---------- clean-streak timer ----------
  let heroTab = "cur";
  function cleanStartMs() {
    if (S.clean.startAt) return S.clean.startAt;
    return parseD(S.clean.start).getTime(); // older saves: count from the start of that day
  }
  function durParts(ms) {
    const mins = Math.floor(ms / 60000);
    const days = Math.floor(mins / 1440), hrs = Math.floor(mins / 60) % 24, m = mins % 60;
    if (days > 0) return [[days, days === 1 ? "day" : "days"], [hrs, hrs === 1 ? "hour" : "hours"]];
    if (hrs > 0) return [[hrs, hrs === 1 ? "hour" : "hours"], [m, m === 1 ? "minute" : "minutes"]];
    return [[m, m === 1 ? "minute" : "minutes"]];
  }
  const CLEAN_MS = [
    [1, "Day One"], [2, "Two Days"], [3, "First Sprout"], [5, "Taking Root"], [7, "One Week"],
    [14, "Two Weeks"], [30, "One Month"], [60, "Two Months"], [90, "Three Months"], [180, "Half a Year"], [365, "One Year"]
  ];
  function streakHeroHTML() {
    const cd = cleanDays();
    if (heroTab === "best") {
      const b = bestClean();
      return '<div class="big-streak serif">' + b + ' <i>' + (b === 1 ? "day" : "days") + '</i></div>' +
        '<div class="streak-sub">Your longest clean streak</div>' +
        '<div class="streak-sub dim">' + (b > cd ? (b - cd) + " more day" + (b - cd === 1 ? "" : "s") + " to beat it" : b > 0 ? "You're at your personal best right now" : "Your best is still ahead of you") + '</div>';
    }
    const parts = durParts(Date.now() - cleanStartMs());
    return '<div class="big-streak serif nowrap">' + parts.map(p => p[0] + ' <i>' + p[1] + '</i>').join('<span class="comma">, </span>') + '</div>' +
      '<div class="streak-sub">Clean streak · ' + cd + ' full day' + (cd === 1 ? "" : "s") + '</div>' +
      '<div class="streak-sub dim">Started ' + esc(parseD(S.clean.start).toLocaleDateString("en-US", { month: "long", day: "numeric" })) + '</div>';
  }
  function milestoneHTML(cd) {
    // window of milestones around the current streak
    let ni = CLEAN_MS.findIndex(m => m[0] > cd);
    if (ni < 0) ni = CLEAN_MS.length;
    const start = Math.max(0, Math.min(ni - 2, CLEAN_MS.length - 5));
    const win = CLEAN_MS.slice(start, start + 5);
    const next = CLEAN_MS[ni];
    let pct = 0;
    const idxs = win.map((m, i) => i);
    // position along the line
    const pos = v => {
      if (v <= win[0][0]) return v >= win[0][0] ? 0 : 0;
      for (let i = 1; i < win.length; i++) if (v <= win[i][0]) return ((i - 1) + (v - win[i - 1][0]) / (win[i][0] - win[i - 1][0])) / (win.length - 1) * 100;
      return 100;
    };
    pct = cd < win[0][0] ? 0 : pos(cd);
    let h = '<div class="card milestones"><div class="ms-line"><div class="ms-track"><i style="width:' + pct.toFixed(1) + '%"></i></div><div class="ms-dots">' +
      win.map(m => '<div class="ms-dot' + (cd >= m[0] ? " got" : "") + (next && m[0] === next[0] ? " next" : "") + '"><span class="dot"></span><b class="serif">' + m[0] + '</b><small>' + m[1] + '</small></div>').join("") +
      '</div></div><div class="ms-foot">' + (next ? '<b>' + (next[0] - cd) + ' more day' + (next[0] - cd === 1 ? "" : "s") + '</b> to ' + next[1] : 'Every milestone reached. Amazing.') + '</div></div>';
    return h;
  }
  function refreshStreakHero() { const el = $("#streakHero"); if (el && heroTab === "cur") el.innerHTML = streakHeroHTML(); }

  // ---------- calendar ----------
  let calMonth = null;
  function calendarHTML() {
    const base = calMonth || new Date();
    const y = base.getFullYear(), mo = base.getMonth();
    const first = new Date(y, mo, 1), startDow = first.getDay();
    const nDays = new Date(y, mo + 1, 0).getDate();
    const tk = today();
    let cells = '';
    for (let i = 0; i < startDow; i++) cells += '<span class="cd empty"></span>';
    for (let dd = 1; dd <= nDays; dd++) {
      const k = y + "-" + pad(mo + 1) + "-" + pad(dd);
      const n = completionsOn(k);
      const cls = ['cd'];
      if (n) cls.push("act");
      if (S.days[k] && S.days[k].bonus) cls.push("perfect");
      if (k === tk) cls.push("today");
      if (k > tk) cls.push("future");
      if ((S.clean.log || []).some(e => e.day === k)) cls.push("reset");
      cells += '<span class="' + cls.join(" ") + '">' + dd + '</span>';
    }
    const log = (S.clean.log || []).slice().reverse().slice(0, 5);
    return '<div class="cal-head"><button class="iconbtn" data-cal="-1" aria-label="Previous month">' + IC.chevL + '</button><h2 class="serif">' + first.toLocaleDateString("en-US", { month: "long", year: "numeric" }) + '</h2><button class="iconbtn" data-cal="1" aria-label="Next month">' + IC.chev + '</button></div>' +
      '<div class="cal-grid dow">' + ["S", "M", "T", "W", "T", "F", "S"].map(x => '<span>' + x + '</span>').join("") + '</div>' +
      '<div class="cal-grid">' + cells + '</div>' +
      '<div class="cal-legend"><span><i class="act"></i>Active day</span><span><i class="perfect"></i>Perfect day</span><span><i class="reset"></i>Fresh start</span></div>' +
      (log.length ? '<div class="cal-log"><div class="lbl">Fresh starts</div>' + log.map(e => '<div class="cal-log-row"><span>' + esc(parseD(e.day).toLocaleDateString("en-US", { month: "short", day: "numeric" })) + '</span><span>' + e.days + ' day' + (e.days === 1 ? "" : "s") + ' before</span></div>').join("") + '</div>' : "") +
      '<div class="actions"><button class="btn primary" data-close>Done</button></div>';
  }
  function openCalendar() { calMonth = new Date(); showModal(calendarHTML()); }

  // ---------- render: HOME ----------
  const CHECK = '<span class="check"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>';
  function greeting() {
    const h = new Date().getHours();
    const g = h < 5 ? "Still up?" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 21 ? "Good evening" : "Good night";
    return g + (S.settings.name ? ", " + S.settings.name : "");
  }
  function goalRow(area, g) {
    const done = !!day().done[g.id];
    return '<button class="goal' + (done ? " done" : "") + '" data-goal="' + g.id + '" data-area="' + area + '" aria-pressed="' + done + '">' + CHECK + '<span class="txt">' + esc(g.text) + '</span><span class="xp">+' + GOAL_XP + '</span></button>';
  }
  function renderHome() {
    const li = levelInfo(); const st = stageFor(li.lvl);
    const d = day(); ensureChallenge();
    const dm = S.messages.daily;
    const dailyMsg = dm.length ? dm[dayOfYear() % dm.length] : "You've got this.";
    const dull = daysSinceActive() >= 2;
    const cd = cleanDays();
    const totals = areaTotals();
    const ch = S.challenges[d.ch.i];
    const chDone = d.chDone.some(x => x.i === d.ch.i);
    const gs = allGoals(); const doneCount = gs.filter(({ g }) => d.done[g.id]).length;
    const nextStage = STAGES.find(s => s.min > li.lvl);

    let h = '';
    const now = new Date();
    const dateStr = now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    h += '<div class="top"><div><div class="brand">Rise</div><div class="date-line">' + esc(dateStr) + '</div></div>' +
      '<div class="top-right"><div class="streak-pill" title="Daily streak">' + IC.flame + '<b>' + dailyStreak() + '</b></div>' +
      '<button class="bell" data-act="reminder" aria-label="Today\'s reminder">' + IC.bell + '</button></div></div>';
    h += '<div class="hello">' + esc(greeting()) + '</div>';

    // TREE hero
    h += '<div class="hero"><div class="tree-wrap" id="treeWrap">' + treeSVG(false) + '</div>' +
      '<div class="hero-stage"><span class="stage-chip">' + esc(st.name) + ' · Lv ' + li.lvl + '</span></div></div>';

    // segmented toggle: current streak / personal best
    h += '<div class="seg" role="tablist"><button role="tab" data-act="segCur" class="' + (heroTab === "cur" ? "on" : "") + '">Current streak</button>' +
      '<button role="tab" data-act="segBest" class="' + (heroTab === "best" ? "on" : "") + '">Personal best</button></div>';

    h += '<div class="streak-hero" id="streakHero">' + streakHeroHTML() + '</div>';

    // urge button -> SOS
    h += '<div class="urge-row"><button class="urge-btn" data-act="sos"><span>I\'m having an urge</span></button><button class="urge-arrow" data-act="sos" aria-label="Open SOS help">' + IC.arrowUp + '</button></div>';
    h += '<button class="outline-pill" data-act="calendar">' + IC.cal + 'View calendar</button>';

    // milestone timeline (clean days)
    h += milestoneHTML(cd);

    // 2x2 stats
    const got = BADGES.filter(b => S.badges[b.id]).length;
    h += '<div class="statgrid">' +
      '<div class="sg"><b>' + S.xp + '</b><span>Total XP</span></div>' +
      '<div class="sg"><b>' + dailyStreak() + '</b><span>Day streak</span></div>' +
      '<div class="sg"><b>' + got + '<small>/' + BADGES.length + '</small></b><span>Badges</span></div>' +
      '<div class="sg"><b>' + totalCompletions() + '</b><span>Goals done</span></div></div>';

    // relapse
    h += '<button class="relapse-btn" data-act="resetClean"><span class="rb-ico">' + IC.restart + '</span><span><b>I Relapsed</b><small>Log it. Your progress stays.</small></span></button>';

    // level progress
    h += '<div class="card level-card"><div class="lc-row"><div><div class="lc-title serif">Level ' + li.lvl + ' · ' + esc(li.title) + '</div>' +
      '<div class="muted">' + esc(dull ? "Your tree missed you. It's still growing. Check off one thing to perk it up." : st.desc) + '</div></div>' +
      '<div class="lc-xp serif">' + S.xp + '<small> XP</small></div></div>' +
      '<div class="bar"><i style="width:' + li.pct + '%"></i></div>' +
      '<div class="tree-xp"><span>' + (li.next ? (li.next - S.xp) + " XP to level " + (li.lvl + 1) : "Max level") + '</span><span>' + (nextStage ? "Next stage: " + nextStage.name : "Fully grown") + '</span></div>' +
      '<div class="legend">' + AREA_KEYS.map(a => '<span><i style="background:' + AREAS[a].color + '"></i>' + AREAS[a].name + ' <b>' + totals[a] + '</b></span>').join("") + '</div></div>';

    h += '<div class="daily"><div class="lbl">Today\'s reminder</div><p class="serif">' + esc(dailyMsg) + '</p></div>';

    h += '<div class="section-title"><h2>Today\'s goals</h2><span>' + doneCount + '/' + gs.length + ' done</span></div>';

    // Purity
    h += '<div class="area" style="--c:' + AREAS.purity.color + '"><div class="area-head"><div class="area-ico">' + AREAS.purity.icon + '</div><div class="area-name">Purity</div><div class="area-streak">best <b>' + bestClean() + '</b></div></div>' +
      '<div class="clean"><div class="num serif">' + cd + '</div><div class="meta"><div class="clean-lbl">day' + (cd === 1 ? "" : "s") + ' clean</div><div class="lbl">' + (cd === 0 ? "Today is day one. That's a strong start." : cd < 3 ? "You're building momentum." : cd < 7 ? "Keep stacking days." : "You're doing something really hard. Respect.") + '</div></div>' +
      '<button class="btn sm" data-act="resetClean">Reset</button></div>' +
      S.goals.purity.map(g => goalRow("purity", g)).join("") + '</div>';

    // Mood
    h += '<div class="area" style="--c:' + AREAS.mood.color + '"><div class="area-head"><div class="area-ico">🌤️</div><div class="area-name">Mood</div><div class="area-streak">🔥 <b>' + areaStreak("mood") + '</b></div></div>' +
      '<div class="muted" style="margin:2px 2px 4px">How are you feeling today? <span style="opacity:.7">+' + MOOD_XP + ' XP</span></div>' +
      '<div class="moods">' + MOODS.map((m, i) => '<button class="mood' + (d.mood === i + 1 ? " sel" : "") + '" data-mood="' + (i + 1) + '" aria-label="' + m[1] + '">' + m[0] + '<span>' + m[1] + '</span></button>').join("") + '</div>' +
      '<div class="mood-note">' + esc(MOOD_NOTES[d.mood] || "") + '</div>' +
      S.goals.mood.map(g => goalRow("mood", g)).join("") + '</div>';

    // Social
    h += '<div class="area" style="--c:' + AREAS.social.color + '"><div class="area-head"><div class="area-ico">💬</div><div class="area-name">Social courage</div><div class="area-streak">🦁 <b>' + S.courageTotal + '</b></div></div>' +
      '<div class="challenge' + (chDone ? " done" : "") + '"><span class="tag ' + ch.level + '">' + ch.level + ' · +' + (CH_XP[ch.level] || 10) + ' XP</span><div class="ctext">' + esc(ch.text) + '</div>' +
      '<div class="row"><button class="btn' + (chDone ? "" : " primary") + '" data-act="chDone">' + (chDone ? "✓ Done — undo" : "I did it!") + '</button>' +
      (chDone ? "" : '<button class="btn" data-act="chNew">↻ New challenge</button>') + '</div></div>' +
      (d.chDone.filter(x => x.i !== d.ch.i).length ? '<div class="muted" style="margin-top:8px">Also done today: ' + d.chDone.filter(x => x.i !== d.ch.i).map(x => esc(x.text)).join(", ") + '</div>' : "") +
      S.goals.social.map(g => goalRow("social", g)).join("") + '</div>';

    // Prayer
    const pm = S.messages.prayer;
    const pIdx = pm.length ? dayOfYear() % pm.length : -1;
    h += '<div class="area" style="--c:' + AREAS.prayer.color + '"><div class="area-head"><div class="area-ico">🙏</div><div class="area-name">Prayer</div><div class="area-streak">🔥 <b>' + areaStreak("prayer") + '</b></div></div>' +
      (pIdx >= 0 ? '<div class="prayer-text">"' + esc(pm[pIdx]) + '"</div>' : "") +
      S.goals.prayer.map(g => goalRow("prayer", g)).join("") + '</div>';

    h += '<div class="alldone' + (d.bonus ? " got" : "") + '">' + (d.bonus ? "⭐ Perfect day! All goals done. +" + BONUS_XP + " XP bonus earned." : "⭐ Finish every goal today for a +" + BONUS_XP + " XP bonus.") + '</div>';
    h += '<div class="about">Rise is free forever. No account, no subscription.<br>Everything stays on your phone.</div>';
    $("#view-home").innerHTML = h;
  }

  // ---------- render: PROGRESS ----------
  function renderProgress() {
    const li = levelInfo();
    const days = []; for (let i = 6; i >= 0; i--) days.push(addDays(today(), -i));
    const vals = days.map(completionsOn);
    const max = Math.max(4, ...vals);
    const week = vals.reduce((a, b) => a + b, 0);
    const got = BADGES.filter(b => S.badges[b.id]).length;
    const DN = ["S", "M", "T", "W", "T", "F", "S"];
    let h = '<h1>Progress</h1>';
    h += '<div class="stats"><div class="stat"><b>' + S.xp + '</b><span>Total XP</span></div><div class="stat"><b>' + dailyStreak() + '</b><span>Day streak</span></div><div class="stat"><b>' + got + '/' + BADGES.length + '</b><span>Badges</span></div></div>';
    h += '<div class="card tree-mini"><div style="display:flex;gap:12px;align-items:center"><div style="width:120px;flex:none">' + treeSVG(false) + '</div><div><div class="tree-stage">' + esc(stageFor(li.lvl).name) + '</div><div class="muted">Level ' + li.lvl + ' · ' + esc(li.title) + '</div><div class="bar" style="width:150px"><i style="width:' + li.pct + '%"></i></div><div class="muted" style="margin-top:6px">' + totalCompletions() + ' goals completed all-time</div></div></div></div>';
    h += '<div class="card"><h3>This week <span class="muted" style="float:right">' + week + ' completed</span></h3><div class="chart">' +
      days.map((k, i) => {
        const isT = k === today(); const v = vals[i];
        return '<div class="col' + (isT ? " today" : "") + '"><div class="bwrap"><div class="b' + (isT ? " today" : "") + (v ? "" : " empty") + '" style="height:' + Math.max(3, v / max * 100) + '%"><span class="v">' + v + '</span></div></div><div class="d">' + (isT ? "Today" : DN[parseD(k).getDay()]) + '</div></div>';
      }).join("") + '</div></div>';
    h += '<div class="card"><h3>Streaks</h3><div class="streakgrid">' +
      '<div class="sc" style="--c:#fb923c"><div class="n">🔥 ' + dailyStreak() + '</div><div class="l">Daily streak</div></div>' +
      '<div class="sc" style="--c:' + AREAS.purity.color + '"><div class="n">🛡️ ' + cleanDays() + '</div><div class="l">Days clean</div><div class="best">Best: ' + bestClean() + '</div></div>' +
      AREA_KEYS.filter(a => a !== "purity").map(a => '<div class="sc" style="--c:' + AREAS[a].color + '"><div class="n">' + AREAS[a].icon + ' ' + areaStreak(a) + '</div><div class="l">' + AREAS[a].streakName + '</div></div>').join("") +
      '<div class="sc" style="--c:' + AREAS.social.color + '"><div class="n">🦁 ' + S.courageTotal + '</div><div class="l">Courage challenges</div></div>' +
      '</div></div>';
    const mh = days.map(k => (S.days[k] && S.days[k].mood) || 0);
    h += '<div class="card"><h3>Mood this week</h3><div class="moodhist">' + mh.map((m, i) => '<div>' + (m ? MOODS[m - 1][0] : '<span style="opacity:.25">·</span>') + '<small>' + DN[parseD(days[i]).getDay()] + '</small></div>').join("") + '</div></div>';
    const perfect = Object.values(S.days).filter(d => d.bonus).length;
    h += '<div class="card"><h3>Perfect days</h3><div class="muted">⭐ ' + perfect + ' day' + (perfect === 1 ? "" : "s") + ' with every goal done.</div></div>';
    $("#view-progress").innerHTML = h;
  }

  // ---------- render: BADGES ----------
  function renderBadges() {
    const got = BADGES.filter(b => S.badges[b.id]).length;
    let h = '<h1>Badges</h1><p class="muted" style="margin-top:-8px">' + got + ' of ' + BADGES.length + ' unlocked. Streak milestones add flowers to your tree. 🌸</p><div class="card"><div class="badges">' +
      BADGES.map(b => '<div class="badge' + (S.badges[b.id] ? " got" : "") + '"><div class="bi">' + b.icon + '</div><div class="bn">' + esc(b.name) + '<br><span style="font-weight:500;opacity:.8">' + esc(b.desc) + '</span></div></div>').join("") +
      '</div></div>';
    const li = levelInfo();
    h += '<div class="card"><h3>Levels</h3>' + LEVELS.map((l, i) => '<div class="lvlrow' + (i + 1 <= li.lvl ? " got" : "") + '"><span>Lv ' + (i + 1) + '</span><b>' + esc(l[1]) + '</b><span class="muted">' + l[0] + ' XP</span></div>').join("") + '</div>';
    $("#view-badges").innerHTML = h;
  }

  // ---------- render: SETTINGS ----------
  let msgTab = "daily";
  const MSG_TABS = { daily: "Daily", urge: "Urges", low: "Feeling low", anxious: "Anxious", prayer: "Prayers" };
  function renderSettings() {
    const li = levelInfo();
    let h = '<h1>You</h1>';
    h += '<div class="you-head"><div class="you-ava serif">' + esc((S.settings.name || "R").trim().charAt(0).toUpperCase() || "R") + '</div>' +
      '<div><div class="you-name serif">' + esc(S.settings.name || "Your journey") + '</div><div class="muted">Level ' + li.lvl + ' · ' + esc(li.title) + ' · ' + S.xp + ' XP</div></div></div>';
    h += '<div class="list-card"><div class="lrow"><span class="l-ico">' + IC.heart + '</span><span class="l-txt"><b>Vibration feedback</b><small>Gentle taps when you check things off</small></span><button class="switch' + (S.settings.haptics ? " on" : "") + '" data-act="haptics" aria-label="Toggle vibration"></button></div>' +
      '<div class="lrow name-row"><span class="l-ico">' + IC.leaf + '</span><input class="txt" id="nameInput" placeholder="Your name (optional)" maxlength="20" value="' + esc(S.settings.name || "") + '"></div></div>';

    h += '<div class="list-card set-list"><details class="set-group"><summary><span class="l-ico">' + IC.target + '</span><span class="l-txt"><b>Edit goals</b><small>Change, add, or remove your daily goals</small></span></summary><div class="set-body">';
    AREA_KEYS.forEach(a => {
      h += '<div class="section-title"><h2 style="color:' + AREAS[a].color + '">' + AREAS[a].icon + ' ' + AREAS[a].name + '</h2></div>';
      S.goals[a].forEach((g, i) => {
        h += '<div class="edit-row"><input data-gedit="' + a + ':' + i + '" value="' + esc(g.text) + '" maxlength="80"><button class="iconbtn del" data-gdel="' + a + ':' + i + '" aria-label="Delete goal">✕</button></div>';
      });
      h += '<div class="add-row"><input class="txt" data-gnew="' + a + '" placeholder="Add a goal" maxlength="80"><button class="btn" data-gadd="' + a + '">Add</button></div>';
    });
    h += '</div></details>';

    h += '<details class="set-group"><summary><span class="l-ico">' + IC.bolt + '</span><span class="l-txt"><b>Edit courage challenges</b><small>Your social courage prompts</small></span></summary><div class="set-body">';
    S.challenges.forEach((c, i) => {
      h += '<div class="edit-row"><input data-cedit="' + i + '" value="' + esc(c.text) + '" maxlength="90"><select data-clvl="' + i + '">' + ["easy", "medium", "hard"].map(l => '<option' + (c.level === l ? " selected" : "") + '>' + l + '</option>').join("") + '</select><button class="iconbtn del" data-cdel="' + i + '">✕</button></div>';
    });
    h += '<div class="add-row"><input class="txt" id="cnew" placeholder="Add a challenge" maxlength="90"><select id="cnewlvl"><option>easy</option><option>medium</option><option>hard</option></select><button class="btn" data-act="cadd">Add</button></div></div></details>';

    h += '<details class="set-group"><summary><span class="l-ico">' + IC.chatq + '</span><span class="l-txt"><b>Edit messages</b><small>Reminders, SOS messages, and prayers</small></span></summary><div class="set-body" style="margin-top:10px"><div class="tabs" style="margin-top:10px">' +
      Object.keys(MSG_TABS).map(k => '<button class="tab' + (msgTab === k ? " on" : "") + '" data-mtab="' + k + '">' + MSG_TABS[k] + '</button>').join("") + '</div>';
    (S.messages[msgTab] || []).forEach((m, i) => {
      h += '<div class="edit-row msg-edit"><textarea data-medit="' + msgTab + ':' + i + '" maxlength="240">' + esc(m) + '</textarea><button class="iconbtn del" data-mdel="' + msgTab + ':' + i + '">✕</button></div>';
    });
    h += '<div class="add-row"><textarea class="txt" id="mnew" placeholder="Add a message" maxlength="240"></textarea><button class="btn" data-act="madd">Add</button></div>';
    h += '<div class="row"><button class="btn sm" data-act="mreset">Restore default messages</button></div></div></details>';

    h += '<details class="set-group"><summary><span class="l-ico">' + IC.save + '</span><span class="l-txt"><b>Backup</b><small>Export or import your data</small></span></summary><div class="set-body"><p class="muted">Your data lives only on this phone. Save a backup file so you never lose your tree.</p>' +
      '<div class="row"><button class="btn" data-act="export">⬇ Export backup</button><button class="btn" data-act="import">⬆ Import backup</button></div><input type="file" id="importFile" accept="application/json,.json" hidden></div></details>';

    h += '<details class="set-group"><summary><span class="l-ico">' + IC.phone + '</span><span class="l-txt"><b>Add to Home Screen</b><small>Install Rise like an app</small></span></summary><div class="set-body"><p class="muted"><b>iPhone:</b> open in Safari, tap Share, then "Add to Home Screen".<br><b>Android:</b> open in Chrome, tap ⋮, then "Add to Home screen" or "Install app".</p></div></details>';

    h += '<details class="set-group danger"><summary><span class="l-ico">' + IC.trash + '</span><span class="l-txt"><b>Reset all data</b><small>Start completely fresh</small></span></summary><div class="set-body"><p class="muted">Deletes all progress, goals, and settings on this phone.</p><button class="btn danger" data-act="resetAll">Reset everything</button></div></details></div>';
    h += '<div class="about">Rise · free forever · works offline<br>If it ever feels like too much, call or text 988 (US) anytime.</div>';
    $("#view-settings").innerHTML = h;
  }

  function renderAll() {
    renderHome();
    if (current === "progress") renderProgress();
    if (current === "badges") renderBadges();
  }

  // ---------- navigation ----------
  let current = "home";
  function go(v) {
    if (v === "sos") { openSOS(); return; }
    current = v;
    document.querySelectorAll(".view").forEach(s => s.classList.toggle("on", s.dataset.view === v));
    document.querySelectorAll(".nav button").forEach(b => b.classList.toggle("on", b.dataset.nav === v));
    if (v === "home") renderHome();
    if (v === "progress") renderProgress();
    if (v === "badges") renderBadges();
    if (v === "settings") renderSettings();
    scrollTo(0, 0);
  }

  // ---------- modal ----------
  const modal = $("#modal");
  function showModal(html) { modal.innerHTML = '<div class="sheet">' + html + '</div>'; modal.classList.add("on"); }
  function closeModal() { modal.classList.remove("on"); modal.innerHTML = ""; }
  modal.addEventListener("click", e => {
    if (e.target === modal || e.target.closest("[data-close]")) { closeModal(); return; }
    const c = e.target.closest("[data-cal]");
    if (c) { const b = calMonth || new Date(); calMonth = new Date(b.getFullYear(), b.getMonth() + (+c.dataset.cal), 1); modal.querySelector(".sheet").innerHTML = calendarHTML(); }
  });

  // ---------- SOS ----------
  const sosEl = $("#sosOverlay");
  const SOS_TYPES = {
    urge: { icon: "🌊", title: "I'm having an urge", sub: "Ride the wave. It will pass.", pool: "urge" },
    low: { icon: "🌧️", title: "I'm feeling low", sub: "You don't have to carry it alone.", pool: "low" },
    anxious: { icon: "😰", title: "I'm anxious", sub: "Slow down. One breath at a time.", pool: "anxious" }
  };
  let sos = { type: null, queue: [], pos: 0, action: null, timer: null };
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; }
  function openSOS() { sos = { type: null, queue: [], pos: 0, action: null, timer: null }; sosEl.classList.add("on"); renderSOS(); haptic(10); }
  function closeSOS() { stopTimer(); sosEl.classList.remove("on"); sosEl.innerHTML = ""; }
  function stopTimer() { if (sos.timer) { clearInterval(sos.timer); sos.timer = null; } if (sos.breathT) { clearTimeout(sos.breathT); sos.breathT = null; } }
  function renderSOS() {
    let h = '<div class="sos"><div class="sos-top"><div class="brand" style="font-size:18px"><div class="logo" style="width:30px;height:30px;font-size:16px">🌱</div>' + (sos.type ? SOS_TYPES[sos.type].title : "I'm struggling") + '</div><button class="x" data-sos="close" aria-label="Close">✕</button></div>';
    if (!sos.type) {
      h += '<h2>What\'s going on?</h2><p class="muted">Pick one. We\'ll take it one step at a time.</p><div class="sos-pick">' +
        Object.keys(SOS_TYPES).map(k => '<button class="pick" data-sos="pick" data-type="' + k + '"><span class="pi">' + SOS_TYPES[k].icon + '</span><span>' + SOS_TYPES[k].title + '<small>' + SOS_TYPES[k].sub + '</small></span></button>').join("") +
        '</div><p class="muted" style="margin-top:auto;text-align:center;padding-top:20px">If it ever feels like too much, call or text 988 (US) anytime.</p>';
    } else {
      const msg = sos.queue[sos.pos % sos.queue.length];
      const crisis = sos.type === "low";
      h += '<div class="sos-msg"><div><p>' + esc(msg) + '</p>' + (crisis ? '<p class="crisis">If it ever feels like too much, call or text 988 (US) anytime.</p>' : "") + '</div></div>';
      h += '<div class="dots">' + [0, 1, 2, 3, 4].map(i => '<i class="' + (i === sos.pos % 5 ? "on" : "") + '"></i>').join("") + '</div>';
      if (sos.action) h += actionHTML(sos.action);
      h += '<div class="quick">' +
        '<button data-sos="action" data-a="breathe" class="' + (sos.action === "breathe" ? "on" : "") + '">🫁 Breathe 60s</button>' +
        '<button data-sos="action" data-a="pushups" class="' + (sos.action === "pushups" ? "on" : "") + '">💪 20 pushups</button>' +
        '<button data-sos="action" data-a="outside" class="' + (sos.action === "outside" ? "on" : "") + '">🌳 Go outside</button>' +
        '<button data-sos="action" data-a="pray" class="' + (sos.action === "pray" ? "on" : "") + '">🙏 Pray</button></div>';
      h += '<div class="sos-nav"><button class="btn" data-sos="back">‹ Back</button><button class="btn primary" data-sos="next">Next message ›</button></div>';
      h += '<button class="btn ghost block" style="margin-top:8px" data-sos="close">I\'m feeling a bit better</button>';
    }
    h += '</div>';
    sosEl.innerHTML = h;
    if (sos.action === "breathe" && !sos.timer) startBreathing();
  }
  function actionHTML(a) {
    if (a === "breathe") return '<div class="action-box"><div class="breath" id="breath">Breathe in</div><div class="timer" id="breathT">60</div><p>In for 4 · hold for 4 · out for 6</p></div>';
    if (a === "pushups") return '<div class="action-box"><div style="font-size:40px">💪</div><p><b>Do 20 pushups.</b> Or squats, jumping jacks, anything that moves your body. Count them out loud.</p></div>';
    if (a === "outside") return '<div class="action-box"><div style="font-size:40px">🌳</div><p><b>Step outside</b>, even for two minutes. Feel the air, look at the sky, and take five slow breaths.</p></div>';
    if (a === "pray") {
      const pm = S.messages.prayer; const p = pm.length ? pick(pm) : "God, I'm struggling right now. Please stay close to me.";
      return '<div class="action-box"><div style="font-size:40px">🙏</div><p style="font-style:italic">"' + esc(p) + '"</p><p class="muted">Or just talk to God in your own words. Anything you say counts.</p><button class="btn sm" data-sos="newpray">Another prayer</button></div>';
    }
    return "";
  }
  function startBreathing() {
    let left = 60; const phases = [["in", "Breathe in", 4000], ["hold", "Hold", 4000], ["out", "Breathe out", 6000]];
    let pi = 0;
    const step = () => {
      const b = $("#breath"); if (!b) return;
      const [cls, label, ms] = phases[pi % 3];
      b.className = "breath " + cls; b.textContent = label;
      haptic(cls === "in" ? 20 : 10);
      pi++;
      sos.breathT = setTimeout(step, ms);
    };
    step();
    sos.timer = setInterval(() => {
      left--; const t = $("#breathT"); if (t) t.textContent = left;
      if (left <= 0) { stopTimer(); const b = $("#breath"); if (b) { b.className = "breath"; b.textContent = "Nice job"; } haptic([30, 50, 30]); }
    }, 1000);
  }
  sosEl.addEventListener("click", e => {
    const b = e.target.closest("[data-sos]"); if (!b) return;
    const a = b.dataset.sos;
    if (a === "close") { closeSOS(); return; }
    if (a === "pick") {
      sos.type = b.dataset.type;
      const pool = (S.messages[SOS_TYPES[sos.type].pool] || []).slice();
      sos.queue = shuffle(pool.length ? pool : ["Take a slow breath. You're okay."]);
      sos.pos = 0; haptic(10); renderSOS(); return;
    }
    if (a === "next") { sos.pos++; haptic(6); const keep = sos.action; stopTimer(); renderSOS(); return; }
    if (a === "back") { stopTimer(); sos.type = null; sos.action = null; renderSOS(); return; }
    if (a === "action") { stopTimer(); sos.action = sos.action === b.dataset.a ? null : b.dataset.a; haptic(8); renderSOS(); return; }
    if (a === "newpray") { renderSOS(); return; }
  });

  // ---------- global events ----------
  $(".nav").addEventListener("click", e => { const b = e.target.closest("[data-nav]"); if (b) { haptic(5); go(b.dataset.nav); } });

  document.addEventListener("click", e => {
    const t = e.target;
    const g = t.closest("[data-goal]");
    if (g) { toggleGoal(g.dataset.area, g.dataset.goal, e); return; }
    const m = t.closest("[data-mood]");
    if (m) { setMood(+m.dataset.mood, e); return; }
    const act = t.closest("[data-act]");
    if (act) { handleAct(act.dataset.act, act, e); return; }
    const gd = t.closest("[data-gdel]");
    if (gd) { const [a, i] = gd.dataset.gdel.split(":"); S.goals[a].splice(+i, 1); save(); renderSettings(); return; }
    const ga = t.closest("[data-gadd]");
    if (ga) { const a = ga.dataset.gadd; const inp = $('[data-gnew="' + a + '"]'); const v = inp.value.trim(); if (v) { S.goals[a].push({ id: uid(), text: v }); save(); renderSettings(); haptic(8); } return; }
    const cd = t.closest("[data-cdel]");
    if (cd) { if (S.challenges.length > 1) { S.challenges.splice(+cd.dataset.cdel, 1); const d = day(); d.ch = null; save(); renderSettings(); } else toast("ℹ️", "Keep at least one challenge"); return; }
    const mt = t.closest("[data-mtab]");
    if (mt) { msgTab = mt.dataset.mtab; renderSettings(); return; }
    const md = t.closest("[data-mdel]");
    if (md) { const [k, i] = md.dataset.mdel.split(":"); S.messages[k].splice(+i, 1); save(); renderSettings(); return; }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Enter" && e.target.matches("[data-gnew]")) { e.preventDefault(); $('[data-gadd="' + e.target.dataset.gnew + '"]').click(); }
    if (e.key === "Enter" && e.target.id === "cnew") { e.preventDefault(); $('[data-act="cadd"]').click(); }
  });

  function handleAct(a, el, e) {
    if (a === "sos") return openSOS();
    if (a === "segCur" || a === "segBest") { heroTab = a === "segCur" ? "cur" : "best"; haptic(5); renderHome(); return; }
    if (a === "calendar") return openCalendar();
    if (a === "reminder") {
      const dm = S.messages.daily; const m = dm.length ? dm[dayOfYear() % dm.length] : "You've got this.";
      showModal('<div class="m-ico">' + IC.bell + '</div><div class="lbl">Today\'s reminder</div><p class="serif m-quote">' + esc(m) + '</p><div class="actions"><button class="btn primary" data-close>Thanks</button></div>');
      return;
    }
    if (a === "resetClean") {
      showModal('<div style="font-size:42px">🌱</div><h2>Reset your clean streak?</h2><p class="muted">Only if you want to. No judgment either way. Your XP, level, and tree stay exactly as they are.</p><div class="actions"><button class="btn" data-close>Cancel</button><button class="btn primary" data-confirm-reset>Reset kindly</button></div>');
      return;
    }
    if (a === "chNew") return newChallenge();
    if (a === "chDone") return toggleChallenge(e);
    if (a === "haptics") { S.settings.haptics = !S.settings.haptics; save(); haptic(15); renderSettings(); return; }
    if (a === "cadd") { const v = $("#cnew").value.trim(); if (v) { S.challenges.push({ text: v, level: $("#cnewlvl").value }); save(); renderSettings(); } return; }
    if (a === "madd") { const v = $("#mnew").value.trim(); if (v) { S.messages[msgTab].push(v); save(); renderSettings(); } return; }
    if (a === "mreset") { S.messages = clone(window.RISE_DEFAULTS); save(); renderSettings(); toast("✅", "Default messages restored"); return; }
    if (a === "export") return exportData();
    if (a === "import") return $("#importFile").click();
    if (a === "resetAll") {
      showModal('<div style="font-size:42px">⚠️</div><h2>Reset everything?</h2><p class="muted">This deletes all your progress, XP, streaks, badges, and custom goals on this phone. It can\'t be undone. Consider exporting a backup first.</p><div class="actions"><button class="btn" data-close>Cancel</button><button class="btn danger" data-confirm-all>Delete everything</button></div>');
      return;
    }
  }
  modal.addEventListener("click", e => {
    if (e.target.closest("[data-confirm-reset]")) { closeModal(); resetClean(); }
    if (e.target.closest("[data-confirm-all]")) { localStorage.removeItem(KEY); S = defaults(); save(); closeModal(); go("home"); toast("🌱", "Fresh start", "All data was reset."); }
  });

  document.addEventListener("change", e => {
    const t = e.target;
    if (t.matches("[data-gedit]")) { const [a, i] = t.dataset.gedit.split(":"); const v = t.value.trim(); if (v && S.goals[a][i]) { S.goals[a][i].text = v; save(); } return; }
    if (t.matches("[data-cedit]")) { const v = t.value.trim(); if (v) { S.challenges[+t.dataset.cedit].text = v; save(); } return; }
    if (t.matches("[data-clvl]")) { S.challenges[+t.dataset.clvl].level = t.value; save(); return; }
    if (t.matches("[data-medit]")) { const [k, i] = t.dataset.medit.split(":"); const v = t.value.trim(); if (v) { S.messages[k][+i] = v; save(); } return; }
    if (t.id === "nameInput") { S.settings.name = t.value.trim(); save(); return; }
    if (t.id === "importFile" && t.files[0]) {
      const f = t.files[0]; const r = new FileReader();
      r.onload = () => {
        try {
          const o = JSON.parse(r.result);
          if (!o || typeof o !== "object" || !o.goals) throw new Error("bad");
          S = migrate(o); save(); go("home"); toast("✅", "Backup imported", "Welcome back to your tree.");
        } catch (err) { toast("⚠️", "Couldn't import", "That file isn't a Rise backup."); }
      };
      r.readAsText(f);
    }
  });

  function exportData() {
    const blob = new Blob([JSON.stringify(S, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "rise-backup-" + today() + ".json";
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast("💾", "Backup saved", a.download);
  }

  // day rollover while app stays open
  let lastDay = today();
  setInterval(() => { if (today() !== lastDay) { lastDay = today(); renderAll(); } else refreshStreakHero(); }, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && today() !== lastDay) { lastDay = today(); renderAll(); } });

  // first badges check (no fanfare on load)
  checkBadges(); save();
  renderHome();

  // expose for testing
  window.Rise = { get state() { return S; }, levelInfo, stageFor, treeSVG, cleanDays, dailyStreak, confetti };

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
})();
