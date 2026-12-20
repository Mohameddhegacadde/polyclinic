# DreamPOS theme (vendored CSS only)

Source: `pharmacy-pos-dreampos template/html.zip` → `html/assets/`.

Only the CSS is used. jQuery, `script.js`, DataTables and the JS plugins are **not** loaded;
their behaviour (sidebar collapse, submenus, dropdowns, tables) is re-implemented in React
under `resources/js/src/components/`.

Files:
- `bootstrap.min.css`: Bootstrap 5 build shipped with the template (unchanged).
- `style.css`: template stylesheet. Teal brand colours replaced by healthcare blue:
  `#0F9291→#1E6FD9`, `rgb(15,146,145)→rgb(30,111,217)`, `#0C807F→#185DB8`,
  `#DAEBEA→#E8F1FC`, `#C7E1E0→#CFE2F8`, `#0EA5A4→#2F80ED`, `#175780→#1A4FA0`,
  sidebar `#081F1F→#0B1F3A`. Source-map comments removed.
- `lucide.css` + `fonts/`: Lucide icon font (`<i class="icon-name">`), woff/woff2 only.
- `theme.css`: our own small overrides. Put new styling there, not in `style.css`.
