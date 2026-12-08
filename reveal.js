/* Stanford URTC: text appears as you scroll (as on the first version of the site).
   Section titles and statements light up word by word as they move up the screen; everything else in a
   section (paragraphs, list items, columns, logos) fades and rises in as it arrives, a beat apart.
   The heroes and footer keep their own motion. With JS off or "reduce motion" on, everything is simply there, and so is
   whatever is already on screen when a page opens. */
(function () {
  "use strict";
  if (!window.IntersectionObserver || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var WORDS = "main h1, main h2, .statement";   // lit word by word
  var LISTS = { UL: 1, OL: 1, DL: 1 };
  document.documentElement.classList.add("has-reveal");

  // Wraps every word under el in a span (leaving "tentative" chips whole); returns the spans in order
  function splitWords(el) {
    var words = [];
    (function wrap(node) {
      if (node.nodeType === 3) {
        var frag = document.createDocumentFragment();
        node.nodeValue.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
          var span = document.createElement("span");
          span.className = "wd";
          span.textContent = part;
          words.push(span);
          frag.appendChild(span);
        });
        node.parentNode.replaceChild(frag, node);
      } else if (node.nodeType === 1 && !node.classList.contains("tbc") && !node.classList.contains("sr-only")) {
        Array.prototype.slice.call(node.childNodes).forEach(wrap);
      }
    })(el);
    return words;
  }

  // The blocks that rise in: list items whole, wrappers opened up, titles left to the word lighting
  var rise = [];
  function collect(el, depth) {
    if (el.matches(WORDS) || el.matches("[hidden], script, template")) return;
    if (el.hasAttribute("data-fade")) { rise.push(el); return; }   // arrives whole, so you see at once how much there is (the FAQ questions)
    var kids = Array.prototype.slice.call(el.children);
    if (LISTS[el.tagName]) { kids.forEach(function (k) { rise.push(k); }); return; }
    var wrapper = depth < 3 && kids.length && (el.tagName === "DIV" || el.tagName === "HEADER") &&
      !Array.prototype.some.call(el.childNodes, function (n) { return n.nodeType === 3 && n.nodeValue.trim(); });
    if (wrapper) kids.forEach(function (k) { collect(k, depth + 1); });
    else rise.push(el);
  }
  document.querySelectorAll("main > section:not(.hero, .page-hero)").forEach(function (s) {
    Array.prototype.slice.call(s.children).forEach(function (k) { collect(k, 0); });
  });

  // Whatever is already on screen when the page opens (or reopens partway down) is simply there: only what you scroll to
  // fades in, so no page starts with an animation half done
  var vh0 = window.innerHeight;
  rise = rise.filter(function (el) { return el.getBoundingClientRect().top > vh0; });
  rise.forEach(function (el) { el.classList.add("rv"); });
  var queue = [], flushing = false;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      queue.push(e.target);
    });
    if (!flushing && queue.length) { flushing = true; requestAnimationFrame(flush); }
  }, { rootMargin: "0px 0px -18% 0px", threshold: 0.08 });   // arrive a little above the bottom edge, where they can be seen
  // Whatever arrives together comes in a beat apart, top to bottom
  function flush() {
    flushing = false;
    queue.sort(function (a, b) { return a.getBoundingClientRect().top - b.getBoundingClientRect().top; });
    queue.forEach(function (el, i) {
      el.style.setProperty("--rv-delay", Math.min(i, 6) * 0.08 + "s");
      el.classList.add("is-in");
      // once it has arrived, let it go, so hovers and the cursor respond at once
      setTimeout(function () { el.classList.remove("rv", "is-in"); el.style.removeProperty("--rv-delay"); }, 1500 + i * 80);
    });
    queue = [];
  }
  rise.forEach(function (el) { io.observe(el); });

  // Titles light up from when their top crosses 84% of the screen until a third of a screen later
  var lit = [];
  document.querySelectorAll(WORDS).forEach(function (el) {
    if (el.closest(".hero, .page-hero")) return;
    var words = splitWords(el);
    if (!words.length) return;
    if (el.getBoundingClientRect().top < vh0) words.forEach(function (w) { w.classList.add("is-lit"); });   // on screen as the page opens: lit already
    else lit.push({ el: el, words: words });
  });
  var ticking = false;
  function update() {
    ticking = false;
    var vh = window.innerHeight;
    lit.forEach(function (t) {
      var r = t.el.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) return;
      var n = Math.round(Math.max(0, Math.min(1, (vh * 0.84 - r.top) / (vh * 0.32))) * t.words.length);
      t.words.forEach(function (w, i) { w.classList.toggle("is-lit", i < n); });
    });
  }
  addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener("resize", update);
  // titles already on screen start lit, without fading up
  var root = document.documentElement;
  root.classList.add("rv-now");
  update();
  requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.remove("rv-now"); }); });
})();
