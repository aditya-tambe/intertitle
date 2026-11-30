# Intertitle: Design System 1.0

*A film journal, printed for one.* Intertitle is the working name. This version replaces v0.1, which is archived in `_archive/v0.1`. The full spec is in `DESIGN-LANGUAGE.md`.

## Files

| File | What it is |
|---|---|
| `tokens.css` | The design tokens. The app imports it as-is and maps it into Tailwind (spec §16). It contains only custom properties. |
| `index.html` | The living brand book, organised as Plates I–VIII. It is self-contained vanilla HTML, CSS and JS with no build step. Open it directly or serve it, for example at `http://localhost:5173/`. |
| `DESIGN-LANGUAGE.md` | The written spec. |

## How the tokens work

1. **Primitives** (`--p-*`): the space scale, radii, durations, font stacks and the grain tile. Components never read these.
2. **User settings** on `<html>`:
   - `data-type`: bookish, arthouse, bauhaus or mincho
   - `data-corners`: square, ticket or arch
   - `data-density`: comfortable or compact
   - `data-texture`: on or off

   All values are absolute px. There are no multipliers.
3. **Editions** (`[data-theme][data-mode]`): Cyanotype, Matinée, Magic Hour and Screening Room, each in light and dark. Each one sets every colour role, as well as cloths, per-cloth foils, `on-band`, grain, atmosphere and cover mix.
4. **Curated accents**: `data-accent="2|3|4"` per edition. A custom accent is band-snapped in OKLCH, contrast-checked by `fitAccent()` and set inline.
5. **Derived and component tokens** (lifts, hatch, sheet, cover, log cell…). These are declared on every `[data-theme]`, so nested previews resolve on their own. Any nested preview root should carry `data-theme`, `data-mode` and `data-type`.

## The page

- **Make it yours drawer**: edition, mode (light, dark or system), accent swatches plus a custom accent with a guardrail note, type, corners, density, shelf display, rating style, originals and texture. Choices persist to `localStorage`.
- **Plate VI**: a working phone prototype. Tap LOG, pick tonight's film and tap a star. This saves, stamps and accessions the film. Undo is available for 5s, and the sheet auto-closes after 4s of inactivity.
- **Plate IV audit**: computes every role × mode contrast live from this stylesheet.

## Notes

- Fonts load from Google Fonts and are all OFL:
  - Newsreader and Jost are always loaded.
  - Bodoni Moda, Shippori Mincho B1 and Zen Kaku Gothic New are loaded for the pairings.
- Covers are generated placeholders (Binding, Label, Still, Leader), seeded from the film. Real posters come from TMDB at runtime.
- Plates are original SVG engravings drawn in code.
