# vendor/ — third-party files served locally (no internet needed)

| Folder | What | Version | License |
|---|---|---|---|
| `bootstrap/` | Bootstrap CSS + JS bundle (includes Popper) | 5.3.3 | MIT |
| `bootstrap-icons/` | Bootstrap Icons **reduced to the icons WUfix uses** (13 KB font instead of 130 KB) | 1.11.3 | MIT |
| `fonts/` | DM Sans and Manrope (woff2, Latin + Latin-Extended) | via Fontsource | SIL OFL 1.1 |

Using a new icon? Run `python tools/build-icon-subset.py` (needs `pip install fonttools brotli`) to rebuild the small icon font; the full set is kept in `tools/icons-source/`.

To upgrade a library, replace its files with the new release and keep the same folder layout.
