/* All drawings: foods, microbes, the runner, scenery. Canvas paths only. */
(function (root) {
  'use strict';
  var TAU = Math.PI * 2;
  var OUT = '#3A1826';

  function clamp(x, lo, hi) { return x < lo ? lo : x > hi ? hi : x; }
  function hex(h) {
    h = h.replace('#', '');
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
  }
  function mix(a, b, t) {
    var A = hex(a), B = hex(b);
    t = clamp(t, 0, 1);
    return 'rgb(' + Math.round(A[0] + (B[0] - A[0]) * t) + ',' + Math.round(A[1] + (B[1] - A[1]) * t) + ',' +
      Math.round(A[2] + (B[2] - A[2]) * t) + ')';
  }
  function mixHex(a, b, t) {
    var A = hex(a), B = hex(b), o = '#', i, v;
    t = clamp(t, 0, 1);
    for (i = 0; i < 3; i++) { v = Math.round(A[i] + (B[i] - A[i]) * t).toString(16); o += v.length < 2 ? '0' + v : v; }
    return o;
  }
  function rgba(h, a) { var c = hex(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }
  function fs(c, fill, lw) {
    c.fillStyle = fill; c.fill();
    c.strokeStyle = OUT; c.lineWidth = lw || 1.6; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke();
  }
  function poly(c, pts) {
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
  }
  function shine(c, x, y, rx, ry, rot) {
    c.save(); c.translate(x, y); c.rotate(rot || 0);
    c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, TAU);
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill(); c.restore();
  }

  /* ---------- foods: drawn in a box of about -18..18 ---------- */
  var food = {
    onion: function (c) {
      c.strokeStyle = OUT; c.lineWidth = 4.6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, -9); c.quadraticCurveTo(-2, -14, -5, -17);
      c.moveTo(0, -9); c.quadraticCurveTo(2, -14, 4, -17); c.stroke();
      c.strokeStyle = '#7BC96F'; c.lineWidth = 2.4; c.stroke();
      c.beginPath(); c.moveTo(0, -11); c.bezierCurveTo(14, -9, 18, 6, 8, 13);
      c.quadraticCurveTo(0, 17, -8, 13); c.bezierCurveTo(-18, 6, -14, -9, 0, -11); c.closePath();
      fs(c, '#F0C36B');
      c.strokeStyle = '#C9953E'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(0, -9); c.quadraticCurveTo(-9, 2, -3, 13);
      c.moveTo(0, -9); c.quadraticCurveTo(9, 2, 3, 13); c.stroke();
      shine(c, -6, -2, 2, 4.5, 0.4);
    },
    banana: function (c) {
      c.lineCap = 'round';
      c.strokeStyle = OUT; c.lineWidth = 11;
      c.beginPath(); c.arc(0, -15, 21, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke();
      c.strokeStyle = '#D9E45A'; c.lineWidth = 7.8;
      c.beginPath(); c.arc(0, -15, 21, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke();
      c.strokeStyle = '#8FC442';
      c.beginPath(); c.arc(0, -15, 21, 0.2 * Math.PI, 0.3 * Math.PI); c.stroke();
      c.beginPath(); c.arc(0, -15, 21, 0.7 * Math.PI, 0.8 * Math.PI); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1.6;
      c.beginPath(); c.arc(0, -15, 22.6, 0.36 * Math.PI, 0.64 * Math.PI); c.stroke();
      c.strokeStyle = '#6B4F2A'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(17.5, -3.5); c.lineTo(19.5, -6.5); c.stroke();
    },
    oats: function (c) {
      c.beginPath(); c.ellipse(0, -3, 13, 8, 0, Math.PI, 0); c.closePath(); fs(c, '#EBD4A8');
      c.fillStyle = '#C9A76B';
      [[-6, -6], [0, -8], [6, -6], [-2, -5], [4, -9], [-8, -4]].forEach(function (p) {
        c.beginPath(); c.ellipse(p[0], p[1], 2, 1.1, 0.5, 0, TAU); c.fill();
      });
      c.beginPath(); c.moveTo(-16, -3); c.lineTo(16, -3); c.quadraticCurveTo(15, 14, 0, 14);
      c.quadraticCurveTo(-15, 14, -16, -3); c.closePath(); fs(c, '#6EC1F5');
      c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(-11, 2); c.quadraticCurveTo(-10, 8, -5, 10.5); c.stroke();
    },
    beans: function (c) {
      function bean(x, y, rot, col) {
        c.save(); c.translate(x, y); c.rotate(rot);
        c.beginPath(); c.moveTo(-8, 0); c.bezierCurveTo(-8, -8, 8, -8, 8, 0);
        c.bezierCurveTo(8, 5, 3.5, 6, 0, 3); c.bezierCurveTo(-3.5, 6, -8, 5, -8, 0); c.closePath();
        fs(c, col); shine(c, -3, -3, 2.4, 1.1, -0.3); c.restore();
      }
      bean(-6, 6, -0.5, '#A8433F'); bean(7, 5, 0.6, '#C2554D'); bean(0, -7, 0.1, '#B34A45');
    },
    apple: function (c) {
      c.strokeStyle = '#6B4F2A'; c.lineWidth = 2.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, -7); c.quadraticCurveTo(1, -12, 3, -16); c.stroke();
      c.save(); c.translate(8, -14); c.rotate(-0.5);
      c.beginPath(); c.ellipse(0, 0, 5.5, 2.8, 0, 0, TAU); fs(c, '#6CC56A', 1.3); c.restore();
      c.beginPath(); c.moveTo(0, -7); c.bezierCurveTo(6, -13, 17, -8, 15, 3);
      c.bezierCurveTo(14, 12, 6, 16, 0, 13); c.bezierCurveTo(-6, 16, -14, 12, -15, 3);
      c.bezierCurveTo(-17, -8, -6, -13, 0, -7); c.closePath(); fs(c, '#F0524F');
      shine(c, -7, -1, 2.2, 5, 0.35);
    },
    broccoli: function (c) {
      poly(c, [-4.5, 2, 4.5, 2, 5.5, 15, -5.5, 15]); fs(c, '#A5D982');
      var fl = [[-9, -1, 7.5], [9, -1, 7.5], [0, -8, 9], [-4, 1, 6], [5, 1, 6]];
      c.strokeStyle = OUT; c.lineWidth = 3.2;
      fl.forEach(function (f) { c.beginPath(); c.arc(f[0], f[1], f[2], 0, TAU); c.stroke(); });
      c.fillStyle = '#4FB35A';
      fl.forEach(function (f) { c.beginPath(); c.arc(f[0], f[1], f[2], 0, TAU); c.fill(); });
      c.strokeStyle = '#2F8B45'; c.lineWidth = 1.2; c.lineCap = 'round';
      [[-9, -2], [1, -9], [9, -2], [-2, 0]].forEach(function (p) {
        c.beginPath(); c.arc(p[0], p[1], 2.6, 1.1 * Math.PI, 1.9 * Math.PI); c.stroke();
      });
      shine(c, -4, -11, 2.6, 1.4, -0.4);
    },
    berries: function (c) {
      [[-7, 4], [7, 5], [0, -7]].forEach(function (p) {
        c.beginPath(); c.arc(p[0], p[1], 8.2, 0, TAU); fs(c, '#5D6FD6');
        c.fillStyle = '#2F3A8C';
        c.beginPath();
        for (var i = 0; i < 5; i++) {
          var a = -Math.PI / 2 + i * TAU / 5;
          c.lineTo(p[0] + 1 + Math.cos(a) * 2.6, p[1] - 1 + Math.sin(a) * 2.6);
          c.lineTo(p[0] + 1 + Math.cos(a + 0.63) * 1.1, p[1] - 1 + Math.sin(a + 0.63) * 1.1);
        }
        c.closePath(); c.fill();
        shine(c, p[0] - 4, p[1] - 3.5, 1.8, 1.1, -0.6);
      });
    },
    yogurt: function (c) {
      c.beginPath(); c.moveTo(-11, -5); c.bezierCurveTo(-10, -12, -4, -11, -2, -15);
      c.bezierCurveTo(0, -19, 5, -17, 3, -13); c.bezierCurveTo(8, -13, 11, -9, 11, -5); c.closePath();
      fs(c, '#FFF8EC');
      poly(c, [-12, -5, 12, -5, 9, 15, -9, 15]); fs(c, '#FFFFFF');
      poly(c, [-11.2, 0, 11.2, 0, 10, 8, -10, 8]); c.fillStyle = '#7ED0C5'; c.fill();
      c.fillStyle = '#FF7FB0'; c.beginPath(); c.arc(0, 4, 2.6, 0, TAU); c.fill();
      poly(c, [-12, -5, 12, -5, 9, 15, -9, 15]);
      c.strokeStyle = OUT; c.lineWidth = 1.6; c.stroke();
    },
    kimchi: function (c) {
      rr(c, -12, -10, 24, 25, 6); fs(c, '#F7F3FF');
      rr(c, -10, -6, 20, 19, 4); c.fillStyle = '#F26B3A'; c.fill();
      c.lineCap = 'round'; c.lineWidth = 2.2;
      c.strokeStyle = '#FFD9A0';
      c.beginPath(); c.moveTo(-6, -2); c.quadraticCurveTo(-1, 2, -5, 8); c.stroke();
      c.beginPath(); c.moveTo(3, -3); c.quadraticCurveTo(8, 2, 3, 9); c.stroke();
      c.strokeStyle = '#8ED16F'; c.lineWidth = 1.8;
      c.beginPath(); c.moveTo(-1, 6); c.lineTo(2, 2); c.moveTo(6, 8); c.lineTo(7, 5); c.stroke();
      rr(c, -10, -16, 20, 6.5, 2.5); fs(c, '#E0575B');
      shine(c, -8, 1, 1.2, 6, 0);
    },
    burger: function (c) {
      rr(c, -14, 8, 28, 7.5, 3.5); fs(c, '#E9A84E');
      rr(c, -15.5, 2, 31, 7.5, 3.6); fs(c, '#7B4A2D');
      poly(c, [-15, -0.5, 15, -0.5, 10, 5.5, 4, 1, -3, 5.5, -9, 1]); fs(c, '#FFD550', 1.3);
      c.beginPath(); c.moveTo(-16, -1);
      for (var i = 0; i < 6; i++) c.quadraticCurveTo(-16 + i * 5.33 + 2.66, 3.2, -16 + (i + 1) * 5.33, -1);
      c.lineTo(16, -4); c.lineTo(-16, -4); c.closePath(); fs(c, '#7ED261', 1.3);
      c.beginPath(); c.moveTo(-15, -3); c.bezierCurveTo(-15, -19, 15, -19, 15, -3); c.closePath();
      fs(c, '#E9A84E');
      c.fillStyle = '#FFF1C9';
      [[-7, -10, 0.4], [0, -13, -0.2], [7, -10, 0.5], [-2, -8, 0.1], [4, -7, -0.4]].forEach(function (p) {
        c.beginPath(); c.ellipse(p[0], p[1], 1.6, 0.9, p[2], 0, TAU); c.fill();
      });
    },
    fries: function (c) {
      [[-8, -0.25, 15], [-4, -0.1, 19], [0, 0.05, 17], [4, 0.12, 20], [8, 0.28, 15], [-1, -0.2, 13]].forEach(function (f) {
        c.save(); c.translate(f[0], 2); c.rotate(f[1]);
        rr(c, -2.2, -f[2], 4.4, f[2] + 4, 1.4); fs(c, '#FFD54A', 1.3); c.restore();
      });
      poly(c, [-12, -2, 12, -2, 9, 16, -9, 16]); fs(c, '#EA4444');
      c.strokeStyle = '#FFE08A'; c.lineWidth = 2; c.lineCap = 'round';
      c.beginPath(); c.arc(0, 4, 4.5, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    },
    soda: function (c) {
      c.lineCap = 'round';
      c.strokeStyle = OUT; c.lineWidth = 4.4;
      c.beginPath(); c.moveTo(2, -8); c.lineTo(5, -15); c.lineTo(10, -17); c.stroke();
      c.strokeStyle = '#FFFFFF'; c.lineWidth = 2.2; c.stroke();
      poly(c, [-10, -5, 10, -5, 7.5, 16, -7.5, 16]); fs(c, '#E94F4F');
      c.beginPath(); c.moveTo(-9.3, 1); c.quadraticCurveTo(-4, -3, 0, 2); c.quadraticCurveTo(4, 7, 8.8, 3);
      c.lineTo(8.2, 8); c.quadraticCurveTo(4, 12, 0, 7); c.quadraticCurveTo(-4, 2, -8.7, 6); c.closePath();
      c.fillStyle = '#FFFFFF'; c.fill();
      rr(c, -12, -9.5, 24, 5, 2.2); fs(c, '#F4F1FA');
    },
    donut: function (c) {
      c.beginPath(); c.arc(0, 0, 15, 0, TAU); c.moveTo(4.6, 0); c.arc(0, 0, 4.6, 0, TAU, true);
      c.fillStyle = '#E3A86C'; c.fill('evenodd');
      c.beginPath();
      for (var i = 0; i <= 40; i++) {
        var a = i / 40 * TAU, r = 11.8 + Math.sin(a * 7) * 1.3;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath(); c.moveTo(6.4, 0); c.arc(0, 0, 6.4, 0, TAU, true);
      c.fillStyle = '#FF8FC3'; c.fill('evenodd');
      c.strokeStyle = OUT; c.lineWidth = 1.6;
      c.beginPath(); c.arc(0, 0, 15, 0, TAU); c.stroke();
      c.beginPath(); c.arc(0, 0, 4.6, 0, TAU); c.stroke();
      var cols = ['#FFFFFF', '#6EC1F5', '#FFE08A', '#7ED261'];
      c.lineWidth = 1.7; c.lineCap = 'round';
      [[-8, -5, 0.5], [-2, -9, 2], [7, -6, 1], [9, 2, 2.4], [3, 9, 0.2], [-6, 7, 1.4], [-10, 1, 2.8]].forEach(function (p, i) {
        c.strokeStyle = cols[i % 4];
        c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[0] + Math.cos(p[2]) * 2.6, p[1] + Math.sin(p[2]) * 2.6); c.stroke();
      });
    }
  };

  /* ---------- microbes: drawn in a box of about -16..16 ---------- */
  // Eyes carry the mood. Content: closed and smiling. Neutral: open. Unhappy: heavy-lidded.
  function eyes(c, x, y, mood, sc) {
    sc = sc || 1;
    var dx = 3 * sc, k;
    c.lineCap = 'round';
    if (mood > 0) {
      c.strokeStyle = OUT; c.lineWidth = 1.3 * sc;
      for (k = -1; k <= 1; k += 2) { c.beginPath(); c.arc(x + k * dx, y + 0.9 * sc, 1.6 * sc, Math.PI * 1.12, Math.PI * 1.88); c.stroke(); }
      return;
    }
    for (k = -1; k <= 1; k += 2) {
      c.beginPath(); c.arc(x + k * dx, y, 2.05 * sc, 0, TAU); c.fillStyle = '#FFFFFF'; c.fill();
      c.beginPath(); c.arc(x + k * dx + 0.35 * sc, y + (mood < 0 ? 0.75 * sc : 0.1 * sc), 1.1 * sc, 0, TAU); c.fillStyle = OUT; c.fill();
      if (mood < 0) {
        c.strokeStyle = OUT; c.lineWidth = 1.1 * sc;
        c.beginPath(); c.moveTo(x + k * dx - 2.2 * sc, y - 1.1 * sc - k * 0.5 * sc); c.lineTo(x + k * dx + 2.2 * sc, y - 1.1 * sc + k * 0.5 * sc); c.stroke();
      }
    }
  }

  // Flat colour, one light band from above, one shade band below, one ink outline.
  function microbe(c, id, mood, color) {
    var col = mood < 0 ? mixHex(color, '#BDB0B6', 0.55) : color;
    var edge = mixHex(col, '#2A0F1C', 0.66);
    var hi = mixHex(col, '#ffffff', 0.62);
    var lo = mixHex(col, '#2A0F1C', 0.3);
    c.lineCap = 'round'; c.lineJoin = 'round';
    function thick(path, w) {
      c.strokeStyle = edge; c.lineWidth = w + 3; path(); c.stroke();
      c.strokeStyle = lo; c.lineWidth = w; path(); c.stroke();
      c.save(); c.translate(-0.5, -0.9); c.strokeStyle = col; c.lineWidth = w * 0.8; path(); c.stroke(); c.restore();
      c.save(); c.translate(-1, -1.7); c.strokeStyle = hi; c.lineWidth = w * 0.26; path(); c.stroke(); c.restore();
    }
    function blob(path, top, bot) {
      var hgt = bot - top;
      path(); c.fillStyle = col; c.fill();
      c.save(); path(); c.clip();
      c.fillStyle = lo; c.fillRect(-24, bot - hgt * 0.3, 48, hgt * 0.4);
      c.fillStyle = hi; c.fillRect(-24, top + hgt * 0.13, 48, hgt * 0.17);
      c.restore();
      path(); c.strokeStyle = edge; c.lineWidth = 1.6; c.stroke();
    }
    switch (id) {
      case 'bifido':
        thick(function () {
          c.beginPath(); c.moveTo(0, 1); c.lineTo(-8, -8); c.moveTo(0, 1); c.lineTo(8, -8);
          c.moveTo(0, 1); c.lineTo(0, 11);
        }, 8);
        eyes(c, 0, 1.2, mood, 0.9);
        break;
      case 'bromii':
        blob(function () {
          c.beginPath(); c.arc(-6.5, 0, 7.2, 0.25 * Math.PI, 1.75 * Math.PI);
          c.arc(6.5, 0, 7.2, 1.25 * Math.PI, 0.75 * Math.PI); c.closePath();
        }, -7.2, 7.2);
        c.strokeStyle = edge; c.lineWidth = 1.1; c.beginPath(); c.moveTo(0, -4.4); c.lineTo(0, -2.2); c.moveTo(0, 2.6); c.lineTo(0, 4.4); c.stroke();
        eyes(c, 0, 0.2, mood, 0.95);
        break;
      case 'bacteroides':
        blob(function () { rr(c, -13, -7, 26, 14, 7); }, -7, 7);
        eyes(c, 0, 0.2, mood, 1);
        break;
      case 'roseburia':
        // a curved rod that swims: three flagella trail behind
        c.strokeStyle = edge; c.lineWidth = 1.3;
        c.beginPath(); c.moveTo(-11, 0); c.bezierCurveTo(-14, -4, -16, 2, -19.5, -2);
        c.moveTo(-11, 2); c.bezierCurveTo(-14.5, 6, -16.5, 1, -19.5, 4.5);
        c.moveTo(-10.5, 3.5); c.bezierCurveTo(-13, 9, -15.5, 6, -17.5, 9.5); c.stroke();
        thick(function () { c.beginPath(); c.moveTo(-10, 2); c.quadraticCurveTo(0, -7, 11, 2); }, 8.5);
        eyes(c, 2.5, -1.6, mood, 0.9);
        break;
      case 'faecali':
        blob(function () { rr(c, -15, -4.8, 30, 9.6, 4.8); }, -4.8, 4.8);
        eyes(c, 0, 0, mood, 0.85);
        break;
      case 'akk':
        // lives in mucus: a faint capsule around an oval cell
        c.beginPath(); c.ellipse(0, 0, 12, 10, 0, 0, TAU); c.fillStyle = rgba(col, 0.22); c.fill();
        blob(function () { c.beginPath(); c.ellipse(0, 0, 9.5, 7.5, 0, 0, TAU); }, -7.5, 7.5);
        eyes(c, 0, 0.1, mood, 0.95);
        break;
      case 'lacto':
        blob(function () { rr(c, -15.5, -4.5, 14.5, 9, 4.5); }, -4.5, 4.5);
        blob(function () { rr(c, 0, -4.5, 15.5, 9, 4.5); }, -4.5, 4.5);
        eyes(c, 7.7, 0, mood, 0.8);
        break;
      case 'bilophila':
        thick(function () { c.beginPath(); c.moveTo(-7, -4); c.quadraticCurveTo(3, -7, 7, 5); }, 9.5);
        eyes(c, 0.6, -2.2, mood, 0.9);
        break;
    }
  }

  /* ---------- food bits floating in the gut ---------- */
  function bit(c, k, color, s) {
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.fillStyle = color; c.strokeStyle = color;
    switch (k) {
      case 'fructan':
        for (var i = 0; i < 4; i++) { c.beginPath(); c.arc((i - 1.5) * 3.2 * s, Math.sin(i * 1.7) * 1.4 * s, 1.8 * s, 0, TAU); c.fill(); }
        break;
      case 'starch':
        c.beginPath();
        for (var j = 0; j < 6; j++) c.lineTo(Math.cos(j * TAU / 6) * 3.6 * s, Math.sin(j * TAU / 6) * 3.6 * s);
        c.closePath(); c.fill();
        break;
      case 'pectin':
        c.lineWidth = 1.9 * s; c.beginPath(); c.moveTo(-5 * s, 0);
        c.bezierCurveTo(-3 * s, -4 * s, -1 * s, 4 * s, 1 * s, 0); c.bezierCurveTo(2.5 * s, -3 * s, 4 * s, 2 * s, 5.5 * s, -1 * s);
        c.stroke();
        break;
      case 'glucan':
        c.lineWidth = 1.9 * s; c.beginPath(); c.moveTo(-5 * s, 2 * s); c.lineTo(-2 * s, -2 * s); c.lineTo(1 * s, 2 * s); c.lineTo(4.5 * s, -2 * s);
        c.stroke();
        break;
      case 'poly':
        c.beginPath(); c.arc(-1.8 * s, 0, 2 * s, 0, TAU); c.arc(1.8 * s, 0.6 * s, 2 * s, 0, TAU); c.fill();
        break;
      case 'live':
        rr(c, -3.4 * s, -1.5 * s, 6.8 * s, 3 * s, 1.5 * s); c.fill();
        break;
      case 'fat':
        c.beginPath(); c.arc(0, 0, 3.3 * s, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(-1 * s, -1.1 * s, 1 * s, 0, TAU); c.fill();
        break;
      case 'sugar':
        c.fillRect(-2.3 * s, -2.3 * s, 4.6 * s, 4.6 * s);
        break;
    }
  }

  /* ---------- the runner. Feet at (0,0), up is negative y. ---------- */
  function limb(c, x, y, a1, l1, a2, l2, w, col) {
    var kx = x + Math.sin(a1) * l1, ky = y + Math.cos(a1) * l1;
    var fx = kx + Math.sin(a2) * l2, fy = ky + Math.cos(a2) * l2;
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = OUT; c.lineWidth = w + 2.4;
    c.beginPath(); c.moveTo(x, y); c.lineTo(kx, ky); c.lineTo(fx, fy); c.stroke();
    c.strokeStyle = col; c.lineWidth = w;
    c.beginPath(); c.moveTo(x, y); c.lineTo(kx, ky); c.lineTo(fx, fy); c.stroke();
    return [fx, fy, a2];
  }
  function shoe(c, f) {
    c.save(); c.translate(f[0], f[1]); c.rotate(-f[2] * 0.6);
    rr(c, -3.5, -3, 10.5, 6, 3); fs(c, '#FF6B5E', 1.4);
    c.fillStyle = '#FFFFFF'; c.fillRect(-2, 1.6, 8, 1.3);
    c.restore();
  }

  function runner(c, o) {
    var h = clamp(o.health, 0, 1), sick = 1 - h;
    var skin = mix('#F2BE94', '#C5CCA4', clamp((0.5 - h) / 0.42, 0, 1));
    var ph = o.phase;
    var air = o.air;
    var rest = air ? 0 : clamp(o.rest || 0, 0, 1); // 1 = standing still for the night
    var bounce = air ? 0 : Math.abs(Math.sin(ph)) * (1.8 + 2.2 * h) * (1 - rest);
    var hipY = -23 - bounce, hipX = 0;
    var amp = 0.62 + 0.3 * h;
    var s1 = Math.sin(ph), s2 = -s1;
    var a1, b1, a2, b2;
    if (air) {
      var up = o.vy > 0 ? 1 : 0;
      a1 = up ? 0.95 : 0.5; b1 = up ? -0.5 : 0.1;
      a2 = up ? -0.5 : -0.25; b2 = up ? -1.3 : -0.7;
    } else {
      a1 = s1 * amp; b1 = a1 - (0.25 + 0.95 * Math.max(0, -Math.cos(ph)));
      a2 = s2 * amp; b2 = a2 - (0.25 + 0.95 * Math.max(0, Math.cos(ph)));
    }
    if (rest > 0) {
      // standing: legs nearly straight, feet a little apart
      a1 += (0.08 - a1) * rest; b1 += (0.02 - b1) * rest;
      a2 += (-0.08 - a2) * rest; b2 += (-0.12 - b2) * rest;
    }
    var lean = (0.12 + 0.16 * sick) * (1 - 0.8 * rest);
    var pants = '#4B5A94';

    // far leg
    var f2 = limb(c, hipX, hipY, a2, 11.5, b2, 12, 5.6, mixHex(pants, '#1b1030', 0.25));
    shoe(c, f2);

    c.save();
    c.translate(hipX, hipY); c.rotate(lean);
    // far arm
    var armA = air ? -1.9 : s1 * 0.9 * (1 - rest) + 0.18 * rest;
    var fa = limb(c, 1, -20, armA, 8, armA + 1.25 - 0.85 * rest, 8, 4.6, '#DCE3F1');
    c.beginPath(); c.arc(fa[0], fa[1], 2.6, 0, TAU); fs(c, skin, 1.2);
    // coat tail
    var flap = air ? -5 : Math.sin(ph * 2) * 2 * (1 - rest);
    c.beginPath(); c.moveTo(-7.5, -16); c.quadraticCurveTo(-13, -4, -15, 5 + flap);
    c.lineTo(-3, 3); c.lineTo(4, -4); c.closePath(); fs(c, '#F2F5FB');
    // torso
    rr(c, -8, -27, 16, 29, 7.5); fs(c, '#FFFFFF');
    c.strokeStyle = '#D5DCEB'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(5, -24); c.lineTo(5, -1); c.stroke();
    // collar
    poly(c, [1, -27, 7.5, -27, 7, -20]); c.fillStyle = '#2BB39B'; c.fill();
    // gut window
    var gcol = mix('#FF5A5A', '#58E3A3', h);
    c.beginPath(); c.arc(1.5, -9, 5.4, 0, TAU);
    c.fillStyle = '#2A1B3D'; c.fill();
    c.beginPath(); c.arc(1.5, -9, 3.6 + 0.5 * Math.sin(o.t * 4), 0, TAU); c.fillStyle = gcol; c.fill();
    c.beginPath(); c.arc(1.5, -9, 5.4, 0, TAU); c.strokeStyle = '#FFC857'; c.lineWidth = 1.6; c.stroke();

    // head
    var hx = 2 + sick * 2.5, hy = -38 + sick * 2.5;
    c.beginPath(); c.arc(hx, hy, 11.5, 0, TAU); fs(c, skin);
    // hair
    c.beginPath(); c.moveTo(hx + 9.5, hy - 6.5);
    c.bezierCurveTo(hx + 6, hy - 16, hx - 13, hy - 15, hx - 12, hy - 1);
    c.quadraticCurveTo(hx - 12.5, hy + 5, hx - 9, hy + 6);
    c.quadraticCurveTo(hx - 7, hy - 4, hx + 1, hy - 6.5);
    c.quadraticCurveTo(hx + 6, hy - 5, hx + 9.5, hy - 6.5); c.closePath(); fs(c, '#4A2F3C', 1.4);
    // pony tail
    var tail = air ? -4 : Math.sin(ph * 2 + 1) * 2.5 * (1 - rest);
    c.beginPath(); c.moveTo(hx - 11, hy - 3); c.quadraticCurveTo(hx - 19, hy - 4 + tail, hx - 18, hy + 6 + tail);
    c.quadraticCurveTo(hx - 13, hy + 3, hx - 10, hy + 3); c.closePath(); fs(c, '#4A2F3C', 1.4);
    // face
    c.fillStyle = '#231338';
    if (o.blink) { c.fillRect(hx + 4, hy - 1.3, 4, 1.4); }
    else { c.beginPath(); c.ellipse(hx + 6, hy - 1, 1.6, h < 0.3 ? 1.2 : 2.1, 0, 0, TAU); c.fill(); }
    if (h > 0.5) {
      c.fillStyle = 'rgba(255,120,140,' + (0.25 + 0.35 * (h - 0.5)) + ')';
      c.beginPath(); c.ellipse(hx + 3, hy + 3.6, 3, 2, 0, 0, TAU); c.fill();
    }
    c.strokeStyle = '#231338'; c.lineWidth = 1.4; c.lineCap = 'round';
    c.beginPath();
    if (h > 0.62) c.arc(hx + 6.5, hy + 2.6, 3, 0.2 * Math.PI, 0.85 * Math.PI);
    else if (h > 0.35) { c.moveTo(hx + 5, hy + 5); c.lineTo(hx + 9, hy + 5); }
    else c.arc(hx + 7, hy + 8, 3, 1.2 * Math.PI, 1.8 * Math.PI);
    c.stroke();
    if (h < 0.35) {
      c.strokeStyle = '#231338'; c.lineWidth = 1.3;
      c.beginPath(); c.moveTo(hx + 3, hy - 5.5); c.lineTo(hx + 8, hy - 4); c.stroke();
    }

    // near arm
    var armB = air ? 2.4 : s2 * 0.9 * (1 - rest) + 0.04 * rest;
    var na = limb(c, 0, -20, armB, 8, armB + 1.25 - 0.85 * rest, 8, 4.8, '#FFFFFF');
    c.beginPath(); c.arc(na[0], na[1], 2.8, 0, TAU); fs(c, skin, 1.2);
    c.restore();

    // near leg
    var f1 = limb(c, hipX, hipY, a1, 11.5, b1, 12, 5.8, pants);
    shoe(c, f1);

    // sweat or sparkles
    if (h < 0.38) {
      c.fillStyle = '#7FD3FF';
      for (var i = 0; i < 3; i++) {
        var tt = (o.t * 1.3 + i * 0.37) % 1;
        c.globalAlpha = 1 - tt;
        c.beginPath(); c.ellipse(-8 - tt * 16, -62 + i * 7 + tt * 9, 1.6, 2.4, 0.6, 0, TAU); c.fill();
      }
      c.globalAlpha = 1;
    } else if (h > 0.82) {
      for (var j = 0; j < 3; j++) {
        var u = (o.t * 0.9 + j * 0.33) % 1;
        star(c, -14 + j * 15 + Math.sin(j * 9) * 4, -70 + j * 9 - u * 10, 3.2 * Math.sin(u * Math.PI), '#FFE27A');
      }
    }
  }

  function star(c, x, y, r, col) {
    if (r <= 0.2) return;
    c.fillStyle = col; c.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4, rad = i % 2 ? r * 0.38 : r;
      c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    c.closePath(); c.fill();
  }

  /* ---------- scenery ---------- */
  function palm(c, x, y, h, sway, trunk, leaf) {
    c.lineCap = 'round';
    c.strokeStyle = trunk; c.lineWidth = 4.2;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 5, y - h * 0.55, x + sway * 3, y - h); c.stroke();
    var tx = x + sway * 3, ty = y - h;
    c.strokeStyle = leaf; c.lineWidth = 3.4;
    for (var i = 0; i < 7; i++) {
      var a = -Math.PI * 0.08 - i * Math.PI * 0.14 + sway * 0.05;
      var L = 17 + (i % 3) * 3;
      c.beginPath(); c.moveTo(tx, ty);
      c.quadraticCurveTo(tx + Math.cos(a) * L * 0.7, ty + Math.sin(a) * L * 0.9 - 4, tx + Math.cos(a) * L, ty + Math.sin(a) * L * 0.5 + 6);
      c.stroke();
    }
  }
  function cloud(c, x, y, s, col) {
    c.fillStyle = col;
    c.beginPath();
    c.arc(x, y, 9 * s, 0, TAU); c.arc(x + 11 * s, y - 4 * s, 11 * s, 0, TAU);
    c.arc(x + 24 * s, y, 9 * s, 0, TAU); c.rect(x, y, 24 * s, 9 * s);
    c.fill();
    rr(c, x - 9 * s, y, 42 * s, 9 * s, 4.5 * s); c.fill();
  }

  // Scenery is flat cut-outs in one tone, with lighter detail. Baseline is y = 0.
  // A round hall with slender columns under a low tent roof.
  function hall(c, x, col, lite) {
    var w = 112, h = 28, i;
    c.fillStyle = col;
    c.fillRect(x - w / 2 - 7, -4, w + 14, 4);
    c.fillRect(x - w / 2, -4 - h, w, h);
    c.beginPath(); c.moveTo(x - w / 2 - 9, -4 - h);
    c.quadraticCurveTo(x - w * 0.22, -4 - h - 9, x, -4 - h - 27);
    c.quadraticCurveTo(x + w * 0.22, -4 - h - 9, x + w / 2 + 9, -4 - h); c.closePath(); c.fill();
    c.fillRect(x - 1.1, -4 - h - 35, 2.2, 9);
    c.fillStyle = lite;
    for (i = -7; i <= 7; i++) c.fillRect(x + i * (w / 15.4) - 1.6, -4 - h + 5, 3.2, h - 6);
    c.fillStyle = col; c.fillRect(x - w / 2, -4 - h + 2.5, w, 3);
  }
  // A covered walk with round arches.
  function arcade(c, x, col, lite, n) {
    var pitch = 15, h = 25, i;
    c.fillStyle = col; c.fillRect(x, -h, n * pitch + 5, h); c.fillRect(x - 2.5, -h - 3, n * pitch + 10, 3.5);
    c.fillStyle = lite;
    for (i = 0; i < n; i++) {
      var ax = x + 4.5 + i * pitch;
      c.beginPath(); c.moveTo(ax, 0); c.lineTo(ax, -12); c.arc(ax + 4.6, -12, 4.6, Math.PI, 0); c.lineTo(ax + 9.2, 0); c.closePath(); c.fill();
    }
  }
  // A tall slab with vertical fins.
  function tower(c, x, col, lite) {
    c.fillStyle = col; c.fillRect(x, -72, 23, 72); c.fillRect(x - 2, -75, 27, 3.4);
    c.fillStyle = lite;
    for (var i = 0; i < 5; i++) c.fillRect(x + 2.8 + i * 4, -68, 1.5, 60);
  }
  function oak(c, x, sc, col) {
    c.fillStyle = col; c.fillRect(x - 1.6 * sc, -15 * sc, 3.2 * sc, 15 * sc);
    [[-7, -17, 9], [6.5, -18, 10], [0, -25, 10]].forEach(function (k) { c.beginPath(); c.arc(x + k[0] * sc, k[1] * sc, k[2] * sc, 0, TAU); c.fill(); });
  }
  // The tall thin palm of a Pasadena street: long trunk, small crown.
  function slimPalm(c, x, h, sway, col) {
    c.strokeStyle = col; c.lineCap = 'round'; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(x, 0); c.quadraticCurveTo(x + 2.5, -h * 0.5, x + sway, -h); c.stroke();
    c.lineWidth = 2;
    for (var i = 0; i < 7; i++) {
      var a = -Math.PI * 0.5 + (i - 3) * 0.5, tx = x + sway, ty = -h;
      c.beginPath(); c.moveTo(tx, ty);
      c.quadraticCurveTo(tx + Math.cos(a) * 8, ty + Math.sin(a) * 8 - 2, tx + Math.cos(a) * 13.5, ty + Math.sin(a) * 9 + 5.5); c.stroke();
    }
  }
  function cloudBand(c, x, y, w, col) {
    c.fillStyle = col;
    rr(c, x, y, w, 7.5, 3.75); c.fill();
    rr(c, x + w * 0.2, y - 6, w * 0.5, 7.5, 3.75); c.fill();
    rr(c, x + w * 0.42, y + 6, w * 0.46, 6.5, 3.25); c.fill();
  }
  // A fork and knife for the HUD: how full you are.
  function stomach(c, x, y, sc, col) {
    c.save(); c.translate(x, y); c.scale(sc, sc);
    c.strokeStyle = col; c.fillStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(-3.4, 6.6); c.lineTo(-3.4, -0.6);
    c.moveTo(-5.7, -6.4); c.lineTo(-5.7, -2.2); c.quadraticCurveTo(-5.7, -0.4, -3.4, -0.4); c.quadraticCurveTo(-1.1, -0.4, -1.1, -2.2); c.lineTo(-1.1, -6.4);
    c.moveTo(-3.4, -6.4); c.lineTo(-3.4, -1.4); c.stroke();
    c.beginPath(); c.moveTo(3.4, 6.6); c.lineTo(3.4, 0.4); c.stroke();
    c.beginPath(); c.moveTo(2.7, 0.6); c.lineTo(2.7, -6.6); c.quadraticCurveTo(6.4, -4.4, 5.8, 0.6); c.closePath(); c.fill();
    c.restore();
  }

  function sprite(size, scale, draw) {
    var cv = document.createElement('canvas');
    cv.width = cv.height = Math.max(2, Math.ceil(size * scale));
    var c = cv.getContext('2d');
    c.scale(scale, scale); c.translate(size / 2, size / 2);
    draw(c);
    return cv;
  }

  root.GutArt = {
    food: food, microbe: microbe, bit: bit, runner: runner, star: star, palm: palm, cloud: cloud,
    hall: hall, arcade: arcade, tower: tower, oak: oak, slimPalm: slimPalm, cloudBand: cloudBand, stomach: stomach,
    sprite: sprite, rr: rr, mix: mix, mixHex: mixHex, rgba: rgba, clamp: clamp, OUT: OUT
  };
})(window);
