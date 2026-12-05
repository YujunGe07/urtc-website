/* Stanford URTC: custom cursor (mouse only).
   A small white dot trails the pointer, and every control is a shape it can be absorbed into, like a drop of water.
   As the dot comes near a button, the button draws it in: the dot is pulled toward the button's edge and stretches
   toward it, and the button leans out to meet it. On contact the dot flattens against the button's border and
   disappears into it, and the button gulps; inside, the button leans after the pointer. Pull far enough past the
   edge and the drop re-forms at the border and breaks free as the button springs back. Links inside running text simply take the dot and go bold.
   Touch and pen keep their own behaviour; with JS off the normal cursor stays (CSS keys off .has-cursor). */
(function () {
  "use strict";
  if (!window.matchMedia || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var SEL = "a[href], button, summary, label[for], select";
  var SHAPED = ".btn, body > header nav a, body > footer ul a, .arrow-link, .link-pill, summary";   // the controls with a shape
  var EASE = 0.28;     // how quickly the dot catches up with the pointer, per frame
  var REACH = 64;      // how near the dot comes before a button starts drawing it in (px)
  var BREAK = 24;      // how far past a button's edge the pointer can pull before the drop breaks free (px)
  var SPRING = "transform .55s cubic-bezier(.3, 1.6, .5, 1)";

  var el = document.createElement("div");
  el.className = "cursor";
  el.setAttribute("aria-hidden", "true");
  var blob = document.createElement("span");
  blob.className = "cursor-blob";
  el.appendChild(blob);
  document.body.appendChild(el);
  document.documentElement.classList.add("has-cursor");
  var shapes = Array.prototype.slice.call(document.querySelectorAll(SHAPED));

  var x = -100, y = -100, tx = -100, ty = -100, px = -100, py = -100, raf = 0;
  var host = null, near = null, mover = null, still = false;
  var nx = 0, ny = 0, tnx = 0, tny = 0;   // how far the moving control leans: now, and where it's heading
  var st = 1, ts = 1, ang = 0;            // the drop's stretch toward a button: now, target, and direction

  function clamp(v, a) { return v < -a ? -a : v > a ? a : v; }
  // The point on r's border nearest (px, py), and the direction pointing into r there
  function border(r, px, py) {
    var cx = Math.max(r.l, Math.min(px, r.l + r.w)), cy = Math.max(r.t, Math.min(py, r.t + r.h));
    var d = [cx - r.l, r.l + r.w - cx, cy - r.t, r.t + r.h - cy], m = Math.min.apply(null, d);
    if (m === d[0]) return [r.l, cy, 0];
    if (m === d[1]) return [r.l + r.w, cy, Math.PI];
    if (m === d[2]) return [cx, r.t, Math.PI / 2];
    return [cx, r.t + r.h, -Math.PI / 2];
  }
  function rest(t) {   // where an element sits without our lean
    var r = t.getBoundingClientRect(), mx = t === mover ? nx : 0, my = t === mover ? ny : 0;
    return { l: r.left - mx, t: r.top - my, w: r.width, h: r.height };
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
    el.classList.add("is-absorbed");   // the drop fades into the border it has flattened against
    if (shaped && !reduce) { t.classList.remove("is-gulp"); void t.offsetWidth; t.classList.add("is-gulp"); }
  }
  function release() {
    var t = host;
    host = null;
    t.classList.remove("is-absorbed", "is-absorbed-text", "is-gulp");
    if (t === mover) { letGo(t); mover = null; }
    el.classList.remove("is-absorbed");   // and the drop re-forms at the border and springs back out
  }

  // Work out where the drop, its stretch and the leaning control should head for the pointer at px, py
  function update() {
    var hit = document.elementFromPoint(px, py), t = hit && hit.closest ? hit.closest(SEL) : null;
    if (host && t && t !== host) release();   // straight onto a neighbouring control: hand over at once
    tx = px; ty = py; ts = 1; tnx = tny = 0;
    if (host) {
      var r = rest(host), cx = r.l + r.w / 2, cy = r.t + r.h / 2;
      var outX = Math.max(r.l - px, 0, px - r.l - r.w), outY = Math.max(r.t - py, 0, py - r.t - r.h);
      if (!host.isConnected || Math.sqrt(outX * outX + outY * outY) > BREAK) release();
      else {
        if (!still) {
          tnx = clamp((px - cx) * (r.w > 360 ? 0.02 : 0.12), 6);   // wide rows barely move sideways
          tny = clamp((py - cy) * 0.18, 4);
        }
        // the drop stays flattened against the nearest stretch of border, so it can break free from there
        var e = border(r, px, py);
        tx = e[0] + nx; ty = e[1] + ny; ang = e[2]; ts = reduce ? 1 : 0.15;
        return;
      }
    }
    if (t) { absorb(t); update(); return; }
    if (reduce) return;

    // Nothing under the pointer: is a button near enough to draw the drop in?
    var best = null, bd = REACH, ex = 0, ey = 0, vh = window.innerHeight;
    for (var i = 0; i < shapes.length; i++) {
      var s = shapes[i], q = rest(s);
      if (!q.w || q.t > vh + REACH || q.t + q.h < -REACH) continue;
      var qx = Math.max(q.l, Math.min(px, q.l + q.w)), qy = Math.max(q.t, Math.min(py, q.t + q.h));
      var d = Math.sqrt((px - qx) * (px - qx) + (py - qy) * (py - qy));
      if (d < bd) { bd = d; best = s; ex = qx; ey = qy; }
    }
    if (best !== near) { near = best; if (best) grab(best); else { letGo(mover); mover = null; } }
    if (!near) return;
    var k = 1 - bd / REACH;
    k = k * k * (3 - 2 * k);
    var b = rest(near), dx = px - (b.l + b.w / 2), dy = py - (b.t + b.h / 2), dl = Math.sqrt(dx * dx + dy * dy) || 1;
    tx = px + (ex - px) * 0.45 * k;        // the drop is pulled toward the button's edge
    ty = py + (ey - py) * 0.45 * k;
    ang = Math.atan2(ey - py, ex - px);    // and stretches toward it
    ts = 1 + 1.1 * k;
    tnx = dx / dl * 5 * k;                 // while the button leans out to meet it
    tny = dy / dl * 3 * k;
  }

  function frame() {
    var k = reduce ? 1 : EASE;
    x += (tx - x) * k; y += (ty - y) * k;
    st += (ts - st) * (reduce ? 1 : 0.3);
    el.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0)";
    // stretched along the pull and thinned across it, keeping its volume like a drop
    blob.style.transform = "translate(-50%, -50%) rotate(" + ang.toFixed(3) + "rad) scale(" + st.toFixed(3) + "," + (1 / Math.sqrt(st)).toFixed(3) + ")";
    if (mover) {
      nx += (tnx - nx) * k; ny += (tny - ny) * k;
      mover.style.transform = Math.abs(nx) + Math.abs(ny) > 0.01 ? "translate(" + nx.toFixed(2) + "px," + ny.toFixed(2) + "px)" : "";
    }
    var busy = Math.abs(tx - x) + Math.abs(ty - y) + Math.abs(tnx - nx) + Math.abs(tny - ny) > 0.3 || Math.abs(ts - st) > 0.005;
    raf = busy ? requestAnimationFrame(frame) : 0;
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }

  addEventListener("pointermove", function (e) {
    if (e.pointerType && e.pointerType !== "mouse") return;
    px = e.clientX; py = e.clientY;
    if (x < -50) { x = tx = px; y = ty = py; }   // appear under the pointer, don't sweep in from the corner
    el.classList.add("is-on");
    update();
    kick();
  }, { passive: true });
  // Scrolling moves the page under a still pointer: absorb into, or break free of, whatever is now under it
  addEventListener("scroll", function () { if (px > -50) { update(); kick(); } }, { passive: true });

  addEventListener("pointerdown", function () { el.classList.add("is-down"); });
  addEventListener("pointerup", function () { el.classList.remove("is-down"); });
  document.documentElement.addEventListener("mouseleave", function () {
    el.classList.remove("is-on");
    if (host) release();
    near = null; letGo(mover); mover = null;
  });
})();
