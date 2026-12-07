// Polifemo web page. Nothing here is needed to read the page: without
// JavaScript it shows the cave scene's last frame and the still images.
// With prefers-reduced-motion nothing moves, but the cave still plays its
// sound. Otherwise the cave story loops (only while it is on screen), and
// the creator portrait decodes, scans a few times and settles; it wakes for
// a few more scans on hover, tap or focus. Nothing else moves on its own
// apart from the app's own loop image.
(function () {
  "use strict";

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var NARROW = "(max-width: 699px)";   // as in style.css

  caveScene();
  if (reduced) return;
  document.documentElement.classList.add("motion");
  livePortrait();

  // The cave story (assets/scene.js) on a canvas: it plays to its resting
  // frame (the cave mouth as the logo eye), holds, and starts again. The
  // mouth is a button that plays a short sound made by the real engine,
  // with sound rings leaving the mouth while it plays. With reduced motion
  // the still frame stays and the sound plays without the rings.
  // On a narrow screen the picture is a window on the scene that follows
  // the action, and the words move out of the picture into the subtitle
  // line under it, in the page's type.
  function caveScene() {
    var S = window.PolifemoScene;
    var fig = document.querySelector(".scene");
    if (!S || !fig) return;
    var stage = fig.querySelector(".scene-stage");
    var still = fig.querySelector(".scene-still");
    var canvas = fig.querySelector(".scene-live");
    var cave = fig.querySelector(".cave");
    var audio = fig.querySelector(".cave-audio");
    var subtitle = fig.querySelector(".scene-subtitle");
    var narrowQuery = window.matchMedia ? window.matchMedia(NARROW) : null;
    var ctx = canvas && canvas.getContext && canvas.getContext("2d");

    var t = 0, soundOn = false, visible = true;
    var animate = !reduced && !!ctx && !!stage;
    var cw = 0, ch = 0, font = "";
    var narrow = false, view = S.COLS, rows = S.ROWS;

    function measure() {
      narrow = !!(narrowQuery && narrowQuery.matches);
      view = narrow ? S.NARROW_COLS : S.COLS;
      rows = narrow && S.NARROW_ROWS || S.ROWS;
    }

    function layout() {
      measure();
      var w = stage.clientWidth;
      if (!w) return false;
      var dpr = Math.min(window.devicePixelRatio || 1, 3);
      cw = w * dpr / view;
      ch = cw * S.ASPECT;
      canvas.width = Math.round(cw * view);
      canvas.height = Math.round(ch * rows);
      font = (cw / 0.6).toFixed(2) + 'px "Polifemo Mono", "PT Mono", ui-monospace, Menlo, Consolas, monospace';
      return true;
    }

    // The frame's columns from `left` (fractional while the window pans).
    function draw(f, left) {
      ctx.fillStyle = "#060709";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font = font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      var current = "", slanted = false;
      var x0 = Math.max(0, Math.floor(left)), x1 = Math.min(S.COLS, Math.ceil(left + view) + 1);
      for (var y = 0; y < rows; y++)
        for (var x = x0; x < x1; x++) {
          var c = f.chars[y][x], k = f.colours[y][x], it = !!(f.italic && f.italic[y][x]);
          if (c === " " || !k) continue;
          if (k !== current) { current = k; ctx.fillStyle = S.COLOURS[k]; }
          if (it !== slanted) { slanted = it; ctx.font = (it ? "italic " : "") + font; }   // "Nobody"
          ctx.fillText(c, (x - left + 0.5) * cw, (y + 0.5) * ch);
        }
      if (slanted) ctx.font = font;
    }

    // The window's left column: all of it when wide, else following the
    // action (on the resting eye while the sound plays or nothing moves).
    function windowLeft() {
      if (!narrow) return 0;
      return S.camera(soundOn || !animate ? S.END : Math.min(t, S.END));
    }

    // The cave button over the mouth, from the scene's own geometry.
    function placeCave(left) {
      if (!cave) return;
      var m = S.MOUTH, d = 2 * m.radiusRows + 1;
      cave.style.left = ((m.col + 0.5 - left) / view * 100) + "%";
      cave.style.top = ((m.row + 0.5) / rows * 100) + "%";
      cave.style.width = (d * S.ASPECT / view * 100) + "%";
      cave.style.height = (d / rows * 100) + "%";
    }

    // The subtitle line: the current words, faded out and in when they
    // change, empty between lines. Hidden from screen readers (the scene's
    // label tells the whole story), so nothing is announced on every line.
    var shownText = null, swap = 0;
    function fill(c) {
      subtitle.textContent = "";
      if (!c) return;
      var line = document.createElement("span");   // one box, so the plate centres it
      line.className = "line";
      line.style.color = S.COLOURS[c.colour];
      c.text.split(/(nobody)/i).forEach(function (part, i) {
        if (!part) return;
        if (i % 2) {
          var word = document.createElement("span");
          word.className = "i";
          word.textContent = part;
          line.appendChild(word);
        } else line.appendChild(document.createTextNode(part));
      });
      subtitle.appendChild(line);
    }
    function setSubtitle(c) {
      var text = c ? c.text : "";
      if (!subtitle || text === shownText) return;
      shownText = text;
      subtitle.classList.add("out");
      clearTimeout(swap);
      swap = setTimeout(function () { fill(c); subtitle.classList.remove("out"); }, 250);
    }

    function render() {
      var left = windowLeft();
      placeCave(left);
      if (!animate) return;
      var now = Math.min(t, S.END);
      draw(soundOn ? S.soundFrame(audio.currentTime || 0) : S.frame(now, { words: !narrow }), left);
      if (narrow) setSubtitle(soundOn ? null : S.caption(now));
    }

    var raf = 0, last = 0;
    function running() { return animate && visible && !document.hidden; }
    function loop(now) {
      raf = 0;
      if (!running()) return;
      raf = requestAnimationFrame(loop);
      if (last && now - last < 1000 / 30) return;
      var dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (!soundOn) {
        t += dt;
        if (t >= S.LOOP) t = 0;   // start the story again
      }
      render();
    }
    function kick() {
      if (!raf && running()) { last = 0; raf = requestAnimationFrame(loop); }
    }

    // The sound.
    function setLabel() {
      cave.setAttribute("aria-label", soundOn ? "Stop" : "Play a sound from the cave");
    }
    function stopSound() {
      if (!audio.paused) audio.pause();
      soundOn = false;
      setLabel();
      render();
    }
    if (cave && audio) {
      cave.hidden = false;
      cave.addEventListener("click", function () {
        if (soundOn) { stopSound(); return; }
        if (t < S.END) t = S.END;   // the story jumps to its resting frame
        try { audio.currentTime = 0; } catch (e) { /* not loaded yet */ }
        soundOn = true;
        setLabel();
        var started = audio.play();
        if (started && started.catch) started.catch(stopSound);
        render();
        kick();
      });
      audio.addEventListener("ended", stopSound);
    }

    if (animate && layout()) {
      still.hidden = true;
      canvas.hidden = false;
      render();
      if (document.fonts && document.fonts.load) document.fonts.load(font).then(render, function () {});
      if ("IntersectionObserver" in window)
        new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; kick(); }).observe(stage);
      document.addEventListener("visibilitychange", kick);
      var queued = false;
      window.addEventListener("resize", function () {
        if (queued) return;
        queued = true;
        requestAnimationFrame(function () { queued = false; if (layout()) render(); });
      });
      kick();
    } else {
      // The still frame (style.css crops it as the window does).
      animate = false;
      measure();
      render();
      window.addEventListener("resize", function () { measure(); render(); });
    }
  }

  // The creator portrait as live glyphs: a decode intro when it first comes
  // into view, then a faint shimmer and a slow luminous scan band for a few
  // passes, then still. Hover, tap or focus in the credit wakes it for a few
  // more passes. Only the rows under the band and re-rolled glyphs redraw.
  function livePortrait() {
    var grid = window.POLIFEMO_PORTRAIT;
    var box = document.querySelector(".portrait");
    if (!grid || !box) return;
    var canvas = box.querySelector("canvas");
    var still = box.querySelector("img");
    var ctx = canvas && canvas.getContext && canvas.getContext("2d");
    if (!ctx) return;

    var cols = grid.cols, rows = grid.rows, ramp = Array.from(grid.ramp);
    var raw = atob(grid.data);
    var count = cols * rows;
    var density = new Float32Array(count);
    for (var i = 0; i < count; i++) density[i] = raw.charCodeAt(i) / 255;

    // Glyphs of similar weight for each ramp step, for the shimmer.
    var variants = {
      ".": ".,'", "·": "·.:", ":": ":;·", "-": "-~:", "=": "=+-",
      "+": "+=*", "*": "*+x", "#": "#%*", "%": "%#@", "@": "@%#"
    };
    var glyphs = [];
    ramp.slice(1).forEach(function (c) {
      Array.from(variants[c] || c).forEach(function (g) { if (glyphs.indexOf(g) < 0) glyphs.push(g); });
    });
    var choices = ramp.map(function (c) {
      return Array.from(variants[c] || c).map(function (g) { return glyphs.indexOf(g); });
    });
    var stepOf = new Int8Array(count);     // ramp step, 0 = blank
    var glyphOf = new Int16Array(count);   // index into glyphs
    var resolveAt = new Float32Array(count);
    var inked = [];                        // non-blank cells
    for (i = 0; i < count; i++) {
      var step = Math.min(ramp.length - 1, Math.floor(density[i] * ramp.length));
      stepOf[i] = step;
      glyphOf[i] = step > 0 ? choices[step][0] : -1;
      if (step > 0) inked.push(i);
      var row = Math.floor(i / cols);
      resolveAt[i] = 0.2 + 0.6 * (row / rows) * Math.random() + 0.2 * Math.random(); // fraction of the intro
    }

    // Colour as in make_portrait.py: black -> gold, pale gold at the top end.
    var BLACK = [7, 8, 10], GOLD = [217, 164, 65], PALE = [245, 226, 170];
    var LEVELS = 24;
    function colour(d) {
      var t = 0.35 + 0.65 * d, u = Math.max(0, d - 0.8) * 2, c = [];
      for (var k = 0; k < 3; k++) {
        var a = BLACK[k] + (GOLD[k] - BLACK[k]) * t;
        c.push(Math.round(a + (PALE[k] - a) * Math.min(1, u)));
      }
      return "rgb(" + c.join(",") + ")";
    }

    // Glyph atlas: one tile per glyph and brightness level.
    var atlas = document.createElement("canvas");
    var cw = 0, ch = 0;
    function layout() {
      var dpr = Math.min(window.devicePixelRatio || 1, 3);
      var w = box.clientWidth;
      if (!w) return false;
      cw = Math.max(2, Math.round(w * dpr / cols));
      ch = Math.round(cw * grid.cellAspect);
      canvas.width = cw * cols;
      canvas.height = ch * rows;
      atlas.width = cw * glyphs.length;
      atlas.height = ch * LEVELS;
      var a = atlas.getContext("2d");
      a.textAlign = "center";
      a.textBaseline = "middle";
      a.font = Math.round(ch * 0.92) + 'px "Polifemo Mono", "PT Mono", ui-monospace, Menlo, Consolas, monospace';
      for (var l = 0; l < LEVELS; l++) {
        a.fillStyle = colour(l / (LEVELS - 1));
        for (var g = 0; g < glyphs.length; g++) a.fillText(glyphs[g], g * cw + cw / 2, l * ch + ch / 2);
      }
      return true;
    }
    if (!layout()) return;

    still.hidden = true;
    canvas.hidden = false;

    var GROUND = "rgb(6,7,9)", BAND = 0.09, BAND_GAIN = 0.32, SHIMMER = 24;
    var visible = false, started = -1, last = 0, scanPos = -0.3, scanSpeed = 0.25, boostUntil = 0;
    var SCANS = 2, scansLeft = SCANS;      // passes of the band before it settles
    var frameMs = 1000 / 30, introSeconds = 1.2, introDone = false;
    var rowBoost = new Float64Array(rows);   // scan gain drawn on each row (compared with boostFor's doubles)

    function boostFor(y) {
      var dy = (y / rows - scanPos) / BAND;
      // Rounded to the brightness steps, so a row is redrawn only when its
      // glyphs actually change level.
      return Math.round(BAND_GAIN * Math.exp(-dy * dy) * (LEVELS - 1)) / (LEVELS - 1);
    }

    function cell(i, g, d) {
      var x = i % cols, y = (i - x) / cols;
      var level = Math.min(LEVELS - 1, Math.round(Math.min(1, d) * (LEVELS - 1)));
      ctx.fillStyle = GROUND;
      ctx.fillRect(x * cw, y * ch, cw, ch);
      ctx.drawImage(atlas, g * cw, level * ch, cw, ch, x * cw, y * ch, cw, ch);
    }

    function drawRow(y) {
      ctx.fillStyle = GROUND;
      ctx.fillRect(0, y * ch, canvas.width, ch);
      var b = rowBoost[y];
      for (var i = y * cols, end = i + cols; i < end; i++) {
        if (stepOf[i] === 0) continue;
        var level = Math.min(LEVELS - 1, Math.round(Math.min(1, density[i] + b) * (LEVELS - 1)));
        ctx.drawImage(atlas, glyphOf[i] * cw, level * ch, cw, ch, (i % cols) * cw, y * ch, cw, ch);
      }
    }

    function drawAll() {
      for (var y = 0; y < rows; y++) { rowBoost[y] = boostFor(y); drawRow(y); }
    }

    // The intro: every inked cell scrambled until its own resolve time.
    function drawIntro(t) {
      ctx.fillStyle = GROUND;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (var n = 0; n < inked.length; n++) {
        var i = inked[n];
        if (t < introSeconds * resolveAt[i])
          ctx.drawImage(atlas, Math.floor(Math.random() * glyphs.length) * cw,
                        Math.round((0.25 + 0.3 * Math.random()) * (LEVELS - 1)) * ch, cw, ch,
                        (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch);
        else
          ctx.drawImage(atlas, glyphOf[i] * cw, Math.round(density[i] * (LEVELS - 1)) * ch, cw, ch,
                        (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch);
      }
    }

    function advance(now, dt) {
      var t = (now - started) / 1000;
      if (!introDone) {
        if (t < introSeconds) { drawIntro(t); return; }
        introDone = true;
        drawAll();
        return;
      }
      scanPos += dt * (now < boostUntil ? scanSpeed * 4 : scanSpeed);
      if (scanPos > 1.3) {
        scanPos = -0.3;
        if (--scansLeft <= 0) { drawAll(); return; }   // settled: band off-screen, glyphs still
      }
      // Rows whose band gain changed (the band and the rows it just left).
      for (var y = 0; y < rows; y++) {
        var b = boostFor(y);
        if (b !== rowBoost[y]) { rowBoost[y] = b; drawRow(y); }
      }
      // A few glyphs re-roll within their density class.
      for (var n = 0; n < SHIMMER; n++) {
        var i = inked[Math.floor(Math.random() * inked.length)];
        var options = choices[stepOf[i]];
        glyphOf[i] = options[Math.floor(Math.random() * options.length)];
        cell(i, glyphOf[i], density[i] + rowBoost[Math.floor(i / cols)]);
      }
    }

    var running = false;
    function awake() { return !introDone || scansLeft > 0; }

    function tick(now) {
      if (!visible || document.hidden || !awake()) { running = false; return; }
      requestAnimationFrame(tick);
      if (now - last < frameMs) return;
      var dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (started < 0) started = now;
      advance(now, dt);
    }

    function resume() {
      if (running || !visible || document.hidden || !awake()) return;
      running = true;
      last = 0;
      requestAnimationFrame(tick);
    }

    drawIntro(0);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        resume();
      }).observe(box);
    } else {
      visible = true;
      resume();
    }
    document.addEventListener("visibilitychange", resume);
    // Wake for a few more passes (faster while the pointer is on it).
    function wake() {
      if (!introDone) return;
      if (scansLeft <= 0) scansLeft = SCANS;
      boostUntil = performance.now() + 1500;
      resume();
    }
    box.addEventListener("pointerenter", wake);
    box.addEventListener("pointerdown", wake);
    var credit = box.closest ? box.closest(".creator") : null;
    if (credit) credit.addEventListener("focusin", wake);

    // Rebuild the atlas at most once per frame while resizing.
    var resizeQueued = false;
    window.addEventListener("resize", function () {
      if (resizeQueued) return;
      resizeQueued = true;
      requestAnimationFrame(function () {
        resizeQueued = false;
        if (!layout()) return;
        if (introDone) drawAll(); else drawIntro((performance.now() - Math.max(started, 0)) / 1000);
      });
    });
  }
})();
