// The cave scene: a character-grid storyboard of Odysseus and Polyphemus.
// Pure functions of time, shared by the page's canvas (site.js) and by the
// offline renderer that makes review images. frame(t) returns
//   { chars: [rows][cols], colours: [rows][cols], italic: [rows][cols] }
// where a colour is one of the keys of COLOURS (or "" for empty) and italic
// is true for the letters of the word "Nobody", set in italics. The story
// runs to END, rests on the logo eye, and the page starts it again at LOOP.
// The words are part of the picture and always in the same place, the open
// sky at the top right, so they are easy to read: narration in the figures'
// tone, the cave's voice in gold. The climax adds the echo of "NOBODY"
// leaving the mouth on the sound rings.
//
// On a narrow screen the page shows a window NARROW_COLS wide that follows
// the action (camera(t)), like a film panned and scanned for television,
// and the words as subtitles under the picture (caption(t)) instead of in
// the sky: frame(t, { words: false }).
//
// The round shapes (the cave mouth, the logo eye, the sound rings, the
// boulder) are not typed by hand: they are rasterised from geometry onto the
// grid, each cell sampled at SUB_X x SUB_Y points, and drawn with the
// portrait's density ramp by how much of the cell the shape covers.
(function (root) {
  "use strict";

  var COLS = 128, ROWS = 36;
  var ASPECT = 1.5;                 // cell height / cell width
  var GROUND = 31;                  // ground row; feet stand on row 30
  var CX = 45, CY = 20, R = 9.5;    // cave mouth: centre (col, row), radius in rows
  var SEA = 97;                     // first sea column
  var SHIP = 110;                   // ship's left column
  var END = 30.7;                   // the story's length: then the resting eye
  var LOOP = 35.5;                  // when the page starts it again

  var COLOURS = {
    P: "#f0dca8",   // pale gold
    G: "#d9aa52",   // gold
    h: "#a07d3f",   // half gold
    g: "#6e5a33",   // dim gold
    q: "#3b3120",   // faint gold
    t: "#c9cdd2",   // figures
    d: "#7a8088",   // rock outline, giant
    k: "#474c54",   // stone
    r: "#2a2e34",   // rock texture, darkness
    b: "#5d8fe2",   // sea
    B: "#2c4677",   // dim sea
    l: "#e0603c"    // the eye going out
  };
  var DARKER = { P: "G", G: "h", h: "g", g: "q", q: "r", t: "d", d: "k", k: "r", r: "r", b: "B", B: "r", l: "l" };

  // The words: [from, to, text, colour], one line at a time, typed on at the
  // fixed spot (WORDS_COL, WORDS_ROW) and held.
  var WORDS = [
    [0.6, 5.3, "Odysseus and his men find a cave.", "t"],
    [6.0, 11.2, "Its owner comes home.", "t"],
    [11.8, 13.6, "\u201cWhat is your name?\u201d", "G"],     // the giant, in the cave
    [13.7, 15.2, "\u201cNobody.\u201d", "P"],                 // Odysseus answers
    [15.3, 17.9, "Nobody puts out the light.", "t"],
    [18.5, 22.4, "They leave under the sheep.", "t"],
    [22.6, 24.3, "\u201cWho hurt you?\u201d", "t"],           // the other cyclopes, outside
    [24.4, 28.6, "\u201cNobody!\u201d", "G"]                  // the cave answers
  ];
  var WORDS_COL = 84, WORDS_ROW = 3;

  // The echo: a copy of the word leaves with each ring, letters spreading.
  var ECHO_WORD = "NOBODY", ECHO_STARTS = [24.4, 25.0, 25.6, 26.2, 26.8, 27.4];

  // Sprites: rows of text, spaces are transparent. Feet on the last row.
  var MAN = [[" o ", "/|\\", "/ \\"], [" o ", "/|\\", " | "]];
  var MAN_UNDER = ["o=="];                       // clinging under a sheep
  // Odysseus: a head taller, holding the stake upright; light where his
  // companions are dim. He leads them in and is the last out.
  var ODYSSEUS = [["   ^", " o |", "/|\|", "/ \|"], ["   ^", " o |", "/|\|", " | |"]];
  var ODYSSEUS_UNDER = ["o==/"];
  var SHEEP_R = [["(~~~)o", " ' ' "], ["(~~~)o", "  ' '"]];
  var GIANT = [
    ["  ___  ", " ( o ) ", "  \\_/  ", " /| |\\ ", "/ | | \\", "  |_|  ", "  / \\  ", " /   \\ "],
    ["  ___  ", " ( o ) ", "  \\_/  ", " /| |\\ ", "/ | | \\", "  |_|  ", "  | |  ", "  | |  "]
  ];
  var SHIP_ART = ["   |\\    ", "   | \\   ", "   |__\\  ", "\\_______/"];

  // The mountain's outline (col, row), left to right.
  var RIDGE = [[0, 9], [9, 6], [19, 4], [28, 5], [37, 3], [48, 1], [59, 4], [69, 8], [77, 12], [84, 17], [91, 23], [96, 30]];

  function hash(x, y) {
    var h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function ridgeRow(x) {
    for (var i = 1; i < RIDGE.length; i++) {
      var a = RIDGE[i - 1], b = RIDGE[i];
      if (x <= b[0]) return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
    }
    return GROUND;
  }

  // Distance from the mouth's centre in rows (cells are taller than wide).
  function mouthDistance(x, y) {
    var dx = (x - CX) / ASPECT, dy = y - CY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function phase(t, a, b) { return clamp01((t - a) / (b - a)); }

  // --- Rasterising -------------------------------------------------------

  var SUB_X = 4, SUB_Y = 6;               // samples per cell (it is 1.5x taller)
  var RAMP = " .\u00b7:-=+*#%@";           // the portrait's ramp
  var RW = R * ASPECT;                    // mouth radius in cell widths

  // Cells covered by a round shape centred on cell (col, row): `test(d, a)`
  // says whether a point at distance d (in cell widths, so circles are true
  // circles on screen) and angle a (radians, 0 = right, clockwise) is inside.
  // Only cells whose centre lies between rMin - 1.5 and rMax + 1.5 are
  // sampled. Returns [col, row, coverage 0..1, angle of the cell centre].
  function raster(col, row, rMin, rMax, test) {
    var cells = [];
    var cx = col + 0.5, cy = (row + 0.5) * ASPECT;
    var y0 = Math.max(0, Math.floor(row - rMax / ASPECT) - 1), y1 = Math.min(ROWS - 1, Math.ceil(row + rMax / ASPECT) + 1);
    var x0 = Math.max(0, Math.floor(col - rMax) - 1), x1 = Math.min(COLS - 1, Math.ceil(col + rMax) + 1);
    for (var y = y0; y <= y1; y++)
      for (var x = x0; x <= x1; x++) {
        var ex = x + 0.5 - cx, ey = (y + 0.5) * ASPECT - cy;
        var dc = Math.sqrt(ex * ex + ey * ey);
        if (dc < rMin - 1.5 || dc > rMax + 1.5) continue;
        var hits = 0;
        for (var j = 0; j < SUB_Y; j++)
          for (var i = 0; i < SUB_X; i++) {
            var px = x + (i + 0.5) / SUB_X - cx, py = (y + (j + 0.5) / SUB_Y) * ASPECT - cy;
            var d = Math.sqrt(px * px + py * py);
            if (d >= rMin && d <= rMax && test(d, Math.atan2(py, px))) hits++;
          }
        if (hits) cells.push([x, y, hits / (SUB_X * SUB_Y), Math.atan2(ey, ex)]);
      }
    return cells;
  }

  function annulus(col, row, r, width) {
    return raster(col, row, r - width / 2, r + width / 2, function () { return true; });
  }

  function glyph(cover) {
    return RAMP.charAt(Math.max(1, Math.min(RAMP.length - 1, Math.round(cover * (RAMP.length - 1)))));
  }

  // Gold by coverage: faint at the anti-aliased edges, full in the stroke.
  function gold(cover) {
    return cover < 0.2 ? "q" : cover < 0.42 ? "g" : cover < 0.7 ? "h" : "G";
  }

  // The logo's geometry (assets/icon, header SVG), in its own units: outer
  // ring r 318, pupil ring r 118, rays from r 150 to 280, offset half a
  // step from the vertical. Scaled so the outer ring is the cave mouth.
  var UNIT = RW / 318;
  var RING_W = 1.15;                       // the mouth's stroke, in cell widths
  var PUPIL_R = 118 * UNIT, PUPIL_W = 1.1;
  var RAY_IN = 150 * UNIT, RAY_OUT = 280 * UNIT, RAYS = 18, RAY_W = 26 * UNIT;   // half the icon's 36: at this size 36 merge into a disc

  var ringCells = annulus(CX, CY, RW, RING_W);
  var pupilCells = annulus(CX, CY, PUPIL_R, PUPIL_W);
  var rayCells = raster(CX, CY, RAY_IN, RAY_OUT, function (d, a) {
    var step = 2 * Math.PI / RAYS;
    var k = Math.round((a + Math.PI / 2 - step / 2) / step);
    var diff = a + Math.PI / 2 - step / 2 - k * step;
    return Math.abs(d * Math.sin(diff)) <= RAY_W / 2;
  });

  function Grid() {
    this.chars = [];
    this.colours = [];
    this.italic = [];
    for (var y = 0; y < ROWS; y++) {
      this.chars.push(new Array(COLS).fill(" "));
      this.colours.push(new Array(COLS).fill(""));
      this.italic.push(new Array(COLS).fill(false));
    }
  }
  Grid.prototype.put = function (x, y, c, colour, italic) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS || c === " ") return;
    this.chars[y][x] = c;
    this.colours[y][x] = colour;
    this.italic[y][x] = !!italic;
  };
  Grid.prototype.clear = function (x, y) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return;
    this.chars[y][x] = " ";
    this.colours[y][x] = "";
    this.italic[y][x] = false;
  };
  Grid.prototype.sprite = function (rows, x, feetRow, colour, clip) {
    var top = feetRow - rows.length + 1;
    for (var r = 0; r < rows.length; r++)
      for (var c = 0; c < rows[r].length; c++) {
        var gx = Math.round(x) + c, gy = top + r;
        if (clip && !clip(gx, gy)) continue;
        this.put(gx, gy, rows[r][c], colour);
      }
  };
  Grid.prototype.dim = function (times) {
    for (var y = 0; y < ROWS; y++)
      for (var x = 0; x < COLS; x++)
        for (var n = 0; n < times && this.colours[y][x]; n++) this.colours[y][x] = DARKER[this.colours[y][x]];
  };

  var inMouth = function (x, y) { return mouthDistance(x, y) < R - 0.6; };

  // --- Layers ------------------------------------------------------------

  function landscape(g, t, light) {
    // Stars over the sea, appearing at dusk.
    for (var y = 0; y < 15; y++)
      for (var x = 53; x < COLS; x++)
        if (y < ridgeRow(x) - 1 || x > 96) {
          var h = hash(x, y);
          if (h < 0.01 && light > h * 40) g.put(x, y, h < 0.0035 ? "+" : ".", "d");
        }
    // Mountain: outline and a sparse texture.
    for (x = 0; x < SEA; x++) {
      var row = Math.round(ridgeRow(x)), next = Math.round(ridgeRow(x + 1));
      if (next === row) g.put(x, row - 1, "_", "d");          // "_" sits low: draw it a row up
      else if (next < row) for (y = next; y < row; y++) g.put(x, y, "/", "d");
      else for (y = row; y < next; y++) g.put(x, y, "\\", "d");
      for (y = row + 1; y < GROUND; y++)
        if (hash(x + 7, y * 3) < 0.06) g.put(x, y, hash(x, y) < 0.5 ? "." : "'", "r");
    }
    // Ground, sea (slowly drifting), ship.
    for (x = 0; x < SEA; x++) g.put(x, GROUND, "\u00af", "d");
    var drift = Math.floor(t / 1.6);
    for (x = SEA; x < COLS; x++) {
      g.put(x, GROUND, (x + drift) % 4 === 0 ? "-" : "~", "b");
      if ((x * 7 + drift) % 5 === 0) g.put(x, GROUND + 1, "~", "B");
      if ((x * 3 + drift) % 11 === 0) g.put(x, GROUND + 2, "-", "B");
      if ((x * 5 + drift) % 13 === 0) g.put(x, GROUND + 3, "-", "B");
    }
    g.sprite(SHIP_ART, SHIP, GROUND - 1, "d");
  }

  // The mouth: dark inside, then the gold ring.
  function mouth(g, colourOf) {
    for (var y = Math.floor(CY - R); y <= Math.ceil(CY + R); y++)
      for (var x = Math.floor(CX - RW); x <= Math.ceil(CX + RW); x++)
        if (inMouth(x, y)) g.clear(x, y);
    ringCells.forEach(function (c) { g.put(c[0], c[1], glyph(c[2]), colourOf(c[2])); });
  }

  // The logo eye inside the mouth: the pupil ring, then the 36 rays coming
  // in clockwise from the top as k goes from 0 to 1.
  function eye(g, k) {
    if (k <= 0) return;
    var dimmed = k < 1;
    pupilCells.forEach(function (c) {
      g.put(c[0], c[1], glyph(c[2]), dimmed ? DARKER[gold(c[2])] : gold(c[2]));
    });
    rayCells.forEach(function (c) {
      var turn = ((c[3] + Math.PI / 2) / (2 * Math.PI) + 1) % 1;   // 0 at the top, clockwise
      if (turn > k) return;
      g.put(c[0], c[1], glyph(c[2] * 0.9), dimmed ? DARKER[gold(c[2] * 0.9)] : gold(c[2] * 0.9));
    });
  }

  // Sound rings leaving the mouth: each start time (seconds) sends one true
  // circle outward for ARC_LIFE seconds, thinner and dimmer than the mouth,
  // fading with distance, behind everything else and above the ground.
  var ARC_LIFE = 2.4, ARC_SPEED = 7.5, ARC_W = 0.55;
  function arcs(g, t, starts) {
    for (var i = 0; i < starts.length; i++) {
      var age = t - starts[i];
      if (age < 0 || age >= ARC_LIFE) continue;
      var fade = 1 - 0.8 * age / ARC_LIFE;
      annulus(CX, CY, RW + 1.2 + age * ARC_SPEED, ARC_W).forEach(function (c) {
        var x = c[0], y = c[1], v = c[2] * fade;
        if (y >= GROUND || inMouth(x, y) || mouthDistance(x, y) < R + 0.6 || v < 0.08) return;
        var under = g.colours[y][x];
        if (under !== "" && under !== "r") return;
        g.put(x, y, glyph(v * 0.8), v < 0.25 ? "q" : v < 0.5 ? "g" : "h");
      });
    }
  }

  // The boulder: a round stone, sparse, in rock tones; `faint` in the dark.
  var STONE_R = RW - 0.9;
  var stoneRim = annulus(0, CY, STONE_R - 0.35, 0.7);
  function boulder(g, bx, faint) {
    var col = Math.round(bx), roll = Math.round((bx - CX) * 0.7);
    stoneRim.forEach(function (c) {
      if (faint && c[2] < 0.55) return;
      g.put(c[0] + col, c[1], glyph(c[2] * 0.4), faint ? "r" : c[2] > 0.5 ? "d" : "k");
    });
    for (var y = Math.floor(CY - R); y < GROUND; y++)
      for (var x = Math.floor(col - STONE_R); x <= col + STONE_R; x++) {
        var dx = (x - col) / ASPECT, dy = y - CY;
        if (Math.sqrt(dx * dx + dy * dy) > STONE_R / ASPECT - 0.9) continue;
        var tex = hash(x - roll, y);
        if (tex < (faint ? 0.04 : 0.16)) g.put(x, y, tex < 0.06 ? ":" : ".", faint ? "r" : "k");
        else g.clear(x, y);
      }
  }

  // Text, spaces transparent. The word "Nobody" is set in italics (all of
  // it when `italic` is true, as in the spaced-out echoes).
  function text(g, x, y, str, colour, italic) {
    var slanted = [], re = /nobody/gi, m;
    while ((m = re.exec(str))) for (var j = m.index; j < m.index + 6; j++) slanted[j] = true;
    for (var i = 0; i < str.length; i++)
      if (str[i] !== " ") g.put(x + i, y, str[i], colour, italic || slanted[i]);
  }

  // The current line at the fixed spot, on a cleared strip of sky.
  function words(g, t) {
    WORDS.forEach(function (w) {
      if (t < w[0] || t >= w[1]) return;
      for (var x = WORDS_COL - 2; x < COLS; x++) g.clear(x, WORDS_ROW);
      text(g, WORDS_COL, WORDS_ROW, w[2].slice(0, Math.floor((t - w[0]) * 40)), w[3]);
    });
  }

  // NOBODY, N O B O D Y, N  O  B  O  D  Y ...: each copy sits on the top of
  // its sound ring, widening and fading as the ring grows.
  function echo(g, t) {
    ECHO_STARTS.forEach(function (start, n) {
      var age = t - start;
      if (age < 0 || age >= ARC_LIFE) return;
      var gap = Math.min(4, Math.floor(age * 2.2));
      var str = ECHO_WORD.split("").join(new Array(gap + 1).join(" "));
      if (n === 0) str += "!";
      var radius = (RW + 1.2 + age * ARC_SPEED) / ASPECT;
      var row = Math.round(CY - radius);
      if (row < 0) return;
      var v = 1 - age / ARC_LIFE, x0 = CX - Math.floor(str.length / 2);
      for (var i = -1; i <= str.length; i++) g.clear(x0 + i, row);   // a clean line for the word
      text(g, CX - Math.floor(str.length / 2), row, str, v > 0.75 ? "P" : v > 0.5 ? "G" : v > 0.28 ? "h" : "g", true);
    });
  }

  function walkFrame(t, rate) { return Math.floor(t * rate) % 2; }

  // Beats 5-6: where sheep s is at time t, trotting out of the mouth to graze.
  function sheepStop(s) { return 84 - s * 8; }
  function sheepX(s, t) { return Math.min(sheepStop(s), CX - 4 + (t - 19 - s * 0.8) * 12); }

  function frame(t, options) {
    t = Math.max(0, Math.min(END, t));
    var withWords = !(options && options.words === false);
    var dark = t >= 12 && t < 18;
    var g = new Grid();
    landscape(g, t, phase(t, 0, 1.5));
    mouth(g, gold);                       // figures pass in front of the rim

    // Beat 1: four men walk from the ship into the cave.
    for (var m = 0; m < 4; m++) {
      var startAt = 0.8 + m * 0.4, x = 101 - (t - startAt) * 16;
      if (t < startAt || t >= 18 || x < CX - 1) continue;
      var inside = inMouth(x + 1, GROUND - 2);
      if (m === 0) g.sprite(ODYSSEUS[walkFrame(t, 4)], x, GROUND - 1, inside ? "k" : "t");
      else g.sprite(MAN[walkFrame(t + m * 0.3, 4)], x, GROUND - 1, inside ? "r" : "d");
    }

    // Beat 2: the giant comes home behind his four sheep.
    if (t >= 5.5 && t < 11) {
      for (var s = 0; s < 4; s++) {
        var sx = 2 + s * 8 + (t - 5.5) * 14;
        if (sx > CX - 2) continue;
        g.sprite(SHEEP_R[walkFrame(t + s * 0.2, 3)], sx, GROUND - 1, inMouth(sx + 3, GROUND - 1) ? "r" : "t");
      }
      var gx = -10 + (t - 5.5) * 14;
      if (gx < CX - 3) {
        g.sprite(GIANT[walkFrame(t, 2)], gx, GROUND - 1, inMouth(gx + 3, GROUND - 4) ? "r" : "d");
        if (!inMouth(gx + 3, GROUND - 7)) g.put(gx + 3, GROUND - 7, "o", "G");
      }
    }

    // Beat 5: the blinded giant stands at the mouth's edge; the sheep trot
    // out, a man under each. Beat 6: the men drop and run to the ship.
    if (t >= 18.3) {
      var giantX = CX - 9;
      if (t < 22.5) {
        g.sprite(GIANT[0], giantX, GROUND - 1, "d", inMouth);
        g.put(giantX + 3, GROUND - 7, "-", "d");
      }
      for (s = 0; s < 4; s++) {
        if (t < 19 + s * 0.8) continue;
        var px = sheepX(s, t), moving = px < sheepStop(s);
        var shade = inMouth(px + 3, GROUND - 1) ? "k" : "t";
        var sheep = SHEEP_R[moving ? walkFrame(t + s * 0.2, 3) : 0];
        var runAt = 22.6 + s * 0.3;
        if (t < runAt) {
          g.sprite([sheep[0]], px, GROUND - 2, shade);
          if (s === 3) g.sprite(ODYSSEUS_UNDER, px + 1, GROUND - 1, shade === "k" ? "k" : "t");   // under the ram, last
          else g.sprite(MAN_UNDER, px + 1, GROUND - 1, shade === "k" ? "r" : "d");
          // The giant's hand feels each back as it passes the mouth.
          if (t < 22.5 && px > CX - 6 && px < CX + 4)
            for (var hx = giantX + 6; hx <= px + 2; hx++) g.put(hx, GROUND - 3, hx === Math.round(px + 2) ? "m" : "-", "k");
        } else {
          g.sprite(sheep, px, GROUND - 1, shade);
          var rx = sheepX(s, runAt) + 1 + (t - runAt) * 20;
          if (s === 3) {
            if (rx < SHIP + 1) g.sprite(ODYSSEUS[walkFrame(t, 7)], rx, GROUND - 1, "t");
            else { g.put(SHIP + 7, GROUND - 2, "o", "t"); g.put(SHIP + 8, GROUND - 3, "|", "t"); g.put(SHIP + 8, GROUND - 4, "^", "t"); }
          } else if (rx < SHIP + 1) g.sprite(MAN[walkFrame(t + s * 0.25, 7)], rx, GROUND - 1, "d");
          else g.put(SHIP + [0, 1, 2][s], GROUND - 2, "o", "d");    // aboard
        }
      }
    }

    // The boulder rolls in from the left (9.8-11.2) and back out, clear of
    // the mouth (18.0-19.2), where it stays.
    var CLEAR = CX - 31, bx = null;
    if (t >= 9.8 && t < 11.2) bx = CLEAR + 31 * phase(t, 9.8, 11.2);
    else if (t >= 11.2 && t < 18) bx = CX;
    else if (t >= 18) bx = CLEAR + 31 * (1 - phase(t, 18, 19.2));
    if (bx !== null && !dark) boulder(g, bx, false);

    // Beats 3-4: dark; only the eye glows, flares once and goes out.
    if (dark) {
      g.dim(2);
      boulder(g, bx, true);
      var ex = CX, ey = GROUND - 7;
      if (t < 15) g.put(ex, ey, "o", "G");
      else if (t < 15.35) g.put(ex, ey, "O", "l");
      else if (t < 15.8) {
        g.put(ex, ey, "@", "l");
        g.put(ex - 1, ey, "*", "l"); g.put(ex + 1, ey, "*", "l");
        g.put(ex, ey - 1, "'", "l"); g.put(ex, ey + 1, ".", "l");
      } else if (t < 16.4) g.put(ex, ey, ".", "l");
    }

    // The sound, the words, and the eye.
    arcs(g, t, ECHO_STARTS);
    if (withWords) words(g, t);
    echo(g, t);
    eye(g, phase(t, 29.2, END));
    return { chars: g.chars, colours: g.colours, italic: g.italic };
  }

  // The resting frame with sound rings (no words), `age` seconds after a
  // sound starts: one ring every 0.8 s, so at most three are visible.
  function soundFrame(age) {
    var f = frame(END);
    var g = new Grid();
    g.chars = f.chars; g.colours = f.colours; g.italic = f.italic;   // draw over the resting frame
    var starts = [];
    for (var s = 0; s * 0.8 <= age; s++) starts.push(s * 0.8);
    arcs(g, age, starts);
    return { chars: g.chars, colours: g.colours, italic: g.italic };
  }

  // The line of words showing at time t, whole: { text, colour } or null.
  function caption(t) {
    for (var i = 0; i < WORDS.length; i++)
      if (t >= WORDS[i][0] && t < WORDS[i][1]) return { text: WORDS[i][2], colour: WORDS[i][3] };
    return null;
  }

  // The narrow window: where its centre column is at time t, [time, col],
  // eased between. It waits at the ship, follows the men to the cave, turns
  // to meet the giant and his flock, holds on the mouth in the dark, follows
  // the sheep out, and keeps the mouth in view for the echo (the men run
  // out of the picture to the ship) and the eye.
  var NARROW_COLS = 64, NARROW_ROWS = 33;   // down to the first row of sea, so the subtitle sits on the ground
  var CAMERA = [[0, 100], [1.2, 100], [4.6, 47], [5.6, 45], [6.6, 30], [8.6, 34], [10.2, 40],
                [11.6, 45], [18.6, 45], [21.6, 60], [25.0, 56], [27.4, 46]];
  function camera(t) {
    t = Math.max(0, Math.min(END, t));
    var centre = CAMERA[CAMERA.length - 1][1];
    for (var i = 1; i < CAMERA.length; i++) {
      var a = CAMERA[i - 1], b = CAMERA[i];
      if (t < b[0]) {
        var k = phase(t, a[0], b[0]);
        centre = a[1] + (b[1] - a[1]) * k * k * (3 - 2 * k);
        break;
      }
    }
    return Math.max(0, Math.min(COLS - NARROW_COLS, centre + 0.5 - NARROW_COLS / 2));   // the window's left edge
  }

  var api = { COLS: COLS, ROWS: ROWS, ASPECT: ASPECT, END: END, LOOP: LOOP, COLOURS: COLOURS,
              NARROW_COLS: NARROW_COLS, NARROW_ROWS: NARROW_ROWS,
              MOUTH: { col: CX, row: CY, radiusRows: R }, frame: frame, soundFrame: soundFrame,
              caption: caption, camera: camera };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PolifemoScene = api;
})(this);
