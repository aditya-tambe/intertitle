# Film Diary — Design System v0.1

Open `index.html` in any browser to see the living design system. It's interactive: every control in the "Make it yours" panel is a setting users will have in the app.

## Files

| File | What it is |
|---|---|
| `tokens.css` | The design tokens. The app will import this file as-is. |
| `index.html` | Living documentation: principles, colour, type, space, motion, components, patterns, customisation. |

## How the tokens work

1. **Primitives**: spacing, type sizes and motion. These never change.
2. **User settings**: attributes on `<html>`. `data-type`, `data-corners` and `data-density` change fonts, radii and spacing.
3. **Semantic roles**: `--color-*` per `data-theme` × `data-mode` (Paper/Archive, Margin/Library, Golden Hour/Dusk).
4. **User overrides**: a custom accent is set inline after a contrast guardrail (4.5:1 for text, 3:1 for stars).

Components only read semantic roles, never raw colours.

## References

The visual language draws on four references:

- むちねこ concept sheet
- Margin book-tracker concept (Mariangelis Pagan Marcano)
- Kurosawa VHS archive site
- A golden-hour wallpaper

## Notes

- Fonts load from Google Fonts (all SIL Open Font License).
- Posters on the page are generated placeholders seeded from the film title. Real posters will come from TMDB.
