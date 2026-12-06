/* Stanford URTC: custom cursor (mouse only).
   A small white drop trails the pointer, and every control is a shape it can be absorbed into, like water.
   The drop and the controls' borders are drawn as liquid (metaballs): as the drop nears a button, a bead swells
   out of the button's border toward it and the two join with a smooth neck, the way two droplets meet. On contact
   the drop slides through the border and the button gulps; inside, the drop carries on as a soft light under the
   button's surface, so you can still see where you're pointing, and the button leans after it. Pull away and the drop draws back out through the border until the neck pinches off.
   Links inside running text simply take the drop and go bold.
   Touch and pen keep their own behaviour; with JS off the normal cursor stays (CSS keys off .has-cursor). */
(function () {
  "use strict";
  if (!window.matchMedia || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var SEL = "a[href], button, summary, label[for], select";
  var SHAPED = ".btn, body > header nav a, body > footer ul a, .link-pill, summary";   // the controls with a shape
  var EASE = 0.28;     // how quickly the drop catches up with the pointer, per frame
  var REACH = 56;      // how near the drop comes before a button's border reaches for it (px)
  var BREAK = 24;      // how far past a button's edge the pointer can pull before the drop draws back out (px)
  var DROP = 5;        // the drop's radius (px)
  var BEAD = 9;        // the largest the bead on a border grows (px)
  var GLOW = 20;       // inside a control the drop becomes a soft light this wide (radius, px)
  var SPRING = "transform .55s cubic-bezier(.3, 1.6, .5, 1)";

  // The drop is drawn in a small canvas that travels with it, big enough to reach a nearby border
  var S = 2 * (REACH + 28), DPR = Math.min(2, window.devicePixelRatio || 1);
  var el = document.createElement("div");
  el.className = "cursor";
  el.setAttribute("aria-hidden", "true");
  var cv = document.createElement("canvas");
  cv.className = "cursor-drop";
  cv.width = cv.height = Math.round(S * DPR);
  cv.style.width = cv.style.height = S + "px";
  cv.style.left = cv.style.top = -S / 2 + "px";
  el.appendChild(cv);
  document.body.appendChild(el);
  document.documentElement.classList.add("has-cursor");
  var g = cv.getContext("2d");
  var shapes = Array.prototype.slice.call(document.querySelectorAll(SHAPED));

  var x = -100, y = -100, tx = -100, ty = -100, px = -100, py = -100, raf = 0;
  var host = null, near = null, mover = null, still = false, down = false, arriving = false;
  var nx = 0, ny = 0, tnx = 0, tny = 0;   // how far the moving control leans: now, and where it's heading
  var r0 = DROP, r0t = DROP, r1 = 0, r1t = 0;   // the drop's and the bead's radius: now and target
  var bead = null, edge = null;           // the shape the bead sits on ({l, t, w, h, rad}), and the bead's place on it
  var gx = -100, gy = -100, ga = 0, gat = 0, lit = null;   // the light inside a control: where, how bright (now and target), and which control

  function clamp(v, a) { return v < -a ? -a : v > a ? a : v; }
  function sm(a, b, v) { var t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }
  var radii = new WeakMap();
  function shape(t) {  // where a control sits (with its lean), and its corner radius
    var r = t.getBoundingClientRect(), rad = radii.get(t);
    if (rad == null) { rad = parseFloat(getComputedStyle(t).borderTopLeftRadius) || 0; radii.set(t, rad); }
    return { l: r.left, t: r.top, w: r.width, h: r.height, rad: Math.min(rad, r.width / 2, r.height / 2) };
  }
  function rest(t) {   // the same, without our lean
    var s = shape(t);
    if (t === mover) { s.l -= nx; s.t -= ny; }
    return s;
  }
  // Signed distance from (qx, qy) to a rounded rectangle (negative inside)
  function sd(s, qx, qy) {
    var hx = s.w / 2 - s.rad, hy = s.h / 2 - s.rad;
    var dx = Math.abs(qx - s.l - s.w / 2) - hx, dy = Math.abs(qy - s.t - s.h / 2) - hy;
    var ox = Math.max(dx, 0), oy = Math.max(dy, 0);
    return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(dx, dy), 0) - s.rad;
  }
  // The point on a rounded rectangle's border nearest (qx, qy), and the outward normal there
  function border(s, qx, qy) {
    var cx = s.l + s.w / 2, cy = s.t + s.h / 2, hx = s.w / 2 - s.rad, hy = s.h / 2 - s.rad;
    var ix = Math.max(-hx, Math.min(hx, qx - cx)), iy = Math.max(-hy, Math.min(hy, qy - cy));
    var dx = qx - cx - ix, dy = qy - cy - iy, d = Math.sqrt(dx * dx + dy * dy);
    if (d > 0.01) return [cx + ix + dx / d * s.rad, cy + iy + dy / d * s.rad, dx / d, dy / d];
    // deep inside: straight out through the nearest flat side
    if (s.w / 2 - Math.abs(qx - cx) < s.h / 2 - Math.abs(qy - cy)) { var sx = qx < cx ? -1 : 1; return [cx + sx * s.w / 2, qy, sx, 0]; }
    var sy = qy < cy ? -1 : 1;
    return [qx, cy + sy * s.h / 2, 0, sy];
  }
  function letGo(t) {  // spring an element back into place
    if (!t) return;
    t.style.transition = reduce ? "" : SPRING;
    t.style.transform = "";
    setTimeout(function () { if (t !== mover) t.style.transition = ""; }, 600);
  }
  function grab(t) {   // this element is the one that leans now
    if (mover === t) return;
    letGo(mover);
    mover = t; nx = ny = tnx = tny = 0;
    t.style.transition = "none";
  }

  function absorb(t) {
    host = t; near = null;
    var shaped = t.matches(SHAPED);
    still = reduce || !shaped || getComputedStyle(t).display === "inline";
    if (still) { letGo(mover); mover = null; } else grab(t);
    t.classList.add(shaped ? "is-absorbed" : "is-absorbed-text");
    if (shaped && !reduce && !arriving) { t.classList.remove("is-gulp"); void t.offsetWidth; t.classList.add("is-gulp"); }
  }
  function release() {
    var t = host;
    host = null;
    t.classList.remove("is-absorbed", "is-absorbed-text", "is-gulp");
    if (t === mover) { letGo(t); mover = null; }
  }

  // Decide where the drop, the bead and the leaning control should head for the pointer at px, py
  function update() {
    var hit = document.elementFromPoint(px, py), t = hit && hit.closest ? hit.closest(SEL) : null;
    if (host && t && t !== host) release();   // straight onto a neighbouring control: hand over at once
    tx = px; ty = py; r0t = down ? DROP * 0.8 : DROP; r1t = 0; tnx = tny = 0; gat = 0;
    if (host) {
      var r = rest(host);
      var outX = Math.max(r.l - px, 0, px - r.l - r.w), outY = Math.max(r.t - py, 0, py - r.t - r.h);
      if (!host.isConnected || Math.sqrt(outX * outX + outY * outY) > BREAK) release();
      else {
        gat = down ? 0.7 : 1; lit = host;
        if (!still) {
          tnx = clamp((px - r.l - r.w / 2) * (r.w > 360 ? 0.02 : 0.12), 6);   // wide rows barely move sideways
          tny = clamp((py - r.t - r.h / 2) * 0.18, 4);
        }
        if (host.matches(SHAPED)) {   // the drop slips through the nearest stretch of border and is gone
          bead = shape(host);
          edge = border(bead, px, py);
          tx = edge[0] - edge[2] * (DROP + 5);
          ty = edge[1] - edge[3] * (DROP + 5);
        } else { r0t = 0; bead = null; }   // a link in running text just takes it
        return;
      }
    }
    if (t) { absorb(t); update(); return; }

    // Nothing under the pointer: is a button near enough for its border to reach for the drop?
    var best = null, bd = REACH, vh = window.innerHeight;
    for (var i = 0; i < shapes.length; i++) {
      var s = shapes[i], q = rest(s);
      if (!q.w || q.t > vh + REACH || q.t + q.h < -REACH) continue;
      var d = sd(q, px, py);
      if (d < bd) { bd = d; best = s; }
    }
    if (best !== near) { near = best; if (best && !reduce) grab(best); else { letGo(mover); mover = null; } }
    if (!near) return;
    var k = 1 - Math.max(0, bd) / REACH;
    bead = shape(near);
    edge = border(bead, px, py);
    r1t = BEAD * sm(0.5, 1, k);              // like real drops, the bead only rises when the drop is close, then they jump together
    var pull = 0.42 * sm(0.3, 1, k);
    tx = px + (edge[0] - px) * pull;         // and the drop is drawn toward it
    ty = py + (edge[1] - py) * pull;
    if (!reduce) { tnx = edge[2] * 3 * k; tny = edge[3] * 2 * k; }   // the button leans out to meet it
  }

  // The drop and the bead as one liquid: a metaball field, cut away inside the button so the drop vanishes into it
  function draw() {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    var balls = [[S / 2, S / 2, r0]];
    if (bead && r1 > 0.15) balls.push([edge[0] - x + S / 2, edge[1] - y + S / 2, r1]);
    var clip = bead ? { l: bead.l - x + S / 2, t: bead.t - y + S / 2, w: bead.w, h: bead.h, rad: bead.rad } : null;
    var x0 = S, y0 = S, x1 = 0, y1 = 0, i, b;
    for (i = 0; i < balls.length; i++) {
      b = balls[i];
      if (b[2] < 0.15) continue;
      x0 = Math.min(x0, b[0] - b[2] * 2.6); x1 = Math.max(x1, b[0] + b[2] * 2.6);
      y0 = Math.min(y0, b[1] - b[2] * 2.6); y1 = Math.max(y1, b[1] + b[2] * 2.6);
    }
    x0 = Math.max(0, Math.floor(x0 * DPR)); y0 = Math.max(0, Math.floor(y0 * DPR));
    x1 = Math.min(cv.width, Math.ceil(x1 * DPR)); y1 = Math.min(cv.height, Math.ceil(y1 * DPR));
    if (x1 <= x0 || y1 <= y0) { light(); return; }
    var w = x1 - x0, h = y1 - y0, img = g.createImageData(w, h), p = img.data, o = 0, n = balls.length;
    for (var j = 0; j < h; j++) {
      var qy = (y0 + j + 0.5) / DPR;
      for (var k = 0; k < w; k++, o += 4) {
        var qx = (x0 + k + 0.5) / DPR, f = 0;
        for (i = 0; i < n; i++) {
          b = balls[i];
          var dx = qx - b[0], dy = qy - b[1];
          f += b[2] * b[2] / (dx * dx + dy * dy + 0.01);
        }
        if (f < 0.4) continue;
        var core = sm(0.9, 1.1, f), a = core + (1 - core) * 0.22 * sm(0.4, 0.9, f);   // the drop, and a faint sheen around it
        if (clip) a *= sm(-0.7, 0.7, sd(clip, qx, qy));
        if (a <= 0) continue;
        p[o] = p[o + 1] = p[o + 2] = 255;
        p[o + 3] = a * 255;
      }
    }
    g.putImageData(img, x0, y0);
    light();
  }
  // The drop inside a control: a soft light under its surface that follows the pointer, kept inside the control's shape
  function light() {
    if (ga < 0.01) return;
    var cx = gx - x + S / 2, cy = gy - y + S / 2;
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.save();
    if (lit && lit.matches(SHAPED)) {   // still the control it was in while it fades on the way out
      var s = shape(lit);
      g.beginPath();
      if (g.roundRect) g.roundRect(s.l - x + S / 2, s.t - y + S / 2, s.w, s.h, s.rad); else g.rect(s.l - x + S / 2, s.t - y + S / 2, s.w, s.h);
      g.clip();
    }
    var gr = g.createRadialGradient(cx, cy, 0, cx, cy, GLOW);
    gr.addColorStop(0, "rgba(255,255,255," + 0.85 * ga + ")");   // a bright centre marks the exact spot
    gr.addColorStop(0.12, "rgba(255,255,255," + 0.66 * ga + ")");
    gr.addColorStop(0.35, "rgba(255,255,255," + 0.28 * ga + ")");
    gr.addColorStop(0.7, "rgba(255,255,255," + 0.08 * ga + ")");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(cx - GLOW, cy - GLOW, GLOW * 2, GLOW * 2);
    g.restore();
  }

  function frame() {
    var k = reduce ? 1 : EASE;
    x += (tx - x) * k; y += (ty - y) * k;
    r0 += (r0t - r0) * (reduce ? 1 : 0.25);
    r1 += (r1t - r1) * (reduce ? 1 : 0.2);
    if (ga < 0.01) { gx = px; gy = py; }   // the light starts right under the pointer
    gx += (px - gx) * k; gy += (py - gy) * k;
    ga += (gat - ga) * (reduce ? 1 : 0.18);
    if (r1 < 0.15 && r1t === 0 && !host) bead = null;
    el.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0)";
    if (mover) {
      nx += (tnx - nx) * k; ny += (tny - ny) * k;
      mover.style.transform = Math.abs(nx) + Math.abs(ny) > 0.01 ? "translate(" + nx.toFixed(2) + "px," + ny.toFixed(2) + "px)" : "";
    }
    if (bead && (host || near)) { bead = shape(host || near); edge = border(bead, host ? px : x, host ? py : y); }   // follow the lean
    draw();
    var busy = Math.abs(tx - x) + Math.abs(ty - y) + Math.abs(tnx - nx) + Math.abs(tny - ny) > 0.3 ||
      Math.abs(r0t - r0) > 0.05 || Math.abs(r1t - r1) > 0.05 || (bead && r1 > 0.15 && r1t === 0) ||
      Math.abs(gat - ga) > 0.01 || (ga > 0.01 && Math.abs(px - gx) + Math.abs(py - gy) > 0.3);
    raf = busy ? requestAnimationFrame(frame) : 0;
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }

  addEventListener("pointermove", function (e) {
    if (e.pointerType && e.pointerType !== "mouse") return;
    px = e.clientX; py = e.clientY;
    arriving = x < -50;   // first move on this page: the pointer may already sit on a button (the one just clicked)
    if (arriving) { x = tx = px; y = ty = py; }   // appear under the pointer, don't sweep in from the corner
    el.classList.add("is-on");
    update();
    if (arriving) { x = tx; y = ty; r0 = r0t; gx = px; gy = py; ga = gat; arriving = false; }   // already inside it: no gulp, no drop sinking in
    kick();
  }, { passive: true });
  // Scrolling moves the page under a still pointer: absorb into, or draw back out of, whatever is now under it
  addEventListener("scroll", function () { if (px > -50) { update(); kick(); } }, { passive: true });

  addEventListener("pointerdown", function () { down = true; update(); kick(); });
  addEventListener("pointerup", function () { down = false; update(); kick(); });
  document.documentElement.addEventListener("mouseleave", function () {
    el.classList.remove("is-on");
    if (host) release();
    gat = 0; near = null; letGo(mover); mover = null;
  });
})();
