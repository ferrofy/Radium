(function (global) {
  function getExpressionDefs() {
    const engine = global.AIVideoEngine;
    if (engine && engine.characters && engine.characters.expressionDefs) {
      return engine.characters.expressionDefs;
    }
    return {};
  }

  function applyEyeState(tl, eyeSet, pivot, state, time, duration) {
    const mode = state.mode || "open";
    const showOpen = mode === "open" ? 1 : 0;
    const showHappy = mode === "happy" ? 1 : 0;
    const showClosed = mode === "closed" ? 1 : 0;
    const d = Math.max(0, duration || 0);
    if (d === 0) {
      tl.set(eyeSet.open, { opacity: showOpen }, time);
      tl.set(eyeSet.glint, { opacity: showOpen * 0.85 }, time);
      tl.set(eyeSet.happy, { opacity: showHappy }, time);
      tl.set(eyeSet.closed, { opacity: showClosed }, time);
      tl.set(eyeSet.group, { scaleX: state.scaleX, scaleY: state.scaleY, y: state.y, svgOrigin: pivot }, time);
    } else {
      tl.to(eyeSet.open, { opacity: showOpen, duration: d, ease: "power2.out" }, time);
      tl.to(eyeSet.glint, { opacity: showOpen * 0.85, duration: d, ease: "power2.out" }, time);
      tl.to(eyeSet.happy, { opacity: showHappy, duration: d, ease: "power2.out" }, time);
      tl.to(eyeSet.closed, { opacity: showClosed, duration: d, ease: "power2.out" }, time);
      tl.to(eyeSet.group, { scaleX: state.scaleX, scaleY: state.scaleY, y: state.y, svgOrigin: pivot, duration: d, ease: "back.out(1.6)" }, time);
    }
  }

  function applyMouthMode(tl, mouthSet, mode, time) {
    const modes = ["neutral", "smile", "grin", "openO", "sad", "smirk", "talk"];
    for (let i = 0; i < modes.length; i += 1) {
      const m = modes[i];
      if (mouthSet[m]) {
        tl.set(mouthSet[m], { opacity: m === mode ? 1 : 0 }, time);
      }
    }
  }

  function setExpression(tl, rig, name, start, opts) {
    const defs = getExpressionDefs();
    const spec = defs[name] || defs.neutral;
    if (!tl || !rig || !spec) {
      return;
    }
    const duration = opts && typeof opts.duration === "number" ? opts.duration : 0.12;
    const t = Math.max(0, start || 0);
    applyEyeState(tl, rig.parts.leftEye, rig.pivots.leftEye, spec.leftEye, t, duration);
    applyEyeState(tl, rig.parts.rightEye, rig.pivots.rightEye, spec.rightEye, t, duration);
    if (duration === 0) {
      tl.set(rig.parts.leftBrow, { y: spec.leftBrow.y, rotation: spec.leftBrow.rot, opacity: spec.leftBrow.opacity, svgOrigin: rig.pivots.leftBrow }, t);
      tl.set(rig.parts.rightBrow, { y: spec.rightBrow.y, rotation: spec.rightBrow.rot, opacity: spec.rightBrow.opacity, svgOrigin: rig.pivots.rightBrow }, t);
      tl.set(rig.parts.visorGlow, { opacity: spec.glow }, t);
      tl.set(rig.parts.chestCore, { scale: spec.coreScale, svgOrigin: rig.pivots.chestCore || rig.pivots.chestBadge }, t);
    } else {
      tl.to(rig.parts.leftBrow, { y: spec.leftBrow.y, rotation: spec.leftBrow.rot, opacity: spec.leftBrow.opacity, svgOrigin: rig.pivots.leftBrow, duration, ease: "power2.out" }, t);
      tl.to(rig.parts.rightBrow, { y: spec.rightBrow.y, rotation: spec.rightBrow.rot, opacity: spec.rightBrow.opacity, svgOrigin: rig.pivots.rightBrow, duration, ease: "power2.out" }, t);
      tl.to(rig.parts.visorGlow, { opacity: spec.glow, duration, ease: "power2.out" }, t);
      tl.to(rig.parts.chestCore, { scale: spec.coreScale, svgOrigin: rig.pivots.chestCore || rig.pivots.chestBadge, duration, ease: "back.out(1.4)" }, t);
    }
    applyMouthMode(tl, rig.parts.mouth, spec.mouth, t);
  }

  function idleFloat(tl, rig, start, end, opts) {
    if (!tl || !rig || !(end > start)) {
      return;
    }
    const o = opts || {};
    const amp = typeof o.amplitude === "number" ? o.amplitude : (rig.type === "helper" ? 14 : 9);
    const period = typeof o.period === "number" ? o.period : 1.5;
    const total = end - start;
    const repeats = Math.max(0, Math.floor(total / period) - 1);
    const imm = start === 0;
    tl.fromTo(
      rig.parts.bodyGroup,
      { y: 0 },
      { y: -amp, duration: period, ease: "sine.inOut", yoyo: true, repeat: repeats, immediateRender: imm },
      start
    );
    tl.fromTo(
      rig.parts.shadow,
      { scaleX: 1, opacity: 0.34, svgOrigin: rig.pivots.shadow },
      { scaleX: 0.88, opacity: 0.24, svgOrigin: rig.pivots.shadow, duration: period, ease: "sine.inOut", yoyo: true, repeat: repeats, immediateRender: imm },
      start
    );
    if (rig.parts.halo) {
      tl.fromTo(
        rig.parts.halo,
        { rotation: -2, svgOrigin: rig.pivots.halo },
        { rotation: 2, svgOrigin: rig.pivots.halo, duration: period * 1.15, ease: "sine.inOut", yoyo: true, repeat: Math.max(0, Math.floor(total / (period * 1.15)) - 1), immediateRender: imm },
        start
      );
    }
  }

  function breathe(tl, rig, start, end, opts) {
    if (!tl || !rig || !(end > start)) {
      return;
    }
    const o = opts || {};
    const period = typeof o.period === "number" ? o.period : 1.7;
    const repeats = Math.max(0, Math.floor((end - start) / period) - 1);
    const imm = start === 0;
    tl.fromTo(
      rig.parts.torso,
      { scaleY: 1, scaleX: 1, svgOrigin: rig.pivots.bodyGroup },
      { scaleY: 1.028, scaleX: 1.014, svgOrigin: rig.pivots.bodyGroup, duration: period, ease: "sine.inOut", yoyo: true, repeat: repeats, immediateRender: imm },
      start
    );
    tl.fromTo(
      rig.parts.head,
      { y: 0 },
      { y: -4, duration: period, ease: "sine.inOut", yoyo: true, repeat: repeats, immediateRender: imm },
      start
    );
  }

  function enterFrom(tl, rig, direction, start, opts) {
    if (!tl || !rig) {
      return;
    }
    const o = opts || {};
    const duration = typeof o.duration === "number" ? o.duration : 0.65;
    const targetX = typeof o.x === "number" ? o.x : 0;
    const targetY = typeof o.y === "number" ? o.y : 0;
    const targetScale = typeof o.scale === "number" ? o.scale : 1;
    const dist = typeof o.distance === "number" ? o.distance : 520;
    const fromState = { x: targetX, y: targetY, scale: targetScale, opacity: 0 };
    let ease = "power3.out";
    if (direction === "left") {
      fromState.x = targetX - dist;
      ease = "back.out(1.25)";
    } else if (direction === "right") {
      fromState.x = targetX + dist;
      ease = "back.out(1.25)";
    } else if (direction === "bottom") {
      fromState.y = targetY + dist * 0.7;
      ease = "back.out(1.3)";
    } else if (direction === "top") {
      fromState.y = targetY - dist * 0.7;
      ease = "back.out(1.3)";
    } else {
      fromState.scale = targetScale * 0.35;
      ease = "back.out(1.85)";
    }
    tl.set(rig.element, { opacity: 0, x: fromState.x, y: fromState.y, scale: fromState.scale }, 0);
    tl.fromTo(
      rig.element,
      fromState,
      { x: targetX, y: targetY, scale: targetScale, opacity: 1, duration, ease, immediateRender: false },
      start
    );
  }

  function exitTo(tl, rig, direction, start, opts) {
    if (!tl || !rig) {
      return;
    }
    const o = opts || {};
    const duration = typeof o.duration === "number" ? o.duration : 0.5;
    const dist = typeof o.distance === "number" ? o.distance : 520;
    const toState = { opacity: 0, duration, ease: "power2.in" };
    if (direction === "left") {
      toState.x = "-=" + dist;
    } else if (direction === "right") {
      toState.x = "+=" + dist;
    } else if (direction === "bottom") {
      toState.y = "+=" + dist * 0.7;
    } else if (direction === "top") {
      toState.y = "-=" + dist * 0.7;
    } else if (direction === "pop") {
      toState.scale = 0.25;
      toState.ease = "back.in(1.6)";
    }
    tl.to(rig.element, toState, start);
  }

  function wave(tl, rig, side, start, opts) {
    if (!tl || !rig) {
      return;
    }
    const o = opts || {};
    const isLeft = side === "left";
    const arm = isLeft ? rig.parts.leftArm : rig.parts.rightArm;
    const pivot = isLeft ? rig.pivots.leftArm : rig.pivots.rightArm;
    const sign = isLeft ? 1 : -1;
    const cycles = typeof o.cycles === "number" ? o.cycles : 3;
    const step = 0.16;
    tl.to(arm, { rotation: sign * 112, svgOrigin: pivot, duration: 0.22, ease: "back.out(1.6)" }, start);
    for (let i = 0; i < cycles; i += 1) {
      const t = start + 0.22 + i * step * 2;
      tl.to(arm, { rotation: sign * 86, svgOrigin: pivot, duration: step, ease: "sine.inOut" }, t);
      tl.to(arm, { rotation: sign * 124, svgOrigin: pivot, duration: step, ease: "sine.inOut" }, t + step);
    }
    tl.to(arm, { rotation: 0, svgOrigin: pivot, duration: 0.26, ease: "power2.inOut" }, start + 0.22 + cycles * step * 2);
  }

  function nod(tl, rig, start, opts) {
    if (!tl || !rig) {
      return;
    }
    const o = opts || {};
    const count = typeof o.count === "number" ? o.count : 2;
    const step = 0.16;
    for (let i = 0; i < count; i += 1) {
      const t = start + i * step * 2;
      tl.to(rig.parts.head, { y: 12, rotation: 3, svgOrigin: rig.pivots.head, duration: step, ease: "power2.out" }, t);
      tl.to(rig.parts.head, { y: 0, rotation: 0, svgOrigin: rig.pivots.head, duration: step, ease: "power2.inOut" }, t + step);
    }
  }

  function bounce(tl, rig, start, opts) {
    if (!tl || !rig) {
      return;
    }
    const o = opts || {};
    const height = typeof o.height === "number" ? o.height : 56;
    tl.to(rig.parts.bodyGroup, { scaleY: 0.9, scaleX: 1.08, y: 8, svgOrigin: rig.pivots.bodyGroup, duration: 0.12, ease: "power2.out" }, start);
    tl.to(rig.parts.bodyGroup, { scaleY: 1.06, scaleX: 0.95, y: -height, svgOrigin: rig.pivots.bodyGroup, duration: 0.24, ease: "power2.out" }, start + 0.12);
    tl.to(rig.parts.shadow, { scaleX: 0.65, opacity: 0.18, svgOrigin: rig.pivots.shadow, duration: 0.24, ease: "power2.out" }, start + 0.12);
    tl.to(rig.parts.bodyGroup, { scaleY: 0.92, scaleX: 1.06, y: 6, svgOrigin: rig.pivots.bodyGroup, duration: 0.22, ease: "power2.in" }, start + 0.36);
    tl.to(rig.parts.shadow, { scaleX: 1.04, opacity: 0.36, svgOrigin: rig.pivots.shadow, duration: 0.22, ease: "power2.in" }, start + 0.36);
    tl.to(rig.parts.bodyGroup, { scaleY: 1, scaleX: 1, y: 0, svgOrigin: rig.pivots.bodyGroup, duration: 0.18, ease: "elastic.out(1, 0.5)" }, start + 0.58);
    tl.to(rig.parts.shadow, { scaleX: 1, opacity: 0.34, svgOrigin: rig.pivots.shadow, duration: 0.18, ease: "power2.out" }, start + 0.58);
  }

  function talk(tl, rig, start, end, opts) {
    if (!tl || !rig || !(end > start)) {
      return;
    }
    const o = opts || {};
    const step = typeof o.rate === "number" ? o.rate : 0.13;
    const endExpr = o.endExpression || "happy";
    applyMouthMode(tl, rig.parts.mouth, "talk", start);
    const bars = rig.parts.mouth.bars || [];
    const chestBars = rig.parts.chestBars || [];
    let t = start;
    let frame = 0;
    while (t < end - 0.04) {
      const dur = Math.min(step, end - t);
      for (let i = 0; i < bars.length; i += 1) {
        const waveVal = 0.45 + Math.abs(Math.sin((frame + i * 1.15) * 1.35)) * 1.15;
        tl.to(bars[i], { scaleY: waveVal, transformOrigin: "50% 50%", duration: dur, ease: "sine.inOut" }, t);
      }
      for (let i = 0; i < chestBars.length; i += 1) {
        const cVal = 0.5 + Math.abs(Math.cos((frame + i) * 1.1)) * 0.9;
        tl.to(chestBars[i], { scaleY: cVal, transformOrigin: "50% 50%", duration: dur, ease: "sine.inOut" }, t);
      }
      if (frame % 4 === 0) {
        const tilt = frame % 8 === 0 ? 2.6 : -2.6;
        tl.to(rig.parts.head, { rotation: tilt, y: -3, svgOrigin: rig.pivots.head, duration: dur * 2, ease: "sine.inOut" }, t);
      }
      t += dur;
      frame += 1;
    }
    tl.to(rig.parts.head, { rotation: 0, y: 0, svgOrigin: rig.pivots.head, duration: 0.16, ease: "power2.out" }, end);
    for (let i = 0; i < bars.length; i += 1) {
      tl.set(bars[i], { scaleY: 1, transformOrigin: "50% 50%" }, end);
    }
    for (let i = 0; i < chestBars.length; i += 1) {
      tl.set(chestBars[i], { scaleY: 1, transformOrigin: "50% 50%" }, end);
    }
    setExpression(tl, rig, endExpr, end, { duration: 0.12 });
  }

  function blinkAt(tl, rig, timestamps, opts) {
    if (!tl || !rig || !Array.isArray(timestamps)) {
      return;
    }
    const o = opts || {};
    const dur = typeof o.duration === "number" ? o.duration : 0.07;
    const restScale = typeof o.restScaleY === "number" ? o.restScaleY : 1;
    for (let i = 0; i < timestamps.length; i += 1) {
      const t = timestamps[i];
      if (typeof t !== "number" || t < 0) {
        continue;
      }
      tl.to(rig.parts.leftEye.group, { scaleY: 0.08, svgOrigin: rig.pivots.leftEye, duration: dur, ease: "power2.in" }, t);
      tl.to(rig.parts.rightEye.group, { scaleY: 0.08, svgOrigin: rig.pivots.rightEye, duration: dur, ease: "power2.in" }, t);
      tl.to(rig.parts.leftEye.group, { scaleY: restScale, svgOrigin: rig.pivots.leftEye, duration: dur, ease: "power2.out" }, t + dur + 0.02);
      tl.to(rig.parts.rightEye.group, { scaleY: restScale, svgOrigin: rig.pivots.rightEye, duration: dur, ease: "power2.out" }, t + dur + 0.02);
    }
  }

  function point(tl, rig, side, start, opts) {
    if (!tl || !rig) {
      return;
    }
    const o = opts || {};
    const isLeft = side === "left";
    const arm = isLeft ? rig.parts.leftArm : rig.parts.rightArm;
    const pivot = isLeft ? rig.pivots.leftArm : rig.pivots.rightArm;
    const sign = isLeft ? 1 : -1;
    const hold = typeof o.hold === "number" ? o.hold : 0.9;
    tl.to(arm, { rotation: sign * 74, svgOrigin: pivot, duration: 0.24, ease: "back.out(1.4)" }, start);
    tl.to(arm, { rotation: sign * 68, svgOrigin: pivot, duration: hold * 0.5, ease: "sine.inOut", yoyo: true, repeat: 1 }, start + 0.24);
    tl.to(arm, { rotation: 0, svgOrigin: pivot, duration: 0.28, ease: "power2.inOut" }, start + 0.24 + hold);
  }

  function gesture(tl, rig, start, opts) {
    if (!tl || !rig) {
      return;
    }
    const o = opts || {};
    const hold = typeof o.hold === "number" ? o.hold : 0.5;
    tl.to(rig.parts.leftArm, { rotation: 34, svgOrigin: rig.pivots.leftArm, duration: 0.22, ease: "back.out(1.4)" }, start);
    tl.to(rig.parts.rightArm, { rotation: -42, svgOrigin: rig.pivots.rightArm, duration: 0.22, ease: "back.out(1.4)" }, start);
    tl.to(rig.parts.leftArm, { rotation: 0, svgOrigin: rig.pivots.leftArm, duration: 0.26, ease: "power2.inOut" }, start + 0.22 + hold);
    tl.to(rig.parts.rightArm, { rotation: 0, svgOrigin: rig.pivots.rightArm, duration: 0.26, ease: "power2.inOut" }, start + 0.22 + hold);
  }

  function tiltHead(tl, rig, angle, start, opts) {
    if (!tl || !rig) {
      return;
    }
    const o = opts || {};
    const duration = typeof o.duration === "number" ? o.duration : 0.3;
    const hold = typeof o.hold === "number" ? o.hold : 0.8;
    tl.to(rig.parts.head, { rotation: angle, svgOrigin: rig.pivots.head, duration, ease: "back.out(1.3)" }, start);
    if (hold > 0 && !o.keep) {
      tl.to(rig.parts.head, { rotation: 0, svgOrigin: rig.pivots.head, duration: 0.32, ease: "power2.inOut" }, start + duration + hold);
    }
  }

  function walkSlide(tl, rig, fromX, toX, start, duration, opts) {
    if (!tl || !rig || !(duration > 0)) {
      return;
    }
    const o = opts || {};
    const dir = toX >= fromX ? 1 : -1;
    const steps = Math.max(2, Math.round(duration / 0.24));
    const stepDur = duration / steps;
    tl.fromTo(rig.element, { x: fromX }, { x: toX, duration, ease: "power1.inOut", immediateRender: false }, start);
    tl.to(rig.parts.bodyGroup, { rotation: dir * 5, svgOrigin: rig.pivots.bodyGroup, duration: 0.16, ease: "power2.out" }, start);
    for (let i = 0; i < steps; i += 1) {
      const t = start + i * stepDur;
      const swing = i % 2 === 0 ? 18 : -18;
      tl.to(rig.parts.leftLeg, { rotation: swing, svgOrigin: rig.pivots.leftLeg, duration: stepDur, ease: "sine.inOut" }, t);
      tl.to(rig.parts.rightLeg, { rotation: -swing, svgOrigin: rig.pivots.rightLeg, duration: stepDur, ease: "sine.inOut" }, t);
      tl.to(rig.parts.leftArm, { rotation: -swing * 0.7, svgOrigin: rig.pivots.leftArm, duration: stepDur, ease: "sine.inOut" }, t);
      tl.to(rig.parts.rightArm, { rotation: swing * 0.7, svgOrigin: rig.pivots.rightArm, duration: stepDur, ease: "sine.inOut" }, t);
    }
    const end = start + duration;
    tl.to(rig.parts.bodyGroup, { rotation: 0, svgOrigin: rig.pivots.bodyGroup, duration: 0.18, ease: "power2.out" }, end);
    tl.to([rig.parts.leftLeg, rig.parts.rightLeg, rig.parts.leftArm, rig.parts.rightArm], { rotation: 0, duration: 0.18, ease: "power2.out" }, end);
  }

  const api = {
    idleFloat,
    breathe,
    enterFrom,
    exitTo,
    wave,
    nod,
    bounce,
    jump: bounce,
    talk,
    blinkAt,
    point,
    gesture,
    tiltHead,
    walkSlide,
    setExpression
  };

  global.AIVideoEngine = global.AIVideoEngine || {};
  global.AIVideoEngine.motion = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
