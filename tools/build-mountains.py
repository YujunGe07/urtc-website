"""Render the homepage hero layers to images/mtn-{back,mid,near}.webp (back = sky + far range).

usage: python3 tools/build-mountains.py        (run from the site folder, the one with index.html; needs Google Chrome)

Each range is a generated ridge profile drawn as SVG with rock relief (fractal noise lit by a
point light at the fire in the valley), craggy edges, rim light and haze, then rasterised once in
headless Chrome. Baking keeps the heavy SVG lighting filters out of visitors' browsers.
Change a seed or a number below and rerun to get a different range.
"""
import base64, json, math, os, random, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
W, H = 2400, 1000          # the viewBox every hero layer shares
OUT_W, OUT_H = 2880, 1200  # pixels per image (1.2x the viewBox, enough for most laptop screens)
TITLE_BOTTOM = 461         # where the title's baseline sits in viewBox units; ridges under it bite ~a fifth


def mdp(seed, rough, n=1024):
    r = random.Random(seed)
    ys = [0.0] * (n + 1)
    ys[0], ys[n] = r.uniform(-1, 1), r.uniform(-1, 1)
    step, s = n, 1.0
    while step > 1:
        h = step // 2
        for i in range(h, n, step):
            ys[i] = (ys[i - h] + ys[i + h]) / 2 + r.uniform(-1, 1) * s
        s *= rough
        step = h
    lo, hi = min(ys), max(ys)
    return [(v - lo) / (hi - lo) for v in ys]


def blur(v, k):
    return [sum(v[max(0, i - k):i + k + 1]) / len(v[max(0, i - k):i + k + 1]) for i in range(len(v))]


def sm(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def terrace(v, steps=4, sharp=0.18):
    s = v * steps
    i = int(s)
    return min(1, (i + sm(1 - sharp, 1, s - i)) / steps)


def build(vals, f):
    n = len(vals) - 1
    return [(i * W / n, f(i * W / n, abs(i * W / n - W / 2) / (W / 2), v)) for i, v in enumerate(vals)]


def cap(d, y):
    floor_ = TITLE_BOTTOM - 34
    w = 1 - sm(0.5, 0.62, d)
    return y if y >= floor_ else y + (floor_ - y) * w


def value_noise(seed):
    r = random.Random(seed)
    perm = list(range(256))
    r.shuffle(perm)
    perm += perm
    vals = [r.random() for _ in range(256)]

    def n(x, y):
        xi, yi = math.floor(x), math.floor(y)
        tx, ty = x - xi, y - yi
        tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
        xi, yi = xi & 255, yi & 255
        a, b = vals[perm[perm[xi] + yi]], vals[perm[perm[xi + 1] + yi]]
        c, d = vals[perm[perm[xi] + yi + 1]], vals[perm[perm[xi + 1] + yi + 1]]
        return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty
    return n


def wire_range():
    """The far range as a wireframe landscape: a grid draped over ridged-noise peaks that rise on both sides of
    the valley, seen in perspective. Strips are painted far to near, each filled dark so it hides what is behind
    it, and the lines catch the fire's light toward the valley."""
    n = value_noise(5)

    def ridge(x, z):
        s, a, f, tot = 0.0, 1.0, 1.0, 0.0
        for _ in range(4):
            v = 1 - abs(2 * n(x * f + 17.3, z * f + 3.1) - 1)
            s, tot, a, f = s + v * v * a, tot + a, a * 0.5, f * 2.03
        return s / tot

    HY, F, CAM = 560, 1200, 0.3           # horizon (viewBox y), focal length, camera height above the valley floor
    Z0, Z1, D = 1.0, 9.0, 0.1             # nearest and farthest grid rows, grid spacing (world units)
    zs = [Z0 + i * D for i in range(int((Z1 - Z0) / D) + 1)]
    xs = [-Z1 * 1.15 + i * D for i in range(int(Z1 * 2.3 / D) + 1)]

    def height(x, z):
        u = abs(x) / z                    # where it lands across the screen: 0 middle, 1 edge
        peaks = sm(0.12, 0.9, u) * sm(1.4, 3.6, z) * (0.3 + 0.3 * z)   # no big peaks close by, so the grid stays fine
        return (0.05 + peaks) * ridge(x * 1.1, z * 1.1)

    proj = lambda x, z: (W / 2 + F * x / z, HY - F * (height(x, z) - CAM) / z)
    rows = []
    for z in zs:   # only the columns that land on screen
        lo = next(i for i, x in enumerate(xs) if x > -z * 1.1) - 1
        rows.append((lo, [proj(x, z) for x in xs[lo:len(xs) - lo]]))
    pt = lambda p: "%.1f %.1f" % p
    out = []
    for k in range(len(rows) - 2, -1, -1):   # far to near
        (lf, far_), (ln, near_) = rows[k + 1], rows[k]
        far_ = far_[ln - lf:len(far_) - (ln - lf)]   # trim the far row to the near row's columns
        t = k / (len(rows) - 1)              # 0 near, 1 far
        shade = "#%02x%02x%02x" % tuple(round(a + (b - a) * t) for a, b in zip((16, 10, 13), (52, 34, 38)))
        out.append('<path d="M%s L%s Z" fill="%s" stroke="none"/>' % (" L".join(map(pt, far_)), " L".join(map(pt, reversed(near_))), shade))
        cols = " ".join("M%s L%s" % (pt(a), pt(b)) for a, b in zip(far_, near_))
        out.append('<path d="M%s %s" stroke-opacity="%.2f"/>' % (" L".join(map(pt, rows[k + 1][1])), cols, 0.3 + 0.35 * (1 - t)))
    out.append('<path d="M%s" stroke-opacity=".65"/>' % " L".join(map(pt, rows[0][1])))
    floor_ = '<path d="M%s L%d %d L0 %d Z" fill="#100A0D"/>' % (" L".join(map(pt, rows[0][1])), W, H, H)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{OUT_W}" height="{OUT_H}">
  <defs>
    <radialGradient id="wire-lit" gradientUnits="userSpaceOnUse" cx="1200" cy="660" r="1250">
      <stop offset="0" stop-color="#FFC59E"/><stop offset=".4" stop-color="#E9A893"/><stop offset="1" stop-color="#B9A7A6"/>
    </radialGradient>
  </defs>
  {floor_}
  <g stroke="url(#wire-lit)" stroke-width="1.5" stroke-linejoin="round" fill="none">{"".join(out)}</g>
</svg>'''


mid = build([terrace(v) for v in blur(mdp(11, 0.58), 2)],
            lambda x, d, v: cap(d, 660 - 360 * (0.72 + 0.28 * d ** 1.2) * (0.2 + 0.8 * v)))
near = build([terrace(v, 3, 0.25) for v in blur(mdp(29, 0.55), 1)],
             lambda x, d, v: 830 - 620 * sm(0.28, 0.72, d) * (0.6 + 0.4 * v) - 26 * v)

fill = lambda pts: "M0 %d L%s L%d %d Z" % (H, " L".join("%.1f %.1f" % p for p in pts), W, H)
edge = lambda pts: "M" + " L".join("%.1f %.1f" % p for p in pts)


def layer(name, pts, base, rock, light, glow, rim, crag, extra="", inner=""):
    """base: gradient stops; rock: (strata freq, crack freq, surfaceScale, seed); light: (x, y, z, colour, gain)."""
    stops = "".join('<stop offset="%s" stop-color="%s"/>' % s for s in base)
    (f1, f2, scale, seed), (lx, ly, lz, lc, gain) = rock, light
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{OUT_W}" height="{OUT_H}">
  <defs>
    <linearGradient id="base" x1="0" y1="0" x2="0" y2="1">{stops}</linearGradient>
    <filter id="rock" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="0" y="0" width="{W}" height="{H}">
      <feTurbulence type="fractalNoise" baseFrequency="{f1}" numOctaves="5" seed="{seed}" result="strata"/>
      <feTurbulence type="fractalNoise" baseFrequency="{f2}" numOctaves="4" seed="{seed + 1}" result="cracks"/>
      <feComposite in="strata" in2="cracks" operator="arithmetic" k2=".62" k3=".38" result="height"/>
      <feDiffuseLighting in="height" surfaceScale="{scale}" diffuseConstant="1.15" lighting-color="{lc}" result="lit">
        <fePointLight x="{lx}" y="{ly}" z="{lz}"/>
      </feDiffuseLighting>
      <feComposite in="SourceGraphic" in2="lit" operator="arithmetic" k1="{gain}" result="shaded"/>
      <feComposite in="shaded" in2="SourceAlpha" operator="in"/>
    </filter>
    <filter id="crag" filterUnits="userSpaceOnUse" x="-50" y="-50" width="{W + 100}" height="{H + 100}">
      <feTurbulence type="fractalNoise" baseFrequency="0.028" numOctaves="3" seed="{seed + 7}" result="t"/>
      <feDisplacementMap in="SourceGraphic" in2="t" scale="{crag}" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>
    <filter id="haze" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="46"/></filter>
    <radialGradient id="fire" gradientUnits="userSpaceOnUse" cx="1200" cy="{glow[0]}" r="{glow[1]}" gradientTransform="translate(0 {glow[0]}) scale(1 .55) translate(0 -{glow[0]})">
      <stop offset="0" stop-color="#FF9A5A" stop-opacity="{glow[2]}"/>
      <stop offset=".38" stop-color="#C8141C" stop-opacity="{glow[3]}"/>
      <stop offset="1" stop-color="#8C1515" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="shape"><path d="{fill(pts)}"/></clipPath>
  </defs>
  <g filter="url(#crag)">
    <path d="{fill(pts)}" fill="url(#base)" filter="url(#rock)"/>
    <rect width="{W}" height="{H}" fill="url(#fire)" clip-path="url(#shape)" style="mix-blend-mode:screen"/>
    <path d="{edge(pts)}" fill="none" stroke="{rim[0]}" stroke-opacity="{rim[1]}" stroke-width="9" filter="url(#soft)"/>
    <path d="{edge(pts)}" fill="none" stroke="{rim[0]}" stroke-opacity="{rim[2]}" stroke-width="2.2"/>
    {inner}
  </g>
  {extra}
</svg>'''


SIDES = '''<defs><linearGradient id="sides" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#070406" stop-opacity=".8"/><stop offset=".3" stop-color="#070406" stop-opacity="0"/><stop offset=".7" stop-color="#070406" stop-opacity="0"/><stop offset="1" stop-color="#070406" stop-opacity=".8"/></linearGradient></defs><rect width="2400" height="1000" fill="url(#sides)" clip-path="url(#shape)"/>'''

# The sky (teal to fire, light rays and the sun's glow behind the buttes) is baked too,
# so no blur filters or blend modes run in the page.
SKY_INNER = r'''
        <defs>
          <linearGradient id="hx-sky" x1="0" y1="0" x2="0" y2="1"><!-- FMT-01 paper plate: faded teal to fire -->
            <stop offset="0" stop-color="#4F6F69"/>
            <stop offset=".42" stop-color="#3A4E4F"/>
            <stop offset=".66" stop-color="#2A1D20"/>
            <stop offset="1" stop-color="#0A0709"/>
          </linearGradient>
          <radialGradient id="hx-fire" gradientUnits="userSpaceOnUse" cx="1200" cy="700" r="1350" gradientTransform="translate(0 700) scale(1 .42) translate(0 -700)">
            <stop offset="0" stop-color="#FF9A5A"/>
            <stop offset=".22" stop-color="#C8141C"/>
            <stop offset=".58" stop-color="#3B0B0E"/>
            <stop offset="1" stop-color="#0A0709" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="hx-sun" gradientUnits="userSpaceOnUse" cx="1200" cy="690" r="300">
            <stop offset="0" stop-color="#FFF1DC"/>
            <stop offset=".18" stop-color="#FFC08A" stop-opacity=".9"/>
            <stop offset=".5" stop-color="#FF6A3D" stop-opacity=".35"/>
            <stop offset="1" stop-color="#FF6A3D" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="hx-ray" gradientUnits="userSpaceOnUse" x1="1200" y1="700" x2="1200" y2="0">
            <stop offset="0" stop-color="#FFE2C4" stop-opacity=".9"/>
            <stop offset=".6" stop-color="#FFC4A0" stop-opacity=".38"/>
            <stop offset="1" stop-color="#FFB08A" stop-opacity="0"/>
          </linearGradient>
          <filter id="hx-b70" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="70"/></filter>
          <filter id="hx-b14" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="18"/></filter>
        </defs>
        <rect width="2400" height="1000" fill="url(#hx-sky)"/>
        <rect width="2400" height="1000" fill="url(#hx-fire)" style="mix-blend-mode:screen"/>
        <g fill="url(#hx-ray)" filter="url(#hx-b14)" style="mix-blend-mode:screen">
          <path d="M1200 700 L-29 474 L-15 406 Z" opacity="0.35"/><path d="M1200 700 L15 303 L54 202 Z" opacity="0.52"/><path d="M1200 700 L82 140 L156 12 Z" opacity="0.70"/><path d="M1200 700 L207 -59 L251 -113 Z" opacity="0.44"/><path d="M1200 700 L324 -192 L405 -265 Z" opacity="0.61"/><path d="M1200 700 L458 -306 L583 -387 Z" opacity="0.35"/><path d="M1200 700 L660 -427 L724 -456 Z" opacity="0.52"/><path d="M1200 700 L824 -492 L929 -520 Z" opacity="0.70"/><path d="M1200 700 L996 -533 L1143 -549 Z" opacity="0.44"/><path d="M1200 700 L1231 -550 L1300 -546 Z" opacity="0.61"/><path d="M1200 700 L1406 -533 L1513 -510 Z" opacity="0.35"/><path d="M1200 700 L1578 -491 L1716 -438 Z" opacity="0.52"/><path d="M1200 700 L1795 -400 L1855 -365 Z" opacity="0.70"/><path d="M1200 700 L1944 -305 L2028 -236 Z" opacity="0.44"/><path d="M1200 700 L2078 -190 L2177 -80 Z" opacity="0.61"/><path d="M1200 700 L2229 -10 L2267 49 Z" opacity="0.35"/><path d="M1200 700 L2319 142 L2363 242 Z" opacity="0.52"/><path d="M1200 700 L2386 305 L2424 449 Z" opacity="0.70"/>
        </g>
        <rect width="2400" height="1000" fill="url(#hx-sun)" style="mix-blend-mode:screen"/>
        <g filter="url(#hx-b70)">
          <ellipse cx="640" cy="160" rx="760" ry="110" fill="#A9CBC2" opacity=".14"/>
          <ellipse cx="1820" cy="230" rx="700" ry="100" fill="#D2DED8" opacity=".08"/>
        </g>
      '''
# A huge planet in the upper-left sky, behind the far range: lit red on the side facing the fire in the valley,
# a cool night side, faint bands. It sits between the sky and the far range in the "back" image.
PX, PY, PR = 760, 420, 380   # upper left
RX, RY, TILT = PR * 1.75, PR * 0.36, -16   # the ring: radii and tilt (degrees)
_BANDS = "".join(
    f'<ellipse rx="{RX * k:.1f}" ry="{RY * k:.1f}" fill="none" stroke="{s}" stroke-opacity="{o}" stroke-width="{w}"/>'
    for k, s, o, w in ((1.0, "#E8794E", ".2", 34), (1.04, "url(#ring-g)", ".45", 2), (0.97, "url(#ring-g)", ".85", 5),
                       (0.9, "url(#ring-g)", ".55", 10), (0.82, "url(#ring-g)", ".4", 4), (0.76, "#C9A08A", ".22", 2)))
RING_BACK = f'<g transform="translate({PX} {PY}) rotate({TILT})" filter="url(#ring-soft)">{_BANDS}</g>'
RING_FRONT = f'<g transform="translate({PX} {PY}) rotate({TILT})" filter="url(#ring-soft)" clip-path="url(#ring-front)">{_BANDS}</g>'
PLANET = f"""
<defs>
  <radialGradient id="pl-body" cx=".7" cy=".8" r=".95">
    <stop offset="0" stop-color="#FF9A6A"/><stop offset=".12" stop-color="#E0482E"/><stop offset=".3" stop-color="#8C1A20"/>
    <stop offset=".52" stop-color="#3A1020"/><stop offset=".78" stop-color="#1A0C1C"/><stop offset="1" stop-color="#110A17"/>
  </radialGradient>
  <linearGradient id="pl-night" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#16304A" stop-opacity=".75"/><stop offset=".55" stop-color="#16304A" stop-opacity="0"/></linearGradient>
  <clipPath id="pl-clip"><circle cx="{PX}" cy="{PY}" r="{PR}"/></clipPath>
  <filter id="pl-b40" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="40"/></filter>
  <filter id="pl-b5" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="ring-soft" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="1.4"/></filter>
  <!-- lit from the fire: dim on the far (left) side of the ring, bright on the near (right) side -->
  <linearGradient id="ring-g" gradientUnits="userSpaceOnUse" x1="{-RX}" y1="0" x2="{RX}" y2="0">
    <stop offset="0" stop-color="#8C5A50"/><stop offset=".55" stop-color="#E8B896"/><stop offset="1" stop-color="#FFE0C6"/>
  </linearGradient>
  <!-- the half of the ring nearer the viewer (below its long axis) passes in front of the planet -->
  <clipPath id="ring-front"><rect x="{-RX * 1.2}" y="0" width="{RX * 2.4}" height="{RY * 1.6}"/></clipPath>
</defs>
<circle cx="{PX}" cy="{PY}" r="{PR + 40}" fill="#E8492E" opacity=".28" filter="url(#pl-b40)"/>
{RING_BACK}
<circle cx="{PX}" cy="{PY}" r="{PR}" fill="url(#pl-body)"/>
<g clip-path="url(#pl-clip)" fill="none" filter="url(#pl-b5)">
  <path d="M{PX - PR} {PY - 120} C{PX - 200} {PY - 150} {PX + 200} {PY - 160} {PX + PR} {PY - 130}" stroke="#FFB08A" stroke-opacity=".14" stroke-width="22"/>
  <path d="M{PX - PR} {PY - 20} C{PX - 180} {PY - 40} {PX + 220} {PY - 50} {PX + PR} {PY - 25}" stroke="#2A0E1A" stroke-opacity=".5" stroke-width="40"/>
  <path d="M{PX - PR} {PY + 90} C{PX - 160} {PY + 70} {PX + 200} {PY + 60} {PX + PR} {PY + 85}" stroke="#FFB08A" stroke-opacity=".18" stroke-width="16"/>
  <path d="M{PX - PR} {PY + 200} C{PX - 140} {PY + 185} {PX + 180} {PY + 178} {PX + PR} {PY + 196}" stroke="#2A0E1A" stroke-opacity=".45" stroke-width="30"/>
</g>
<circle cx="{PX}" cy="{PY}" r="{PR}" fill="url(#pl-night)"/>
<path d="M{PX + PR * 0.96} {PY + PR * 0.28} A{PR} {PR} 0 0 1 {PX - PR * 0.28} {PY + PR * 0.96}" fill="none" stroke="#FFC6A0" stroke-opacity=".7" stroke-width="3" filter="url(#pl-b5)"/>
{RING_FRONT}
"""
# the planet goes in after the sky's fire glow and before the light rays
_FIRE = '<rect width="2400" height="1000" fill="url(#hx-fire)" style="mix-blend-mode:screen"/>'
assert _FIRE in SKY_INNER
SKY_INNER = SKY_INNER.replace(_FIRE, _FIRE + PLANET)
SKY_INNER = SKY_INNER.replace(' style="mix-blend-mode:screen"', '')
SKY = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d">' % (W, H, OUT_W, OUT_H)) + SKY_INNER + '</svg>'

LAYERS = {
    # the far range behind the title: a dark wireframe landscape (see wire_range)
    "far": wire_range(),
    # the buttes: horizontal rock strata, lit hard from the fire below
    "mid": layer("mid", mid,
                 [("0", "#74483F"), (".45", "#3A2124"), ("1", "#160D0F")],
                 ("0.0045 0.06", "0.035 0.006", 11, 4), (1200, 1020, 210, "#FFC2A2", 1.8),
                 (820, 900, ".75", ".34"), ("#FFD2B2", ".42", ".85"), 14,
                 '<ellipse cx="1200" cy="740" rx="1400" ry="100" fill="#E8775A" opacity=".2" filter="url(#haze)"/>', inner=SIDES),
    # the canyon walls: vertical cracks, deep shadow, a red edge where the fire reaches them
    "near": layer("near", near,
                  [("0", "#2E1613"), (".4", "#150B0C"), ("1", "#06080D")],
                  ("0.03 0.007", "0.009 0.022", 12, 9), (1200, 990, 230, "#FF9E80", 1.75),
                  (960, 820, ".6", ".26"), ("#FF9A7A", ".3", ".5"), 18,
                  f'<rect y="{H - 170}" width="{W}" height="170" fill="url(#floor)"/><defs><linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#06080D" stop-opacity="0"/><stop offset="1" stop-color="#06080D"/></linearGradient></defs>'),
}

PAGE = """<!doctype html><meta charset="utf-8"><body>%s<script>
var jobs = %s, done = 0;
Object.keys(jobs).forEach(function (name) {
  var img = new Image();
  img.onload = function () {
    var c = document.createElement("canvas"); c.width = %d; c.height = %d;
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    var pre = document.createElement("pre"); pre.id = "out-" + name; pre.textContent = c.toDataURL("image/webp", 0.82);
    document.body.appendChild(pre);
  };
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(jobs[name]);
});
</script>"""


def main():
    page = os.path.join(HERE, "_mountains.html")
    open(page, "w").write(PAGE % ("", json.dumps(LAYERS), OUT_W, OUT_H))
    try:
        dom = subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--virtual-time-budget=60000",
                              "--dump-dom", "file://" + page], capture_output=True, text=True, timeout=300).stdout
    finally:
        os.remove(page)
    for name in LAYERS:
        m = re.search(r'<pre id="out-%s">data:image/webp;base64,([^<]+)</pre>' % name, dom)
        if not m:
            sys.exit("no image for %s (is Chrome at %s?)" % (name, CHROME))
        out = os.path.join(SITE, "images", "mtn-%s.webp" % name)
        open(out, "wb").write(base64.b64decode(m.group(1)))
        print("wrote", os.path.relpath(out, SITE), os.path.getsize(out) // 1024, "KB")


# The sky and the far range share one image ("back"): they scroll at almost the same speed, and
# every full-screen layer costs GPU memory (Chrome draws a layer blank when it runs short).
_far = LAYERS.pop("far")
_far_inner = re.search(r"<svg[^>]*>(.*)</svg>", _far, re.S).group(1)
LAYERS = {"back": SKY.replace("</svg>", '<svg viewBox="0 0 %d %d" width="%d" height="%d">%s</svg></svg>' % (W, H, W, H, _far_inner)), **LAYERS}

if __name__ == "__main__":
    main()
