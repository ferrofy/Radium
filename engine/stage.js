(function (global) {
  const SVG_NS = "http://www.w3.org/2000/svg";

  const ICON_PATHS = {
    bolt: "M13 2 4 14h6l-1 8 9-12h-6l1-8z",
    spark: "M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2z",
    cpu: "M7 7h10v10H7zM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3",
    check: "M4 12.5l5.2 5.2L20 7",
    star: "M12 2l2.9 6.2L22 9.2l-5 4.8 1.2 6.8L12 17.6 5.8 20.8 7 14 2 9.2l7.1-1L12 2z",
    clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2",
    layers: "M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5",
    play: "M7 4.5v15l12-7.5-12-7.5z",
    code: "M8 7l-5 5 5 5M16 7l5 5-5 5",
    wave: "M2 12c2.5-5 5-5 7.5 0s5 5 7.5 0 3.5-3 5 0"
  };

  function createIconSvg(name, color) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "26");
    svg.setAttribute("height", "26");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", color || "currentColor");
    svg.setAttribute("stroke-width", "2.2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", ICON_PATHS[name] || ICON_PATHS.spark);
    svg.appendChild(path);
    return svg;
  }

  function getDimensions(format) {
    if (format === "landscape") {
      return { format: "landscape", width: 1920, height: 1080 };
    }
    return { format: "vertical", width: 1080, height: 1920 };
  }

  function computeCharPosition(charSpec, rig, dims) {
    const scale = typeof charSpec.scale === "number" ? charSpec.scale : 1;
    const xNorm = typeof charSpec.x === "number" ? charSpec.x : 0.5;
    const yNorm = typeof charSpec.y === "number" ? charSpec.y : 0.72;
    const pxX = xNorm * dims.width - rig.baseSize.w / 2;
    const pxY = yNorm * dims.height - rig.baseSize.h;
    return { x: pxX, y: pxY, scale, centerX: xNorm * dims.width, centerY: yNorm * dims.height - (rig.baseSize.h * 0.5 * scale) };
  }

  function resolveWalkX(val, rig, dims) {
    if (typeof val !== "number") {
      return 0;
    }
    if (val >= -0.5 && val <= 1.5) {
      return val * dims.width - rig.baseSize.w / 2;
    }
    return val;
  }

  function buildPropElement(propSpec, isLightBg, accent) {
    const el = document.createElement("div");
    el.className = "av-prop";
    const theme = propSpec.theme || (isLightBg ? "light" : "dark");
    const isLight = theme === "light";

    if (propSpec.type === "title") {
      const card = document.createElement("div");
      card.className = "av-title-card";
      if (propSpec.badge) {
        const badge = document.createElement("div");
        badge.className = "av-prop-badge";
        const dot = document.createElement("span");
        dot.className = "av-prop-badge-dot";
        if (accent) {
          dot.style.background = accent;
        }
        badge.appendChild(dot);
        const text = document.createElement("span");
        text.textContent = propSpec.badge;
        badge.appendChild(text);
        card.appendChild(badge);
      }
      if (propSpec.title) {
        const title = document.createElement("div");
        title.className = "av-prop-title" + (isLight ? " is-dark" : "");
        title.textContent = propSpec.title;
        card.appendChild(title);
      }
      if (propSpec.subtitle) {
        const sub = document.createElement("div");
        sub.className = "av-prop-subtitle" + (isLight ? " is-dark" : "");
        sub.textContent = propSpec.subtitle;
        card.appendChild(sub);
      }
      el.appendChild(card);
    } else if (propSpec.type === "card") {
      const card = document.createElement("div");
      card.className = "av-prop-card" + (isLight ? " is-light" : "");
      if (propSpec.width) {
        card.style.width = propSpec.width + "px";
      }
      if (propSpec.label) {
        const label = document.createElement("div");
        label.className = "av-prop-card-label";
        if (accent) {
          label.style.color = accent;
        }
        label.textContent = propSpec.label;
        card.appendChild(label);
      }
      if (propSpec.value !== undefined) {
        const val = document.createElement("div");
        val.className = "av-prop-card-value";
        val.textContent = String(propSpec.value);
        card.appendChild(val);
      }
      if (propSpec.note) {
        const note = document.createElement("div");
        note.className = "av-prop-card-note";
        note.textContent = propSpec.note;
        card.appendChild(note);
      }
      if (typeof propSpec.progress === "number") {
        const track = document.createElement("div");
        track.className = "av-prop-bar-track";
        const fill = document.createElement("div");
        fill.className = "av-prop-bar-fill";
        if (accent) {
          fill.style.background = accent;
        }
        track.appendChild(fill);
        card.appendChild(track);
      }
      el.appendChild(card);
    } else {
      const chip = document.createElement("div");
      chip.className = "av-prop-icon-chip" + (isLight ? " is-light" : "");
      if (propSpec.icon) {
        const mark = document.createElement("span");
        mark.className = "av-prop-icon-mark";
        mark.appendChild(createIconSvg(propSpec.icon, accent));
        chip.appendChild(mark);
      }
      const txt = document.createElement("span");
      txt.textContent = propSpec.text || "";
      chip.appendChild(txt);
      el.appendChild(chip);
    }

    return el;
  }

  function animateProp(tl, propEl, propSpec, sceneStart, sceneEnd, dims) {
    const xNorm = typeof propSpec.x === "number" ? propSpec.x : 0.5;
    const yNorm = typeof propSpec.y === "number" ? propSpec.y : 0.24;
    propEl.style.left = Math.round(xNorm * dims.width) + "px";
    propEl.style.top = Math.round(yNorm * dims.height) + "px";

    const pStart = typeof propSpec.start === "number" ? sceneStart + propSpec.start : sceneStart + 0.15;
    const pEnd = typeof propSpec.end === "number" ? sceneStart + propSpec.end : sceneEnd - 0.15;
    const enter = propSpec.enter || "pop";
    const exit = propSpec.exit || "fade";
    const enterDur = typeof propSpec.enterDuration === "number" ? propSpec.enterDuration : 0.42;

    const from = { xPercent: -50, yPercent: -50, opacity: 0, scale: 1, x: 0, y: 0 };
    let ease = "back.out(1.6)";
    if (enter === "pop") {
      from.scale = 0.78;
      from.y = 20;
    } else if (enter === "up") {
      from.y = 60;
      ease = "power3.out";
    } else if (enter === "down") {
      from.y = -60;
      ease = "power3.out";
    } else if (enter === "left") {
      from.x = -90;
      ease = "power3.out";
    } else if (enter === "right") {
      from.x = 90;
      ease = "power3.out";
    } else {
      ease = "power2.out";
    }

    tl.set(propEl, from, 0);
    tl.to(propEl, { xPercent: -50, yPercent: -50, opacity: 1, scale: 1, x: 0, y: 0, duration: enterDur, ease }, pStart);

    const fill = propEl.querySelector(".av-prop-bar-fill");
    if (fill && typeof propSpec.progress === "number") {
      const targetScale = Math.max(0, Math.min(1, propSpec.progress));
      tl.set(fill, { scaleX: 0 }, 0);
      tl.to(fill, { scaleX: targetScale, duration: 0.9, ease: "power3.out" }, pStart + 0.18);
    }

    if (pEnd > pStart + enterDur && pEnd < sceneEnd + 0.01) {
      const exitTo = { opacity: 0, duration: 0.28, ease: "power2.in" };
      if (exit === "pop") {
        exitTo.scale = 0.85;
      } else if (exit === "up") {
        exitTo.y = -32;
      } else if (exit === "down") {
        exitTo.y = 32;
      }
      tl.to(propEl, exitTo, Math.max(pStart + enterDur, pEnd - 0.28));
    }
  }

  function applyCamera(tl, cameraEl, cameraSpec, sceneStart, sceneDur, charPositions, dims) {
    if (!cameraSpec || cameraSpec === "static") {
      tl.set(cameraEl, { x: 0, y: 0, scale: 1, rotation: 0 }, sceneStart);
      return;
    }
    const spec = typeof cameraSpec === "string" ? { type: cameraSpec } : cameraSpec;
    const type = spec.type || "static";
    const imm = sceneStart === 0;
    const amount = typeof spec.scale === "number" ? spec.scale : 1.07;

    if (type === "zoomIn") {
      const fromS = typeof spec.fromScale === "number" ? spec.fromScale : 1;
      tl.fromTo(cameraEl, { scale: fromS, x: 0, y: 0 }, { scale: amount, x: 0, y: 0, duration: sceneDur, ease: spec.ease || "sine.inOut", immediateRender: imm }, sceneStart);
    } else if (type === "zoomOut") {
      const toS = typeof spec.toScale === "number" ? spec.toScale : 1;
      tl.fromTo(cameraEl, { scale: amount, x: 0, y: 0 }, { scale: toS, x: 0, y: 0, duration: sceneDur, ease: spec.ease || "sine.inOut", immediateRender: imm }, sceneStart);
    } else if (type === "panLeft") {
      const dist = typeof spec.distance === "number" ? spec.distance : 56;
      tl.fromTo(cameraEl, { scale: 1.08, x: dist * 0.5 }, { scale: 1.08, x: -dist * 0.5, duration: sceneDur, ease: "sine.inOut", immediateRender: imm }, sceneStart);
    } else if (type === "panRight") {
      const dist = typeof spec.distance === "number" ? spec.distance : 56;
      tl.fromTo(cameraEl, { scale: 1.08, x: -dist * 0.5 }, { scale: 1.08, x: dist * 0.5, duration: sceneDur, ease: "sine.inOut", immediateRender: imm }, sceneStart);
    } else if (type === "panUp") {
      const dist = typeof spec.distance === "number" ? spec.distance : 52;
      tl.fromTo(cameraEl, { scale: 1.08, y: dist * 0.5 }, { scale: 1.08, y: -dist * 0.5, duration: sceneDur, ease: "sine.inOut", immediateRender: imm }, sceneStart);
    } else if (type === "panDown") {
      const dist = typeof spec.distance === "number" ? spec.distance : 52;
      tl.fromTo(cameraEl, { scale: 1.08, y: -dist * 0.5 }, { scale: 1.08, y: dist * 0.5, duration: sceneDur, ease: "sine.inOut", immediateRender: imm }, sceneStart);
    } else if (type === "kenBurns") {
      const dx = typeof spec.dx === "number" ? spec.dx : -28;
      const dy = typeof spec.dy === "number" ? spec.dy : -18;
      tl.fromTo(cameraEl, { scale: 1.02, x: -dx * 0.5, y: -dy * 0.5 }, { scale: 1.1, x: dx * 0.5, y: dy * 0.5, duration: sceneDur, ease: "none", immediateRender: imm }, sceneStart);
    } else if (type === "shakeSubtle") {
      const amp = typeof spec.amplitude === "number" ? spec.amplitude : 7;
      const steps = Math.max(4, Math.min(16, Math.round(sceneDur / 0.14)));
      const stepDur = sceneDur / steps;
      tl.set(cameraEl, { scale: 1.03 }, sceneStart);
      for (let i = 0; i < steps; i += 1) {
        const sx = Math.sin(i * 2.1) * amp;
        const sy = Math.cos(i * 2.7) * amp * 0.65;
        tl.to(cameraEl, { x: sx, y: sy, duration: stepDur, ease: "sine.inOut" }, sceneStart + i * stepDur);
      }
      tl.to(cameraEl, { x: 0, y: 0, duration: 0.16, ease: "power2.out" }, sceneStart + sceneDur);
    } else if (type === "focusCharacter") {
      const targetPos = (spec.target && charPositions[spec.target]) || charPositions._first;
      const zoom = typeof spec.scale === "number" ? spec.scale : 1.18;
      if (targetPos) {
        const offsetX = Math.max(-140, Math.min(140, (dims.width * 0.5 - targetPos.centerX) * (zoom - 1) * 1.4));
        const offsetY = Math.max(-140, Math.min(140, (dims.height * 0.5 - targetPos.centerY) * (zoom - 1) * 1.2));
        tl.fromTo(cameraEl, { scale: 1, x: 0, y: 0 }, { scale: zoom, x: offsetX, y: offsetY, duration: Math.min(sceneDur, spec.duration || 1.2), ease: "power2.inOut", immediateRender: imm }, sceneStart + (spec.at || 0));
      }
    }
  }

  function applyTransition(tl, prevScene, nextScene, transitionSpec, transitionLayer, sceneStart, dims) {
    const spec = typeof transitionSpec === "string" ? { type: transitionSpec } : (transitionSpec || {});
    const type = spec.type || "fade";
    const dur = Math.max(0.05, typeof spec.duration === "number" ? spec.duration : 0.42);
    const tIn = Math.max(0, sceneStart - dur * 0.25);

    if (!prevScene) {
      tl.set(nextScene, { autoAlpha: 1, x: 0, y: 0, scale: 1, zIndex: 2 }, 0);
      if (spec.type === "fade") {
        tl.fromTo(nextScene, { autoAlpha: 0 }, { autoAlpha: 1, duration: Math.min(0.45, dur), ease: "power2.out" }, 0);
      }
      return;
    }

    if (type === "cut") {
      tl.set(prevScene, { autoAlpha: 0 }, sceneStart);
      tl.set(nextScene, { autoAlpha: 1, x: 0, y: 0, scale: 1, zIndex: 4 }, sceneStart);
    } else if (type === "slideLeft") {
      tl.set(nextScene, { autoAlpha: 1, x: dims.width, zIndex: 5 }, tIn);
      tl.to(prevScene, { x: -dims.width, duration: dur, ease: "power3.inOut" }, tIn);
      tl.to(nextScene, { x: 0, duration: dur, ease: "power3.inOut" }, tIn);
      tl.set(prevScene, { autoAlpha: 0, x: 0, zIndex: 1 }, tIn + dur);
    } else if (type === "slideRight") {
      tl.set(nextScene, { autoAlpha: 1, x: -dims.width, zIndex: 5 }, tIn);
      tl.to(prevScene, { x: dims.width, duration: dur, ease: "power3.inOut" }, tIn);
      tl.to(nextScene, { x: 0, duration: dur, ease: "power3.inOut" }, tIn);
      tl.set(prevScene, { autoAlpha: 0, x: 0, zIndex: 1 }, tIn + dur);
    } else if (type === "wipeUp") {
      tl.set(nextScene, { autoAlpha: 1, clipPath: "inset(100% 0% 0% 0%)", zIndex: 5 }, tIn);
      tl.to(nextScene, { clipPath: "inset(0% 0% 0% 0%)", duration: dur, ease: "power3.inOut" }, tIn);
      tl.set(prevScene, { autoAlpha: 0, zIndex: 1 }, tIn + dur);
      tl.set(nextScene, { clipPath: "none" }, tIn + dur);
    } else if (type === "irisCircle") {
      const cx = spec.cx || "50%";
      const cy = spec.cy || "50%";
      tl.set(nextScene, { autoAlpha: 1, clipPath: "circle(0% at " + cx + " " + cy + ")", zIndex: 5 }, tIn);
      tl.to(nextScene, { clipPath: "circle(140% at " + cx + " " + cy + ")", duration: dur, ease: "power2.inOut" }, tIn);
      tl.set(prevScene, { autoAlpha: 0, zIndex: 1 }, tIn + dur);
      tl.set(nextScene, { clipPath: "none" }, tIn + dur);
    } else if (type === "flashClean") {
      const flash = document.createElement("div");
      flash.className = "av-transition-panel av-flash-overlay";
      if (spec.color) {
        flash.style.background = spec.color;
      }
      transitionLayer.appendChild(flash);
      const half = dur * 0.5;
      tl.set(flash, { autoAlpha: 0 }, 0);
      tl.to(flash, { autoAlpha: 0.92, duration: half, ease: "power2.in" }, Math.max(0, sceneStart - half));
      tl.set(prevScene, { autoAlpha: 0, zIndex: 1 }, sceneStart);
      tl.set(nextScene, { autoAlpha: 1, x: 0, y: 0, zIndex: 4 }, sceneStart);
      tl.to(flash, { autoAlpha: 0, duration: half, ease: "power2.out" }, sceneStart);
    } else {
      tl.set(nextScene, { autoAlpha: 0, x: 0, y: 0, zIndex: 4 }, tIn);
      tl.to(nextScene, { autoAlpha: 1, duration: dur, ease: "power2.inOut" }, tIn);
      tl.to(prevScene, { autoAlpha: 0, duration: dur, ease: "power2.inOut" }, tIn);
      tl.set(prevScene, { zIndex: 1 }, tIn + dur);
    }
  }

  function scheduleIdleSegments(tl, motion, rig, start, end, bounceRanges, opts) {
    if (!(end > start)) {
      return;
    }
    const sorted = bounceRanges.slice().sort(function (a, b) { return a[0] - b[0]; });
    let cursor = start;
    for (let i = 0; i < sorted.length; i += 1) {
      const bStart = sorted[i][0];
      const bEnd = sorted[i][1];
      if (bStart > cursor + 0.35) {
        motion.idleFloat(tl, rig, cursor, bStart, opts);
      }
      cursor = Math.max(cursor, bEnd);
    }
    if (end > cursor + 0.35) {
      motion.idleFloat(tl, rig, cursor, end, opts);
    }
  }

  function renderStage(rootElement, scriptSpec, options) {
    const engine = global.AIVideoEngine;
    if (!rootElement || !scriptSpec || !engine) {
      throw new Error("renderStage requires root element, script spec, and loaded AIVideoEngine modules");
    }
    const gsapRef = (options && options.gsap) || global.gsap;
    if (!gsapRef) {
      throw new Error("GSAP must be loaded before calling renderStage");
    }

    const opts = options || {};
    const dims = getDimensions(scriptSpec.format || opts.format || "vertical");
    const fps = Number(scriptSpec.fps || opts.fps || 30);
    const compositionId = scriptSpec.compositionId || opts.compositionId || rootElement.dataset.compositionId || "main";
    const scenes = Array.isArray(scriptSpec.scenes) ? scriptSpec.scenes : [];

    let computedDuration = 0;
    for (let i = 0; i < scenes.length; i += 1) {
      const s = scenes[i];
      const sStart = typeof s.start === "number" ? s.start : computedDuration;
      const sEnd = sStart + (Number(s.duration) || 4);
      if (sEnd > computedDuration) {
        computedDuration = sEnd;
      }
    }
    const duration = Number(scriptSpec.duration || opts.duration || computedDuration || 5);

    rootElement.classList.add("av-stage");
    rootElement.dataset.format = dims.format;
    rootElement.dataset.compositionId = compositionId;
    rootElement.dataset.start = "0";
    rootElement.dataset.duration = String(duration);
    rootElement.dataset.width = String(dims.width);
    rootElement.dataset.height = String(dims.height);
    rootElement.dataset.fps = String(fps);

    if (scriptSpec.accent) {
      rootElement.style.setProperty("--accent", scriptSpec.accent);
    }
    if (scriptSpec.accentWarm) {
      rootElement.style.setProperty("--accent-warm", scriptSpec.accentWarm);
    }

    const preservedAudio = Array.prototype.slice.call(rootElement.querySelectorAll("audio"));
    rootElement.innerHTML = "";
    for (let i = 0; i < preservedAudio.length; i += 1) {
      rootElement.appendChild(preservedAudio[i]);
    }

    const scenesLayer = document.createElement("div");
    scenesLayer.className = "av-scenes";
    const transitionLayer = document.createElement("div");
    transitionLayer.className = "av-transition-layer";
    const hudLayer = document.createElement("div");
    hudLayer.className = "av-hud-layer";
    const subtitleLayer = document.createElement("div");
    subtitleLayer.className = "av-subtitle-layer";

    rootElement.appendChild(scenesLayer);
    rootElement.appendChild(transitionLayer);
    rootElement.appendChild(hudLayer);
    rootElement.appendChild(subtitleLayer);

    const tl = gsapRef.timeline({ paused: true });
    const sceneEls = [];
    const allCharacters = {};
    let cursorTime = 0;

    for (let i = 0; i < scenes.length; i += 1) {
      const s = scenes[i];
      const sceneStart = typeof s.start === "number" ? s.start : cursorTime;
      const sceneDur = Number(s.duration) || 4;
      const sceneEnd = sceneStart + sceneDur;
      cursorTime = sceneEnd;

      const sceneEl = document.createElement("div");
      sceneEl.className = "av-scene clip";
      sceneEl.dataset.sceneId = s.id || ("scene-" + (i + 1));
      const curTransDur = s.transitionIn && typeof s.transitionIn.duration === "number" ? s.transitionIn.duration : 0.42;
      const nextSceneSpec = scenes[i + 1];
      const nextTransDur = nextSceneSpec && nextSceneSpec.transitionIn && typeof nextSceneSpec.transitionIn.duration === "number" ? nextSceneSpec.transitionIn.duration : 0.42;
      const padIn = i > 0 ? Math.max(0.5, curTransDur) : 0;
      const padOut = i < scenes.length - 1 ? Math.max(0.6, nextTransDur) : 0;
      const clipStart = Math.max(0, sceneStart - padIn);
      const clipEnd = Math.min(duration, sceneEnd + padOut);
      sceneEl.dataset.start = clipStart.toFixed(3);
      sceneEl.dataset.duration = Math.max(0.1, clipEnd - clipStart).toFixed(3);
      sceneEl.dataset.trackIndex = String(i + 1);

      const cameraEl = document.createElement("div");
      cameraEl.className = "av-camera";
      const bgLayer = document.createElement("div");
      bgLayer.className = "av-bg-layer";
      const propsLayer = document.createElement("div");
      propsLayer.className = "av-props-layer";
      const charsLayer = document.createElement("div");
      charsLayer.className = "av-chars-layer";

      const bgOpts = Object.assign({ accent: scriptSpec.accent, accentWarm: scriptSpec.accentWarm }, s.backgroundOptions || {});
      const bgSvg = engine.backgrounds.createBackground(s.background || "studio-grid", dims.format, bgOpts);
      bgLayer.appendChild(bgSvg);
      const isLightBg = engine.backgrounds.isLightBackground(s.background || "studio-grid");

      cameraEl.appendChild(bgLayer);
      cameraEl.appendChild(propsLayer);
      cameraEl.appendChild(charsLayer);
      sceneEl.appendChild(cameraEl);
      scenesLayer.appendChild(sceneEl);

      tl.set(sceneEl, { autoAlpha: 0, zIndex: 1 }, 0);
      applyTransition(tl, i > 0 ? sceneEls[i - 1] : null, sceneEl, s.transitionIn, transitionLayer, sceneStart, dims);
      engine.backgrounds.animateBackground(tl, bgSvg, sceneStart, sceneDur);

      const sceneChars = Array.isArray(s.characters) ? s.characters : [];
      const charPositions = {};

      for (let c = 0; c < sceneChars.length; c += 1) {
        const cSpec = sceneChars[c];
        const rig = engine.characters.createCharacter(cSpec.type || "robot", {
          id: (s.id || "s" + i) + "-" + (cSpec.id || "c" + c),
          accent: cSpec.accent || scriptSpec.accent,
          stance: cSpec.stance
        });
        charsLayer.appendChild(rig.element);

        const pos = computeCharPosition(cSpec, rig, dims);
        if (cSpec.id) {
          charPositions[cSpec.id] = pos;
          allCharacters[rig.id] = rig;
        }
        if (!charPositions._first) {
          charPositions._first = pos;
        }

        if (cSpec.expression) {
          engine.motion.setExpression(tl, rig, cSpec.expression, sceneStart, { duration: 0 });
        }

        if (cSpec.enter && cSpec.enter.type) {
          const eAt = sceneStart + (typeof cSpec.enter.at === "number" ? cSpec.enter.at : 0);
          engine.motion.enterFrom(tl, rig, cSpec.enter.type, eAt, {
            x: pos.x,
            y: pos.y,
            scale: pos.scale,
            duration: cSpec.enter.duration,
            distance: cSpec.enter.distance
          });
        } else {
          tl.set(rig.element, { x: pos.x, y: pos.y, scale: pos.scale, opacity: 1 }, 0);
        }

        const actions = Array.isArray(cSpec.actions) ? cSpec.actions.slice() : [];
        actions.sort(function (a, b) {
          const ta = typeof a.at === "number" ? a.at : (typeof a.start === "number" ? a.start : 0);
          const tb = typeof b.at === "number" ? b.at : (typeof b.start === "number" ? b.start : 0);
          return ta - tb;
        });

        const bounceRanges = [];
        for (let a = 0; a < actions.length; a += 1) {
          const act = actions[a];
          const aStart = sceneStart + (typeof act.at === "number" ? act.at : (typeof act.start === "number" ? act.start : 0));
          const aEnd = typeof act.end === "number" ? sceneStart + act.end : aStart + (Number(act.duration) || 0.8);
          if (act.type === "wave") {
            engine.motion.wave(tl, rig, act.side || "right", aStart, act);
          } else if (act.type === "nod") {
            engine.motion.nod(tl, rig, aStart, act);
          } else if (act.type === "bounce" || act.type === "jump") {
            bounceRanges.push([aStart - 0.05, aStart + 0.82]);
            engine.motion.bounce(tl, rig, aStart, act);
          } else if (act.type === "talk") {
            engine.motion.talk(tl, rig, aStart, aEnd, act);
          } else if (act.type === "point") {
            engine.motion.point(tl, rig, act.side || "right", aStart, act);
          } else if (act.type === "gesture") {
            engine.motion.gesture(tl, rig, aStart, act);
          } else if (act.type === "tiltHead") {
            engine.motion.tiltHead(tl, rig, typeof act.angle === "number" ? act.angle : 10, aStart, act);
          } else if (act.type === "walkSlide") {
            const fromX = resolveWalkX(act.fromX, rig, dims);
            const toX = resolveWalkX(act.toX, rig, dims);
            engine.motion.walkSlide(tl, rig, fromX, toX, aStart, Number(act.duration) || 1.2, act);
          } else if (act.type === "setExpression") {
            engine.motion.setExpression(tl, rig, act.expression || "neutral", aStart, act);
          }
        }

        if (cSpec.idle !== false) {
          const idleStart = sceneStart + (cSpec.enter && cSpec.enter.at ? cSpec.enter.at + 0.35 : 0);
          scheduleIdleSegments(tl, engine.motion, rig, idleStart, sceneEnd, bounceRanges, cSpec.idleOptions);
        }

        if (Array.isArray(cSpec.blinks) && cSpec.blinks.length) {
          const absBlinks = cSpec.blinks.map(function (bt) { return sceneStart + bt; });
          engine.motion.blinkAt(tl, rig, absBlinks);
        }

        if (cSpec.exit && cSpec.exit.type) {
          const xAt = sceneStart + (typeof cSpec.exit.at === "number" ? cSpec.exit.at : Math.max(0, sceneDur - 0.5));
          engine.motion.exitTo(tl, rig, cSpec.exit.type, xAt, {
            duration: cSpec.exit.duration,
            distance: cSpec.exit.distance
          });
        }
      }

      const sceneProps = Array.isArray(s.props) ? s.props : [];
      for (let p = 0; p < sceneProps.length; p += 1) {
        const pSpec = sceneProps[p];
        const propEl = buildPropElement(pSpec, isLightBg, pSpec.accent || scriptSpec.accent);
        propsLayer.appendChild(propEl);
        animateProp(tl, propEl, pSpec, sceneStart, sceneEnd, dims);
      }

      applyCamera(tl, cameraEl, s.camera, sceneStart, sceneDur, charPositions, dims);
      sceneEls.push(sceneEl);
    }

    if (scriptSpec.showProgressBar !== false) {
      const rail = document.createElement("div");
      rail.className = "av-progress-rail";
      const fill = document.createElement("div");
      fill.className = "av-progress-fill";
      if (scriptSpec.accent) {
        fill.style.background = scriptSpec.accent;
      }
      rail.appendChild(fill);
      hudLayer.appendChild(rail);
      tl.fromTo(fill, { scaleX: 0 }, { scaleX: 1, duration, ease: "none" }, 0);
    }

    const subtitleData = opts.subtitles || scriptSpec.subtitles || null;
    const subStyleOpts = Object.assign(
      { format: dims.format, highlightColor: scriptSpec.accent || "#22d3ee" },
      scriptSpec.subtitleStyle || {},
      opts.subtitleStyle || {}
    );
    const subtitleResult = engine.subtitles.buildSubtitles(tl, subtitleLayer, subtitleData, subStyleOpts);

    if (tl.duration() < duration) {
      tl.to({}, { duration: 0.001 }, Math.max(0, duration - 0.001));
    }

    global.__timelines = global.__timelines || {};
    global.__timelines[compositionId] = tl;
    tl.seek(0);

    return {
      timeline: tl,
      root: rootElement,
      compositionId,
      width: dims.width,
      height: dims.height,
      format: dims.format,
      fps,
      duration,
      scenes: sceneEls,
      characters: allCharacters,
      subtitleResult
    };
  }

  const api = {
    renderStage,
    iconNames: Object.keys(ICON_PATHS),
    cameraTypes: ["static", "zoomIn", "zoomOut", "panLeft", "panRight", "panUp", "panDown", "kenBurns", "shakeSubtle", "focusCharacter"],
    transitionTypes: ["cut", "fade", "slideLeft", "slideRight", "wipeUp", "irisCircle", "flashClean"]
  };

  global.AIVideoEngine = global.AIVideoEngine || {};
  global.AIVideoEngine.stage = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
