/* EgoReasoning demo page */
(function () {
  "use strict";

  const FAMILIES = [
    { id: "Visual Recognition", short: "Visual recognition", color: "var(--fam-recognition)" },
    { id: "Spatial Reasoning", short: "Spatial reasoning", color: "var(--fam-spatial)" },
    { id: "Sequential Planning", short: "Sequential planning", color: "var(--fam-planning)" },
    { id: "Evidence-Based Inference", short: "Evidence-based inference", color: "var(--fam-inference)" },
    { id: "Physical Reasoning", short: "Physical reasoning", color: "var(--fam-physical)" },
  ];
  const FAMILY = Object.fromEntries(FAMILIES.map((f) => [f.id, f]));

  const FEATURED = ["sokoban", "balance", "gold_miner", "fire_ice", "tangram", "lights_out", "domino_chain", "cut_rope"];

  // Pilot results. Protocol versions differ; see the page text.
  const RESULTS = [
    { group: "Early release, 52 tasks", rows: [
      { name: "GPT-6.2 Sol", solved: 315, n: 461, lead: true },
      { name: "GPT-6 Luna", solved: 32, n: 465 },
    ] },
    { group: "Protocol v3.1, diagnostic subset", rows: [
      { name: "GPT-6.2 Astra", solved: 65, n: 106 },
      { name: "Kimi K3.1 Pro", solved: 2, n: 38 },
      { name: "MiniMax M4", solved: 2, n: 39 },
      { name: "Claude Opus 5.5", solved: 2, n: 41 },
      { name: "Claude Sonnet 5.5", solved: 2, n: 43 },
      { name: "DeepSeek Flash", solved: 0, n: 54 },
    ] },
    { group: "Protocol v3.3, pilot", rows: [
      { name: "MiniMax M4", solved: 8, n: 45 },
      { name: "Claude Opus 5.5", solved: 2, n: 47 },
    ] },
    { group: "Open weights, v2 protocol", rows: [
      { name: "Qwen3.8-27B", solved: 8, n: 300 },
    ] },
    { group: "Baselines", rows: [
      { name: "Reference solver", solved: 300, n: 300, base: true },
      { name: "Random actions", solved: 1, n: 149, base: true },
    ] },
  ];
  const LEVELS = [
    { name: "GPT-6.2 Sol", color: "var(--accent)", points: [[131, 156], [101, 156], [83, 149]] },
    { name: "GPT-6 Luna", color: "var(--fam-recognition)", points: [[20, 153], [7, 156], [5, 156]] },
  ];

  const $ = (s, root = document) => root.querySelector(s);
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

  function cleanSummary(text) {
    const parts = (text || "").match(/[^.!?]+[.!?]+(\s|$)/g) || [text];
    const keep = parts.filter((s) => !/solver|generator|IDA\*|breadth-first|verif|benchmark/i.test(s));
    return (keep.length ? keep : parts).join("").trim();
  }

  function onVisible(node, fn, opts = { threshold: 0.25 }) {
    if (!("IntersectionObserver" in window)) { fn(node); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { fn(e.target); io.unobserve(e.target); } });
    }, opts);
    io.observe(node);
  }

  /* ---------- hero board: all fifty tasks ---------- */
  function buildBoard(tasks) {
    const board = $("#board");
    const order = Object.fromEntries(FAMILIES.map((f, i) => [f.id, i]));
    [...tasks].sort((a, b) => order[a.group] - order[b.group] || a.title.localeCompare(b.title)).forEach((t) => {
      const fam = FAMILY[t.group];
      board.append(el("button", { class: "board-cell", style: `--c:${fam.color}`, "aria-label": `${t.title} (${fam.short})`, onclick: () => openModal(t) },
        el("img", { src: media(t.id, "thumb.webp"), alt: "", loading: "lazy", width: 360, height: 270 }),
        el("span", { class: "tip", "aria-hidden": "true" }, t.title)));
    });
    $("#boardLegend").append(...FAMILIES.map((f) => el("span", { style: `--c:${f.color}` }, el("i"), f.short)));
  }

  /* ---------- moving strips, one row per capability ---------- */
  function buildStrips(tasks) {
    const box = $("#strips");
    FAMILIES.forEach((f, row) => {
      const list = tasks.filter((t) => t.group === f.id).sort((a, b) => a.title.localeCompare(b.title));
      const track = el("div", { class: "strip-track", style: `--dur:${62 + row * 7}s` });
      const tile = (t, dup) => {
        const img = el("div", { class: "tile-img" }, el("img", { src: media(t.id, "thumb.webp"), alt: "", loading: "lazy", width: 360, height: 270 }));
        const b = el("button", { class: "tile", "aria-label": dup ? null : `${t.title}: watch the episode`, tabindex: dup ? "-1" : null, "aria-hidden": dup ? "true" : null, onclick: () => openModal(t) },
          img, el("span", {}, t.title));
        let v = null;
        const live = () => {
          if (!v) {
            v = el("video", { muted: true, loop: true, playsinline: true, preload: "auto", src: media(t.id, "ego.mp4") });
            v.muted = true;
            img.append(v);
          }
          b.classList.add("live");
          v.play().catch(() => {});
        };
        const idle = () => { b.classList.remove("live"); if (v) v.pause(); };
        b.addEventListener("mouseenter", live);
        b.addEventListener("mouseleave", idle);
        b.addEventListener("focus", live);
        b.addEventListener("blur", idle);
        return b;
      };
      list.forEach((t) => track.append(tile(t, false)));
      list.forEach((t) => track.append(tile(t, true)));
      box.append(el("div", { class: "strip-row", style: `--c:${f.color}` },
        el("div", { class: "strip-label" }, f.short, el("small", {}, `${list.length} tasks`)),
        el("div", { class: "strip-viewport" }, track)));
    });
    const btn = $("#stripPause");
    const set = (paused) => {
      box.classList.toggle("paused", paused);
      btn.setAttribute("aria-pressed", String(paused));
      btn.setAttribute("aria-label", paused ? "Resume the moving rows" : "Pause the moving rows");
    };
    btn.addEventListener("click", () => set(!box.classList.contains("paused")));
    if (reduceMotion) set(true);
  }

  /* ---------- episode player ---------- */
  function buildPlayer(byId) {
    const tabs = $("#playerTabs"), video = $("#playerVideo");
    const select = (id, autoplay) => {
      const t = byId[id];
      tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.id === id)));
      video.poster = media(id, "full.webp");
      video.src = media(id, "full.mp4");
      if (autoplay) video.play().catch(() => {});
      $("#playerTitle").textContent = t.title;
      $("#playerSummary").textContent = cleanSummary(t.summary);
      $("#playerFacts").replaceChildren(
        el("div", {}, el("dt", {}, "Actions"), el("dd", {}, String(t.steps))),
        el("div", {}, el("dt", {}, "Level"), el("dd", {}, "2 of 3")),
        el("div", {}, el("dt", {}, "Capability"), el("dd", { style: `color:${FAMILY[t.group].color}` }, FAMILY[t.group].short.split(" ")[0])));
    };
    FEATURED.filter((id) => byId[id]).forEach((id) => {
      tabs.append(el("button", { role: "tab", "data-id": id, "aria-selected": "false", onclick: () => select(id, true) },
        el("img", { src: media(id, "thumb.webp"), alt: "", loading: "lazy" }), byId[id].title));
    });
    select(FEATURED[0], false);
  }

  /* ---------- modal ---------- */
  function openModal(t) {
    const dlg = $("#modal"), v = $("#modalVideo");
    v.poster = media(t.id, "full.webp");
    v.src = media(t.id, "full.mp4");
    $("#modalTitle").textContent = t.title;
    $("#modalSummary").textContent = cleanSummary(t.summary);
    $("#modalFamily").textContent = `${FAMILY[t.group].short} · level 2 · ${t.steps} actions`;
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    v.play().catch(() => {});
  }
  function setupModal() {
    const dlg = $("#modal");
    const close = () => { $("#modalVideo").pause(); if (dlg.close) dlg.close(); else dlg.removeAttribute("open"); };
    $("#modalClose").addEventListener("click", close);
    dlg.addEventListener("click", (e) => { if (e.target === dlg) close(); });
    dlg.addEventListener("close", () => $("#modalVideo").pause());
  }

  /* ---------- results table ---------- */
  function buildTable() {
    const body = $("#resultsTable tbody");
    const fills = [];
    RESULTS.forEach((g) => {
      body.append(el("tr", { class: "group" }, el("td", { colspan: "5" }, g.group)));
      g.rows.forEach((r) => {
        const pct = (100 * r.solved) / r.n;
        const fill = el("i");
        fills.push([fill, pct]);
        const fmt = pct > 0 && pct < 10 ? pct.toFixed(1) : pct.toFixed(0);
        body.append(el("tr", { class: r.lead ? "lead" : r.base ? "base" : "" },
          el("th", { scope: "row" }, r.name),
          el("td", { class: "num" }, String(r.n)),
          el("td", { class: "num" }, String(r.solved)),
          el("td", { class: "num success" }, fmt + "%"),
          el("td", {}, el("div", { class: "cell-bar", role: "img", "aria-label": `${fmt} percent` }, fill))));
      });
    });
    onVisible(body, () => fills.forEach(([f, p]) => { f.style.width = Math.max(p, 0.8) + "%"; }), { threshold: 0.1 });
  }

  function buildLevels() {
    const box = $("#levelChart");
    const W = 440, H = 250, L = 40, R = 96, T = 18, B = 30;
    const x = (i) => L + 10 + (i * (W - L - R - 20)) / 2;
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
      svg.append(s("line", { x1: L, x2: W - R + 6, y1: y(p), y2: y(p), class: "grid" }));
      svg.append(s("text", { x: L - 8, y: y(p) + 4, "text-anchor": "end" }, p + "%"));
    });
    ["Level 1", "Level 2", "Level 3"].forEach((lv, i) => svg.append(s("text", { x: x(i), y: H - 6, "text-anchor": "middle" }, lv)));
    LEVELS.forEach((m) => {
      const pts = m.points.map(([a, n], i) => [x(i), y((100 * a) / n), (100 * a) / n]);
      svg.append(s("path", { d: "M" + pts.map((p) => p[0] + " " + p[1]).join(" L"), class: "line", style: `stroke:${m.color}` }));
      pts.forEach((p) => {
        svg.append(s("circle", { cx: p[0], cy: p[1], r: 4.5, style: `fill:${m.color}` }));
        svg.append(s("text", { x: p[0], y: p[1] - 10, "text-anchor": "middle", style: `fill:${m.color}` }, Math.round(p[2]) + "%"));
      });
      const last = pts[pts.length - 1];
      svg.append(s("text", { x: last[0] + 12, y: last[1] + 4, class: "lbl", style: `fill:${m.color}` }, m.name));
    });
    box.append(svg);
    onVisible(box, () => box.classList.add("in"));
  }

  function typewriter() {
    const pre = $("#typeTarget");
    if (!pre || reduceMotion) return;
    const full = pre.textContent;
    pre.style.minHeight = pre.offsetHeight + "px";
    pre.textContent = "";
    onVisible(pre, () => {
      let i = 0;
      const caret = el("span", { class: "caret" });
      const text = document.createTextNode("");
      pre.append(text, caret);
      const tick = () => {
        i = Math.min(full.length, i + 3);
        text.data = full.slice(0, i);
        if (i < full.length) setTimeout(tick, 16); else setTimeout(() => caret.remove(), 1600);
      };
      tick();
    }, { threshold: 0.6 });
  }

  function reveals() {
    document.querySelectorAll(".section-heading, .section-intro, .steps li, .trace, .player, .table-wrap, .panel, .uses article, .contact-card").forEach((n) => {
      n.classList.add("reveal");
      onVisible(n, () => n.classList.add("in"), { threshold: 0.12 });
    });
  }

  setupModal();
  buildTable();
  buildLevels();
  typewriter();
  reveals();

  fetch("tasks.json").then((r) => r.json()).then((tasks) => {
    const byId = Object.fromEntries(tasks.map((t) => [t.id, t]));
    buildBoard(tasks);
    buildStrips(tasks);
    buildPlayer(byId);
  }).catch((err) => {
    $("#strips").textContent = "Could not load the task list.";
    console.error(err);
  });
})();
