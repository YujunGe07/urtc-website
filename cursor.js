/* Stanford URTC: custom cursor (mouse only).
   A small white dot trails the pointer. Over anything you can click it is absorbed into it, like a drop of
   water: into a button it sinks and disappears, over a text link it spreads into a soft pill, and the element
   leans a little toward the pointer as it moves. Pull the pointer far enough past the edge and it breaks free; the element springs
   back. Text links also go bold while the pointer is in them.
   Touch and pen keep their own behaviour; with JS off the normal cursor stays (CSS keys off .has-cursor). */
(function () {
  "use strict";
  if (!window.matchMedia || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var SEL = "a[href], button, summary, label[for], select";
  var EASE = 0.28;     // how quickly the dot catches up with the pointer, per frame
  var BREAK = 24;      // how far past an element's edge the pointer can pull before it breaks free (px)
  var SPRING = "transform .55s cubic-bezier(.3, 1.6, .5, 1)";

  var el = document.createElement("div");
  el.className = "cursor";
  el.setAttribute("aria-hidden", "true");
  var blob = document.createElement("span");
  blob.className = "cursor-blob";
  el.appendChild(blob);
  document.body.appendChild(el);
  document.documentElement.classList.add("has-cursor");

  var x = -100, y = -100, tx = -100, ty = -100, px = -100, py = -100, raf = 0;
  var host = null, still = false, nx = 0, ny = 0, tnx = 0, tny = 0;

  function clamp(v, a) { return v < -a ? -a : v > a ? a : v; }
  function filled(t) {   // a button with its own fill gets tinted; plain text gets a soft pill behind it
    var cs = getComputedStyle(t);
    return cs.backgroundImage !== "none" || !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor);
  }
  function rest(t) {     // where the element sits without our nudge
    var r = t.getBoundingClientRect();
    return { l: r.left - nx, t: r.top - ny, w: r.width, h: r.height };
  }

  function absorb(t) {
    host = t; nx = ny = tnx = tny = 0;
    t.style.transition = "none";
    still = getComputedStyle(t).display === "inline";   // transforms don't apply to inline boxes, so links in running text don't lean
    var r = rest(t), solid = filled(t);
    t.classList.add(solid ? "is-absorbed" : "is-absorbed-text");
    if (solid) { blob.style.width = blob.style.height = "0px"; return; }   // into a button the drop just sinks in: no highlight
    el.classList.add("is-absorbed");
    blob.style.width = r.w + 16 + "px";
    blob.style.height = r.h + 10 + "px";
    blob.style.borderRadius = "10px";
  }
  function release() {
    var t = host;
    host = null; nx = ny = tnx = tny = 0;
    t.classList.remove("is-absorbed", "is-absorbed-text");
    t.style.transition = reduce ? "" : SPRING;   // it springs back into place
    t.style.transform = "";
    setTimeout(function () { if (t !== host) t.style.transition = ""; }, 600);
    el.classList.remove("is-absorbed");
    blob.style.width = blob.style.height = blob.style.borderRadius = "";
  }

  // Work out where the dot (or highlight) should be for the pointer at px, py
  function update() {
    var hit = document.elementFromPoint(px, py), t = hit && hit.closest ? hit.closest(SEL) : null;
    if (host && t && t !== host) release();   // straight onto a neighbouring link: hand over at once
    if (host) {
      var r = rest(host), cx = r.l + r.w / 2, cy = r.t + r.h / 2, ox = px - cx, oy = py - cy;
      var outX = Math.max(r.l - px, 0, px - r.l - r.w), outY = Math.max(r.t - py, 0, py - r.t - r.h);
      if (!host.isConnected || Math.sqrt(outX * outX + outY * outY) > BREAK) release();
      else {
        if (!reduce && !still) {
          tnx = clamp(ox * (r.w > 360 ? 0.02 : 0.12), 6);   // wide rows barely move sideways
          tny = clamp(oy * 0.18, 4);
        }
        // the highlight sits on the element, stretched a little toward the pointer, like surface tension
        tx = cx + tnx * 1.5 + (ox < 0 ? -outX : outX) * 0.35;
        ty = cy + tny * 1.5 + (oy < 0 ? -outY : outY) * 0.35;
        return;
      }
    }
    tx = px; ty = py;
    if (t) { absorb(t); update(); }
  }

  function frame() {
    var k = reduce ? 1 : EASE;
    x += (tx - x) * k; y += (ty - y) * k;
    el.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0)";
    if (host) {
      nx += (tnx - nx) * k; ny += (tny - ny) * k;
      host.style.transform = nx || ny ? "translate(" + nx.toFixed(2) + "px," + ny.toFixed(2) + "px)" : "";
    }
    raf = Math.abs(tx - x) + Math.abs(ty - y) + Math.abs(tnx - nx) + Math.abs(tny - ny) > 0.3 ? requestAnimationFrame(frame) : 0;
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
  });
})();
