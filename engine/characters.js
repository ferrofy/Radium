(function (global) {
  const SVG_NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs, parent) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      const keys = Object.keys(attrs);
      for (let i = 0; i < keys.length; i += 1) {
        node.setAttribute(keys[i], String(attrs[keys[i]]));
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

  function createEyeSet(parent, prefix, cx, cy, w, h, accent) {
    const group = el("g", { id: prefix, class: "av-part-eye", "data-part": prefix.split("-").pop() }, parent);
    const open = el("rect", {
      x: cx - w / 2,
      y: cy - h / 2,
      width: w,
      height: h,
      rx: w * 0.46,
      fill: accent,
      class: "av-eye-open"
    }, group);
    const glint = el("circle", {
      cx: cx - w * 0.16,
      cy: cy - h * 0.18,
      r: w * 0.14,
      fill: "#f0fdff",
      opacity: "0.85",
      class: "av-eye-glint"
    }, group);
    const happy = el("path", {
      d: "M " + (cx - w * 0.62) + " " + (cy + h * 0.16) + " Q " + cx + " " + (cy - h * 0.56) + " " + (cx + w * 0.62) + " " + (cy + h * 0.16),
      fill: "none",
      stroke: accent,
      "stroke-width": Math.max(6, w * 0.24),
      "stroke-linecap": "round",
      opacity: "0",
      class: "av-eye-happy"
    }, group);
    const closed = el("line", {
      x1: cx - w * 0.55,
      y1: cy + 2,
      x2: cx + w * 0.55,
      y2: cy + 2,
      stroke: accent,
      "stroke-width": Math.max(5, w * 0.2),
      "stroke-linecap": "round",
      opacity: "0",
      class: "av-eye-closed"
    }, group);
    return { group, open, glint, happy, closed };
  }

  function createMouthSet(parent, id, cx, cy, scale, accent) {
    const group = el("g", { id, class: "av-part-mouth", "data-part": "mouth" }, parent);
    const neutral = el("rect", {
      x: cx - 18 * scale,
      y: cy - 3.5 * scale,
      width: 36 * scale,
      height: 7 * scale,
      rx: 3.5 * scale,
      fill: accent,
      opacity: "0.9",
      class: "av-mouth-neutral"
    }, group);
    const smile = el("path", {
      d: "M " + (cx - 22 * scale) + " " + (cy - 4 * scale) + " Q " + cx + " " + (cy + 20 * scale) + " " + (cx + 22 * scale) + " " + (cy - 4 * scale),
      fill: "none",
      stroke: accent,
      "stroke-width": 6 * scale,
      "stroke-linecap": "round",
      opacity: "0",
      class: "av-mouth-smile"
    }, group);
    const grin = el("path", {
      d: "M " + (cx - 24 * scale) + " " + (cy - 6 * scale) + " Q " + cx + " " + (cy + 28 * scale) + " " + (cx + 24 * scale) + " " + (cy - 6 * scale) + " Z",
      fill: accent,
      opacity: "0",
      class: "av-mouth-grin"
    }, group);
    const openO = el("ellipse", {
      cx,
      cy: cy + 2 * scale,
      rx: 12 * scale,
      ry: 15 * scale,
      fill: accent,
      opacity: "0",
      class: "av-mouth-openO"
    }, group);
    const sad = el("path", {
      d: "M " + (cx - 19 * scale) + " " + (cy + 10 * scale) + " Q " + cx + " " + (cy - 12 * scale) + " " + (cx + 19 * scale) + " " + (cy + 10 * scale),
      fill: "none",
      stroke: accent,
      "stroke-width": 5.5 * scale,
      "stroke-linecap": "round",
      opacity: "0",
      class: "av-mouth-sad"
    }, group);
    const smirk = el("path", {
      d: "M " + (cx - 18 * scale) + " " + (cy + 2 * scale) + " Q " + (cx + 4 * scale) + " " + (cy + 12 * scale) + " " + (cx + 22 * scale) + " " + (cy - 8 * scale),
      fill: "none",
      stroke: accent,
      "stroke-width": 6 * scale,
      "stroke-linecap": "round",
      opacity: "0",
      class: "av-mouth-smirk"
    }, group);
    const talk = el("g", { opacity: "0", class: "av-mouth-talk" }, group);
    const bars = [];
    const offsets = [-18, -9, 0, 9, 18];
    const baseHeights = [10, 18, 22, 16, 10];
    for (let i = 0; i < offsets.length; i += 1) {
      const h = baseHeights[i] * scale;
      bars.push(el("rect", {
        x: cx + offsets[i] * scale - 2.8 * scale,
        y: cy - h / 2,
        width: 5.6 * scale,
        height: h,
        rx: 2.8 * scale,
        fill: accent
      }, talk));
    }
    return { group, neutral, smile, grin, openO, sad, smirk, talk, bars };
  }

  function createRobot(id, options) {
    const accent = options.accent || "#22d3ee";
    const shellLight = options.shellLight || "#f8fafc";
    const shellMid = options.shellMid || "#cbd5e1";
    const joint = options.joint || "#334155";
    const stance = options.stance || "standing";

    const wrapper = document.createElement("div");
    wrapper.className = "av-character av-char-robot";
    wrapper.dataset.characterId = id;
    wrapper.dataset.characterType = "robot";
    wrapper.style.width = "360px";
    wrapper.style.height = "460px";

    const svg = el("svg", {
      class: "av-character-svg",
      viewBox: "0 0 360 460",
      "data-rig": "robot"
    });
    const defs = el("defs", null, svg);

    addLinearGradient(defs, id + "-shell", "0%", "0%", "100%", "100%", [
      { offset: "0%", "stop-color": shellLight },
      { offset: "100%", "stop-color": shellMid }
    ]);
    addLinearGradient(defs, id + "-visor", "0%", "0%", "0%", "100%", [
      { offset: "0%", "stop-color": "#0c1426" },
      { offset: "100%", "stop-color": "#16233b" }
    ]);
    addLinearGradient(defs, id + "-thruster", "50%", "0%", "50%", "100%", [
      { offset: "0%", "stop-color": accent, "stop-opacity": "0.95" },
      { offset: "100%", "stop-color": accent, "stop-opacity": "0" }
    ]);

    const shadow = el("ellipse", {
      id: id + "-shadow",
      class: "av-part-shadow",
      "data-part": "shadow",
      cx: 180,
      cy: 428,
      rx: stance === "hover" ? 68 : 78,
      ry: 16,
      fill: "#020617",
      opacity: "0.34"
    }, svg);

    const bodyGroup = el("g", {
      id: id + "-bodyGroup",
      class: "av-part-body",
      "data-part": "bodyGroup"
    }, svg);

    const leftLeg = el("g", { id: id + "-leftLeg", class: "av-part-leftLeg", "data-part": "leftLeg" }, bodyGroup);
    const rightLeg = el("g", { id: id + "-rightLeg", class: "av-part-rightLeg", "data-part": "rightLeg" }, bodyGroup);

    if (stance === "hover") {
      el("ellipse", { cx: 180, cy: 368, rx: 46, ry: 12, fill: joint }, leftLeg);
      el("polygon", { points: "152,374 208,374 194,418 166,418", fill: "url(#" + id + "-thruster)", opacity: "0.85" }, leftLeg);
      el("ellipse", { cx: 180, cy: 372, rx: 32, ry: 6, fill: accent, opacity: "0.9" }, rightLeg);
    } else {
      el("rect", { x: 136, y: 334, width: 32, height: 68, rx: 16, fill: joint }, leftLeg);
      el("rect", { x: 122, y: 386, width: 54, height: 30, rx: 15, fill: "url(#" + id + "-shell)", stroke: "#94a3b8", "stroke-width": 2 }, leftLeg);
      el("rect", { x: 134, y: 406, width: 30, height: 6, rx: 3, fill: accent }, leftLeg);

      el("rect", { x: 192, y: 334, width: 32, height: 68, rx: 16, fill: joint }, rightLeg);
      el("rect", { x: 184, y: 386, width: 54, height: 30, rx: 15, fill: "url(#" + id + "-shell)", stroke: "#94a3b8", "stroke-width": 2 }, rightLeg);
      el("rect", { x: 196, y: 406, width: 30, height: 6, rx: 3, fill: accent }, rightLeg);
    }

    const leftArm = el("g", { id: id + "-leftArm", class: "av-part-leftArm", "data-part": "leftArm" }, bodyGroup);
    el("circle", { cx: 108, cy: 256, r: 16, fill: joint }, leftArm);
    el("rect", { x: 76, y: 248, width: 38, height: 82, rx: 19, transform: "rotate(12 95 289)", fill: "url(#" + id + "-shell)", stroke: "#94a3b8", "stroke-width": 2 }, leftArm);
    el("circle", { cx: 88, cy: 330, r: 18, fill: joint }, leftArm);
    el("circle", { cx: 88, cy: 330, r: 7, fill: accent }, leftArm);

    const rightArm = el("g", { id: id + "-rightArm", class: "av-part-rightArm", "data-part": "rightArm" }, bodyGroup);
    el("circle", { cx: 252, cy: 256, r: 16, fill: joint }, rightArm);
    el("rect", { x: 246, y: 248, width: 38, height: 82, rx: 19, transform: "rotate(-12 265 289)", fill: "url(#" + id + "-shell)", stroke: "#94a3b8", "stroke-width": 2 }, rightArm);
    el("circle", { cx: 272, cy: 330, r: 18, fill: joint }, rightArm);
    el("circle", { cx: 272, cy: 330, r: 7, fill: accent }, rightArm);

    const torso = el("g", { id: id + "-torso", class: "av-part-torso", "data-part": "torso" }, bodyGroup);
    el("rect", { x: 158, y: 204, width: 44, height: 32, rx: 12, fill: joint }, torso);
    el("rect", {
      x: 112, y: 224, width: 136, height: 126, rx: 42,
      fill: "url(#" + id + "-shell)", stroke: "#94a3b8", "stroke-width": 2.5
    }, torso);
    el("rect", { x: 128, y: 240, width: 104, height: 16, rx: 8, fill: "#ffffff", opacity: "0.7" }, torso);
    el("rect", { x: 134, y: 314, width: 92, height: 14, rx: 7, fill: joint }, torso);

    const chestBadge = el("g", { id: id + "-chestBadge", class: "av-part-chestBadge", "data-part": "chestBadge" }, torso);
    el("rect", { x: 142, y: 258, width: 76, height: 42, rx: 14, fill: "#0f172a" }, chestBadge);
    const chestCore = el("circle", { cx: 164, cy: 279, r: 10, fill: accent, class: "av-chest-led" }, chestBadge);
    const chestBars = [
      el("rect", { x: 182, y: 271, width: 6, height: 16, rx: 3, fill: accent, opacity: "0.85" }, chestBadge),
      el("rect", { x: 193, y: 266, width: 6, height: 26, rx: 3, fill: accent, opacity: "0.95" }, chestBadge),
      el("rect", { x: 204, y: 273, width: 6, height: 12, rx: 3, fill: accent, opacity: "0.75" }, chestBadge)
    ];

    const head = el("g", { id: id + "-head", class: "av-part-head", "data-part": "head" }, bodyGroup);

    const antenna = el("g", { id: id + "-antenna", class: "av-part-antenna", "data-part": "antenna" }, head);
    el("rect", { x: 175, y: 40, width: 10, height: 34, rx: 5, fill: joint }, antenna);
    el("circle", { cx: 180, cy: 36, r: 13, fill: accent, class: "av-antenna-tip" }, antenna);
    el("circle", { cx: 176, cy: 32, r: 4, fill: "#ffffff", opacity: "0.75" }, antenna);

    el("rect", { x: 76, y: 118, width: 22, height: 48, rx: 11, fill: joint }, head);
    el("rect", { x: 80, y: 130, width: 7, height: 24, rx: 3.5, fill: accent }, head);
    el("rect", { x: 262, y: 118, width: 22, height: 48, rx: 11, fill: joint }, head);
    el("rect", { x: 273, y: 130, width: 7, height: 24, rx: 3.5, fill: accent }, head);

    el("rect", {
      x: 92, y: 66, width: 176, height: 146, rx: 58,
      fill: "url(#" + id + "-shell)", stroke: "#94a3b8", "stroke-width": 2.5
    }, head);
    el("path", { d: "M 132 76 Q 180 68 228 76", fill: "none", stroke: "#ffffff", "stroke-width": 6, "stroke-linecap": "round", opacity: "0.85" }, head);

    const visor = el("g", { id: id + "-visor", class: "av-part-visor", "data-part": "visor" }, head);
    el("rect", { x: 110, y: 92, width: 140, height: 100, rx: 34, fill: "url(#" + id + "-visor)", stroke: "#1e293b", "stroke-width": 2 }, visor);
    const visorGlow = el("rect", { x: 114, y: 96, width: 132, height: 92, rx: 30, fill: accent, opacity: "0.08", class: "av-visor-glow" }, visor);
    el("path", { d: "M 124 114 Q 140 100 166 102", fill: "none", stroke: "#ffffff", "stroke-width": 5, "stroke-linecap": "round", opacity: "0.22" }, visor);

    const leftBrow = el("rect", {
      id: id + "-leftBrow", class: "av-part-leftBrow", "data-part": "leftBrow",
      x: 134, y: 106, width: 28, height: 6, rx: 3, fill: accent, opacity: "0.7"
    }, visor);
    const rightBrow = el("rect", {
      id: id + "-rightBrow", class: "av-part-rightBrow", "data-part": "rightBrow",
      x: 198, y: 106, width: 28, height: 6, rx: 3, fill: accent, opacity: "0.7"
    }, visor);

    const leftEye = createEyeSet(visor, id + "-leftEye", 148, 134, 24, 30, accent);
    const rightEye = createEyeSet(visor, id + "-rightEye", 212, 134, 24, 30, accent);
    const mouth = createMouthSet(visor, id + "-mouth", 180, 168, 0.92, accent);

    wrapper.appendChild(svg);

    return {
      id,
      type: "robot",
      accent,
      element: wrapper,
      svg,
      baseSize: { w: 360, h: 460 },
      pivots: {
        bodyGroup: "180 340",
        head: "180 212",
        antenna: "180 74",
        leftArm: "108 256",
        rightArm: "252 256",
        leftLeg: "152 336",
        rightLeg: "208 336",
        leftEye: "148 134",
        rightEye: "212 134",
        leftBrow: "148 109",
        rightBrow: "212 109",
        mouth: "180 168",
        shadow: "180 428",
        chestBadge: "180 279",
        chestCore: "164 279"
      },
      parts: {
        shadow,
        bodyGroup,
        head,
        antenna,
        visor,
        visorGlow,
        leftEye,
        rightEye,
        leftBrow,
        rightBrow,
        mouth,
        torso,
        chestBadge,
        chestCore,
        chestBars,
        leftArm,
        rightArm,
        leftLeg,
        rightLeg,
        halo: null
      }
    };
  }

  function createHelper(id, options) {
    const accent = options.accent || "#fb923c";
    const shellLight = options.shellLight || "#f8fafc";
    const shellMid = options.shellMid || "#cbd5e1";
    const joint = options.joint || "#334155";

    const wrapper = document.createElement("div");
    wrapper.className = "av-character av-char-helper";
    wrapper.dataset.characterId = id;
    wrapper.dataset.characterType = "helper";
    wrapper.style.width = "280px";
    wrapper.style.height = "280px";

    const svg = el("svg", {
      class: "av-character-svg",
      viewBox: "0 0 280 280",
      "data-rig": "helper"
    });
    const defs = el("defs", null, svg);

    addLinearGradient(defs, id + "-shell", "0%", "0%", "100%", "100%", [
      { offset: "0%", "stop-color": shellLight },
      { offset: "100%", "stop-color": shellMid }
    ]);
    addLinearGradient(defs, id + "-visor", "0%", "0%", "0%", "100%", [
      { offset: "0%", "stop-color": "#0c1426" },
      { offset: "100%", "stop-color": "#1e293b" }
    ]);

    const shadow = el("ellipse", {
      id: id + "-shadow",
      class: "av-part-shadow",
      "data-part": "shadow",
      cx: 140,
      cy: 248,
      rx: 56,
      ry: 13,
      fill: "#020617",
      opacity: "0.3"
    }, svg);

    const bodyGroup = el("g", {
      id: id + "-bodyGroup",
      class: "av-part-body",
      "data-part": "bodyGroup"
    }, svg);

    const halo = el("g", { id: id + "-halo", class: "av-part-halo", "data-part": "halo" }, bodyGroup);
    el("path", {
      d: "M 36 124 A 104 28 0 0 1 244 124",
      fill: "none",
      stroke: accent,
      "stroke-width": 7,
      "stroke-linecap": "round",
      opacity: "0.52"
    }, halo);

    const leftLeg = el("g", { id: id + "-leftLeg", class: "av-part-leftLeg", "data-part": "leftLeg" }, bodyGroup);
    el("path", { d: "M 106 184 L 98 208 Q 108 214 118 202 L 122 186 Z", fill: joint }, leftLeg);
    const rightLeg = el("g", { id: id + "-rightLeg", class: "av-part-rightLeg", "data-part": "rightLeg" }, bodyGroup);
    el("path", { d: "M 174 184 L 182 208 Q 172 214 162 202 L 158 186 Z", fill: joint }, rightLeg);

    const leftArm = el("g", { id: id + "-leftArm", class: "av-part-leftArm", "data-part": "leftArm" }, bodyGroup);
    el("path", { d: "M 70 116 Q 42 122 46 150 Q 58 158 76 146 Z", fill: "url(#" + id + "-shell)", stroke: "#94a3b8", "stroke-width": 2 }, leftArm);
    el("circle", { cx: 60, cy: 136, r: 6, fill: accent }, leftArm);

    const rightArm = el("g", { id: id + "-rightArm", class: "av-part-rightArm", "data-part": "rightArm" }, bodyGroup);
    el("path", { d: "M 210 116 Q 238 122 234 150 Q 222 158 204 146 Z", fill: "url(#" + id + "-shell)", stroke: "#94a3b8", "stroke-width": 2 }, rightArm);
    el("circle", { cx: 220, cy: 136, r: 6, fill: accent }, rightArm);

    const torso = el("g", { id: id + "-torso", class: "av-part-torso", "data-part": "torso" }, bodyGroup);
    el("circle", { cx: 140, cy: 128, r: 72, fill: "url(#" + id + "-shell)", stroke: "#94a3b8", "stroke-width": 2.5 }, torso);
    el("path", { d: "M 98 84 Q 140 60 184 84", fill: "none", stroke: "#ffffff", "stroke-width": 6, "stroke-linecap": "round", opacity: "0.78" }, torso);
    el("ellipse", { cx: 140, cy: 194, rx: 22, ry: 7, fill: accent, opacity: "0.85" }, torso);

    const chestBadge = el("g", { id: id + "-chestBadge", class: "av-part-chestBadge", "data-part": "chestBadge" }, torso);
    el("rect", { x: 118, y: 164, width: 44, height: 18, rx: 9, fill: "#0f172a" }, chestBadge);
    const chestCore = el("circle", { cx: 130, cy: 173, r: 5, fill: accent, class: "av-chest-led" }, chestBadge);
    const chestBars = [
      el("rect", { x: 140, y: 169, width: 4, height: 8, rx: 2, fill: accent }, chestBadge),
      el("rect", { x: 147, y: 167, width: 4, height: 12, rx: 2, fill: accent }, chestBadge),
      el("rect", { x: 154, y: 170, width: 4, height: 6, rx: 2, fill: accent }, chestBadge)
    ];

    const head = el("g", { id: id + "-head", class: "av-part-head", "data-part": "head" }, bodyGroup);

    const antenna = el("g", { id: id + "-antenna", class: "av-part-antenna", "data-part": "antenna" }, head);
    el("rect", { x: 136, y: 34, width: 8, height: 24, rx: 4, fill: joint }, antenna);
    el("circle", { cx: 140, cy: 30, r: 9, fill: accent, class: "av-antenna-tip" }, antenna);

    const visor = el("g", { id: id + "-visor", class: "av-part-visor", "data-part": "visor" }, head);
    el("rect", { x: 82, y: 86, width: 116, height: 68, rx: 32, fill: "url(#" + id + "-visor)", stroke: "#1e293b", "stroke-width": 2 }, visor);
    const visorGlow = el("rect", { x: 85, y: 89, width: 110, height: 62, rx: 29, fill: accent, opacity: "0.09", class: "av-visor-glow" }, visor);
    el("path", { d: "M 96 102 Q 112 91 132 93", fill: "none", stroke: "#ffffff", "stroke-width": 4, "stroke-linecap": "round", opacity: "0.24" }, visor);

    const leftBrow = el("rect", {
      id: id + "-leftBrow", class: "av-part-leftBrow", "data-part": "leftBrow",
      x: 102, y: 97, width: 22, height: 5, rx: 2.5, fill: accent, opacity: "0.7"
    }, visor);
    const rightBrow = el("rect", {
      id: id + "-rightBrow", class: "av-part-rightBrow", "data-part": "rightBrow",
      x: 156, y: 97, width: 22, height: 5, rx: 2.5, fill: accent, opacity: "0.7"
    }, visor);

    const leftEye = createEyeSet(visor, id + "-leftEye", 113, 118, 19, 24, accent);
    const rightEye = createEyeSet(visor, id + "-rightEye", 167, 118, 19, 24, accent);
    const mouth = createMouthSet(visor, id + "-mouth", 140, 140, 0.72, accent);

    el("path", {
      d: "M 36 124 A 104 28 0 0 0 244 124",
      fill: "none",
      stroke: accent,
      "stroke-width": 7,
      "stroke-linecap": "round",
      opacity: "0.95"
    }, bodyGroup);

    wrapper.appendChild(svg);

    return {
      id,
      type: "helper",
      accent,
      element: wrapper,
      svg,
      baseSize: { w: 280, h: 280 },
      pivots: {
        bodyGroup: "140 132",
        head: "140 124",
        antenna: "140 58",
        leftArm: "72 132",
        rightArm: "208 132",
        leftLeg: "110 186",
        rightLeg: "170 186",
        leftEye: "113 118",
        rightEye: "167 118",
        leftBrow: "113 100",
        rightBrow: "167 100",
        mouth: "140 140",
        shadow: "140 248",
        chestBadge: "140 173",
        chestCore: "130 173",
        halo: "140 124"
      },
      parts: {
        shadow,
        bodyGroup,
        head,
        antenna,
        visor,
        visorGlow,
        leftEye,
        rightEye,
        leftBrow,
        rightBrow,
        mouth,
        torso,
        chestBadge,
        chestCore,
        chestBars,
        leftArm,
        rightArm,
        leftLeg,
        rightLeg,
        halo
      }
    };
  }

  let charCounter = 0;

  function createCharacter(type, options) {
    const opts = options || {};
    charCounter += 1;
    const id = opts.id || ("av-" + type + "-" + charCounter);
    if (type === "helper" || type === "byte") {
      return createHelper(id, opts);
    }
    return createRobot(id, opts);
  }

  const EXPRESSIONS = {
    neutral: {
      leftEye: { mode: "open", scaleY: 1, scaleX: 1, y: 0 },
      rightEye: { mode: "open", scaleY: 1, scaleX: 1, y: 0 },
      leftBrow: { y: 0, rot: 0, opacity: 0.7 },
      rightBrow: { y: 0, rot: 0, opacity: 0.7 },
      mouth: "neutral",
      glow: 0.08,
      coreScale: 1
    },
    happy: {
      leftEye: { mode: "happy", scaleY: 1, scaleX: 1, y: -2 },
      rightEye: { mode: "happy", scaleY: 1, scaleX: 1, y: -2 },
      leftBrow: { y: -5, rot: -6, opacity: 0.85 },
      rightBrow: { y: -5, rot: 6, opacity: 0.85 },
      mouth: "smile",
      glow: 0.14,
      coreScale: 1.12
    },
    excited: {
      leftEye: { mode: "open", scaleY: 1.24, scaleX: 1.14, y: -2 },
      rightEye: { mode: "open", scaleY: 1.24, scaleX: 1.14, y: -2 },
      leftBrow: { y: -9, rot: -8, opacity: 0.95 },
      rightBrow: { y: -9, rot: 8, opacity: 0.95 },
      mouth: "grin",
      glow: 0.22,
      coreScale: 1.25
    },
    surprised: {
      leftEye: { mode: "open", scaleY: 1.32, scaleX: 1.2, y: -2 },
      rightEye: { mode: "open", scaleY: 1.32, scaleX: 1.2, y: -2 },
      leftBrow: { y: -12, rot: -5, opacity: 1 },
      rightBrow: { y: -12, rot: 5, opacity: 1 },
      mouth: "openO",
      glow: 0.2,
      coreScale: 1.18
    },
    thinking: {
      leftEye: { mode: "open", scaleY: 0.72, scaleX: 1, y: -2 },
      rightEye: { mode: "open", scaleY: 0.98, scaleX: 1, y: -3 },
      leftBrow: { y: 2, rot: 12, opacity: 0.9 },
      rightBrow: { y: -9, rot: -10, opacity: 0.95 },
      mouth: "smirk",
      glow: 0.12,
      coreScale: 1.05
    },
    sad: {
      leftEye: { mode: "open", scaleY: 0.76, scaleX: 1, y: 4 },
      rightEye: { mode: "open", scaleY: 0.76, scaleX: 1, y: 4 },
      leftBrow: { y: 2, rot: -18, opacity: 0.8 },
      rightBrow: { y: 2, rot: 18, opacity: 0.8 },
      mouth: "sad",
      glow: 0.04,
      coreScale: 0.82
    },
    blink: {
      leftEye: { mode: "closed", scaleY: 1, scaleX: 1, y: 0 },
      rightEye: { mode: "closed", scaleY: 1, scaleX: 1, y: 0 },
      leftBrow: { y: 3, rot: 0, opacity: 0.6 },
      rightBrow: { y: 3, rot: 0, opacity: 0.6 },
      mouth: "neutral",
      glow: 0.06,
      coreScale: 0.96
    },
    talking: {
      leftEye: { mode: "open", scaleY: 1.06, scaleX: 1, y: 0 },
      rightEye: { mode: "open", scaleY: 1.06, scaleX: 1, y: 0 },
      leftBrow: { y: -3, rot: -3, opacity: 0.85 },
      rightBrow: { y: -3, rot: 3, opacity: 0.85 },
      mouth: "talk",
      glow: 0.16,
      coreScale: 1.15
    },
    wink: {
      leftEye: { mode: "open", scaleY: 1.1, scaleX: 1.05, y: 0 },
      rightEye: { mode: "happy", scaleY: 1, scaleX: 1, y: 0 },
      leftBrow: { y: -3, rot: 0, opacity: 0.85 },
      rightBrow: { y: -6, rot: 10, opacity: 0.95 },
      mouth: "smirk",
      glow: 0.16,
      coreScale: 1.12
    },
    proud: {
      leftEye: { mode: "happy", scaleY: 1, scaleX: 1, y: -1 },
      rightEye: { mode: "happy", scaleY: 1, scaleX: 1, y: -1 },
      leftBrow: { y: -6, rot: -10, opacity: 0.95 },
      rightBrow: { y: -6, rot: 10, opacity: 0.95 },
      mouth: "smirk",
      glow: 0.18,
      coreScale: 1.2
    }
  };

  const api = {
    types: ["robot", "helper"],
    expressions: Object.keys(EXPRESSIONS),
    expressionDefs: EXPRESSIONS,
    createCharacter
  };

  global.AIVideoEngine = global.AIVideoEngine || {};
  global.AIVideoEngine.characters = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
