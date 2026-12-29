(function (global) {
  function distributeWords(text, start, end) {
    const tokens = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) {
      return [];
    }
    const totalChars = tokens.reduce(function (sum, word) {
      return sum + Math.max(1, word.length);
    }, 0);
    const totalDur = Math.max(0.1, end - start);
    let cursor = start;
    const result = [];
    for (let i = 0; i < tokens.length; i += 1) {
      const weight = Math.max(1, tokens[i].length) / totalChars;
      const wStart = cursor;
      const wEnd = i === tokens.length - 1 ? end : cursor + totalDur * weight;
      result.push({ word: tokens[i], start: wStart, end: wEnd });
      cursor = wEnd;
    }
    return result;
  }

  function normalizeSegments(input) {
    if (!input) {
      return [];
    }
    if (Array.isArray(input)) {
      return input.map(function (seg) {
        const start = Number(seg.start) || 0;
        const end = Number(seg.end) || start + 1;
        const words = Array.isArray(seg.words) && seg.words.length
          ? seg.words.map(function (w) {
              return {
                word: String(w.word || w.text || "").trim(),
                start: Number(w.start) || start,
                end: Number(w.end) || end
              };
            }).filter(function (w) { return Boolean(w.word); })
          : distributeWords(seg.text, start, end);
        return { text: String(seg.text || ""), start, end, words };
      });
    }
    if (Array.isArray(input.segments) && input.segments.length) {
      return normalizeSegments(input.segments);
    }
    if (Array.isArray(input.words) && input.words.length) {
      return [{
        text: input.words.map(function (w) { return w.word || w.text || ""; }).join(" "),
        start: Number(input.words[0].start) || 0,
        end: Number(input.words[input.words.length - 1].end) || 1,
        words: input.words.map(function (w) {
          return {
            word: String(w.word || w.text || "").trim(),
            start: Number(w.start) || 0,
            end: Number(w.end) || 0
          };
        }).filter(function (w) { return Boolean(w.word); })
      }];
    }
    return [];
  }

  function chunkSegmentWords(words, maxWordsPerCue, maxCharsPerCue) {
    const cues = [];
    let current = [];
    let charCount = 0;
    for (let i = 0; i < words.length; i += 1) {
      const w = words[i];
      const nextChars = charCount + w.word.length + (current.length ? 1 : 0);
      if (current.length && (current.length >= maxWordsPerCue || nextChars > maxCharsPerCue)) {
        cues.push({
          start: current[0].start,
          end: current[current.length - 1].end,
          words: current
        });
        current = [];
        charCount = 0;
      }
      current.push(w);
      charCount += w.word.length + (current.length > 1 ? 1 : 0);
      if (/[.!?]$/.test(w.word) && current.length >= 2) {
        cues.push({
          start: current[0].start,
          end: current[current.length - 1].end,
          words: current
        });
        current = [];
        charCount = 0;
      }
    }
    if (current.length) {
      cues.push({
        start: current[0].start,
        end: current[current.length - 1].end,
        words: current
      });
    }
    return cues;
  }

  function buildSubtitles(tl, container, input, options) {
    if (!tl || !container) {
      return { cueCount: 0 };
    }
    const opts = optsFrom(options);
    const segments = normalizeSegments(input);
    const cues = [];
    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      if (!seg.words.length) {
        continue;
      }
      const chunks = chunkSegmentWords(seg.words, opts.maxWords, opts.maxChars);
      for (let j = 0; j < chunks.length; j += 1) {
        cues.push(chunks[j]);
      }
    }

    container.innerHTML = "";
    const track = document.createElement("div");
    track.className = "av-sub-track";
    container.appendChild(track);

    for (let i = 0; i < cues.length; i += 1) {
      const cue = cues[i];
      const nextCue = cues[i + 1];
      const cueStart = Math.max(0, cue.start);
      const naturalEnd = cue.end + 0.14;
      const cueEnd = nextCue ? Math.min(naturalEnd, Math.max(cue.end, nextCue.start - 0.02)) : naturalEnd;

      const cueEl = document.createElement("div");
      cueEl.className = "av-sub-cue";
      if (opts.style === "clean") {
        cueEl.classList.add("is-clean");
      } else if (opts.theme === "light") {
        cueEl.classList.add("is-light");
      }

      const wordEls = [];
      for (let j = 0; j < cue.words.length; j += 1) {
        const w = cue.words[j];
        const span = document.createElement("span");
        span.className = "av-sub-word";
        span.textContent = w.word;
        cueEl.appendChild(span);
        wordEls.push({ el: span, data: w });
      }
      track.appendChild(cueEl);

      tl.set(cueEl, { autoAlpha: 0, y: 18, scale: 0.94 }, 0);
      tl.to(cueEl, { autoAlpha: 1, y: 0, scale: 1, duration: 0.12, ease: "back.out(1.6)" }, cueStart);
      tl.to(cueEl, { autoAlpha: 0, y: -10, scale: 0.96, duration: 0.1, ease: "power2.in" }, Math.max(cueStart + 0.12, cueEnd - 0.08));

      for (let j = 0; j < wordEls.length; j += 1) {
        const wObj = wordEls[j];
        const ws = Math.max(cueStart, wObj.data.start);
        const we = Math.max(ws + 0.08, wObj.data.end);
        const nextWord = wordEls[j + 1];
        const clearAt = nextWord ? Math.max(we, nextWord.data.start) : cueEnd;
        const activeColor = opts.highlightColor;
        const activeBg = opts.style === "pill" ? opts.highlightBg : "transparent";
        const baseColor = opts.theme === "light" ? "rgba(15, 23, 42, 0.85)" : "rgba(248, 250, 252, 0.92)";
        const spokenColor = opts.theme === "light" ? "#0f172a" : "#ffffff";

        tl.set(wObj.el, { color: baseColor, backgroundColor: "transparent", scale: 1 }, 0);
        tl.to(wObj.el, { color: activeColor, backgroundColor: activeBg, scale: 1.12, duration: 0.08, ease: "back.out(2)" }, ws);
        tl.to(wObj.el, { color: spokenColor, backgroundColor: "transparent", scale: 1, duration: 0.1, ease: "power2.out" }, clearAt);
      }
    }

    return { cueCount: cues.length, track };
  }

  function optsFrom(options) {
    const o = options || {};
    const isLandscape = o.format === "landscape";
    return {
      format: isLandscape ? "landscape" : "vertical",
      style: o.style || "pill",
      theme: o.theme || "dark",
      maxWords: typeof o.maxWords === "number" ? o.maxWords : (isLandscape ? 8 : 5),
      maxChars: typeof o.maxChars === "number" ? o.maxChars : (isLandscape ? 46 : 26),
      highlightColor: o.highlightColor || (o.theme === "light" ? "#0284c7" : "#22d3ee"),
      highlightBg: o.highlightBg || (o.theme === "light" ? "rgba(2, 132, 199, 0.12)" : "rgba(34, 211, 238, 0.16)")
    };
  }

  const api = {
    normalizeSegments,
    chunkSegmentWords,
    buildSubtitles
  };

  global.AIVideoEngine = global.AIVideoEngine || {};
  global.AIVideoEngine.subtitles = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
