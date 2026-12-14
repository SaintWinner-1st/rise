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
    S.clean.start = today();
    save(); haptic(10);
    showModal('<div style="font-size:46px">🌱</div><h2>Fresh start</h2><p class="muted" style="font-size:15px;color:#d6d9e8">' + esc(RESET_MSGS[i]) + '</p>' +
      (S.clean.best ? '<p class="muted">Your best streak so far: <b>' + S.clean.best + ' day' + (S.clean.best === 1 ? "" : "s") + '</b>. You can get there again.</p>' : "") +
      '<div class="actions"><button class="btn primary" data-close>Keep going</button></div>');
    renderAll();
  }

  // ---------- TREE ----------
  // Deterministic layout from level + per-area totals.
  function mulberry(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function treeSVG(animate) {
    const li = levelInfo(); const st = stageFor(li.lvl);
    const totals = areaTotals();
    const dull = daysSinceActive() >= 2;
    const rnd = mulberry(1337);
    const W = 320, H = 300, cx = 160, ground = 262;
    const stage = st.idx; // 0..6
    let svg = '';
    // sky glow
    svg += '<defs>' +
      '<radialGradient id="glow" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="#8b7cff" stop-opacity=".28"/><stop offset="1" stop-color="#8b7cff" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="trunk" x1="0" x2="1"><stop offset="0" stop-color="#6b4423"/><stop offset=".5" stop-color="#9a6a3a"/><stop offset="1" stop-color="#5a371b"/></linearGradient>' +
      '<linearGradient id="hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f3b2c"/><stop offset="1" stop-color="#13241b"/></linearGradient>' +
      '</defs>';
    svg += '<rect width="' + W + '" height="' + H + '" fill="url(#glow)"/>';
    // stars
    for (let i = 0; i < 14; i++) { const x = rnd() * W, y = rnd() * 120; svg += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (rnd() * 1.1 + .4).toFixed(1) + '" fill="#fff" opacity="' + (rnd() * .5 + .15).toFixed(2) + '"/>'; }
    svg += '<ellipse cx="160" cy="276" rx="150" ry="26" fill="url(#hill)"/>';
    svg += '<ellipse cx="160" cy="264" rx="70" ry="9" fill="#2a1d12" opacity=".8"/>';

    const leafColor = (base) => dull ? mix(base, "#6b7280", .55) : base;
    const items = []; // leaves etc for animation indexing

    if (stage === 0) {
      // seed
      svg += '<g class="seed"><ellipse cx="160" cy="256" rx="11" ry="8" fill="#a0703c"/><path d="M160 250 q4 -8 10 -9" stroke="#86efac" stroke-width="2.5" fill="none" stroke-linecap="round"/><ellipse cx="171" cy="240" rx="5" ry="3" fill="#86efac" transform="rotate(-25 171 240)"/></g>';
    } else {
      // trunk grows with stage
      const heights = [0, 34, 62, 95, 125, 135, 140];
      const widths = [0, 5, 8, 13, 19, 22, 24];
      const th = heights[stage], tw = widths[stage];
      const top = ground - th;
      svg += '<path class="trunk" d="M' + (cx - tw / 2 - 4) + ' ' + ground + ' Q' + (cx - tw / 2) + ' ' + (ground - th * .5) + ' ' + (cx - tw / 3) + ' ' + top +
        ' L' + (cx + tw / 3) + ' ' + top + ' Q' + (cx + tw / 2) + ' ' + (ground - th * .5) + ' ' + (cx + tw / 2 + 4) + ' ' + ground + ' Z" fill="url(#trunk)"/>';
      if (stage === 1) {
        // sprout: two leaves
        svg += leaf(cx - 2, top + 2, -140, 16, leafColor("#86efac"), 0);
        svg += leaf(cx + 2, top + 2, -40, 16, leafColor("#6ee7b7"), 1);
      } else {
        // branches: one per area, mapped to sides
        const branchDefs = [
          { area: "purity", side: -1, y: 0.55, len: 1.0 },
          { area: "mood", side: 1, y: 0.62, len: 1.0 },
          { area: "social", side: -1, y: 0.86, len: 0.8 },
          { area: "prayer", side: 1, y: 0.92, len: 0.8 }
        ];
        const nBranches = stage === 2 ? 2 : 4;
        const reach = [0, 0, 30, 44, 62, 70, 74][stage];
        const tips = [];
        branchDefs.slice(0, nBranches).forEach((b, bi) => {
          const effort = totals[b.area];
          const grow = Math.min(1, 0.55 + effort * 0.03); // branch length grows with effort in that area
          const by = ground - th * b.y;
          const len = reach * b.len * grow;
          const ex = cx + b.side * len, ey = by - len * 0.55;
          const bw = Math.max(3, tw * 0.35);
          svg += '<path class="branch" d="M' + cx + ' ' + by + ' Q' + (cx + b.side * len * .5) + ' ' + (by - len * .1) + ' ' + ex + ' ' + ey + '" stroke="#7a5230" stroke-width="' + bw + '" fill="none" stroke-linecap="round"/>';
          tips.push({ x: ex, y: ey, area: b.area, r: 16 + Math.min(14, effort * 0.8) + stage * 2 });
        });
        // canopy clusters
        const canopyBase = leafColor("#22c55e");
        const topR = [0, 0, 24, 36, 50, 58, 60][stage];
        const clusters = [{ x: cx, y: top - topR * .35, r: topR, area: null }].concat(tips);
        if (stage >= 4) { clusters.push({ x: cx - topR * .7, y: top - topR * .1, r: topR * .7, area: null }); clusters.push({ x: cx + topR * .7, y: top - topR * .1, r: topR * .7, area: null }); }
        if (stage >= 5) { clusters.push({ x: cx, y: top - topR * 1.05, r: topR * .6, area: null }); }
        clusters.forEach((c, ci) => {
          const col = c.area ? mix(canopyBase, AREAS[c.area].color, dull ? .2 : .38) : canopyBase;
          svg += '<circle class="cluster" cx="' + c.x.toFixed(1) + '" cy="' + c.y.toFixed(1) + '" rx="' + c.r + '" r="' + c.r.toFixed(1) + '" fill="' + shade(col, ci % 2 ? -12 : 0) + '" opacity=".95"/>';
        });
        // individual leaves that pop in: count grows with total completions
        const total = AREA_KEYS.reduce((n, a) => n + totals[a], 0);
        const leafCount = Math.min(70, Math.round(total * 1.2) + stage * 3);
        let li2 = 0;
        // distribute leaves across areas proportionally (min spread)
        const order = [];
        for (let i = 0; i < leafCount; i++) order.push(AREA_KEYS[i % 4]);
        order.forEach((area, i) => {
          const cands = clusters.filter(c => c.area === area || c.area === null);
          const c = cands[Math.floor(rnd() * cands.length)];
          const ang = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * c.r * 0.95;
          const x = c.x + Math.cos(ang) * rr, y = c.y + Math.sin(ang) * rr;
          const col = leafColor(mix(AREAS[area].color, "#4ade80", .35));
          svg += leaf(x, y, rnd() * 360, 7 + rnd() * 4, col, li2++, shade(col, -18));
        });
        // flowers: blossoming stage or streak milestones
        const milestoneCount = milestoneFlowers();
        const flowers = (stage >= 5 ? 8 : 0) + milestoneCount;
        for (let i = 0; i < Math.min(flowers, 26); i++) {
          const c = clusters[Math.floor(rnd() * clusters.length)];
          const ang = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * c.r * 0.9;
          svg += flower(c.x + Math.cos(ang) * rr, c.y + Math.sin(ang) * rr, dull ? .55 : 1, i);
        }
        // fruit at fruit-bearing stage
        if (stage >= 6) {
          const fruits = 5 + Math.min(7, Math.floor(bestClean() / 7));
          for (let i = 0; i < fruits; i++) {
            const c = clusters[Math.floor(rnd() * clusters.length)];
            const ang = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * c.r * 0.8;
            const x = c.x + Math.cos(ang) * rr, y = c.y + Math.sin(ang) * rr;
            svg += '<g class="fruit" style="animation-delay:' + (i * .08) + 's"><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="5.5" fill="' + (dull ? "#9f6b6b" : "#ef4444") + '"/><circle cx="' + (x - 1.6).toFixed(1) + '" cy="' + (y - 1.8).toFixed(1) + '" r="1.6" fill="#fff" opacity=".45"/><path d="M' + x.toFixed(1) + ' ' + (y - 5).toFixed(1) + ' q2 -3 4 -3" stroke="#5a371b" stroke-width="1.4" fill="none"/></g>';
          }
        }
      }
    }
    // grass
    for (let i = 0; i < 18; i++) { const x = 30 + rnd() * 260, y = 268 + rnd() * 10; svg += '<path d="M' + x.toFixed(1) + ' ' + y.toFixed(1) + ' q2 -6 4 -8" stroke="' + (dull ? "#3f5b49" : "#3f8f5a") + '" stroke-width="1.6" fill="none" stroke-linecap="round"/>'; }
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="tree-svg' + (dull ? " dull" : "") + (animate ? " anim" : "") + '" role="img" aria-label="Your growing tree: ' + st.name + '">' + svg + '</svg>';
  }
  function milestoneFlowers() {
    let n = 0;
    ["daily", ...AREA_KEYS].forEach(a => MILESTONES.forEach(m => { if (S.badges[a + m]) n++; }));
    return n;
  }
  function leaf(x, y, rot, size, fill, i, stroke) {
    return '<g transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + rot.toFixed(0) + ')"><path class="leaf" style="animation-delay:' + ((i % 12) * .04) + 's" d="M0 0 Q' + (size * .5) + ' ' + (-size * .55) + ' ' + size + ' 0 Q' + (size * .5) + ' ' + (size * .55) + ' 0 0 Z" fill="' + fill + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width=".6"' : "") + '/></g>';
  }
  function flower(x, y, op, i) {
    let p = '<g class="flower" opacity="' + op + '" style="animation-delay:' + (i * .06) + 's" transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')">';
    for (let k = 0; k < 5; k++) { const a = k * 72 * Math.PI / 180; p += '<circle cx="' + (Math.cos(a) * 3).toFixed(1) + '" cy="' + (Math.sin(a) * 3).toFixed(1) + '" r="2.6" fill="#f9a8d4"/>'; }
    p += '<circle r="1.8" fill="#fde68a"/></g>';
    return p;
  }
  function hex(c) { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function toHex(a) { return "#" + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join(""); }
  function mix(a, b, t) { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); }
  function shade(c, amt) { return toHex(hex(c).map(v => v + amt * 2)); }

  function animateTree(a) {
    const svg = $(".tree-svg"); if (!svg) return;
    svg.classList.add("grow-pulse");
    const leaves = svg.querySelectorAll(".leaf");
    if (leaves.length) {
      const pool = Array.from(leaves).slice(-Math.min(leaves.length, 8));
      const el = pick(pool);
      el.classList.add("new-leaf");
      if (a && a.area) el.setAttribute("fill", AREAS[a.area].color);
    }
    const wrap = $(".tree-wrap"); if (wrap) { wrap.classList.remove("flash"); void wrap.offsetWidth; wrap.classList.add("flash"); }
  }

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
    h += '<div class="top"><div class="brand"><div class="logo">🌱</div>Rise</div><div class="streak-pill" title="Daily streak">🔥 ' + dailyStreak() + ' <small>day streak</small></div></div>';
    h += '<div class="hello">' + esc(greeting()) + '</div>';

    // TREE centerpiece
    h += '<div class="tree-card"><div class="tree-wrap" id="treeWrap">' + treeSVG(false) + '</div>' +
      '<div class="tree-meta"><div><div class="tree-stage">' + esc(st.name) + '</div><div class="tree-desc">' + esc(dull ? "Your tree missed you. It's still growing. Check off one thing to perk it up." : st.desc) + '</div></div>' +
      '<div class="tree-lvl"><b>Lv ' + li.lvl + '</b><span>' + esc(li.title) + '</span></div></div>' +
      '<div class="bar"><i style="width:' + li.pct + '%"></i></div>' +
      '<div class="tree-xp"><span>' + S.xp + ' XP</span><span>' + (li.next ? (li.next - S.xp) + " XP to level " + (li.lvl + 1) : "Max level") + (nextStage ? " · next stage: " + nextStage.name : "") + '</span></div>' +
      '<div class="legend">' + AREA_KEYS.map(a => '<span><i style="background:' + AREAS[a].color + '"></i>' + AREAS[a].name + ' <b>' + totals[a] + '</b></span>').join("") + '</div>' +
      '</div>';

    h += '<button class="sos-btn" data-act="sos">🆘 I\'m struggling</button>';

    h += '<div class="daily"><div class="lbl">Today\'s reminder</div><p>' + esc(dailyMsg) + '</p></div>';

    h += '<div class="section-title"><h2>Today\'s goals</h2><span>' + doneCount + '/' + gs.length + ' done</span></div>';

    // Purity
    h += '<div class="area" style="--c:' + AREAS.purity.color + '"><div class="area-head"><div class="area-ico">🛡️</div><div class="area-name">Purity</div><div class="area-streak">best <b>' + bestClean() + '</b></div></div>' +
      '<div class="clean"><div class="num">' + cd + '</div><div class="meta"><div style="font-weight:800">day' + (cd === 1 ? "" : "s") + ' clean</div><div class="lbl">' + (cd === 0 ? "Today is day one. That's a strong start." : cd < 3 ? "You're building momentum." : cd < 7 ? "Keep stacking days." : "You're doing something really hard. Respect.") + '</div></div>' +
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
    let h = '<h1>Settings</h1>';
    h += '<div class="card set-group"><div class="toggle"><span>Vibration feedback</span><button class="switch' + (S.settings.haptics ? " on" : "") + '" data-act="haptics" aria-label="Toggle vibration"></button></div>' +
      '<div class="edit-row"><input class="txt" id="nameInput" placeholder="Your name (optional)" maxlength="20" value="' + esc(S.settings.name || "") + '"></div></div>';

    h += '<details class="card set-group" open><summary>Edit goals</summary>';
    AREA_KEYS.forEach(a => {
      h += '<div class="section-title"><h2 style="color:' + AREAS[a].color + '">' + AREAS[a].icon + ' ' + AREAS[a].name + '</h2></div>';
      S.goals[a].forEach((g, i) => {
        h += '<div class="edit-row"><input data-gedit="' + a + ':' + i + '" value="' + esc(g.text) + '" maxlength="80"><button class="iconbtn del" data-gdel="' + a + ':' + i + '" aria-label="Delete goal">✕</button></div>';
      });
      h += '<div class="add-row"><input class="txt" data-gnew="' + a + '" placeholder="Add a goal" maxlength="80"><button class="btn" data-gadd="' + a + '">Add</button></div>';
    });
    h += '</details>';

    h += '<details class="card set-group"><summary>Edit courage challenges</summary>';
    S.challenges.forEach((c, i) => {
      h += '<div class="edit-row"><input data-cedit="' + i + '" value="' + esc(c.text) + '" maxlength="90"><select data-clvl="' + i + '">' + ["easy", "medium", "hard"].map(l => '<option' + (c.level === l ? " selected" : "") + '>' + l + '</option>').join("") + '</select><button class="iconbtn del" data-cdel="' + i + '">✕</button></div>';
    });
    h += '<div class="add-row"><input class="txt" id="cnew" placeholder="Add a challenge" maxlength="90"><select id="cnewlvl"><option>easy</option><option>medium</option><option>hard</option></select><button class="btn" data-act="cadd">Add</button></div></details>';

    h += '<details class="card set-group"><summary>Edit messages</summary><div class="tabs" style="margin-top:10px">' +
      Object.keys(MSG_TABS).map(k => '<button class="tab' + (msgTab === k ? " on" : "") + '" data-mtab="' + k + '">' + MSG_TABS[k] + '</button>').join("") + '</div>';
    (S.messages[msgTab] || []).forEach((m, i) => {
      h += '<div class="edit-row msg-edit"><textarea data-medit="' + msgTab + ':' + i + '" maxlength="240">' + esc(m) + '</textarea><button class="iconbtn del" data-mdel="' + msgTab + ':' + i + '">✕</button></div>';
    });
    h += '<div class="add-row"><textarea class="txt" id="mnew" placeholder="Add a message" maxlength="240"></textarea><button class="btn" data-act="madd">Add</button></div>';
    h += '<div class="row"><button class="btn sm" data-act="mreset">Restore default messages</button></div></details>';

    h += '<details class="card set-group"><summary>Backup</summary><p class="muted">Your data lives only on this phone. Save a backup file so you never lose your tree.</p>' +
      '<div class="row"><button class="btn" data-act="export">⬇ Export backup</button><button class="btn" data-act="import">⬆ Import backup</button></div><input type="file" id="importFile" accept="application/json,.json" hidden></details>';

    h += '<div class="card set-group"><h3 style="margin:0 0 6px">Add to Home Screen</h3><p class="muted"><b>iPhone:</b> open in Safari, tap Share, then "Add to Home Screen".<br><b>Android:</b> open in Chrome, tap ⋮, then "Add to Home screen" or "Install app".</p></div>';

    h += '<div class="card set-group"><h3 style="margin:0 0 6px;color:#fda4af">Reset all data</h3><p class="muted">Deletes all progress, goals, and settings on this phone.</p><button class="btn danger" data-act="resetAll">Reset everything</button></div>';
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
  modal.addEventListener("click", e => { if (e.target === modal || e.target.closest("[data-close]")) closeModal(); });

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
        Object.keys(SOS_TYPES).map(k => '<button class="pick" data-sos="pick" data-type="' + k + '"><span class="pi">' + SOS_TYPES[k].icon + '</span><span>' + SOS_TYPES[k].title.replace("I'm ", "") + '<small>' + SOS_TYPES[k].sub + '</small></span></button>').join("") +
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
  setInterval(() => { if (today() !== lastDay) { lastDay = today(); renderAll(); } }, 30000);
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
