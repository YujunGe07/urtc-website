"""Render the homepage hero layers to images/mtn-{back,mid,near}.webp (back = sky + far range).

usage: python3 tools/build-mountains.py        (run from the site folder, the one with index.html; needs Google Chrome)

Every range is a wireframe: a grid draped over a generated heightfield, seen in perspective from the valley
floor, its lines lit by the fire in the valley. Each layer is a band of depth (far peaks, buttes, canyon walls),
so the bands can slide past each other in the parallax. The SVG is rasterised once in headless Chrome.
Change a seed or a number below and rerun to get a different range.
"""
import base64, json, math, os, random, re, struct, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
W, H = 2400, 1000          # the viewBox every hero layer shares
OUT_W, OUT_H = 2880, 1200  # pixels per image (1.2x the viewBox, enough for most laptop screens)
TITLE_BOTTOM = 461         # where the title's baseline sits in viewBox units; ridges under it bite ~a fifth


def sm(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def terrace(v, steps=4, sharp=0.18):
    s = v * steps
    i = int(s)
    return min(1, (i + sm(1 - sharp, 1, s - i)) / steps)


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


HY, F, CAM = 560, 1200, 0.3   # camera: horizon (viewBox y), focal length, height above the valley floor


def world(z, sy):
    """The height at depth z that lands on screen row sy."""
    return CAM + z * (HY - sy) / F


def fbm(n, x, z, ridged=False, octaves=4):
    s, a, f, tot = 0.0, 1.0, 1.0, 0.0
    for _ in range(octaves):
        v = n(x * f + 17.3, z * f + 3.1)
        if ridged:
            v = (1 - abs(2 * v - 1)) ** 2
        s, tot, a, f = s + v * a, tot + a, a * 0.5, f * 2.03
    return s / tot


def grid(height, Z0, Z1, D):
    """The heightfield sampled on a grid between depths Z0 and Z1 (spacing D): the depths, the x columns, and per
    row (index of its first column, heights of the columns that land on screen)."""
    zs = [Z0 + i * D for i in range(int(round((Z1 - Z0) / D)) + 1)]
    xs = [-Z1 * 1.15 + i * D for i in range(int(Z1 * 2.3 / D) + 1)]
    rows = []
    for z in zs:
        lo = next(i for i, x in enumerate(xs) if x > -z * 1.1) - 1
        rows.append((lo, [height(x, z) for x in xs[lo:len(xs) - lo]]))
    return zs, xs, rows


def screen(g):
    """A grid's rows as viewBox points."""
    zs, xs, rows = g
    return [(lo, [(W / 2 + F * x / z, HY - F * (h - CAM) / z) for x, h in zip(xs[lo:], hs)]) for z, (lo, hs) in zip(zs, rows)]


def radial(id_, spec):
    cx, cy, r, stops = spec
    return '<radialGradient id="%s" gradientUnits="userSpaceOnUse" cx="%s" cy="%s" r="%s">%s</radialGradient>' % (
        id_, cx, cy, r, "".join('<stop offset="%s" stop-color="%s"/>' % st for st in stops))


def wire(g, shade, lit, op, extra="", defs=""):
    """A grid drawn as a wireframe in perspective. Strips are painted far to near, each filled with shade(t)
    (t: 0 nearest, 1 farthest) so it hides what is behind it, then stroked with the radial gradient
    lit = (cx, cy, r, stops), at an opacity running from op[0] (near) to op[1] (far)."""
    rows = screen(g)
    pt = lambda p: "%.1f %.1f" % p
    line = lambda r: " L".join(map(pt, r))
    out = []
    for k in range(len(rows) - 2, -1, -1):   # far to near
        (lf, far_), (ln, near_) = rows[k + 1], rows[k]
        far_ = far_[ln - lf:len(far_) - (ln - lf)]   # the far row, trimmed to the near row's columns
        t = k / (len(rows) - 1)
        out.append('<path d="M%s L%s Z" fill="%s" stroke="none"/>' % (line(far_), line(near_[::-1]), shade(t)))
        cols = " ".join("M%s L%s" % (pt(a), pt(b)) for a, b in zip(far_, near_))
        out.append('<path d="M%s %s" stroke-opacity="%.2f"/>' % (line(rows[k + 1][1]), cols, op[0] + (op[1] - op[0]) * t))
    out.append('<path d="M%s" stroke-opacity="%.2f"/>' % (line(rows[0][1]), op[0]))
    ground = '<path d="M%s L%d %d L0 %d Z" fill="%s"/>' % (line(rows[0][1]), W, H, H, shade(0))
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{OUT_W}" height="{OUT_H}">
  <defs>
    {radial("wire-lit", lit)}
    <filter id="wire-haze" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="46"/></filter>
    {defs}
  </defs>
  {ground}
  <g stroke="url(#wire-lit)" stroke-width="1.5" stroke-linejoin="round" fill="none">{"".join(out)}</g>
  {extra}
</svg>'''


def mix(c0, c1):
    """shade(t) for a fill that fades from colour c0 (near) to c1 (far)."""
    return lambda t: "#%02x%02x%02x" % tuple(round(a + (b - a) * t) for a, b in zip(c0, c1))


n_far, n_mid, n_near = value_noise(5), value_noise(11), value_noise(29)


def far_h(x, z):
    """Peaks rising on both sides of the valley, none close by, so the grid stays fine."""
    u = abs(x) / z                    # where it lands across the screen: 0 middle, 1 edge
    return (0.05 + sm(0.12, 0.9, u) * sm(1.4, 3.6, z) * (0.3 + 0.3 * z)) * fbm(n_far, x * 1.1, z * 1.1, ridged=True)


def mid_h(x, z):
    """Buttes: stepped cliffs rising off the valley floor to the old buttes' skyline, their tops a little peaked,
    never above the title's baseline in the middle (cap)."""
    u = abs(x) / z
    s = sm(0.4, 0.62, fbm(n_mid, x * 0.8 + 2.3, z * 0.5))   # separate buttes with gaps between them
    v = 0.8 * terrace(s) + 0.2 * s                           # stepped, the treads sloping a little
    v *= 0.84 + 0.36 * fbm(n_mid, x * 4.2 + 5.1, z * 2.1, ridged=True) ** 1.5   # and rocky points along the tops (a touch of the Call for Research peaks)
    top = cap(u, 660 - 360 * (0.72 + 0.28 * u ** 1.2) * (0.2 + 0.8 * v))
    front = 1.75 + 0.6 * n_mid(x * 1.2 + 2.3, 40.5)         # where each butte's cliff begins
    return world(z, top) * terrace(sm(front, front + 0.5, z), 3, 0.4)


def near_h(x, z):
    """Canyon walls: a floor with a little relief, walls climbing steeply toward both edges of the screen."""
    u = abs(x) / z
    v = fbm(n_near, x * 2.2, z * 0.7, ridged=True)   # slow in depth, so the crests vary along the skyline
    wall = sm(0.3, 0.85, u) * (0.3 + 0.7 * min(1, max(0, (v - 0.15) / 0.5)))
    rises = (1 - sm(0.22, 0.5, u)) * sm(0.7, 1.2, z) * 0.26 * fbm(n_near, x * 1.4 + 9.7, z * 1.4, ridged=True)
    # rises: low rocky ground mid-canyon, so this layer visibly slides over the buttes in the parallax
    return world(z, 230) * wall + 0.03 * v + rises   # world(z, 230): tall enough to reach high up at the screen's edge


# The sky (teal to fire, light rays and the sun's glow behind the buttes) is baked too,
# so no blur filters or blend modes run in the page.
SKY_INNER = r'''
        <defs>
          <linearGradient id="hx-sky" x1="0" y1="0" x2="0" y2="1"><!-- dusk: a deep blue sky down to the fire -->
            <stop offset="0" stop-color="#34506E"/>
            <stop offset=".42" stop-color="#283A52"/>
            <stop offset=".66" stop-color="#231C26"/>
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
          <ellipse cx="640" cy="160" rx="760" ry="110" fill="#A9BCD6" opacity=".14"/>
          <ellipse cx="1820" cy="230" rx="700" ry="100" fill="#CFDAE8" opacity=".08"/>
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

# Each range's look, shared by the baked images and the live hero (hero-mesh.js reads images/mtn-mesh.json)
SPEC = {
    # the far peaks behind the title
    "far": dict(grid=(far_h, 1.0, 9.0, 0.1), lit=(1200, 660, 1250, (("0", "#FFC59E"), (".4", "#E9A893"), ("1", "#B9A7A6"))), op=(0.65, 0.3)),
    # the buttes the title sinks into, glowing red from the fire below
    "mid": dict(grid=(mid_h, 1.55, 3.4, 0.04), lit=(1200, 780, 1250, (("0", "#FFD6B0"), (".45", "#F09078"), ("1", "#8E6467"))), op=(0.75, 0.4),
                fill=(1200, 820, 1300, (("0", "#5C1D1A"), (".45", "#2A1316"), ("1", "#110A0D"))),
                haze=(1200, 760, 1400, 90, "#E8775A", 0.18)),   # a blurred glow along the buttes' feet: cx, cy, rx, ry, colour, opacity
    # the canyon walls at both edges, a red edge where the fire reaches them
    "near": dict(grid=(near_h, 0.45, 1.55, 0.016), lit=(1200, 840, 1300, (("0", "#FFB49A"), (".45", "#D9604E"), ("1", "#5E2E30"))), op=(0.8, 0.45),
                 fill=(1200, 700, 1400, (("0", "#2A1312"), (".5", "#140B0C"), ("1", "#07080C"))),
                 floor=H - 170),   # fades into the page colour from here down
}
GRID = {k: grid(*v["grid"]) for k, v in SPEC.items()}
_mid, _near = SPEC["mid"], SPEC["near"]
LAYERS = {
    "far": wire(GRID["far"], mix((16, 10, 13), (52, 34, 38)), SPEC["far"]["lit"], SPEC["far"]["op"]),
    "mid": wire(GRID["mid"], lambda t: "url(#mid-fill)", _mid["lit"], _mid["op"],
                '<ellipse cx="%s" cy="%s" rx="%s" ry="%s" fill="%s" opacity="%s" filter="url(#wire-haze)"/>' % _mid["haze"],
                radial("mid-fill", _mid["fill"])),
    "near": wire(GRID["near"], lambda t: "url(#near-fill)", _near["lit"], _near["op"],
                 f'<rect y="{_near["floor"]}" width="{W}" height="{H - _near["floor"]}" fill="url(#floor)"/>',
                 radial("near-fill", _near["fill"]) +
                 '<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#06080D" stop-opacity="0"/><stop offset="1" stop-color="#06080D"/></linearGradient>'),
}


def mesh():
    """What the live hero needs: the camera, the buttes' and walls' heights (uint16, (h + 1) * 10000, base64),
    their looks, the ring, and the far range's skyline (highest point per 8 viewBox units) to hide ring
    particles behind."""
    out = {"view": dict(W=W, H=H, HY=HY, F=F, CAM=CAM), "layers": {}}
    for k in ("mid", "near"):
        zs, xs, rows = GRID[k]
        vals = [round((h + 1) * 10000) for _, hs in rows for h in hs]
        assert 0 <= min(vals) and max(vals) < 65536
        layer = {key: v for key, v in SPEC[k].items() if key != "grid"}
        layer.update(Z0=zs[0], D=SPEC[k]["grid"][3], X0=xs[0], rows=[[lo, len(hs)] for lo, hs in rows],
                     h=base64.b64encode(struct.pack("<%dH" % len(vals), *vals)).decode())
        out["layers"][k] = layer
    top = [H] * (W // 8 + 1)
    for _, pts in screen(GRID["far"]):
        for x, y in pts:
            if 0 <= x <= W:
                top[int(x // 8)] = min(top[int(x // 8)], round(y))
    out["farTop"] = top
    out["ring"] = dict(cx=PX, cy=PY, r=PR, rx=RX, ry=RY, tilt=TILT)
    return out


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
    out = os.path.join(SITE, "images", "mtn-mesh.json")
    with open(out, "w") as f:
        json.dump(mesh(), f, separators=(",", ":"))
    print("wrote", os.path.relpath(out, SITE), os.path.getsize(out) // 1024, "KB")


# The sky and the far range share one image ("back"): they scroll at almost the same speed, and
# every full-screen layer costs GPU memory (Chrome draws a layer blank when it runs short).
_far = LAYERS.pop("far")
_far_inner = re.search(r"<svg[^>]*>(.*)</svg>", _far, re.S).group(1)
LAYERS = {"back": SKY.replace("</svg>", '<svg viewBox="0 0 %d %d" width="%d" height="%d">%s</svg></svg>' % (W, H, W, H, _far_inner)), **LAYERS}

if __name__ == "__main__":
    main()
