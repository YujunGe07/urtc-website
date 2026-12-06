# Stanford URTC: space-western version

The `basic/` content, restyled: a teal-to-fire, grainy, space-western look for a tech conference. `basic/` is still the source of truth for the text.

- Preview: `python3 -m http.server 4321` in this folder, then open http://localhost:4321.
- `style.css` holds every style. Colors, fonts and spacing are variables at the top.
- `ascii.js` is the original site's live ASCII engine (`assets/js/ascii.js`), with cream ink and a cardinal-red pointer trail. On the homepage it draws the wind streaming off the rider (the "wind" scene). The pointer drags it and lights it red, and scrolling down gusts it faster. The pointer's reach is `WAKE_PX` at the top of `ascii.js`. With "reduce motion" on it draws one still frame.
- `reveal.js` makes text appear as you scroll, as on the first version of the site (whatever is already on screen when a page opens is simply there, titles lit): section titles and statements light up word by word as they move up the screen, and everything else in a section swings up from a slight backward tilt as it arrives, a beat apart. The hero and footer keep their own motion; with JS off or "reduce motion" on, everything is simply there.
- `hero-mesh.js` brings the homepage hero to life: it redraws the buttes and canyon walls from `images/mtn-mesh.json` (written by `tools/build-mountains.py`, so it is the same landscape as the still images) with a slow swell rolling through the wireframe, and sets particles orbiting along the planet's ring. The canvases replace the images only once they've drawn, run at 30 fps, and pause off screen. Phones and "reduce motion" keep the still images. The far peaks stay still.
- The homepage tracks are numbered columns that come into focus as they reach the middle of the screen: `tracks.js` gives each one `--f` (1 in the middle, easing to 0 further out), and the CSS lifts that track's page and fills its number red, with its neighbours partway and the rest faded but readable. Their text is always shown; nothing is clickable. On phones it follows the vertical scroll. Each track ends with a `track-why` line: the bigger picture, and who it's for.
- `trail.js`: moving the mouse across the call to submit drops photos of Stanford breakthroughs under it (copied from the hidden `.cta-stream`; credits in the homepage footer), each at a random tilt, fading after a moment; clicking the newest one shows what it is (its `data-title`) for a few seconds. Mouse only.
- The Tracks strip ends on the call to submit research, a full screen wide and centred. Once the strip stops there, further scrolling brings the teal-to-fire gradient up through its heading behind a soft wavy front whose curves shift only as you scroll (`data-fill`, `--fill`). Scrolling down then meets resistance that eases back to full speed over about 1.5 seconds, or at once after a pause, so a flurry of scrolling can't fling past it and scrolls on to the footer.
- `tracks.js` turns any section marked `data-hscroll` (the homepage Tracks, the Call for Research key dates) into a horizontal strip: the section pins and scrolling down slides it sideways, from an intro panel with arrows through the six tracks. A sideways trackpad or touch swipe counts as scrolling down. Links to a track (`index.html#track-d`) land on its panel. Phones, "reduce motion" and no JS keep the plain grid.
- `wire.js` draws the footer's land on every page: desert, stepped buttes and a far range as a wireframe grid in perspective, panning slowly as if riding past. Its sky runs up behind the small print and the mesh runs off the bottom edge; the pointer lifts the mesh a little. With "reduce motion" on it draws one still frame.
- `site.js` and `config.js` are the same as in `basic/`.
- `cursor.js` replaces the mouse pointer with a small white drop. Every control has a shape (buttons, and the nav, footer and standalone links as small dark pills), and the drop and the controls' borders are drawn as liquid (metaballs, in a small canvas that travels with the drop): within `REACH` a bead swells out of the nearest border and joins the drop with a smooth neck, on contact the drop slides through the border while the button gulps and carries on inside as a soft light under the button's surface (so you can still see where you're pointing), and pulling about 24px past the edge (`BREAK`) draws it back out until the neck pinches off. Links inside running text just take the drop and go bold. It's mouse-only; with "reduce motion" on nothing leans or springs.

## Fonts (three families)

- Titles: Big Shoulders Display 800, in all caps with tight tracking (Google Fonts).
- Body: Helvetica World. It's a licensed Linotype font, so it only shows where it's installed, and otherwise falls back to Helvetica Neue. To use it everywhere, self-host the licensed web-font files with `@font-face` at the top of `style.css`.
- Small labels: Space Mono (Google Fonts), regular and bold.

## Homepage hero

A super-wide panorama of layered wireframe mountains: peaks behind the title, stepped buttes that the title starts slightly sunk into, and canyon walls at both edges, all lit red by the fire in the valley. From back to front: sky with the far range, the title, mid range, near range, the rider, then the copy. The rider gallops left as you scroll. Only his small photo moves; his wind is drawn in a still band (`.hero-wind`) that finds him every frame (`data-track`), because a big moving layer was sometimes left blank by Chrome. The hero is about 1.6 screens tall: its scene pins in place for the first 60% of a screen of scrolling while each layer moves at its own speed (the buttes and canyon walls rise over the title, the title sinks, the rider gallops left), then it scrolls away. On phones the pin and parallax are off. The bottom of the hero fades into the page, so there's no hard edge before the first section.

- The hero is three images (`images/mtn-back.webp` with the sky and far range, `mtn-mid.webp`, `mtn-near.webp`, about 850 KB in total), rendered by `tools/build-mountains.py`. Each layer is a band of depth from one wireframe landscape seen in perspective, so the bands can slide past each other. The script also writes `images/mtn-mesh.json` for the live hero, so rerun it after changing the landscape. To change them, edit the numbers in that script and run `python3 tools/build-mountains.py` (it needs Google Chrome). Baking them keeps thousands of SVG paths out of the page. The film grain over the hero is two small repeating tiles in `style.css`.
- The interactive wind area fades out at its edges (a CSS mask on `.hero-wind`) and idles at 30 frames per second, speeding up only while you point at it or scroll.
- On the homepage the top bar is see-through over the hero and turns solid once you've scrolled past it. On phones it lies over the top of the hero instead.
- The event's headline date wears the teal-to-fire gradient (`.event`), sparingly: once per page, on the hero date, the FAQ's When and the conference date on the call for research (left to right on small text, top to bottom on big type). Nothing else uses it. Highlights (the "2027", links, markers, labels) are cardinal red, set as `--accent` at the top of `style.css`. Buttons are flat (no bevel or shadow), and content sits straight on the page: no cards or boxes unless something needs one (the board photos). The FMT-01 gradient (sea-glass teal into fire) lives on as light and type instead of panels: `--fmt-type` for the big numbers and a soft glow around the Format icons. Board photos are shown as they are.
- The motion uses CSS scroll timelines (see "hero parallax" in `style.css`), with no JavaScript. It runs in Chrome, Edge and recent Safari. Elsewhere the hero just stays still. With "reduce motion" on, nothing moves.
- The other pages open on a shorter hero (`.page-hero`) made of the same three layer images, so they're already cached from the homepage: the page's title and intro sit bottom left on a dark scrim over the land. Each page gets its own view of the panorama through the inline `--view` (crop position) and `--flip: -1` (mirrored). The far layers drift down as you scroll and the words lift away. The top bar is see-through over it, turns solid within the first quarter screen, and on phones sits above it. No rider, and no live canvas: still images only.
- `images/hero-rider.webp` is a placeholder, cut out of a reference photo. **Replace it with an image you have the rights to before launch.**
- The pixel rider next to "Stanford URTC" in the header is a placeholder logo. It's drawn in `style.css` (search for "placeholder conference logo").

## Content

- Board photos: `about.html#board`. Save square photos in `images/board/` (600×600 is plenty; WebP keeps them small) and change each `src`.
- `class="tbc"` marks unconfirmed details. Remove one only once that detail is confirmed.
- The sponsor list appears on both `index.html#sponsors` and `sponsors.html#our-sponsors`, as a row of logos (white, from `images/sponsors/`). Update both, and `basic/`. Every logo includes the sponsor's name. MathWorks' comes from its own GitHub site; PCBWay's from its GitHub profile picture (white background taken out); CircuitMess's is keyed out of its World Summit Awards winner image. Swap in the sponsors' own files when they send them.

## Search engines & AI agents

Everything an agent needs is plain text in the HTML; nothing important depends on JavaScript (the contact email is written out too, and `config.js` only overrides it).

- `index.html` carries schema.org JSON-LD in its `<head>`: the Event (name, May 15–16, 2027, Engineering Quad, in person with virtual attendance) and the organizing group. It holds only confirmed facts: no ticket offers, nothing marked tentative.
- Every page has a canonical URL, a fact-bearing meta description, and Open Graph/Twitter tags with `images/og.jpg` (the hero at 1200×630, without the placeholder rider) for link previews. The `basic/` pages point their canonical at the styled page, so search engines don't index the duplicate.
- `llms.txt` is a short fact sheet with links for AI agents, plus a guide to helping each kind of visitor (students, high schoolers, sponsors, volunteers) with true highlights and their next step; keep it in step with the pages; `sitemap.xml` lists the six pages.
- A `robots.txt` here would do nothing: crawlers only read it at the domain root (`yujunge07.github.io/robots.txt`, which doesn't exist, so everything may be crawled).
- **When a fact changes** (dates, venue, attendance, tracks, sponsors, contact, IEEE Xplore), update the page copy in both versions, the meta descriptions, the JSON-LD in `index.html`, `llms.txt`, and the `lastmod` dates in `sitemap.xml`. Agents repeat whichever copy they read, so they have to agree.
- **When the site moves to its own domain**, replace `https://yujunge07.github.io/urtc-website/` everywhere (canonicals, `og:` tags, JSON-LD, `llms.txt`, `sitemap.xml`).

## Image credits (the photos that follow the mouse on the call to submit, `images/stanford/`)

All via Wikimedia Commons; the homepage footer's small print carries the credits. The Stanford Bunny is cut out of its background. Resized (and some cropped) to 560px WebP.

- Stanley wins the DARPA Grand Challenge, 2005: DARPA, public domain. https://commons.wikimedia.org/wiki/File:Stanley2.JPG
- The Stanford torus space colony, 1975: painting by Donald E. Davis / NASA Ames, public domain. https://commons.wikimedia.org/wiki/File:Stanford_Torus_interior.jpg
- Gravity Probe B, 2004: NASA, public domain. https://commons.wikimedia.org/wiki/File:Gravity_Probe_B_in_Vandenberg%27s_Payload_Processing_Facility_(KSC-04PD0785).jpg
- SLAC's two-mile accelerator: Dicklyon, CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/), cropped. https://commons.wikimedia.org/wiki/File:SLAC_aerial.jpg
- The Stanford Bunny: render by G1malitm, CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). https://commons.wikimedia.org/wiki/File:Mesh_bunny.png
- Google's first computer at Stanford, 1996: Christian Heilmann, CC BY 2.0, cropped. https://commons.wikimedia.org/wiki/File:The_first_Google_computer_at_Stanford_(cropped).jpg
- The LSST Camera at SLAC, 2024: T. Lange / SLAC National Accelerator Laboratory, CC BY 4.0. https://commons.wikimedia.org/wiki/File:LSST_Camera_at_SLAC_(rubin-IMG_7695-CC).jpg
- The Stanford Cart, 1979: Don DeBold, CC BY 2.0. https://commons.wikimedia.org/wiki/File:Stanford_Cart_and_Hydraulic_Arm_(5900601910).jpg
- The Horse in Motion, 1878 (shot on Leland Stanford's farm, now the campus): Eadweard Muybridge, public domain. https://commons.wikimedia.org/wiki/File:Eadweard_Muybridge-Sallie_Gardner_1878.jpg
- Fermi Gamma-ray Space Telescope (main instrument built at SLAC), 2008: NASA, public domain; cut out of its white background. https://commons.wikimedia.org/wiki/File:Fermi_Gamma-ray_Space_Telescope_spacecraft_model.png
- Foldscope paper microscope (Prakash Lab, Stanford), 2014: U.S. National Archives, public domain, cropped. https://commons.wikimedia.org/wiki/File:FoldScope_-_DPLA_-_43d13ef03f776746b8fbaa6df4eec357_(page_1).jpg
- A cutaway section of SLAC's linear accelerator, 1962–66: Daderot, CC0, cropped. https://commons.wikimedia.org/wiki/File:Linear_accelerator_(cutaway_section),_Stanford_Linear_Accelerator_Center,_1962-1966_-_National_Museum_of_American_History_-_DSC00009.jpg
- BaBar silicon vertex tracker, SLAC: U.S. Department of Energy, public domain. https://commons.wikimedia.org/wiki/File:U.S._Department_of_Energy_-_Science_-_271_013_005_(9722483577).jpg
- Sun-1 workstation, 1982: Ik T, CC BY 2.0, cropped. https://commons.wikimedia.org/wiki/File:SUN-1_workstation_-_Computer_History_Museum_(25320304519).jpg
- Cisco AGS router, 1986 (software first written at Stanford): Michael Hicks, CC BY 2.0, cropped. https://commons.wikimedia.org/wiki/File:Cisco_Advanced_Gateway_Server_(AGS)_router_(1986)_-_Computer_History_Museum.jpg
- Stanford Solar Car Project's Luminos, 2013: Mark Shwartz / Stanford Precourt Institute, CC BY 3.0, cropped. https://commons.wikimedia.org/wiki/File:Standord_Luminos_at_World_Solar_Challenge_2013_(side).jpg
