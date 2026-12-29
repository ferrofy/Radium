(function (global) {
  const SVG_NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs, parent) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      const keys = Object.keys(attrs);
      for (let i = 0; i < keys.length; i += 1) {
        const key = keys[i];
        node.setAttribute(key, String(attrs[key]));
      }
    }
    if (parent) {
      parent.appendChild(node);
    }
    return node;
  }

  function addLinearGradient(defs, id, x1, y1, x2, y2, stops) {
    const grad = el("linearGradient", { id, x1, y1, x2, y2 }, defs);
    for (let i = 0; i < stops.length; i += 1) {
      el("stop", stops[i], grad);
    }
    return grad;
  }

  function addRadialGradient(defs, id, cx, cy, r, stops) {
    const grad = el("radialGradient", { id, cx, cy, r }, defs);
    for (let i = 0; i < stops.length; i += 1) {
      el("stop", stops[i], grad);
    }
    return grad;
  }

  function getDimensions(format) {
    if (format === "landscape") {
      return { w: 1920, h: 1080, isVertical: false };
    }
    return { w: 1080, h: 1920, isVertical: true };
  }

  function buildStudioGrid(svg, defs, uid, dims, options) {
    const accent = options.accent || "#22d3ee";
    const warm = options.accentWarm || "#fb923c";
    const { w, h, isVertical } = dims;
    const horizonY = isVertical ? h * 0.64 : h * 0.66;

    addLinearGradient(defs, uid + "-sky", "0%", "0%", "0%", "100%", [
      { offset: "0%", "stop-color": "#090f1d" },
      { offset: "58%", "stop-color": "#111c34" },
      { offset: "100%", "stop-color": "#0a1020" }
    ]);
    addRadialGradient(defs, uid + "-glow-a", isVertical ? "28%" : "22%", isVertical ? "32%" : "30%", "48%", [
      { offset: "0%", "stop-color": accent, "stop-opacity": "0.28" },
      { offset: "55%", "stop-color": accent, "stop-opacity": "0.08" },
      { offset: "100%", "stop-color": accent, "stop-opacity": "0" }
    ]);
    addRadialGradient(defs, uid + "-glow-b", isVertical ? "78%" : "82%", isVertical ? "56%" : "48%", "44%", [
      { offset: "0%", "stop-color": warm, "stop-opacity": "0.22" },
      { offset: "55%", "stop-color": warm, "stop-opacity": "0.06" },
      { offset: "100%", "stop-color": warm, "stop-opacity": "0" }
    ]);
    addLinearGradient(defs, uid + "-floor", "0%", "0%", "0%", "100%", [
      { offset: "0%", "stop-color": "#13223f" },
      { offset: "100%", "stop-color": "#070b14" }
    ]);
    addLinearGradient(defs, uid + "-horizon", "0%", "0%", "100%", "0%", [
      { offset: "0%", "stop-color": accent, "stop-opacity": "0" },
      { offset: "35%", "stop-color": accent, "stop-opacity": "0.85" },
      { offset: "68%", "stop-color": warm, "stop-opacity": "0.7" },
      { offset: "100%", "stop-color": warm, "stop-opacity": "0" }
    ]);

    el("rect", { x: 0, y: 0, width: w, height: h, fill: "url(#" + uid + "-sky)" }, svg);
    el("rect", { x: 0, y: 0, width: w, height: h, fill: "url(#" + uid + "-glow-a)", class: "av-bg-ambient av-bg-pulse" }, svg);
    el("rect", { x: 0, y: 0, width: w, height: h, fill: "url(#" + uid + "-glow-b)", class: "av-bg-ambient av-bg-pulse-alt" }, svg);

    const ringCx = w * 0.5;
    const ringCy = isVertical ? h * 0.36 : h * 0.42;
    const ringBase = isVertical ? 290 : 250;
    const rings = el("g", { class: "av-bg-ambient av-bg-rings", opacity: "0.22" }, svg);
    el("circle", { cx: ringCx, cy: ringCy, r: ringBase, fill: "none", stroke: accent, "stroke-width": 1.5 }, rings);
    el("circle", { cx: ringCx, cy: ringCy, r: ringBase * 1.45, fill: "none", stroke: "#94a3b8", "stroke-width": 1, "stroke-dasharray": "10 14" }, rings);

    el("rect", { x: 0, y: horizonY, width: w, height: h - horizonY, fill: "url(#" + uid + "-floor)" }, svg);

    const grid = el("g", { stroke: accent, "stroke-opacity": "0.22", "stroke-width": 1.5, fill: "none" }, svg);
    const vanishX = w * 0.5;
    const cols = isVertical ? 12 : 16;
    for (let i = -cols; i <= cols; i += 2) {
      const bottomX = vanishX + i * (isVertical ? 120 : 150);
      el("line", { x1: vanishX + i * 22, y1: horizonY, x2: bottomX, y2: h }, grid);
    }
    const rows = 9;
    for (let r = 1; r <= rows; r += 1) {
      const t = Math.pow(r / rows, 1.85);
      const y = horizonY + t * (h - horizonY);
      el("line", { x1: 0, y1: y, x2: w, y2: y, "stroke-opacity": (0.08 + t * 0.24).toFixed(2) }, grid);
    }

    el("rect", { x: 0, y: horizonY - 2, width: w, height: 4, fill: "url(#" + uid + "-horizon)" }, svg);

    const ticks = el("g", { stroke: "#e2e8f0", "stroke-opacity": "0.22", "stroke-width": 2, fill: "none" }, svg);
    const pad = isVertical ? 54 : 60;
    const len = 28;
    el("path", { d: "M " + pad + " " + (pad + len) + " V " + pad + " H " + (pad + len) }, ticks);
    el("path", { d: "M " + (w - pad - len) + " " + pad + " H " + (w - pad) + " V " + (pad + len) }, ticks);
    el("path", { d: "M " + pad + " " + (h - pad - len) + " V " + (h - pad) + " H " + (pad + len) }, ticks);
    el("path", { d: "M " + (w - pad - len) + " " + (h - pad) + " H " + (w - pad) + " V " + (h - pad - len) }, ticks);
  }

  function buildNeonLab(svg, defs, uid, dims, options) {
    const accent = options.accent || "#38bdf8";
    const secondary = options.accentWarm || "#a78bfa";
    const { w, h, isVertical } = dims;
    const floorY = isVertical ? h * 0.68 : h * 0.7;

    addLinearGradient(defs, uid + "-wall", "0%", "0%", "0%", "100%", [
      { offset: "0%", "stop-color": "#0a1222" },
      { offset: "60%", "stop-color": "#111e36" },
      { offset: "100%", "stop-color": "#0d172a" }
    ]);
    addLinearGradient(defs, uid + "-floor", "0%", "0%", "0%", "100%", [
      { offset: "0%", "stop-color": "#162642" },
      { offset: "100%", "stop-color": "#070d18" }
    ]);
    addRadialGradient(defs, uid + "-amb", "50%", "40%", "55%", [
      { offset: "0%", "stop-color": accent, "stop-opacity": "0.18" },
      { offset: "65%", "stop-color": secondary, "stop-opacity": "0.06" },
      { offset: "100%", "stop-color": "#0a1222", "stop-opacity": "0" }
    ]);

    el("rect", { x: 0, y: 0, width: w, height: floorY, fill: "url(#" + uid + "-wall)" }, svg);
    el("rect", { x: 0, y: 0, width: w, height: floorY, fill: "url(#" + uid + "-amb)", class: "av-bg-ambient av-bg-pulse" }, svg);

    const bays = isVertical ? 3 : 5;
    const bayGap = 24;
    const sidePad = isVertical ? 60 : 88;
    const totalInner = w - sidePad * 2 - bayGap * (bays - 1);
    const bayW = totalInner / bays;
    const bayTop = isVertical ? 190 : 120;
    const bayH = floorY - bayTop - 40;

    for (let i = 0; i < bays; i += 1) {
      const x = sidePad + i * (bayW + bayGap);
      el("rect", {
        x, y: bayTop, width: bayW, height: bayH, rx: 24,
        fill: "#0d182d", stroke: "#1e3a5f", "stroke-width": 2
      }, svg);
      el("rect", {
        x: x + 28, y: bayTop + 26, width: bayW - 56, height: 8, rx: 4,
        fill: i % 2 === 0 ? accent : secondary, opacity: "0.75", class: "av-bg-led"
      }, svg);

      if (i === 0 || i === bays - 1) {
        const shelves = isVertical ? 4 : 3;
        for (let s = 1; s <= shelves; s += 1) {
          const sy = bayTop + (bayH / (shelves + 1)) * s + 30;
          el("rect", { x: x + 22, y: sy, width: bayW - 44, height: 10, rx: 5, fill: "#1e2f4f" }, svg);
          el("rect", { x: x + 36, y: sy - 46, width: 42, height: 46, rx: 8, fill: "#1a3052", stroke: "#335482", "stroke-width": 1.5 }, svg);
          el("rect", { x: x + 94, y: sy - 32, width: 54, height: 32, rx: 7, fill: "#142744" }, svg);
          el("circle", { cx: x + 57, cy: sy - 28, r: 5, fill: i === 0 ? accent : secondary, class: "av-bg-led" }, svg);
        }
      } else {
        const panelY = bayTop + bayH * 0.22;
        el("rect", { x: x + 34, y: panelY, width: bayW - 68, height: bayH * 0.42, rx: 16, fill: "#11213d", stroke: "#264770", "stroke-width": 1.5 }, svg);
        el("line", { x1: x + 58, y1: panelY + 42, x2: x + bayW - 58, y2: panelY + 42, stroke: accent, "stroke-width": 3, "stroke-opacity": "0.5" }, svg);
        el("line", { x1: x + 58, y1: panelY + 68, x2: x + bayW * 0.62, y2: panelY + 68, stroke: secondary, "stroke-width": 3, "stroke-opacity": "0.45" }, svg);
      }
    }

    el("rect", { x: 0, y: 0, width: w, height: isVertical ? 110 : 76, fill: "#08101e" }, svg);
    el("rect", { x: w * 0.2, y: isVertical ? 96 : 64, width: w * 0.6, height: 8, rx: 4, fill: accent, opacity: "0.7" }, svg);

    el("rect", { x: 0, y: floorY, width: w, height: h - floorY, fill: "url(#" + uid + "-floor)" }, svg);
    el("rect", { x: 0, y: floorY - 3, width: w, height: 6, fill: accent, opacity: "0.55" }, svg);
    el("ellipse", { cx: w * 0.5, cy: floorY + (h - floorY) * 0.26, rx: w * 0.38, ry: isVertical ? 54 : 38, fill: accent, opacity: "0.1" }, svg);
    el("line", { x1: sidePad, y1: floorY + 80, x2: w - sidePad, y2: floorY + 80, stroke: "#38bdf8", "stroke-opacity": "0.18", "stroke-width": 2 }, svg);
  }

  function buildWarmDesk(svg, defs, uid, dims, options) {
    const accent = options.accent || "#f97316";
    const { w, h, isVertical } = dims;
    const deskY = isVertical ? h * 0.64 : h * 0.68;

    addLinearGradient(defs, uid + "-wall", "0%", "0%", "0%", "100%", [
      { offset: "0%", "stop-color": "#fcfaf5" },
      { offset: "65%", "stop-color": "#f3ebdd" },
      { offset: "100%", "stop-color": "#e6d8c3" }
    ]);
    addLinearGradient(defs, uid + "-desk", "0%", "0%", "0%", "100%", [
      { offset: "0%", "stop-color": "#e5d5bc" },
      { offset: "100%", "stop-color": "#cbb494" }
    ]);
    addLinearGradient(defs, uid + "-beam", "0%", "0%", "100%", "100%", [
      { offset: "0%", "stop-color": "#ffffff", "stop-opacity": "0.58" },
      { offset: "100%", "stop-color": "#fff7ed", "stop-opacity": "0" }
    ]);

    el("rect", { x: 0, y: 0, width: w, height: deskY, fill: "url(#" + uid + "-wall)" }, svg);
    el("polygon", {
      points: "0,0 " + (w * 0.44) + ",0 " + (w * 0.86) + "," + deskY + " " + (w * 0.14) + "," + deskY,
      fill: "url(#" + uid + "-beam)",
      class: "av-bg-ambient av-bg-pulse"
    }, svg);

    const frameX = isVertical ? 120 : 180;
    const frameY = isVertical ? 280 : 150;
    const frameW = isVertical ? 220 : 210;
    const frameH = isVertical ? 280 : 240;
    el("rect", { x: frameX, y: frameY, width: frameW, height: frameH, rx: 14, fill: "#ffffff", stroke: "#d6c4aa", "stroke-width": 8 }, svg);
    el("circle", { cx: frameX + frameW * 0.56, cy: frameY + frameH * 0.36, r: 34, fill: accent, opacity: "0.78" }, svg);
    el("path", { d: "M " + (frameX + 20) + " " + (frameY + frameH - 28) + " Q " + (frameX + frameW * 0.48) + " " + (frameY + frameH * 0.45) + " " + (frameX + frameW - 20) + " " + (frameY + frameH - 28) + " Z", fill: "#334155", opacity: "0.18" }, svg);

    const shelfX = isVertical ? w - 340 : w - 420;
    const shelfY = isVertical ? 520 : 320;
    el("rect", { x: shelfX, y: shelfY, width: 280, height: 18, rx: 9, fill: "#c8b08f" }, svg);
    el("rect", { x: shelfX + 42, y: shelfY - 62, width: 32, height: 62, rx: 6, fill: "#0f766e", opacity: "0.85" }, svg);
    el("rect", { x: shelfX + 82, y: shelfY - 48, width: 26, height: 48, rx: 6, fill: accent, opacity: "0.85" }, svg);
    el("rect", { x: shelfX + 188, y: shelfY - 52, width: 52, height: 52, rx: 12, fill: "#e7dfd2", stroke: "#c8b08f", "stroke-width": 2 }, svg);
    el("path", { d: "M " + (shelfX + 214) + " " + (shelfY - 52) + " C " + (shelfX + 186) + " " + (shelfY - 96) + " " + (shelfX + 200) + " " + (shelfY - 122) + " " + (shelfX + 216) + " " + (shelfY - 98) + " C " + (shelfX + 234) + " " + (shelfY - 128) + " " + (shelfX + 252) + " " + (shelfY - 92) + " " + (shelfX + 214) + " " + (shelfY - 52), fill: "#15803d", opacity: "0.82" }, svg);

    el("rect", { x: 0, y: deskY, width: w, height: 16, fill: "#f7eee0" }, svg);
    el("rect", { x: 0, y: deskY + 16, width: w, height: h - deskY - 16, fill: "url(#" + uid + "-desk)" }, svg);
    el("rect", { x: 0, y: deskY + 16, width: w, height: 6, fill: "#b89f7e", opacity: "0.55" }, svg);

    el("ellipse", { cx: w * 0.5, cy: deskY + 90, rx: w * 0.34, ry: 28, fill: "#9c8260", opacity: "0.18" }, svg);
  }

  function buildSkyHorizon(svg, defs, uid, dims, options) {
    const { w, h, isVertical } = dims;
    const sunColor = options.accentWarm || "#fef08a";
    const hillBase = isVertical ? h * 0.62 : h * 0.64;

    addLinearGradient(defs, uid + "-sky", "0%", "0%", "0%", "100%", [
      { offset: "0%", "stop-color": "#0284c7" },
      { offset: "48%", "stop-color": "#38bdf8" },
      { offset: "78%", "stop-color": "#bae6fd" },
      { offset: "100%", "stop-color": "#fef3c7" }
    ]);
    addLinearGradient(defs, uid + "-hill-far", "0%", "0%", "0%", "100%", [
      { offset: "0%", "stop-color": "#60a5fa" },
      { offset: "100%", "stop-color": "#3b82f6" }
    ]);
    addLinearGradient(defs, uid + "-hill-mid", "0%", "0%", "0%", "100%", [
      { offset: "0%", "stop-color": "#34d399" },
      { offset: "100%", "stop-color": "#059669" }
    ]);
    addLinearGradient(defs, uid + "-hill-near", "0%", "0%", "0%", "100%", [
      { offset: "0%", "stop-color": "#10b981" },
      { offset: "100%", "stop-color": "#047857" }
    ]);

    el("rect", { x: 0, y: 0, width: w, height: h, fill: "url(#" + uid + "-sky)" }, svg);

    const sunX = isVertical ? w * 0.72 : w * 0.76;
    const sunY = isVertical ? h * 0.22 : h * 0.24;
    el("circle", { cx: sunX, cy: sunY, r: isVertical ? 150 : 120, fill: "#fef9c3", opacity: "0.2" }, svg);
    el("circle", { cx: sunX, cy: sunY, r: isVertical ? 105 : 84, fill: "#fef9c3", opacity: "0.38" }, svg);
    el("circle", { cx: sunX, cy: sunY, r: isVertical ? 66 : 56, fill: sunColor }, svg);

    function drawCloud(cx, cy, s, opacity) {
      const g = el("g", { class: "av-bg-cloud", transform: "translate(" + cx + " " + cy + ") scale(" + s + ")", opacity }, svg);
      el("rect", { x: -76, y: 0, width: 152, height: 34, rx: 17, fill: "#ffffff" }, g);
      el("circle", { cx: -30, cy: 2, r: 28, fill: "#ffffff" }, g);
      el("circle", { cx: 12, cy: -12, r: 38, fill: "#ffffff" }, g);
      el("circle", { cx: 48, cy: 4, r: 24, fill: "#ffffff" }, g);
    }

    drawCloud(isVertical ? 220 : 320, isVertical ? 320 : 190, isVertical ? 1.25 : 1.05, "0.92");
    drawCloud(isVertical ? 760 : 1020, isVertical ? 540 : 280, isVertical ? 0.95 : 0.85, "0.84");
    drawCloud(isVertical ? 360 : 1560, isVertical ? 760 : 160, isVertical ? 0.8 : 0.92, "0.75");

    el("path", {
      d: "M 0 " + (hillBase + 40) + " Q " + (w * 0.25) + " " + (hillBase - 120) + " " + (w * 0.56) + " " + (hillBase - 10) + " T " + w + " " + (hillBase - 60) + " V " + h + " H 0 Z",
      fill: "url(#" + uid + "-hill-far)",
      opacity: "0.72"
    }, svg);
    el("path", {
      d: "M 0 " + (hillBase + 110) + " Q " + (w * 0.34) + " " + (hillBase - 20) + " " + (w * 0.68) + " " + (hillBase + 90) + " T " + w + " " + (hillBase + 40) + " V " + h + " H 0 Z",
      fill: "url(#" + uid + "-hill-mid)"
    }, svg);
    el("path", {
      d: "M 0 " + (hillBase + 200) + " Q " + (w * 0.5) + " " + (hillBase + 105) + " " + w + " " + (hillBase + 205) + " V " + h + " H 0 Z",
      fill: "url(#" + uid + "-hill-near)"
    }, svg);
  }

  function buildMinimalDark(svg, defs, uid, dims, options) {
    const accent = options.accent || "#22d3ee";
    const { w, h, isVertical } = dims;
    const floorY = isVertical ? h * 0.68 : h * 0.72;

    addLinearGradient(defs, uid + "-bg", "0%", "0%", "0%", "100%", [
      { offset: "0%", "stop-color": "#060811" },
      { offset: "55%", "stop-color": "#0e1528" },
      { offset: "100%", "stop-color": "#05070e" }
    ]);
    addLinearGradient(defs, uid + "-beam", "50%", "0%", "50%", "100%", [
      { offset: "0%", "stop-color": accent, "stop-opacity": "0.24" },
      { offset: "70%", "stop-color": accent, "stop-opacity": "0.06" },
      { offset: "100%", "stop-color": accent, "stop-opacity": "0" }
    ]);
    addRadialGradient(defs, uid + "-pool", "50%", "50%", "50%", [
      { offset: "0%", "stop-color": accent, "stop-opacity": "0.32" },
      { offset: "65%", "stop-color": accent, "stop-opacity": "0.06" },
      { offset: "100%", "stop-color": accent, "stop-opacity": "0" }
    ]);

    el("rect", { x: 0, y: 0, width: w, height: h, fill: "url(#" + uid + "-bg)" }, svg);
    el("polygon", {
      points: (w * 0.42) + ",0 " + (w * 0.58) + ",0 " + (w * 0.88) + "," + (floorY + 120) + " " + (w * 0.12) + "," + (floorY + 120),
      fill: "url(#" + uid + "-beam)",
      class: "av-bg-ambient av-bg-pulse"
    }, svg);

    const poolY = floorY + (isVertical ? 110 : 60);
    el("ellipse", { cx: w * 0.5, cy: poolY, rx: isVertical ? 400 : 540, ry: isVertical ? 95 : 78, fill: "url(#" + uid + "-pool)" }, svg);
    el("ellipse", { cx: w * 0.5, cy: poolY, rx: isVertical ? 260 : 340, ry: isVertical ? 54 : 44, fill: "none", stroke: accent, "stroke-opacity": "0.3", "stroke-width": 2 }, svg);
    el("ellipse", { cx: w * 0.5, cy: poolY, rx: isVertical ? 380 : 510, ry: isVertical ? 82 : 66, fill: "none", stroke: "#94a3b8", "stroke-opacity": "0.14", "stroke-width": 1.5 }, svg);

    const motes = el("g", { class: "av-bg-motes", fill: "#e2e8f0" }, svg);
    const seedPoints = [
      [0.14, 0.18, 3], [0.26, 0.42, 2.2], [0.35, 0.24, 2.5], [0.64, 0.19, 3],
      [0.78, 0.34, 2.4], [0.85, 0.52, 2.2], [0.19, 0.62, 2], [0.72, 0.58, 2.8],
      [0.48, 0.14, 2], [0.56, 0.38, 2.2], [0.31, 0.54, 1.8], [0.82, 0.16, 2.6]
    ];
    for (let i = 0; i < seedPoints.length; i += 1) {
      el("circle", {
        cx: w * seedPoints[i][0],
        cy: h * seedPoints[i][1],
        r: seedPoints[i][2],
        opacity: (0.2 + (i % 3) * 0.16).toFixed(2),
        class: "av-bg-mote"
      }, motes);
    }
  }

  const BUILDERS = {
    "studio-grid": buildStudioGrid,
    "neon-lab": buildNeonLab,
    "warm-desk": buildWarmDesk,
    "sky-horizon": buildSkyHorizon,
    "minimal-dark": buildMinimalDark
  };

  let bgCounter = 0;

  function isLightBackground(preset) {
    return preset === "warm-desk" || preset === "sky-horizon";
  }

  function createBackground(preset, format, options) {
    const opts = options || {};
    const name = BUILDERS[preset] ? preset : "studio-grid";
    const dims = getDimensions(format);
    bgCounter += 1;
    const uid = "av-bg-" + name + "-" + bgCounter;
    const svg = el("svg", {
      class: "av-bg-svg",
      viewBox: "0 0 " + dims.w + " " + dims.h,
      preserveAspectRatio: "xMidYMid slice",
      "data-bg-preset": name
    });
    const defs = el("defs", null, svg);
    BUILDERS[name](svg, defs, uid, dims, opts);
    return svg;
  }

  function animateBackground(tl, bgElement, startTime, duration) {
    if (!tl || !bgElement || !(duration > 0)) {
      return;
    }
    const imm = startTime === 0;
    const clouds = bgElement.querySelectorAll(".av-bg-cloud");
    for (let i = 0; i < clouds.length; i += 1) {
      const shift = (i % 2 === 0 ? 1 : -1) * (48 + i * 16);
      tl.fromTo(clouds[i], { x: -shift * 0.4 }, { x: shift * 0.6, duration, ease: "none", immediateRender: imm }, startTime);
    }
    const pulse = bgElement.querySelectorAll(".av-bg-pulse");
    if (pulse.length) {
      const half = Math.max(1.8, Math.min(3.4, duration / 2));
      const repeats = Math.max(0, Math.floor(duration / half) - 1);
      tl.fromTo(pulse, { opacity: 0.78 }, { opacity: 1, duration: half, ease: "sine.inOut", yoyo: true, repeat: repeats, immediateRender: imm }, startTime);
    }
    const leds = bgElement.querySelectorAll(".av-bg-led");
    for (let i = 0; i < leds.length; i += 1) {
      const step = 1.1 + (i % 3) * 0.35;
      const repeats = Math.max(0, Math.floor(duration / step) - 1);
      tl.fromTo(leds[i], { opacity: 0.45 }, { opacity: 1, duration: step, ease: "sine.inOut", yoyo: true, repeat: repeats, immediateRender: imm }, startTime + (i % 3) * 0.15);
    }
    const motes = bgElement.querySelectorAll(".av-bg-mote");
    for (let i = 0; i < motes.length; i += 1) {
      const driftY = (i % 2 === 0 ? -1 : 1) * (20 + (i % 4) * 8);
      tl.fromTo(motes[i], { y: 0 }, { y: driftY, duration, ease: "sine.inOut", immediateRender: imm }, startTime);
    }
  }

  const api = {
    presets: Object.keys(BUILDERS),
    createBackground,
    animateBackground,
    isLightBackground
  };

  global.AIVideoEngine = global.AIVideoEngine || {};
  global.AIVideoEngine.backgrounds = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
