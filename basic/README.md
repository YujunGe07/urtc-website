# Stanford URTC: basic version

The same content as the main site, as plain HTML with no styling, so it can be restyled from scratch.

- Preview: `python3 -m http.server 4321` in this folder, then open http://localhost:4321.
- `style.css` is linked on every page. It only has the `.sr-only` rule, which hides "(opens a Google Form in a new tab)" visually while screen readers still read it. Put the new styles there.
- `config.js` holds the links and emails, same as `../assets/js/config.js`. Edit this copy for this version.
- `site.js` fills those links and emails in, and sets the footer year.
- `team.html` redirects to `volunteer.html`, so old links keep working.
- Board photos go in `about.html#board`. Save square photos in `images/board/` and change each `src`. Copy or delete the `<li>` blocks to match the board.
- `class="tbc"` marks unconfirmed details. Remove one only once that detail is confirmed.
- The header and footer are repeated on every page. Change all seven when you edit them.
