// Polifemo web page. Nothing here is needed to read the page: without
// JavaScript it shows the cave scene's last frame and the still images.
// With prefers-reduced-motion nothing moves, but the cave still plays its
// sound. Otherwise the cave story loops (only while it is on screen).
// Nothing else moves on its own apart from the app's own loop image.
(function () {
  "use strict";

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var NARROW = "(max-width: 699px)";   // as in style.css

  caveScene();
  if (reduced) return;
  document.documentElement.classList.add("motion");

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
})();
