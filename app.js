/* EgoReasoning demo page */
(function () {
  "use strict";

  const FAMILIES = [
    { id: "Visual Recognition", short: "Visual recognition", tiny: "Recognition", color: "#cf6a46",
      text: "Identify or remember a visual target and tell it apart from similar alternatives." },
    { id: "Spatial Reasoning", short: "Spatial reasoning", tiny: "Spatial", color: "#2c6b66",
      text: "Work out how shapes, positions and orientations relate across rotations and viewpoints." },
    { id: "Sequential Planning", short: "Sequential planning", tiny: "Planning", color: "#7b5ea7",
      text: "Find an ordered sequence of moves that reaches the goal without walking into dead ends." },
    { id: "Evidence-Based Inference", short: "Evidence-based inference", tiny: "Inference", color: "#c08a1e",
      text: "Use observations, experiments or examples to infer a hidden state or rule." },
    { id: "Physical Reasoning", short: "Physical reasoning", tiny: "Physical", color: "#3f7fb0",
      text: "Predict how objects and mechanisms will behave, then act on that prediction." },
  ];
  const FAMILY = Object.fromEntries(FAMILIES.map((f) => [f.id, f]));

  const HERO = ["gold_miner", "lights_out", "memory_pairs", "fire_ice", "klotski", "link_match", "snake", "sliding_15", "slingshot_siege"];
  const FEATURED = ["sokoban", "balance", "gold_miner", "fire_ice", "tangram", "lights_out", "domino_chain", "cut_rope"];

  // Pilot results. Protocol versions differ; see the page text.
  const RESULTS = [
    { group: "Early release · 52 tasks", rows: [
      { name: "GPT-6.2 Sol", solved: 315, n: 461 },
      { name: "GPT-6 Luna", solved: 32, n: 465 },
    ] },
    { group: "Protocol v3.1 · diagnostic, partial coverage", rows: [
      { name: "GPT-6.2 Astra", solved: 65, n: 106 },
      { name: "Kimi K3.1 Pro", solved: 2, n: 38 },
      { name: "MiniMax M4", solved: 2, n: 39 },
      { name: "Claude Opus 5.5", solved: 2, n: 41 },
      { name: "Claude Sonnet 5.5", solved: 2, n: 43 },
      { name: "DeepSeek Flash", solved: 0, n: 54 },
    ] },
    { group: "Protocol v3.3 · pilot", rows: [
      { name: "MiniMax M4", solved: 8, n: 45 },
      { name: "Claude Opus 5.5", solved: 2, n: 47 },
    ] },
    { group: "Open weights · v2 protocol, 300 episodes", rows: [
      { name: "Qwen3.8-27B", solved: 8, n: 300 },
    ] },
    { group: "Baselines", rows: [
      { name: "Reference solver", solved: 300, n: 300, color: "#6f7a76" },
      { name: "Random actions", solved: 1, n: 149, color: "#6f7a76" },
    ] },
  ];
  const LEVELS = [
    { name: "GPT-6.2 Sol", color: "#2c6b66", points: [[131, 156], [101, 156], [83, 149]] },
    { name: "GPT-6 Luna", color: "#cf6a46", points: [[20, 153], [7, 156], [5, 156]] },
  ];

  const $ = (s, el = document) => el.querySelector(s);
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") n.className = v;
      else if (k === "style") n.setAttribute("style", v);
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null) n.append(kid);
    return n;
  };
  const media = (id, file) => `media/${id}/${file}`;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Keep the player-facing description: drop sentences about how solvers or generators work.
  function cleanSummary(text) {
    const parts = (text || "").match(/[^.!?]+[.!?]+(\s|$)/g) || [text];
    const keep = parts.filter((s) => !/solver|generator|IDA\*|breadth-first|verif|benchmark/i.test(s));
    return (keep.length ? keep : parts).join("").trim();
  }

  function onVisible(node, fn, opts = { threshold: 0.25 }) {
    if (!("IntersectionObserver" in window)) { fn(); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { fn(e.target); io.unobserve(e.target); } });
    }, opts);
    io.observe(node);
  }

  // Autoplaying background clips only play while on screen.
  const clipObserver = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const v = e.target;
      if (e.isIntersecting) { if (!reduceMotion) v.play().catch(() => {}); }
      else v.pause();
    });
  }, { threshold: 0.1 }) : null;
  function watchClip(v) { if (clipObserver) clipObserver.observe(v); }

  function buildHero(byId) {
    const box = $("#heroMosaic");
    HERO.forEach((id, i) => {
      const t = byId[id];
      if (!t) return;
      const v = el("video", { muted: true, loop: true, playsinline: true, preload: "none", poster: media(id, "bev.webp"), src: media(id, "bev.mp4"), "aria-hidden": "true" });
      v.muted = true;
      box.append(el("div", { class: "tile", style: `--d:${i}` }, v, el("span", {}, t.title)));
      watchClip(v);
    });
  }

  function buildPlayer(byId) {
    const tabs = $("#playerTabs");
    const video = $("#playerVideo");
    const select = (id, autoplay) => {
      const t = byId[id];
      tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.id === id)));
      video.poster = media(id, "full.webp");
      video.src = media(id, "full.mp4");
      if (autoplay) video.play().catch(() => {});
      $("#playerTitle").textContent = t.title;
      $("#playerSummary").textContent = cleanSummary(t.summary);
      const fam = FAMILY[t.group];
      $("#playerFacts").replaceChildren(
        el("div", {}, el("b", {}, String(t.steps)), el("span", {}, "actions")),
        el("div", {}, el("b", {}, "L2"), el("span", {}, "difficulty")),
        el("div", {}, el("b", { style: `color:${fam.color}` }, "●"), el("span", {}, fam.short)),
      );
    };
    FEATURED.filter((id) => byId[id]).forEach((id) => {
      tabs.append(el("button", { role: "tab", "data-id": id, "aria-selected": "false", onclick: () => select(id, true) },
        el("img", { src: media(id, "bev.webp"), alt: "", loading: "lazy" }), byId[id].title));
    });
    select(FEATURED[0], false);
  }

  function buildTasks(tasks) {
    const grid = $("#taskGrid");
    const filters = $("#filters");
    const note = $("#familyNote");
    const count = (fid) => tasks.filter((t) => t.group === fid).length;
    const setFilter = (fid) => {
      filters.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.f === fid)));
      grid.querySelectorAll(".card").forEach((c) => { c.hidden = fid !== "all" && c.dataset.f !== fid; });
      note.textContent = fid === "all" ? "Ten tasks per family. Pick a family to see what it tests." : FAMILY[fid].text;
    };
    filters.append(el("button", { "data-f": "all", onclick: () => setFilter("all") }, "All", el("small", {}, String(tasks.length))));
    FAMILIES.forEach((f) => filters.append(el("button", { "data-f": f.id, style: `--c:${f.color}`, onclick: () => setFilter(f.id) },
      el("i"), f.short, el("small", {}, String(count(f.id))))));

    const order = Object.fromEntries(FAMILIES.map((f, i) => [f.id, i]));
    [...tasks].sort((a, b) => order[a.group] - order[b.group] || a.title.localeCompare(b.title)).forEach((t) => {
      const fam = FAMILY[t.group];
      const tag = el("span", { class: "view-tag" }, "bird's-eye");
      const box = el("div", { class: "card-media" }, el("img", { src: media(t.id, "bev.webp"), alt: `${t.title}, bird's-eye view`, loading: "lazy", width: 640, height: 480 }), tag);
      const card = el("button", { class: "card", "data-f": t.group, style: `--c:${fam.color}`, "aria-label": `${t.title}: watch the episode` },
        box,
        el("div", { class: "card-body" },
          el("span", { class: "card-family" }, el("i"), fam.tiny),
          el("h4", {}, t.title),
          el("p", {}, cleanSummary(t.summary))));
      let v = null;
      const live = () => {
        if (!v) {
          v = el("video", { muted: true, loop: true, playsinline: true, preload: "auto", src: media(t.id, "ego.mp4"), poster: media(t.id, "ego.webp") });
          v.muted = true;
          box.insertBefore(v, tag);
        }
        card.classList.add("is-live");
        tag.textContent = "agent's view";
        v.play().catch(() => {});
      };
      const idle = () => { card.classList.remove("is-live"); tag.textContent = "bird's-eye"; if (v) v.pause(); };
      card.addEventListener("mouseenter", live);
      card.addEventListener("mouseleave", idle);
      card.addEventListener("focus", live);
      card.addEventListener("blur", idle);
      card.addEventListener("click", () => openModal(t));
      grid.append(card);
    });
    setFilter("all");
  }

  function openModal(t) {
    const dlg = $("#modal");
    const v = $("#modalVideo");
    v.poster = media(t.id, "full.webp");
    v.src = media(t.id, "full.mp4");
    $("#modalTitle").textContent = t.title;
    $("#modalSummary").textContent = cleanSummary(t.summary);
    $("#modalFamily").textContent = FAMILY[t.group].short + " · level 2 · " + t.steps + " actions";
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    v.play().catch(() => {});
  }
  function setupModal() {
    const dlg = $("#modal");
    const close = () => { $("#modalVideo").pause(); dlg.close ? dlg.close() : dlg.removeAttribute("open"); };
    $("#modalClose").addEventListener("click", close);
    dlg.addEventListener("click", (e) => { if (e.target === dlg) close(); });
    dlg.addEventListener("close", () => $("#modalVideo").pause());
  }

  function buildBars() {
    const box = $("#barChart");
    const fills = [];
    RESULTS.forEach((g) => {
      const group = el("div", { class: "bar-group" }, el("h5", {}, g.group));
      g.rows.forEach((r) => {
        const pct = (100 * r.solved) / r.n;
        const fill = el("div", { class: "bar-fill", style: r.color ? `--c:${r.color}` : "" });
        fills.push([fill, pct]);
        group.append(el("div", { class: "bar-row" },
          el("span", { class: "name" }, r.name),
          el("div", { class: "bar-track", role: "img", "aria-label": `${r.name}: ${pct.toFixed(1)} percent` }, fill),
          el("span", { class: "val" }, el("b", {}, pct.toFixed(pct < 10 && pct > 0 ? 1 : 0) + "%"), ` ${r.solved}/${r.n}`)));
      });
      box.append(group);
    });
    onVisible(box, () => fills.forEach(([f, p]) => { f.style.width = Math.max(p, 0.6) + "%"; }));
  }

  function buildLevels() {
    const box = $("#levelChart");
    const W = 420, H = 260, L = 44, R = 92, T = 16, B = 34;
    const x = (i) => L + (i * (W - L - R)) / 2;
    const y = (p) => T + (1 - p / 100) * (H - T - B);
    const NS = "http://www.w3.org/2000/svg";
    const s = (tag, attrs, text) => {
      const n = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      if (text != null) n.textContent = text;
      return n;
    };
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Success rate by difficulty level for two models" });
    [0, 25, 50, 75, 100].forEach((p) => {
      svg.append(s("line", { x1: L, x2: W - R + 10, y1: y(p), y2: y(p), class: "axis" }));
      svg.append(s("text", { x: L - 8, y: y(p) + 4, "text-anchor": "end" }, p + "%"));
    });
    ["L1", "L2", "L3"].forEach((lv, i) => svg.append(s("text", { x: x(i), y: H - 10, "text-anchor": "middle" }, lv)));
    LEVELS.forEach((m) => {
      const pts = m.points.map(([a, n], i) => [x(i), y((100 * a) / n), (100 * a) / n]);
      svg.append(s("path", { d: "M" + pts.map((p) => p[0] + " " + p[1]).join(" L"), class: "line", stroke: m.color }));
      pts.forEach((p) => {
        svg.append(s("circle", { cx: p[0], cy: p[1], r: 5, fill: m.color }));
        svg.append(s("text", { x: p[0], y: p[1] - 11, "text-anchor": "middle", fill: m.color }, Math.round(p[2]) + "%"));
      });
      const last = pts[pts.length - 1];
      svg.append(s("text", { x: last[0] + 12, y: last[1] + 4, class: "lbl", fill: m.color }, m.name));
    });
    box.append(svg);
    $("#levelLegend").append(...LEVELS.map((m) => el("span", { style: `--c:${m.color}` }, el("i"), m.name)));
    onVisible(box, () => box.classList.add("in"));
  }

  function typewriter() {
    const pre = $("#typeTarget");
    if (!pre || reduceMotion) return;
    const full = pre.textContent;
    pre.textContent = "";
    onVisible(pre, () => {
      let i = 0;
      const caret = el("span", { class: "caret" });
      const text = document.createTextNode("");
      pre.append(text, caret);
      const tick = () => {
        i = Math.min(full.length, i + 3);
        text.data = full.slice(0, i);
        if (i < full.length) setTimeout(tick, 18); else setTimeout(() => caret.remove(), 1800);
      };
      tick();
    }, { threshold: 0.6 });
  }

  function countUp() {
    document.querySelectorAll(".stats dd[data-count]").forEach((dd) => {
      const target = Number(dd.dataset.count);
      if (reduceMotion) return;
      dd.textContent = "0";
      onVisible(dd, () => {
        const t0 = performance.now();
        const step = (t) => {
          const k = Math.min(1, (t - t0) / 1200);
          const v = Math.round(target * (1 - Math.pow(1 - k, 3)));
          dd.textContent = v.toLocaleString("en-US");
          if (k < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    });
  }

  function reveals() {
    document.querySelectorAll(".section h2, .section-lede, .chart-card, .vignettes article, .suite-grid article, .collab-grid article, .anatomy > *").forEach((n) => {
      n.classList.add("reveal");
      onVisible(n, () => n.classList.add("in"), { threshold: 0.15 });
    });
  }

  document.querySelectorAll(".compare video").forEach((v) => { v.muted = true; watchClip(v); });
  setupModal();
  buildBars();
  buildLevels();
  typewriter();
  countUp();
  reveals();

  fetch("tasks.json").then((r) => r.json()).then((tasks) => {
    const byId = Object.fromEntries(tasks.map((t) => [t.id, t]));
    buildHero(byId);
    buildPlayer(byId);
    buildTasks(tasks);
  }).catch((err) => {
    $("#taskGrid").textContent = "Could not load the task list.";
    console.error(err);
  });
})();
