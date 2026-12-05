/* Stanford URTC: custom cursor (mouse only).
   A small white dot that trails the pointer. Over anything you can click it turns into a short label,
   decoding in like the ASCII art. The label is the element's data-cursor, or a word for the kind of link.
   Touch and pen keep their own behaviour; with JS off the normal cursor stays (CSS keys off .has-cursor). */
(function () {
  "use strict";
  if (!window.matchMedia || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var SEL = "a[href], button, summary, label[for], select, [data-cursor]";
  var GLYPHS = "#%&*+=-:/<>01";
  var EASE = 0.28;   // how quickly the dot catches up with the pointer, per frame

  var el = document.createElement("div");
  el.className = "cursor";
  el.setAttribute("aria-hidden", "true");
  var label = document.createElement("span");
  label.className = "cursor-label";
  el.appendChild(label);
  document.body.appendChild(el);
  document.documentElement.classList.add("has-cursor");

  var x = -100, y = -100, tx = -100, ty = -100, raf = 0, current = null, timer = 0;

  function word(t) {
    if (t.hasAttribute("data-cursor")) return t.getAttribute("data-cursor");
    if (t.matches("summary")) return t.parentElement && t.parentElement.open ? "close" : "open";
    var href = t.getAttribute("href") || "";
    if (t.getAttribute("data-config-href") === "interestFormUrl") return "sign up ↗";
    if (/^mailto:/i.test(href) || t.getAttribute("data-config-href") === "contactEmail") return "email";
    if (t.closest("body > header > p")) return "home";
    if (t.target === "_blank") return "open ↗";
    if (href.charAt(0) === "#") return "jump";
    return "view";
  }

  // The label decodes in: random glyphs settle into the word from left to right
  function show(text) {
    el.classList.add("is-text");
    clearInterval(timer);
    if (reduce) { label.textContent = text; return; }
    var n = 0, steps = 11;   // about 0.35 s from glyphs to the word
    timer = setInterval(function () {
      n++;
      var out = "";
      for (var i = 0; i < text.length; i++) {
        out += text[i] === " " || i < (n / steps) * text.length ? text[i] : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      label.textContent = out;
      if (n >= steps) clearInterval(timer);
    }, 32);
  }
  function hide() {
    el.classList.remove("is-text");
    clearInterval(timer);
  }

  function frame() {
    x += (tx - x) * (reduce ? 1 : EASE);
    y += (ty - y) * (reduce ? 1 : EASE);
    el.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0)";
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.3 ? requestAnimationFrame(frame) : 0;
  }

  addEventListener("pointermove", function (e) {
    if (e.pointerType && e.pointerType !== "mouse") return;
    tx = e.clientX;
    ty = e.clientY;
    if (x < -50) { x = tx; y = ty; }   // appear under the pointer, don't sweep in from the corner
    el.classList.add("is-on");
    if (!raf) raf = requestAnimationFrame(frame);
    var t = e.target && e.target.closest ? e.target.closest(SEL) : null;
    if (t !== current) {
      current = t;
      if (t) show(word(t)); else hide();
    }
  }, { passive: true });

  // A FAQ answer opening or closing flips its label straight away
  addEventListener("click", function () { if (current && current.matches("summary")) setTimeout(function () { show(word(current)); }, 0); });
  addEventListener("pointerdown", function () { el.classList.add("is-down"); });
  addEventListener("pointerup", function () { el.classList.remove("is-down"); });
  document.documentElement.addEventListener("mouseleave", function () { el.classList.remove("is-on"); });
})();
