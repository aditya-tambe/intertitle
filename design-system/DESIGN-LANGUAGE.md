# Intertitle: Design Language 1.0

> **Working name: Intertitle.** In silent film, an intertitle is the printed card between scenes. This app is the printed text between the films you watch. The name is film-native, literary, ownable, and unrelated to Letterboxd. Fallbacks: *Matinée*, *Programme*.
>
> Status: final spec for the v1.0 rebuild. It replaces v0.1, which is archived in `_archive/v0.1`. Everything here is meant to be built exactly as written: `tokens.css` is imported as-is and mapped into Tailwind (§16). Any contrast ratio given in this document was computed in WCAG 2.x relative-luminance terms against the role's `bg`.

---

## 0. How to read this spec

- **MUST** statements are review gates. **Default** means a user can change it in Settings.
- Px values are CSS px at 1×. "Phone" means the 390-wide reference viewport, and every screen is also checked at 375×667.
- Where this spec and an earlier draft disagree, this spec wins. §17 lists every contradiction it resolves.

---

## 1. Concept

The app is a **private press edition of your film life**. Every screen should look like a page from a well-kept film journal or programme: laid paper, a sturdy serif set large and light, tiny tracked captions, hairline rules, an engraved plate in a single ink, and **one** opaque mustard block that marks the word or number that matters. Films are objects on a ruled shelf, not tiles in a feed.

**Three signatures.** Every screen uses at least one, and no screen uses all three loudly.

1. **The Arch.** A 1px hairline arch frames the masthead, and its sides drop straight down to become the side rules of the shelf. Apart from that it appears **only** as the Year-in-film frame, the empty-state frame and the Log tab cell (in Arch corners). It is always a line and never a filled card.
2. **The Marker.** An opaque, flat, square-cornered block sits behind one word or one numeral. It overhangs the glyphs by 0.12em on the left and 0.20em on the right, and sits 0.08em low. There is at most **one per screen**. It is never a gradient, never translucent, and never derived from the accent.
3. **The Plate.** A single-ink engraving (cross-hatched line art) of a film-world object, always captioned like a book plate (`PL. III · THE PROJECTIONIST`).

**Supporting cast.** These are used in the app: the **line-arrow CTA** ("Log it ———›"), the **ticket punch** (watched state), the **accession number** (`No. 0412`), the **stamp** (log confirmation), the **leader ring** (loading and sync), and **original titles in original script** set in small tracked type (`THRONE OF BLOOD / 蜘蛛巣城`).
**Docs and share card only:** sprocket rule, fleuron, and ribbon notch. The perforation rule is allowed in the app *only* as part of the Ticket corner style (§7).

**Spirit (after Hugh Howey's NEO):** opinionated, few choices per screen, "a journal, not a database". Customisation is curated at the level of whole **editions**, so no combination can look broken.

**The archive grows.** Every logged film is *accessioned*: it gets a running number (`No. 0413`). The running count is the hero numeral of Today and Stats, so the free-stats promise shows on the first screen.

### What v0.1 did wrong, and what fixes it here

| v0.1 | Intertitle 1.0 |
|---|---|
| Bauhaus clip-art covers in 12 saturated hues | Four quiet, theme-owned placeholder archetypes (Binding, Label, Still, Leader), chroma ≤ 0.08, never two identical neighbours (§9) |
| Cormorant 500 + Inter, timid scale, oldstyle digits | Bookish is two families: Cormorant Garamond for every serif role (500–600 under 20px, lining figures) and Jost labels; Newsreader only for long prose; 11px labels against 56–160px display (§5) |
| Vermilion pill, red stars, red FAB, salmon `<mark>` | Ink stars, ink primary bar, line-arrow CTA, opaque marker token, accent at most once per screen (§3.8, §12) |
| Three near-identical beige themes | Four editions with real material, each a full light + dark world (§3) |
| Random-height "bar-chart" shelf | Ruled library shelf inside the arch, plus a pull-out archive carousel. Equal heights, labelled spines (§12.3) |
| Docs page with sticky settings rail, numbered 01–09 | Spec-sheet poster, sections captioned PLATE I–VIII, floating "Make it yours" drawer (§15) |
| Pills everywhere, 28px targets, three border logics | One border logic, control heights 32/40/48, `--hit` 44 guaranteed, corner setting changes character (§7) |
| Log sheet with clipped Done button | Log sheet tested at 375×667. One star tap saves and stamps, and the sheet stays open for extras (§12.5) |

---

## 2. Principles (each one is testable)

1. **Paper first.** The background is never #FFF or #000. Every neutral is warm (OKLCH hue 60–80°). The only exception is the engraving ink.
2. **Posters carry the colour.** UI chroma is ≤ 0.04 OKLCH, except for the accent, the marker and the engraving ink. Placeholder covers are ≤ 0.08.
3. **One marker, one accent.** Each screen has at most one marker block and one accent-coloured element. Stars are ink.
4. **Lines, not boxes.** Grouping uses 1px rules and space. Cards exist only for sheets, dialogs and the Ticket corner style.
5. **Scale is the drama.** In-app text sits between 11 and 19px. Hero moments jump to 56px or more. The only thing between 20 and 31px is `quote` (28) and the sheet or dialog headline (24).
6. **Exactly one hero per screen:** one cover, one plate, one numeral, *or* the arch with its content. Everything else goes in the tight zone.
7. **Two taps to log, from anywhere.** Long-press a cover, swipe a row, or use the Log tab, where Tonight and recent watchlist films are one-tap targets. The first star tap saves.
8. **Yours, within the press's rules.** You choose an edition and refine it. Every refinement is pre-tuned per edition.

---

## 3. Editions and colour

### 3.1 Token tiers
- **Tier 1, primitives** (`--p-*`): raw ramps (hex, OKLCH noted in `tokens.css` comments), the size scale, radii, durations, font stacks. Components never read tier 1.
- **Tier 2, semantic** (`--color-*`, `--type-*`, `--space-*`, `--radius-*`, `--atmos-*`): set per `[data-theme][data-mode]`, `[data-type]`, `[data-corners]`, `[data-density]`. **There are no multipliers.** Every pairing and density defines absolute px values.
- **Tier 3, component** (`--sheet-radius`, `--tabbar-h`, `--cover-radius`, `--row-h`, `--spine-w-*`…), which reference tier 2 only.
- **Runtime attributes on `<html>`:** `data-theme` (cyanotype | matinee | magichour | screening), `data-mode` (light | dark), `data-type` (bookish | arthouse | bauhaus | mincho), `data-corners` (square | ticket | arch), `data-density` (comfortable | compact), `data-texture` (on | off), `data-rating` (stars | ten | like), `data-originals` (show | hide | different).
- **Display mode is a per-collection prop** (`<Collection display="grid|shelf|list">`), not a global attribute.
- Derived roles are declared on `[data-theme]` selectors (not only on `:root`), so nested theme previews (docs mini-posters, onboarding phones) resolve on their own.

### 3.2 Semantic colour roles (every theme defines all of them)
| Role | Meaning | Minimum contrast vs `bg` and `surface` |
|---|---|---|
| `bg` | page paper | – |
| `canvas` | behind sheets, outer desktop margin | – |
| `surface` | sheets, dialogs, raised paper | – |
| `sunken` | wells, textarea, pressed fill | – |
| `ink` | primary text, icons, filled stars, primary bar | 4.5 (actual ≥ 10.7) |
| `ink-2` | secondary text, **all** tracked caps labels below 12px | 4.5 (actual ≥ 7.4) |
| `muted` | meta, captions (≥ 12px only when tracked) | 4.5 on bg, surface, sunken **and** canvas |
| `rule` | decorative hairlines, row dividers | – (decorative) |
| `rule-strong` | control borders, shelf ledge, ledger lines, the ruled textarea frame, focus-adjacent boundaries | 3.0 on bg, surface, sunken **and** canvas (controls sit on every one of them) |
| `star-empty` | empty star outline, empty calendar dots in Stats | 3.0 on bg, surface, sunken and canvas |
| `accent` | fill for the one accent element | – |
| `on-accent` | text on accent | 4.5 vs accent |
| `accent-text` | accent used as text | 4.5 |
| `marker` | opaque highlight block | – |
| `on-marker` | text on marker | 4.5 vs marker |
| `engraving` | plate ink | 3.0 |
| `focus` | focus ring | 3.0 |
| `danger`, `success` | states (always paired with text or icon) | 4.5 |
| `cloth-1…6` | placeholder cover cloths | – |
| `label-band` | the bone label band on Label/Binding archetypes and spines | – |
| `foil-1…6` | cover frame, ornament **and title** on cloth | 4.5 vs its own cloth (cover text is text; checked per cloth, `foil-n` on `cloth-n`). **The only foil tokens that may set text.** |
| `foil` (bare) | a decorative tint for hairline ornament on its own cloth | **Ornament only, never text.** It fails 4.5 on most cloths (Cyanotype light `#C9A85A` is 1.39:1 on cloth-4, Dusk `#C9A86A` 1.22:1 on cloth-3, Matinée light 1.34:1 on cloth-6). Covers always read `foil-n`. |
| `seal` | hanko seal fill (Screening Room and Matinée only) | – |

**Non-colour theme tokens:** `--grain-opacity`, `--grain-blend`, `--rule-w`, `--atmos-wash`, `--atmos-shadow`, `--atmos-beam`, `--vignette`, `--poster-treatment`, `--numeral-family`, `--numeral-weight`, `--display-weight`, `--lift-1`, `--lift-sheet`, `--lift-cover`, `--stamp-style` (hairline | seal), `--cover-mix` (archetype weights, §9).

### 3.3 Edition A: **Cyanotype** (default flagship, after Margin)
Cream laid paper, warm ink, engraving blue and a mustard marker. The default corner style is Arch and the default display is the Library shelf.

| Role | Light: "Cyanotype" | Dark: "Blueprint Night" |
|---|---|---|
| bg | `#F2ECDF` | `#1C1B19` |
| canvas | `#E7E0D0` | `#141312` |
| surface | `#F7F2E7` | `#252320` |
| sunken | `#EAE3D3` | `#171615` |
| ink | `#221E1A` (14.1:1) | `#ECE6DA` (13.9:1) |
| ink-2 | `#3E3830` (9.8) | `#C9C1B2` (9.6) |
| muted | `#655F56` (5.4; 5.7 surface; 4.9 sunken; 4.8 canvas) | `#9A9184` (5.5; 5.0 on surface) |
| rule | `#D6CCB8` | `#34312C` |
| rule-strong | `#857B69` (3.5; 3.17 canvas; 3.26 sunken) | `#736D62` (3.4; 3.05 on surface) |
| star-empty | `#837866` (3.7; 3.30 canvas) | `#7C7468` (3.7) |
| accent | `#2F4C8F` | `#8FA8D8` |
| on-accent | `#F7F2E7` (7.4) | `#1C1B19` (7.2) |
| accent-text | `#2F4C8F` (7.0) | `#9DB3DD` (8.1) |
| marker | `#E3B23C` | `#C99A3A` |
| on-marker | `#221E1A` (8.4) | `#1C1B19` (6.7) |
| engraving | `#3A5A9E` (5.7) | `#9DB3DD` (8.1) |
| focus | `#2F4C8F` | `#9DB3DD` |
| danger | `#9E2B1F` (6.3) | `#E07A66` (5.9) |
| success | `#4C6B3C` (5.1) | `#9DB88A` (7.9) |
| cloth 1–6 | sage `#7E8E6E` · oxblood `#6B2D28` · faded navy `#3B4A63` · ochre `#B48A43` · bone `#D8CEB8` · slate `#5C6064` | `#4E5A42` · `#55231F` · `#2E3A4F` · `#5A4520` · `#B5AC97` · `#474A4E` |
| label-band | `#E9E0CC` | `#CFC6B2` |
| foil | per cloth, all ≥ 4.5: `#252015` · `#C9A85A` · `#D3B878` · `#2A2418` · `#65552B` · `#EFE3C2` | `#E6D3A0` · `#BCA267` · `#BCA267` · `#E6D3A0` · `#4A3E22` · `#E6D3A0` |
| seal | – (uses the hairline stamp) | – |

Non-colour settings:
- Grain is 0.05 multiply (light) and 0.06 screen (dark). `--rule-w` is 1px. Numerals are Cormorant Garamond 400 (light) and 500 (dark), tracking 0.
- **Beam (light only):** `--atmos-beam: linear-gradient(118deg, transparent 30%, rgba(243,222,176,0.22) 42%, rgba(243,222,176,0.10) 58%, transparent 70%)`, a 28° shaft on **hero regions only** (Today arch, Year card).
- Dark vignette: `radial-gradient(120% 80% at 50% 0%, rgba(236,230,218,0.04), transparent 70%)`.
- `--stamp-style: hairline`. Cover mix: Binding 50 · Still 25 · Label 15 · Leader 10.

### 3.4 Edition B: **Matinée** (after the むちねこ spec sheet)
Monochrome Bauhaus paper built on the むちねこ ramp (#111111 #333333 #777777 #BEB8AD #E6E1D7 #F6F4EE). The accent is ink itself. The marker is an **inverted ink block** (paper text on ink) for a printed punch. The default corner style is Ticket and the default display is Grid.

| Role | Light: "Matinée" | Dark: "Late Show" |
|---|---|---|
| bg | `#F6F4EE` | `#191817` |
| canvas | `#ECE8DF` | `#111110` |
| surface | `#FBFAF6` | `#222120` |
| sunken | `#EDEAE2` | `#141413` |
| ink | `#111111` (17.2) | `#EDEAE3` (14.8) |
| ink-2 | `#333333` (11.5) | `#C8C3BA` (10.1) |
| muted | `#67635C` (5.4; 5.7 surface; 5.0 sunken; 4.9 canvas) | `#8F8A82` (5.2; 4.7 on surface) |
| rule | `#E6E1D7` | `#2F2D2A` |
| rule-strong | `#87817A` (3.5; 3.15 canvas; 3.2 sunken) | `#716C64` (3.4; 3.09 on surface) |
| star-empty | `#847E77` (3.65; 3.28 canvas) | `#77726A` (3.7) |
| accent | `#111111` | `#EDEAE3` |
| on-accent | `#F6F4EE` | `#191817` |
| accent-text | `#111111` | `#EDEAE3` |
| marker | `#111111` (inverted block) | `#EDEAE3` (inverted block) |
| on-marker | `#F6F4EE` (17.2) | `#191817` (14.8) |
| engraving | `#333333` | `#BEB8AD` |
| focus | `#111111` (with 2px bg gap) | `#EDEAE3` |
| danger | `#8E2A1E` (7.6) | `#D97A6A` (5.9) |
| success | `#3F5A36` (7.0) | `#93AE85` (7.3) |
| cloth 1–6 | `#333333` · `#4A4743` · `#7E7E7E` · `#A39D92` · `#BEB8AD` · `#D2CCC0` | `#2A2927` · `#3A3835` · `#55524D` · `#6E6A63` · `#8F8A82` · `#B0AAA0` |
| label-band | `#F6F4EE` | `#D2CCC0` |
| foil | `#EDEAE2` on cloths 1–2; `#111111` on 3–6 (all ≥ 4.6) | `#D8D3CA` · `#D8D3CA` · `#E2DED6` · `#F0EDE7` on 1–4; `#191817` on 5–6 |
| seal | `#111111` (ink seal, paper monogram) | `#EDEAE3` |

Non-colour settings: grain 0.03 · rule-w 1px · numerals Jost 200 (light) / 300 (dark) in Bookish and Bauhaus (Arthouse and Mincho keep their own numeral face) · `--stamp-style: seal` · plates drawn in the **flat** variant (§4.4) · Cover mix: Binding 40 · Label 30 · Leader 20 · Still 10.

### 3.5 Edition C: **Magic Hour** (golden-hour light)
Sun-bleached sand under a fixed warm wash, with long diagonal window shadows on hero regions. Umber ink, a safelight accent, and thin sans numerals like a lock-screen clock. The default corner style is Arch, the default display is List, and the default rating is 10-point.

| Role | Light: "Magic Hour" | Dark: "Dusk" |
|---|---|---|
| bg (base under the wash) | `#F1E3C8` | `#201A15` |
| canvas | `#E3D0AE` | `#17120E` |
| surface | `#F7EDDA` | `#2A221B` |
| sunken | `#EADAB9` | `#1A1511` |
| ink | `#2B2118` (10.8 at darkest wash stop) | `#F0E2CA` (13.5) |
| ink-2 | `#4A3A2A` (7.5) | `#D4C3A6` (10.0) |
| muted | `#66523D` (5.1 at darkest stop; 6.3 at lightest) | `#A8957A` (5.9) |
| rule | `#DCC7A3` | `#3A2F25` |
| rule-strong | `#8A6E4E` (3.3 at darkest stop; 3.14 canvas) | `#806C55` (3.4; 3.1 surface; 3.2 at the lightest wash stop `#2A2018`) |
| star-empty | `#85694A` (3.5) | `#85705A` (3.7) |
| accent | `#9A4A1A` (safelight sienna) | `#E59A55` |
| on-accent | `#F7EDDA` (5.4) | `#201A15` (7.5) |
| accent-text | `#8C4318` (4.9 at darkest stop) | `#E8A56A` (8.2) |
| marker | `#EDB24A` | `#8A5A22` |
| on-marker | `#2B2118` (8.3) | `#F0E2CA` (4.6) |
| engraving | `#7A4E2A` (sepia plate, 4.9) | `#D9B78A` (9.1) |
| focus | `#9A4A1A` | `#E59A55` |
| danger | `#9B2C1E` (5.2) | `#E58370` (6.4) |
| success | `#4A5C30` (5.0) | `#A7B98A` (8.2) |
| cloth 1–6 | ochre `#B48A43` · rust `#95512F` · sand `#CDB48E` · umber `#6E5640` · dusty sage `#8A9A7B` · teal-grey `#4F6B67` | `#997539` · `#7F4528` · `#AE9978` · `#5E4936` · `#758369` · `#435B58` |
| label-band | `#F3E6CC` | `#D9C6A4` |
| foil | `#2E2216` · `#F3DEB0` · `#5A4127` · `#F3DEB0` · `#2E2216` · `#F5E4BD` (all ≥ 4.5) | `#100C07` · `#F0DDB4` · `#3A2B1C` · `#D6BD8E` · `#18110B` · `#F0DDB4` |
| seal | – | – |

Non-colour settings:
- `--atmos-wash`: `linear-gradient(160deg, #F7ECD7 0%, #F1E3C8 45%, #E8D3AF 100%)`, fixed to the viewport. Dark: `linear-gradient(170deg, #2A2018 0%, #201A15 60%, #18130F 100%)`.
- `--atmos-shadow`: three bars, each 22% wide, skewX(−28°), `#7A5F40` at 7% with an 18px blur, spaced 14% apart. **Today hero and Stats hero only.** Dark: `#000` at 18%.
- grain 0.06 · numerals **Jost 200** (light) / 300 (dark).
- `--lift-sheet: 18px 22px 40px rgba(122,95,64,0.22)`, a long warm shadow from a top-left light.
- `--poster-treatment`: TMDB posters get a multiply overlay of `#F3DEB0` at 8%. They are never desaturated.
- `--stamp-style: hairline`. Cover mix: Still 40 · Binding 35 · Label 15 · Leader 10.

### 3.6 Edition D: **Screening Room** (after the Kurosawa archive)
A charcoal stage with bone type. Red is used as **small typographic jewellery** only, plus one full-strength appearance in the hanko seal. The default corner style is Square, the display is the Archive carousel, and dark mode is the flagship.

| Role | Dark: "Screening Room" (flagship) | Light: "House Lights" |
|---|---|---|
| bg | `#1F1E1C` | `#ECE7DD` |
| canvas | `#121110` | `#E0DACE` |
| surface | `#282624` | `#F4F0E8` |
| sunken | `#181716` | `#E3DDD1` |
| ink | `#ECE8E1` (13.6) | `#1A1918` (14.3) |
| ink-2 | `#BDB7AE` (8.4) | `#3A3734` (9.6) |
| muted | `#9C968D` (5.7; 5.1 on surface) | `#615C55` (5.4; 5.8 surface; 4.9 sunken; 4.8 canvas) |
| rule | `#34322F` | `#D3CCBF` |
| rule-strong | `#78736B` (3.5; 3.2 on surface) | `#807869` (3.5; 3.14 canvas; 3.23 sunken) |
| star-empty | `#77726A` (3.5) | `#7E7669` (3.6; 3.22 canvas) |
| accent | `#ED6A52` (shu red: **small type and the 6px "now" dot only**) | `#B3301C` |
| on-accent | `#121110` (6.1) | `#F4F0E8` (5.5) |
| accent-text | `#ED6A52` (5.4) | `#B3301C` (5.1) |
| marker | `#C29243` (tungsten amber block) | `#1A1918` (inverted block) |
| on-marker | `#121110` (6.7) | `#ECE7DD` (14.3) |
| engraving | `#CFC8BC` (bone plate) | `#3A3734` |
| focus | `#ECE8E1` (with 2px bg gap) | `#1A1918` |
| danger | `#F07A62` (6.1) | `#9E2B1F` (6.0) |
| success | `#9DB88A` (7.7) | `#4C6B3C` (4.9) |
| cloth 1–6 (tape cases) | `#2A2826` · `#4A2621` · `#24303F` · `#5B574E` · `#2F3A33` · `#5E4A2F` (plus tape-label stripes `--color-stripe-red` `#8E2F22` and `--color-stripe-amber` `#A0803F`, artwork only) | `#5C6064` · `#6B2D28` · `#3B4A63` · `#7E8E6E` · `#4A4743` · `#95512F` |
| label-band | `#E4DDCF` | `#F4F0E8` |
| foil | `#E4DDCF` | `#F4F0E8` |
| seal | `#B8321F` with bone `#F4F0E8` monogram (5.3) | `#B3301C` |

Non-colour settings:
- grain 0.07 screen.
- `--vignette`: `radial-gradient(110% 70% at 50% 0%, rgba(255,240,220,0.05), transparent 65%)`, plus inner edge darkening `inset 0 0 120px rgba(0,0,0,0.25)` on the stage band.
- `--poster-treatment`: posters get `0 0 40px rgba(236,232,225,0.06)` (a projector glow).
- Numerals: Mincho (the default pairing) keeps Newsreader 300 (dark) / 200 (light); under Bookish they are Cormorant Garamond 500 / 400.
- The primary button is an **inverted bone box** and never red.
- `--stamp-style: seal`. Cover mix: Label 60 · Binding 20 · Leader 20 · Still 0.

### 3.7 Accent: curated swatches, with guardrails
Each edition offers four curated accents, named after print and film processes, plus **Custom**. All of the hexes below are verified ≥ 4.5:1 as text on their edition's `bg` (light values on light, dark values on dark).

| Edition | Accent 1 (default) | 2 | 3 | 4 |
|---|---|---|---|---|
| Cyanotype | **Cyanotype** `#2F4C8F` / `#8FA8D8` | **Oxblood** `#7A2620` / `#D9928A` | **Verdigris** `#2F6A5E` / `#8CC2B3` | **Aubergine ink** `#4E3352` / `#B9A3C4` |
| Matinée | **Ink** `#111111` / `#EDEAE3` | **Bleach bypass** `#3F5F5C` / `#93B5B0` | **Carbon red** `#8E1F17` / `#E08A80` | **Graphite blue** `#3B4A63` / `#A3B3D1` |
| Magic Hour | **Safelight** `#9A4A1A` / `#E59A55` | **Autochrome** (olive) `#5A5A1E` / `#B8B86A` | **Dusk rose** `#8A3E3A` / `#E39A94` | **Shade teal** `#275A5A` / `#7FC0BE` |
| Screening Room | **Shu** `#ED6A52` / light `#B3301C` | **Ektachrome** `#7FA6D6` / `#2F5E8A` | **Nitrate** `#9FB8A6` / `#3F6A4A` | **Bone** `#ECE8E1` / `#1A1918` |

**Custom guardrail (keeps and extends v0.1 `fitAccent()`):**
1. Convert the colour to OKLCH and snap it into the edition's band, keeping the hue. Light modes: L 0.36–0.50. Dark modes: L 0.70–0.82. Chroma is capped at **C ≤ 0.12** in both, so a custom accent stays paper-and-ink, never neon.
   - **1b · Neutral picks** (C < 0.02: white, grey, black). A neutral would otherwise land on a grey indistinguishable from `muted` or `ink-2`, and a fixed warm hue (the old 70°) sat right on the mustard / amber markers (Cyanotype dark fitted black, #808080 and #1A1A1A all to #CB8E6A against the marker #C99A3A, OKLab 0.067).
     - Editions whose marker is **achromatic** (Matinée, both modes; House Lights) map a neutral pick to their own ink accent (Matinée: *Ink*; House Lights: *Bone*). Note: *"Neutral picks use this edition's ink accent."* Mono stays mono, never brown.
     - Every other edition warms the pick toward **its own default accent hue** (Cyanotype ≈ 265°, Screening ≈ 30°, Magic Hour ≈ 50°) at C 0.05, so it never starts on the marker. Note: *"Neutral picks are warmed toward this edition's own accent hue, clear of the marker."*
2. **No app-green.** A hue in the 125–165° band (the generic "tracker green") turns to olive (115°) below 145° or to verdigris (178°) from 145°, with C ≤ 0.08. No later step may turn a hue into this band.
3. **Gamut-map before measuring.** Every candidate is mapped in OKLCH (keep L and H, reduce C until r, g and b are all inside 0–255) and every check below is made on the mapped hex, never on a clipped one (clipping, e.g. a blue channel stuck at 00, is why chroma never reached its target in the old loop).
4. Check fill vs `on-accent` ≥ 4.5, `accent-text` vs `bg` ≥ 4.5, and `focus` ≥ 3.0. Magic Hour checks text against its worst wash stop: `#E8D3AF` (light) and `#2A2018` (dark). If any check fails, step L by 0.01 until all pass. **These checks re-run after every later step.**
   - **4b · Ink separation.** The fitted accent must sit at an OKLab distance ≥ 0.08 from the edition's `ink`, `ink-2` and `muted`, or it vanishes on the now-dot, the original-title line and the active star. While it is closer: step C up by 0.01 (cap 0.12); then slide L by up to ±0.08 to the passing value furthest from the inks; then turn the hue ±25°.
   - **4c · Marker separation.** If the marker is chromatic (OKLCH C ≥ 0.03), the accent must sit at an OKLab distance **≥ 0.12** from it (one marker, one accent). While it is closer, turn the hue another 15° away from the marker (90° at most), then step L away from the marker's L (0.06 at most).
   - **4d · Snap.** If any rule still fails, the pick snaps to the nearest curated swatch that passes every rule, with a note that says why, e.g. *"Too close to the ink on Magic Hour paper; using Shade teal."*
5. Show a plain-language note under the picker, e.g. *"Deepened slightly so text stays readable on Cyanotype paper."* "Turned away from the marker hue" only appears when the hue actually moved; *"Given a little more colour so it stands apart from the ink"* only when the final hex really is ≥ 0.08 from the inks. The docs stress strip (Plate VII) lists the known hard cases (black, #1A1A1A, #808080, white, #FFFF00, #FFFFE0, #E3B23C, #F0E68C, #FFEEDD, #FF00AA) across Blueprint Night, Screening Room, Magic Hour, Matinée, Late Show and House Lights, with both separations.
6. Curated swatches are hand-tuned and exempt from step 3. The one near-hue pair, Dusk's Safelight `#E59A55` against its umber marker `#8A5A22`, is separated by about 0.25 OKLCH lightness.
7. Custom and curated accents reach nested previews of the same edition (tokens.css §7): the root carries `data-accent` (`2`–`4` or `custom`) and, for custom, the fitted `--ua-light`, `--ua-light-on`, `--ua-dark`, `--ua-dark-on`.
8. The accent **never** feeds the marker, the stars, the engraving, the cloths or the seal. In the docs the custom swatch is a hairline ring with a `+` in `ink`, filled with the fitted colour once one is chosen.

### 3.8 Where colour may appear (a review gate)
- **Accent, at most once per screen, as exactly one of:**
  - the 6px "now" dot in Diary
  - the active star (the last full or half star) while scrubbing in the log sheet; the other filled stars stay `ink`
  - the original-title line on the film-detail hero or the focused carousel item
  - links inside review text (review text is its own screen context)
- The accent is **never** a large fill. The Log tab cell is always ink.
- **Marker, at most once per screen, on one of:** one word in a hero line or empty state, the hero numeral's unit or count on Stats, or the 3px active-tab underline. If the tab underline is visible, it *is* that screen's marker, so the only other marker allowed is a word in an empty state when no tab bar shows (onboarding, Year card). For hero text on screens with the tab bar, use `--marker-tab: ink` (§12.9).
- **Stars:** filled stars are `ink` and empty stars are a 1px `star-empty` outline. Only the active star takes the accent, and only while scrubbing.
- **Original-title line:** `muted` in lists and grids, `accent-text` only on the detail hero and the focused carousel item.
- **Red in Screening Room:** small type, the now-dot and the seal. Nothing else.

### 3.9 Forced colours
Under `@media (forced-colors: active)`:
- hairlines and rules become `CanvasText`
- the marker becomes `Mark` with `MarkText`
- focus becomes `Highlight`
- covers keep a 1px `CanvasText` frame
- grain, atmosphere and vignette are removed
- stars use `CanvasText` with a fill or outline distinction
- every selected state drawn by an ink fill (segmented control, switch, boxed toggle, decade filter, date strip, heart toggle) is painted `Highlight` / `HighlightText` with `forced-color-adjust: none`, or the chosen option would vanish into `Canvas`
- the active-tab marker bar becomes a `CanvasText` bar; a selected edition card and swatch take a `Highlight` outline

---

## 4. Brand assets

### 4.1 Wordmark
- `INTERTITLE` in Newsreader 400 at opsz 16, all caps, tracking 0.42em, in `ink`. In the app header it is 13/16, centred under the arch apex.
- On the docs plate it is 88px, weight 300, opsz 72, tracking 0.32em.
- Lock-up: `INTERTITLE`, a 40×1px `ink` chapter rule 12px below, then `A FILM JOURNAL` in `label` 12px below that.

### 4.2 App icon
- **The mark is the portal** (the monogram, below) drawn at icon scale. **Never a dot over a stem:** a bar with a dot reads as a lower-case *i*, and on a seal or a spine foot it reads as the universal info icon.
- **Primary (manifest icon):**
  - The tile is `#F2ECDF`.
  - A 1px-at-48px (scales to 2px at 192px) `ink` portal: a 2:3 arch 40% of the tile wide and 60% tall (a semicircle head, straight legs), its base at 82% height, standing on an `ink` baseline that overhangs each leg by 10%.
  - The doorway is lit: inside the outline, inset by a hairline gap, the arch shape is filled `#E3B23C` (golden light through an open door).
- **Maskable variant:** the same artwork scaled into the central 80% safe zone.
- **Dark / Screening variant:** a `#1F1E1C` tile with a `#ECE8E1` portal and a `#C29243` doorway.
- **Tested alternate (docs only, not shipped in 1.0):** a "setting sun", where a mustard disc sits low in the doorway, cropped by the base. Both versions must be checked at 48px and 29px (iOS settings size) before freeze.
- **Monogram: the portal.** The masthead arch as a 2:3 outline (6 × 9 on a 12-unit grid: semicircle head, two straight legs) standing on a 1px baseline that overhangs each leg. Stroke 1–1.25px at every size (non-scaling). Used inside the seal (22px in the 28px seal), at the foot of every titled spine and label cover (≥ 14px box, so the arch itself is ≥ 10px tall), in an untitled tape label, and as the app icon. It is never smaller than 10px tall and never a dot over a stem.

### 4.3 Ornament kit
| Ornament | Spec | Allowed in |
|---|---|---|
| Arch | **A portal, never a dome:** one semicircle whose diameter equals the frame width, then two straight legs of equal length down to the base (the last shelf rule, or a baseline). Draw it as `border-radius: calc(W/2) calc(W/2) 0 0` with W known (container units: `--aw: min(100cqi, 600px)`), or `50% 50% 0 0 / X%` on a fixed aspect-ratio box (portrait 4:5 → X = 40%); never `999px` on a box wider than twice its height. Content is clipped by the arch (`overflow: hidden`) and starts at the spring line, so nothing crosses the curve. 1px (`--rule-w`) stroke in `ink-2` (Cyanotype, Magic Hour), `ink` (Matinée), or `rule-strong` (all dark modes). No fill. | Masthead, Year card, empty-state frame, Log tab cell (Arch corners), library shelf, edition cards (portrait, height ≥ 1.25 × width, 24px side insets, plate at 55% of the width) |
| Line-arrow | A 1px horizontal line with an open chevron head (7px legs at ±35°, same stroke). Lengths are 40 (inline), 56 (default CTA) and 96 (hero). It extends 8px on press with `--ease-settle`. Back = reversed. | App |
| Chapter mark | A 40×1px `ink` rule, 12px under screen titles and the wordmark. | App |
| Ticket punch | A 6px hole in the cover's top-right corner, inset 7px: `canvas` fill with a 1px inner hairline (`ink` at 30%), no drop shadow. It marks a watched film **only where watched and unwatched films mix**: the watchlist, search and mixed grids. The shelf, diary and archive never show it. | App |
| Stamp | **Hairline style:** a double box (1px, a 2px gap, 1px), with `label` caps inside, 8px × 14px padding, rotated −6°, in `accent-text`. **Seal style:** a 28px square in `seal` with the bone or paper portal monogram (22px box), beside the caps text in `ink`, rotated −4°. | App (log confirmation, film detail "last logged") |
| Leader ring | A 1px circle with crosshairs (1px `rule-strong`), a sweeping 1px wedge in `ink` at 20%, and a centred `numeral`-family digit counting 8→1 (onboarding step counter) or no digit (spinner). | App (loading, sync, onboarding) |
| Perforation rule | 2px dots every 6px in `rule-strong`. | Ticket corners only (sheet divider, notched cards), docs, share card |
| Sprocket rule | 6×4px holes every 12px, in `rule-strong`. | Docs, share card |
| Fleuron | A 4-point star made of two crossed lozenges. Between docs plates: a 12px fleuron flanked by two 80px `rule-strong` hairlines. | Cover ornament, docs plate breaks and credits bullets, share card |
| Ribbon notch | A 2×10px notch at a cover's top edge. | Docs, share card (in the app, watchlist state uses the ribbon icon in the caption) |

### 4.4 The Plates (illustration language)
- **Style:** a 19th-century wood-engraving or etching pastiche, not line icons with a pattern fill.
  - **Light comes from the top left, and every weight is keyed to it.** Three stroke weights only: **1px** outlines on the lit side, **1.75px** on the shadow side (the same outline laid again and masked to the form's lower right), **0.5px** for detail and contour hatch. They scale gently with the plate (×0.8 small … ×1.4 at 400 wide).
  - **Hatching steps by form, at two angles.** Light: one sparse angle (0.4 at 4.6 pitch, −35°). Mid: the same angle, closer (0.5 at 3). Shade: two angles crossed (0.45 at 2.6). Deep: a tighter cross (0.45 at 1.8). Every hatched form is laid twice: its own tone everywhere, then the next darker tone masked to its shadow side, so density steps from dense in shadow to sparse in light within one shape. Never a single 45° fill. Stipple is reserved for light (beams, screens).
  - **Contour lines follow volume:** round things (reels, lens barrels, magazines, seat backs, the cat's back) get concentric or bowed strokes on their shadow side, clipped to the shape.
  - **Drawn outlines, not primitives:** boxes have a small cut corner and sides that bow 0.4 units proud, the way a burin runs off the ruler. No rounded-rect primitives.
  - **The ground plane** is tapered horizontal strokes (each a long lozenge, thick at its middle), shorter, thinner and more broken as they come forward. Never a flat rule.
  - **One hero plate at 400 wide carries all of this.** Between 120 and 299 wide the plate keeps every trait at lighter weights. Below 120 it simplifies: no light tone, no shadow pass, no contours, half the ground.
  - No text smaller than 8px as rendered. Small labels are drawn as marks (chalk strokes, a dashed rule), never as tiny type.
  - No fills except solid ink in the deepest shadows.
  - Single ink: `--color-engraving`.
  - Every plate is an original SVG drawn in-house in a public-domain manner, never traced from copyrighted art. Each is ≤ 40KB gzipped, uses `currentColor`, and has `role="img"` with a descriptive `aria-label`.
- **Caption (book-plate style):** `PL. III · THE PROJECTIONIST`, in `label` style, `ink-2`, centred 12px below the plate. It is omitted below 120px plate size.
- **The set of eight:**

  | # | Plate | Used on |
  |---|---|---|
  | I | The Projectionist: a hand-cranked projector throwing a beam | Docs masthead, onboarding 1 |
  | II | The Reel: a film reel leaning on its can | Empty shelf |
  | III | The House: three cinema seats, one folded down | Empty watchlist |
  | IV | The Slate: a clapperboard | Empty lists |
  | V | The Camera: a camera on a wooden tripod | Empty search, no results |
  | VI | The Stub: a torn ticket stub | Empty Stats (no logs yet) |
  | VII | The Keeper: a cat asleep on a stack of film cans (a quiet むちねこ nod, in engraved style) | Empty diary, offline page |
  | VIII | The Seat: the back of an empty cinema seat in a dark house, facing a screen lit by the beam. No figure. | Onboarding 3, Year card |
- **Sizes:** 96, 160 (empty states), 240 (onboarding, Year card) and 400 (the docs hero plate, the full-detail drawing).
- **Matinée flat variant:** the same subjects redrawn flat, with palette greys (`cloth` ramp), soft shapes and a 1px `ink` outline. There is no hatching.
- **Rules:**
  - At most one plate per screen.
  - There is no plate on Today (its hero is the numeral), and none on any screen showing more than 6 covers.

### 4.5 Texture
- **Paper grain:** an SVG `feTurbulence` (type fractalNoise, baseFrequency 0.85, numOctaves 2, stitchTiles stitch), rendered once to a 256px tile, then used as a fixed full-viewport `::after` at `--grain-opacity` with `mix-blend-mode: var(--grain-blend)` (multiply on light, screen on dark). It uses `pointer-events: none`.
- **Cover grain:** the same tile at 0.18 opacity, plus a cloth weave: `repeating-linear-gradient(45deg, rgba(0,0,0,0.04) 0 1px, transparent 1px 3px)`. These apply to Binding and Label only.
- `data-texture="off"` removes all grain, weave, beam, wash shadows and vignette. It switches on automatically under `prefers-reduced-transparency: reduce`, `Save-Data`, or `navigator.deviceMemory ≤ 2`.

---

## 5. Typography

### 5.1 Families and loading (all OFL, served by Google Fonts)
Only the active pairing's families are loaded. Every pairing uses Newsreader and Jost, so those two are always present; Cormorant Garamond loads with Bookish (the default), as a separate stylesheet so a failure there can never take the base faces down. The others are lazy-loaded when the user picks their pairing (`SETTINGS.type` is `arthouse` or `mincho`). The docs page is the only exception: its pairing and matrix plates show every family, so it loads them when those plates scroll near (an IntersectionObserver), never on page load. The build must not copy that pattern. Never trim the base css2 URL with `text=`: Jost's latin-ext face (Ō, è, ł in director names) arrives through `unicode-range`.

| Family | Axes and weights loaded | URL fragment |
|---|---|---|
| **Cormorant Garamond** (every Bookish serif role except long prose; credit names in all pairings; Christian Thalmann) | 400, 500, 600, roman; 400, 500 italic. No opsz axis | `family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500` |
| **Newsreader** | opsz 6–72, wght 200–800, roman + italic | `family=Newsreader:ital,opsz,wght@0,6..72,200..800;1,6..72,200..800` |
| **Jost** | wght 100–900, roman + italic | `family=Jost:ital,wght@0,100..900;1,100..900` |
| **Bodoni Moda** (Arthouse) | opsz 6–96, wght 400–900, roman + italic | `family=Bodoni+Moda:ital,opsz,wght@0,6..96,400..900;1,6..96,400..900` |
| **Shippori Mincho B1** (Mincho, original script) | 400, 500, 600, 700, 800 | `family=Shippori+Mincho+B1:wght@400;500;700;800` |
| **Zen Kaku Gothic New** (Mincho UI) | 300, 400, 500, 700 | `family=Zen+Kaku+Gothic+New:wght@300;400;500;700` |
| **IBM Plex Mono** (code only: docs token names and the Tailwind preset; Mike Abbink, Bold Monday) | 400 | `family=IBM+Plex+Mono:wght@400` (docs and dev tooling; the app never loads it) |
| Noto Serif JP / SC / KR, Noto Sans Devanagari, etc. | 400, 500 | loaded **on demand** with `&text=<the original titles on screen>` subsetting |

- **Base stylesheet:** `https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,200..800;1,6..72,200..800&family=Jost:ital,wght@0,100..900;1,100..900&display=swap`
- **Offline (PWA):** the service worker caches the CSS and woff2 for the active pairing on first load (cache-first), so a PWA works offline after first run.
- **Stacks:**
  - `--font-display-bookish: "Cormorant Garamond", "Cormorant", "EB Garamond", "Newsreader", Georgia, serif`
  - text serif: `"Newsreader", "Iowan Old Style", Georgia, serif`
  - `--font-ui: "Jost", "Futura", "Avenir Next", system-ui, sans-serif`
  - `--font-script-serif: "Shippori Mincho B1", "Noto Serif JP", "Noto Serif SC", "Noto Serif KR", "Noto Serif Devanagari", serif`
  - `--font-script-sans: "Zen Kaku Gothic New", "Noto Sans JP", "Noto Sans SC", "Noto Sans KR", "Noto Sans Devanagari", sans-serif`
- **Mono is for code only.** Data and metadata in the app use Jost with `tnum`; the app has no mono. Anything meant to be copied into code (the docs token table, the Tailwind preset, kit token names) is set in IBM Plex Mono 400 (`--font-mono`) with `font-variant-ligatures: none`, so `--color-bg` never renders with an en-dash and columns line up. Dropped: Inter, Instrument, Courier, and any mono user option.
- **Bookish is two families: Cormorant Garamond and Jost.** One serif per screen. Cormorant sets display, headline, quote, numerals, title, sheet-head, day, the unit and the Bookish wordmark, at **500–600 for anything under 20px** (its 400 goes spindly at text sizes). The single exception is **long prose** (`body-serif`: reviews, notes, synopsis), which stays Newsreader for 15–17px reading. Before 1.3, Bookish mixed two serifs (Newsreader titles beside Cormorant headlines and numerals) and their x-heights and contrast fought on one screen; Margin uses one Garamond and one sans.
- **Names with diacritics.** The served Jost and Newsreader builds place the combining macron beside Ō, Ū, Ā rather than over it (checked with Ō, Ū, ā, é, ñ). Personal names in tracked rows (end credits, leader lists) are therefore set from the precomposed lowercase in Cormorant Garamond 600 with `font-variant-caps: all-small-caps` (`--font-names`), never `text-transform: uppercase` in Jost. Elsewhere Jost may set names in mixed case only when they carry no macron; a build that self-hosts a Jost with correct latin-ext anchors can lift this rule.

### 5.2 Global numeric and caps rules
- Every element that renders digits uses `font-variant-numeric: lining-nums tabular-nums`. This is set on `:root` and is never overridden.
- `label`, `caption`, `original` and any tracked caps also get `font-feature-settings: "case" 1`.
- Newsreader always sets `font-optical-sizing: auto`, plus an explicit `font-variation-settings: "opsz" N` per role below.
- **Dark-mode weight compensation:** in `[data-mode=dark]`, `display`, `numeral`, `numeral-xl`, `quote` and `day` add 100 to their weight (Bodoni is exempt: it is set at 500 for display, headline and quote and does not get heavier in dark mode). This is already folded into each edition's `--numeral-weight`, and Mincho's `display` and `quote` use `calc(400 + var(--dark-shift))` (Shippori ships 500).
- **Compact density:** numerals step down one size (96 to 80, 160 to 128) and never change weight.

### 5.3 Role scale: **Bookish** (Cormorant Garamond + Jost, Newsreader for long prose only; default for Cyanotype and Magic Hour)
Format: family weight · opsz · size / line-height · tracking · case · default colour.

| Token | Spec | Use |
|---|---|---|
| `label` | Jost 500 · 11 / 14 · +0.16em · UPPER · `ink-2` | **The one** micro-caps token: section anchors, tabs, weekdays, ledger labels, status line, stamps |
| `wordmark` | Cormorant Garamond 600 · 13 / 16 · +0.42em · UPPER · `ink` (Newsreader 400 in the other pairings) | Wordmark. Spine titles use 11 / 12 at +0.18em |
| `caption` | Jost 400 · 12 / 16 · +0.01em · `muted` | Year, runtime, director, accession number |
| `body` | Jost 400 · 15 / 23 · 0 · `ink` | UI copy |
| `body-serif` | Newsreader 400 · opsz 16 · 17 / 26 · 0 · `ink` | Reviews, notes, synopsis. **The only Newsreader role in Bookish** (long prose) |
| `title` | Cormorant Garamond 600 · 20 / 24 · 0 · `ink` | Film titles in rows and the sheet header. Grid captions use 16 / 20 |
| `quote` | Cormorant Garamond 400 (500 dark) · 28 / 32 · 0 · hanging open-quote (`text-indent: −0.42em`) | Pull quotes, empty states, onboarding |
| `sheet-head` | Cormorant Garamond 500 · 26 / 30 · 0 | Sheet and dialog headlines |
| `headline` | Cormorant Garamond 500 · 34 / 38 · 0 | Screen titles, long film-detail titles, the carousel focus title (26 / 30 there) |
| `display` | Cormorant Garamond 400 (500 dark) · 56 / 52 · 0 · UPPER | Month headers, short film-detail titles, "STATS". May bleed left (§6) |
| `numeral` | `--numeral-family` `--numeral-weight` (Cormorant Garamond 400 / 500 dark; Matinée and Magic Hour swap in Jost 200 / 300) · 96 / 0.86 · 0 | Hero count (Today, Stats), sheet readout (56 / 1 there) |
| `numeral-xl` | as above · 160 / 0.82 · 0 | Year card year |
| `day` | Cormorant Garamond 500 (600 dark) · 30 / 30 · 0 | Diary day numeral |
| `original` | Jost 500 · 11 / 14 · +0.14em · UPPER for Latin. Script runs use `--font-script-sans` 500 at 12 / 14, +0.06em | Original-title line |

**Desktop and docs additions:** `display-lg` 96 / 88, `display-xl` 140 / 124, `numeral-docs` 240 / 0.8 (all Newsreader, same weight rules). **The minimum text size is 11px everywhere.**

### 5.4 The four pairings (px values; tokens.css stores them as rem, px / 16. Only the roles that differ from Bookish are listed)
1. **Bookish** (default). As in §5.3.
2. **Arthouse**: *festival programme*.
   - Bodoni Moda is used for `display`, `headline`, `numeral`, `numeral-xl` and `quote`, which are all ≥ 26px. Every role below 26px stays Newsreader, so the pairing is designed as *Bodoni display over a Newsreader text face*, not as a fallback.
   - Bodoni's hairlines vanish on screen at high optical sizes, so opsz is capped near the screen size (28–32) and display, headline and quote are set at weight 500. Re-check at 1x DPR.
   - `display`: Bodoni Moda 500 · opsz 32 · 52 / 50 · +0.04em · UPPER
   - `headline`: Bodoni Moda 500 · opsz 32 · 30 / 34 · 0
   - `quote`: Bodoni Moda 500 italic · opsz 28 · 26 / 31
   - `numeral`: Bodoni Moda 400 · opsz 60 · 92 / 0.88 · **0** (`--type-numeral-track: 0`). `numeral-xl` is 150 / 0.84 at **−0.01em**. Negative tracking made the 4 and the 1 of "412" collide; checked at 96, 56 and 30px with no glyph contact.
   - UI is Jost, as in Bookish.
3. **Bauhaus**: *spec sheet* (default for Matinée).
   - Jost only.
   - `display`: Jost 300 · 52 / 52 · +0.06em · UPPER
   - `headline`: Jost 400 · 30 / 34 · −0.005em
   - `title`: Jost 500 · 17 / 22 · 0
   - `body-serif` → Jost 400 · 16 / 25
   - `quote`: Jost 300 · 26 / 32
   - `day`: Jost 300 · 30 / 30
   - `numeral`: Jost 200 · 96 / 0.86 · −0.02em
   - `label`: Jost 500 · 11 / 14 · **+0.24em**
   - `wordmark`: Jost 400 · 13 · +0.48em
4. **Mincho**: *bilingual archive* (default for Screening Room).
   - Shippori Mincho B1 is used for `display`, `headline`, `title`, `quote` and `body-serif`. Zen Kaku Gothic New is used for `label`, `caption` and `body`.
   - `display`: Shippori 400 · 52 / 56 · 0 · **sentence case** (no forced uppercase)
   - `headline`: Shippori 500 · 30 / 36
   - `title`: Shippori 500 · 18 / 24
   - `body-serif`: Shippori 400 · 16 / 27
   - `quote`: Shippori 400 · 24 / 32
   - `label`: Zen Kaku 500 · 11 / 14 · +0.16em. In Screening Room dark this becomes +0.20em.
   - `body`: Zen Kaku 400 · 15 / 24
   - `numeral` and `day`: **Newsreader** 200/300 (Shippori has no light weight)
   - `wordmark` stays Newsreader

**Guardrails:**
- In Square corners, Bauhaus labels go to +0.20em.
- With Mincho, the `original` line for Japanese titles is set in Shippori, not the sans.
- Every pairing × theme combination (16) is tuned and shown in the docs matrix.

---

## 6. Spacing, grid and layout

- **Base unit 4. Scale (`--space-*`):** 0 · 2 · 4 · 8 · 12 · 16 · 20 · 24 · 32 · 48 · 64 · 96 · 128 (keys `0, 0.5, 1, 2, 3, 4, 5, 6, 8, 12, 16, 24, 32`).
- **Phone:** the side gutter is `--gutter` (20 comfortable, 16 compact). Columns are a 4-column grid with 12px gaps. Cover grids are 3-up with 12px gaps, and 2-up when the viewport is < 340px.
- **Tablet and desktop:** content max width is 560, centred, inside the arch. md (768) is two-pane, list 360 plus detail. lg (1120) is three-pane, with the shelf as a persistent 280px left column.
- **Breakpoints:** sm 390 · md 768 · lg 1120.
- **Rhythm rule:**
  - Each screen has one **loose zone**: the hero, with ≥ 48px above and ≥ 48px below.
  - It also has one **tight zone**: lists at 0 gap, with hairlines.
  - Adjacent sections never share the same top padding. Alternate 48/32/64.
- **Bleed:** `.bleed-left` sets `margin-left: calc(-0.06em - var(--gutter) * 0.5)`, with an `overflow: clip` parent. The bled heading is `aria-hidden`, and a visually hidden copy carries the accessible name.
- **Safe areas:** `--safe-top: env(safe-area-inset-top)` and `--safe-bottom: env(safe-area-inset-bottom)`.
- **Fixed heights:** the tab bar is `64px + var(--safe-bottom)` and the header is 52.
- **Z-index:** base 0 · sticky 10 · tabbar 20 · sheet 40 · stamp/toast 50 · dialog 60 · drawer (docs) 70.

---

## 7. Shape language, corners and density

The arch is brand and appears in every corner style as the masthead frame. The **corner setting changes the character** of controls and cards.

| Token | **Square** (Screening Room default) | **Ticket** (Matinée default) | **Arch** (Cyanotype and Magic Hour default) |
|---|---|---|---|
| `--radius-control` | 0 | 2 | 6 |
| `--radius-card` | 0 | 2, plus 8px semicircle notches at mid-left and mid-right | 10 |
| `--radius-sheet` (top corners) | 0 | 12 | 28 |
| `--radius-dialog` | 0 | 2 + notches | 16 |
| `--radius-cover` | 0 | 2 | 2 (covers are objects: ≤ 2 always) |
| Keyword tags | boxed, 0 | boxed, 2 | pill, 999 (**the only pills in the app**) |
| Log tab cell | boxed ink square, 44×40 | ink cell with notches, 44×40 | arch-topped ink cell, 44×44, radius 22 22 0 0 |

The Log cell always sits **wholly above its label**: it never shrinks in the tab's flex column, it is 4px clear of "LOG", and "LOG" shares the other four labels' baseline (every tab keeps the same bottom padding). In Arch corners the 44px arch rises a few pixels through the tab bar's top hairline, on purpose: the portal stands in the bar.
| Other tab cells | plain, with marker underline | plain, with marker underline | plain, with marker underline |
| Icon caps / joins | square / miter | square / miter | round / round |
| Divider inside sheets | hairline | perforation rule | hairline |
| Star joins | miter | miter | round |

- **Ticket notches** are drawn as two 8px `bg`-coloured circles in `::before`/`::after`, overlapping a 1px `rule-strong` border, each with its own 1px border arc. They are **not** a `mask` or `clip-path`, so focus rings and shadows are never clipped.
- **Control heights (visual):** 32 (chip, tab, decade cell), 40 (secondary), 48 (primary, inputs, toggles).
- **`--hit: 44px`** is the minimum. Smaller visuals get a centred `::before` sized `max(100%, var(--hit))` in both axes. Primary actions are 48.

**Density:**

| Token | Comfortable | Compact |
|---|---|---|
| `--row-h` (diary row, a **minimum**: 4.5rem / 3.5rem, so it grows with text size) | 72 | 56 |
| `--gutter` | 20 | 16 |
| Control visual heights | 32 / 40 / 48 | 28 / 36 / 44 |
| `--hit` | 44 | 44 (never lower) |
| Cover in shelf row | 132 tall | 112 tall |
| Numerals | 96 / 160 | 80 / 128 |
| Section padding (loose zone) | 48–64 | 32–48 |

**Line weights (the complete set):**
- 1px `--rule-w`: dividers, arches, outlines, stars
- 1.5px: input focus underline, selected outline
- 2px: focus ring
- 3px: active-tab marker underline

**Elevation (paper does not float):**
- `--lift-1`: `0 0 0 1px var(--color-rule), 2px 2px 0 color-mix(in oklab, var(--color-ink) 6%, transparent)`. A printed paper lift, used on dialogs and docs artboards.
- `--lift-sheet`: `0 -12px 40px color-mix(in oklab, var(--color-ink) 14%, transparent)`. Magic Hour overrides it with its long warm shadow.
- `--lift-cover`: `0 1px 0 var(--color-rule-strong), 0 6px 14px -8px color-mix(in oklab, var(--color-ink) 30%, transparent)`. A contact shadow only.

---

## 8. Iconography
- A custom set of 28 icons on a 24px grid.
  - Stroke is 1.25px at 24px and 1px at 20 and 16px.
  - Caps and joins follow the corner style.
  - No gradients and no filled glyphs. The active state adds a 1px inner hatch (45°, 3px pitch).
- **The set:**
  - log (+ in an arch)
  - search (lens with a hatched rim)
  - shelf
  - diary (ruled page)
  - stats (three thin rules of different lengths)
  - watchlist (ribbon)
  - list
  - like (heart)
  - rewatch (loop arrow)
  - review (¶)
  - settings (small arch with a dial)
  - filter, sort, calendar, share, close
  - back (reversed line-arrow), chevron, more
  - offline (arch broken at the apex)
  - synced (dot in a ring), pending (ring), error (ring with a slash)
  - sun/moon, grain, density
  - original-language (文/A)
  - star
- **Build fallback:** Phosphor *Light*, re-stroked to 1.25px. Glyphs that don't exist there (log, offline, settings) must be custom.
- **Sizes:** 16 (inline meta), 20 (tab bar, list actions), 24 (header).
- **Tab bar:** a 20px icon above an 11px `label`. In Square corners it shows **labels only**, with no icons (the Kurosawa approach), except the Log cell's "+".

---

## 9. Placeholder covers

Real posters come from TMDB at runtime. Placeholders must be quiet, theme-aware and object-like.
- A seeded hash of the TMDB id (or the title when there is no id) picks the archetype (weighted by the edition's `--cover-mix`), the cloth, the ornament and the variant.
- **Neighbour rule:** in any row or grid, no two horizontally adjacent covers share the same archetype *and* cloth. On a collision the generator re-rolls with `seed+1`.
- **Shared rules:**
  - The aspect ratio is 2:3.
  - All internal sizing is in container-query units (`container-type: inline-size`).
  - Chroma is ≤ 0.08, with no pure primaries.
  - No text is ever rendered below 9px.
  - **No placeholder text is ever ellipsised or cut by a band edge.** A title that cannot fit sets its catalogue **short title** (a per-film field, e.g. *Portrait of a Lady*, *Hidden Fortress*, *Sansho*) below 120px wide; failing that, the cover drops its title. Compound words take a non-breaking hyphen (U+2011: *Dodes’ka‑den*), so they never break across the hyphen.
  - When a placeholder shows its own title, the grid caption hides the title and shows only year and rating.

### 9.1 Archetype 1: **Binding** (cloth-bound book)
1. **Cloth:** a solid `cloth-n`, cover grain at 0.18, the weave, and an edge vignette (`inset 0 0 0 1px` ink at 10%, plus a radial darkening of 12% toward the edges).
2. **Foil frame:** a 1px `foil` rule inset 6cqw. One variant in three adds a second rule 1.5cqw inside it.
3. **Head:** an accession or catalogue number, `No. 0214`, in Jost 500 at 5.5cqw, +0.2em, `foil`, centred 10cqw from the top. For logged films this is the real accession number. Otherwise it is a 4-digit hash prefixed `Cat.`.
4. **Ornament:** one of five foil marks (fleuron, arch window, reel, a 9-ray sunburst, crossed lozenges) at 14cqw, centred at 38% height.
5. **Title block:** Newsreader 400, opsz 36, centred at 62%, `foil`.
   - Titles ≤ 14 characters are UPPER at 11cqw, +0.12em. Longer titles are sentence case at 10cqw with a 3-line clamp.
   - Below the title come a 10cqw hairline, then the director in Jost 500 UPPER at 5cqw, +0.18em (minimum 9px), then the year at 5cqw.
6. **Band variant (1 in 4):** the lower 30% becomes a solid `label-band`, with title, director and year in `ink` (a library label).

### 9.2 Archetype 2: **Label** (VHS/tape case; the Screening Room default)
- The body is a dark `cloth-n` with grain and weave. A vertical 18%-wide `label-band` strip sits on the left edge, plus a horizontal label block covering 26–58% of the height, inset 8cqw, in `label-band`.
- **Label block contents:**
  - the title in `wordmark` style (Newsreader 400 UPPER, +0.14em, 8cqw, `ink`, 2-line clamp)
  - a 1px rule
  - the year and runtime in Jost 500 at 5cqw
  - a format tag (`VHS · BETA · LD`, from the hash) in boxed tracked caps at 4.5cqw (minimum 9px)
- **Foot:** the portal monogram in a box of 12cqw (minimum 14px) in `foil-n`, 8cqw from the bottom.
- **Wear (1 in 3):** a 6cqw corner scuff, made with a radial `bg`-to-transparent at 6% opacity.

### 9.3 Archetype 3: **Still** (duotone horizon; the Magic Hour lead)
- A two-tone "film still" built from two of the edition's cloths, or `cloth-n` plus `bg`:
  - a horizon line at a seeded height between 47 and 77%
  - a soft linear gradient sky (from cloth at 100% to 70%)
  - one silhouette shape from a set of 6, in the darker cloth: a hill line, a pier, a lone tree, a lamp post, a rooftop line, a car
  - grain at 0.22 and a 14% radial vignette
- The bottom 24% is a solid `label-band` band holding the title (`title` style at 9cqw scaled by title length, `ink`, line-height 1.15, 2-line clamp) and the year in caption at 5cqw. **A title that wraps (> 12 characters) raises the band to 30%**, so two lines and the year always fit; below 120px a wrapping title drops the year. The film-detail backdrop shows the still alone (no band: the title is set below it).
- **Five scenes, chosen by hash,** so a shelf of stills never repeats one template: sun and horizon (with a silhouette from the set of 6), a window frame looking out, a single tree on the horizon, a figure on the horizon with a long golden-hour shadow, and a moon over water with broken reflections. Horizon height varies 47–77% and the sun 15–85% across (the base ± 15%), with a seeded sun height.
- This is the one archetype that "suggests a photograph", so it rehearses the colour weight of real posters.

### 9.4 Archetype 4: **Leader** (film-leader countdown)
- A `cloth-n` field (the darker half of the ramp) with a centred 1px `foil` circle at 64cqw, crosshairs and an inner circle at 48cqw.
- The digit (3–8 from the hash) sits in the centre in Newsreader 300 at 30cqw, `foil`.
- The title is in Jost 500 UPPER at 5.5cqw, +0.2em, centred 12cqw from the bottom, with the year below.

### 9.5 Sizes
- **≥ 120px wide:** full anatomy.
- **64–119px:** cloth or body, frame or label block, ornament or digit, and title. Director, number, format tag and wear are hidden.
- **48–63px:** cloth plus a frame or band, and the title's first letter in the display face at 50cqw (Label: on the band, Still: the horizon only, no letter).
- **25–63px (diary thumbs 36×54, list rows 40–48, picker rows 36, the sheet header 64): a cropped close-up of each archetype, never a lettered tile**, so a column of thumbs still reads as four different objects, and no text is set. Binding: the foil ornament centred on the cloth inside its inset frame (no band, no number). Still: the horizon and the sun, full height (no band, no scene overlay). Label: the bone label as one bar across the middle. Leader: the ring and crosshair. **≤ 24px:** the binding thumb: its cloth, a 1px `foil-n` hairline frame inset 4px and the initial (articles dropped). **120–159px:** a binding drops its director line (title and year only), so the foil never crowds the inset frame. Nothing smaller than 11px: below 81px wide the year is dropped, below 111px the Label block takes the full face, and title size comes from the title's length (≤ 10, ≤ 18, > 18 characters) and its longest word, so a word is never cut. Titles are balanced, never hyphenated, at most 3 lines. Visible cover text is decorative to assistive tech: the cover (or its interactive parent) carries one label, "Title, Year".

### 9.6 Spines
- The spine uses the same cloth as the cover. Height equals the row's cover height.
- **Widths:** sliver 14–22 (seeded) for unlabelled spines, and titled spines at 34 / 40 / 44 (DVD / VHS / Blu-ray from the hash).
- **Label band:** the top 18% is `label-band`. The year is in Jost 500 at 11px, horizontal on spines ≥ 34 wide; slivers have no text.
- **Title:** rotated 90° and read top to bottom, in `wordmark` style, `foil-n`, **never an ellipsis.** The generator fits it (the same longest-word estimate the face covers use): one line at the largest size from 11px (12 on tape spines) down to **9px**, tracking +0.16em then +0.10em; else **two vertical lines** split at the most balanced space, if both fit the spine's width; else the catalogue short title by the same rules; else **no title** — the year band and the monogram carry the spine alone.
- **Foot:** the portal monogram in a 14px box (its arch ≥ 10px), only on spines ≥ 34 wide.
- **Edges:** a 1px left line of `#FFF` at 12% and a 1px right line of `#000` at 10%.
- In Screening Room every titled spine is a Label-style tape spine (the band runs the full height on the left 30%).

### 9.7 Real TMDB posters
Real posters get `--radius-cover`, `--lift-cover` and the edition's `--poster-treatment`. They are never desaturated or cropped (`object-fit: cover` within 2:3, falling back to `contain` on `canvas` when the aspect differs by more than 5%). Use `loading="lazy"` with `decoding="async"`. While loading, the slot shows the seeded placeholder (not a skeleton), which then crossfades over 200ms.

---

## 10. Motion

- **Durations:** `--dur-fast` 120ms · `--dur-base` 200ms · `--dur-slow` 320ms · `--dur-sheet` 380ms · `--dur-stamp` 240ms · `--dur-roll` 600ms.
- **Easing:**
  - `--ease-out`: cubic-bezier(0.2, 0.7, 0.2, 1)
  - `--ease-in-out`: cubic-bezier(0.6, 0, 0.3, 1)
  - `--ease-settle`: cubic-bezier(0.3, 1.4, 0.5, 1)
- **Signature motions:**
  - **Spine pull-out:** the spine lifts −8px over 120ms, then turns face-out as the cover grows to 1.6× over 320ms with settle. Neighbours slide apart by 12px.
  - **Stamp:** scale 1.3 → 1 and opacity 0 → 1 at −6° (−4° for the seal), 240ms with settle. It holds until the sheet closes, and the Undo link inside it stays live until then (no fixed window).
  - **Punch:** the 6px hole draws as a circle wipe in 160ms when a film is first logged.
  - **Numeral roll:** the hero count rolls up digit by digit in tabular figures over 600ms with `--ease-out`. This happens **only on first view per session**, and a newly accessioned film increments it by one roll.
  - **Arch draw:** on first launch only, stroke-dashoffset animates over 900ms with in-out.
  - **Sheet:** rises in 380ms with out and dismisses in 240ms with in-out.
  - **Tab change:** a 120ms crossfade with a 4px rise.
  - **Leader ring:** the wedge sweeps once per 1.2s with linear easing. As a step counter it ticks 1 digit per step.
  - **Screening Room light cone:** the projector beam above the focused tape breathes ±1.5% opacity over 6s (in-out, infinite). Hero only.
- **Reduced motion:** every transform becomes an opacity fade of ≤ 120ms. The stamp appears in place, the arch is not drawn, numerals don't roll, the beam is static, and the leader ring shows a static ring with "…" in caption. This lives in tokens.css §10: under `prefers-reduced-motion` the sheet and stamp durations drop to 120ms, punch, roll, arch, ring and beam to 0, `--ease-settle` becomes `--ease-out`, and `--motion-ok` becomes 0 for JS, and **`--motion-scale` becomes 0**. Shortening durations is not enough: every keyframe transform must be written against `--motion-scale` (`translateY(calc(100% * var(--motion-scale)))` for the sheet, `scale(calc(1 + 0.3 * var(--motion-scale)))` for the stamp, `translateY(calc(4px * var(--motion-scale)))` for a tab change, `rotate(calc(-3deg * var(--motion-scale)))` for the pull-out), so movement resolves to zero and only the opacity keyframe remains; infinite loops (leader ring, beam) also get `animation: none`. In Tailwind, write transforms with the `motion-safe:` variant as well. **The docs page's blanket `animation-duration: 1ms !important` is a crutch for the docs page only, not the contract; the React build must not copy it and rely on it.**

---

## 11. Customisation model

### 11.1 Editions: the primary choice (onboarding step 2 and the top of Settings)
| Edition | Theme | Pairing | Corners | Default display | Rating | Texture | Stamp |
|---|---|---|---|---|---|---|---|
| **Cyanotype** (default) | cyanotype, light | Bookish | Arch | Shelf (library) | Stars (halves) | on | hairline |
| **Matinée** | matinee, light | Bauhaus | Ticket | Grid | Stars | on (0.03) | seal (ink) |
| **Magic Hour** | magichour, light | Bookish (Jost-thin numerals) | Arch | List | 10-point | on | hairline |
| **Screening Room** | screening, **dark** | Mincho | Square | Shelf (archive carousel) | Stars | on | seal (shu) |

Onboarding shows each edition as a live phone rendering the same Today screen. One tap picks it.

### 11.2 Refinements (safe secondary choices, all pre-tuned)
- **Mode:** Light / Dark / Follow system (the default is Follow, except Screening Room, which defaults to Dark).
- **Accent:** 4 curated swatches plus Custom (band-snapped, §3.7).
- **Type:** any of the 4 pairings.
- **Corners:** Square / Ticket / Arch.
- **Density:** Comfortable / Compact.
- **Display mode, per collection** (Watchlist, Diary, Lists, Search, Shelf): Grid / Shelf / List. Diary allows List and Grid, and its default is List.
- **Rating style:** Stars (halves) / 10-point / Like.
- **Texture:** on / off.
- **Original titles:** Show / Hide / Only when different (the default is Only when different).
- **Text size:** 100% / 115% / 130%, on top of the OS or browser text size (every type token is rem). **QA matrix: 320, 375, 768 and 1280px wide, each at 100% and 130%** (WCAG 1.4.10 reflow at 320). Rules: **titles wrap to two lines, then clamp** (never a one-line ellipsis); labels wrap; segmented controls wrap onto a second row with shared hairlines; rows use `min-height`, never `height`; below 360px or at 130% the Tonight "Log it" collapses to its arrow (its name, "Log Ugetsu", is kept). `html { overflow-x: clip }` stays only because a no-overflow assertion passes at all four widths.
- **Reset to edition:** a quiet button at the bottom of refinements that restores every refinement to the edition's defaults: mode (Follow system, or Dark for Screening Room), accent, type, corners, density, display, rating, texture (on, unless reduced transparency or save-data turns it off) and original titles. Text size is an accessibility setting and is kept. It shows a confirm dialog that lists these.
- **Stored settings** are versioned (`{ v: 1, … }`) and every value is validated against the allowed list on load; anything unknown falls back to its default, and a failed start clears the store and renders the defaults.

### 11.3 Rating storage (lossless)
- A rating is stored as an integer from 1 to 10, where each step is a half-star. `null` means unrated. Like is a separate boolean.
- **Stars view:** value / 2 stars, so 9 shows as 4½.
- **10-point view:** shows the integer directly ("9"). There are no decimals and no rounding, so the views are lossless both ways.
- **Like view:** shows the like boolean only. Films that have a rating but no like show as unliked, with "Rated" in caption on detail. Films with a like but no rating never show empty stars in any view. They show the like glyph alone.

### 11.4 Guardrails
- The marker, engraving, stars, cloths, label band, foil and seal are theme-owned and cannot be edited.
- The accent is band-snapped and contrast-checked, and the note explains any adjustment.
- Pairing × theme (16) and corners × theme (12) are tuned and shown in the docs.
- Square corners turn keyword pills into boxes. Bauhaus + Square sets label tracking to +0.20em, and Mincho in Screening dark also uses +0.20em.
- Compact density keeps `--hit` at 44 and a minimum row of 56.
- Like mode always pairs the fill with a "Liked" label or an aria-label.
- Magic Hour atmosphere never sits behind lists. The wash is page-level, but the shadows and beam are hero-only.

---

## 12. Components

### 12.1 Buttons and CTAs
| Variant | Spec |
|---|---|
| **Line-arrow CTA** (signature) | Newsreader 450 at 20/24 (`ink`), with a 56px line-arrow 12px to its right. Example: "Log it ———›". 48 tall hit area, no box. One per hero. The arrow extends 8px on press. |
| **Primary: the ink bar** | `ink` fill, text in `bg`, `label` at 12px +0.16em UPPER, height 48, padding 0 24, `--radius-control`. Full width in sheets. In Screening Room it is a bone (`ink`) box with `#121110` text. **It is never accent.** |
| **Secondary: the boxed hairline** | 1px `rule-strong` border, `label` text in `ink`, height 40, padding 0 16. Selected: 1px `ink` border plus a 1.5px inner `ink` underline. Pressed: `sunken` fill. |
| **Quiet** | `body` text with an underline (1px, offset 4px, `rule-strong`), turning `ink` on hover and press. |
| **Icon button** | 44×44 hit, 24px icon, no border. Pressed: a `sunken` circle (Arch) or square (Square, Ticket). |
| **Disabled (all)** | 38% opacity, a dashed 1px border where there is a border, `aria-disabled="true"`, and no hover state. |
| **Focus (all)** | `outline: 2px solid var(--color-focus); outline-offset: 2px`, with a 2px `bg` gap shown by `box-shadow: 0 0 0 2px var(--color-bg)` beneath the outline so it is visible on inverted controls. |

### 12.2 Inputs and toggles
- **Text and search field:** height 48, no box, with a 1px `rule-strong` **bottom border only** (a ledger line). A `label` caption sits 8px above it. Text is `body`, placeholder is `muted`. On focus the bottom border becomes 2px `focus` with a 2px `focus` shadow below it (colour and thickness both change; no outline ring on the input itself). Error: a `danger` bottom border plus a `caption` message in `danger` with an error icon.
- **Search** has a 20px lens icon on the left. Clear is an icon button.
- **Review textarea:** `body-serif` on `sunken`, 1px `rule` frame, `--radius-control`. Ruled background lines run every 26px (`rule` at 50%), aligned to the line-height. The minimum is 4 lines.
- **Boxed toggle** (Like / Rewatch): 48 tall, a 1px `rule-strong` box, icon 20 plus `label`. When on, the box and icon are `ink` filled and the label reads "LIKED" / "REWATCH ✓". State is never conveyed by colour alone.
- **Settings switch:** 44×24 visual (hit 44×44), two cells reading `ON | OFF` in 11px `label`, a 1px `rule-strong` frame, and the active cell inverted (`ink` fill, `bg` text).
- **Segmented control:** a connected boxed strip with shared 1px borders, cells 32 visual / 44 hit, and the active cell inverted. The focus ring sits 4px inside the cell; on an inverted cell it uses `--color-focus-on-ink` (paper), so it never disappears ink on ink. Boxed toggles and decade cells follow the same rule.
- **Date strip** (log sheet): 7 cells for today and the previous 6 days. Each cell is 44×56, with the weekday `label` above and the `day` numeral at 20px below. The selected cell has a 1px `ink` box. The last cell is "EARLIER…", which opens a native date input.

### 12.3 The shelf
**Library shelf** (Cyanotype, Matinée, Magic Hour):
- The shelf sits inside the arch's descending side rules (the arch hairlines continue as the shelf's left and right borders, inset by `--gutter`).
- **Rows** are equal height (cover 132 comfortable / 112 compact). Each row is mostly **face-out covers**, with 1–2 spines (slivers 14–22, titled 34–44, seeded) between them. A gap of one cover width is allowed every 9 items, and one cover per 12 may lean 4° against its neighbour.
- **Ledge:** a 1px `rule-strong` line with a 6px shadow below (`linear-gradient(ink 6%, transparent)`). Row spacing is 20px.
- **Header:** `SHELF / 312` in `label` on the left and the sort control on the right.

**Archive carousel** (Screening Room default, available everywhere):
- **Decade strip** above: a connected boxed strip `ALL · 40s · 50s · 60s · …`.
  - Each cell has the decade in `label` and the count beneath it in `caption` (`50s / 12`). Cells are 44 tall (two lines) with a 44 hit.
  - The active cell is inverted, in every edition. The archive's one accent use is the focused item's original-title line.
  - On phones the strip scrolls with snap and fades out at its right edge.
  - The strip scrolls horizontally with snap.
- **Spines** are equal height (240), at widths 34 / 40 / 44 with 8px gaps, horizontally scrollable with snap.
- **Focused item:** pulled out face-forward at 1.6×, rotated −3°, with its case peeking behind it. The beam breathes above it (Screening only).
- **Below it, centred:**
  - the title in `headline` at 26/30
  - the original title line in `accent-text` (`THRONE OF BLOOD / 蜘蛛巣城`, script in `lang`)
  - the year and accession number in caption (`1957 · No. 0214`)
- ‹ › line-arrows sit at the edges with 44 hits, **above the wall**: `z-index: 2` on a solid `bg` disc with a 1px `rule-strong` ring, and the wall is `isolation: isolate` so no spine label can stack over them. The scroller pads 56px each side (`scroll-padding-inline: 56px`) so no spine snaps under an arrow. Swipe works too.
- **Keyboard and screen readers:** the wall is **one listbox** with one tab stop (roving tabindex). Titled spines are `role=option`; the featured tape is the selected option and holds the tab stop. Arrow keys, Home and End move the selection; Enter or Space picks a focused spine. After every re-render focus lands on the new featured tape (or on the ‹ › or decade button that was pressed), never on `<body>`, and a visually hidden `role=status` line announces *"Now showing: Yojimbo, 1961"*. Filler spines are `aria-hidden` and recede by fading their cloth toward the paper, never by opacity on the spine, so their year text keeps ≥ 4.5:1.

### 12.4 Film card (grid)
- The cover (2:3) has `--lift-cover`. Below it, 8px down, come the year in caption, then the rating as a numeral ("4½/5") if the film is logged: stars never render below 14px.
- Placeholder covers hide the title caption. Real posters show the title in `title` at 15/19 with a 2-line clamp, above the year.
- A watched film shows the **ticket punch**. A watchlisted film shows a 12px ribbon icon after the year in caption.
- There are **no "+" badges**. Long-press (450ms, with haptic `navigator.vibrate(8)` where supported) opens the log sheet directly. The context menu (via the more icon in list mode or a right-click on desktop) offers Log, Watchlist, Add to list.

### 12.5 Log sheet (the two-tap promise; tested at 375×667)
**Entry points:**
1. Long-press any cover, giving 2 taps to log.
2. Swipe right on any row, which opens the sheet focused on rating.
3. The **Log tab**. It opens the sheet in **search-first** state:
   - a search field (auto-focused only on desktop; on phone the keyboard waits for a tap)
   - **Tonight's pick** and the 6 most recent watchlist films as one-tap rows, so a cold log stays at 2–3 taps
   - typing searches **every film**: title, original title (so the IME / Japanese path works), catalogue short title, director and year, case- and diacritic-insensitive (`normalize('NFD')` with marks stripped: "cleo" finds *Cléo*, "ozu" finds Yasujirō Ozu), up to 20 results, with a polite live-region count
   - tapping a row moves the sheet into the rating state

**Rating state:**
- **Container:** max height `min(85dvh, 560px)`, `--radius-sheet` top corners, `surface`, `--lift-sheet`, and a grabber 32×3 in `rule-strong` (radius 2, 8px from the top). The grabber is decorative (`aria-hidden`); it is never the only way out.
- **Sheet bar (44 tall, every step):** a 44×44 `icon-btn` **Close** (`aria-label="Close"`) at the top right, in the search step, the rating step and the saved step alike. When the film was picked from search and nothing is saved yet, a **"Back to search"** reversed line-arrow (40) sits at the left; it returns to the search step with the query kept and the field focused.
- **Header (96 tall):**
  - the cover at 64×96
  - the title in `sheet-head` at 24/28 (2-line clamp)
  - the original-title line (`muted`)
  - "1957 · Akira Kurosawa" in caption
- **Rating strip:**
  - 5 stars at 28px visual (the cap), in 48×56 hit cells that may give way to 30 wide before the readout does, filling the width minus the readout.
  - Drag to scrub in halves. Only the active star takes the accent while editing (the screen's accent use), in the same glyph and hairline.
  - On the right is the hero of the strip, a live readout in `numeral` at 56/1 ("4½"; "9" in 10-point; in Like mode the strip becomes one 56px heart toggle).
  - In 10-point mode the strip is a hairline scale with 11 ticks, 0–10 (§12.10).
- **The first star tap saves:**
  - The entry is written to the selected date (today by default) and gets its accession number.
  - The **stamp** appears in its own column at the header's top right (max 128px wide), set on four short lines: `ACCESSIONED` / `No. 0413` / `29 NOV` / `UNDO` (hairline), or the seal plus the same text. The title and caption column narrows to make room, so the stamp never sits on the caption. **Undo** stays inside the stamp until the sheet closes. The stamp is a `status`, so the save is announced.
  - The punch animation plays on the cover.
  - The footer button becomes **"Saved · Close"**.
- **Extras** (all optional, in order):
  1. The date line, "Watched today · Sun 29 Nov ⌄". It is caption plus chevron with a 44 hit, and it expands to the 7-day date strip.
  2. Like and Rewatch as two boxed 48px toggles side by side. In **Like** rating mode the heart in the rating strip is the only Like control, so the boxed Like is omitted and Rewatch stands alone in the left half.
  3. "Write a few words…", a collapsed 44 row with the ¶ icon, which expands to the ruled textarea (the sheet grows to max height and scrolls inside).
- **Divider** between header and extras: the perforation rule (Ticket) or a hairline.
- **Footer:** pinned above `--safe-bottom`. Before saving it shows the quiet text "Tap a star to log". After saving it shows the "Saved · Close" ink bar (48). Edits to extras save as they happen.
- **Dismiss:** the Close button (always present), Back to search (picked state), swipe down, tap outside, Esc, or **4s of inactivity after saving, for touch and mouse only**. Any touch inside the sheet resets the timer, and the timer is suspended while the textarea has focus. The sheet never closes under a moving thumb. The timer also **pauses while the sheet holds keyboard or assistive-technology focus**: after keyboard input, after a click with `detail === 0` (keyboard or screen-reader activation), after focus that arrives with no pointer touch in the 700ms before it (VoiceOver and Switch Control move focus without pointer events), or while a `:focus-visible` element inside the sheet has focus. Those users close the sheet themselves (WCAG 2.2.1).
- **Keyboard:** on the rater, arrow keys, Home and End only preview a value; Enter or Space saves it. `aria-valuenow` is set only once there is a value (`aria-valuetext` reads "Unrated" until then).
- **Dialog semantics:** the sheet is `role=dialog`, `aria-modal`, labelled by its heading. Tab is trapped inside it, and on close focus returns to whatever opened it (the Log tab, a cover, a CTA).
- **Search:** typing re-renders only the results list, never the input (IME composition for Japanese titles survives), and a polite live region announces the result count.
- **375×667 check:** header 96 + 24 top padding + rating strip 56 + extras 44 + 48 + 44 + footer 48 + safe 34 + gaps (5 × 12) is about 514, which fits under 85dvh (567).

### 12.6 Diary row (ledger line)
- **The whole row is the target:** one `role="button"` (or a link to the film route) named "Throne of Blood, 1957, rated 4½, watched today, Sun 29 Nov, rewatch, has review". The thumb inside is `aria-hidden` and has no role of its own (a 36px thumb alone failed the 44px `--hit`). Enter or Space opens; long-press logs.
- **Grid:** `48px 36px minmax(0, 1fr) auto`, with column gap 12.
- **Date:** the `day` numeral at 30 (lining, tabular), with the weekday `label` beneath ("SUN"). When the same day repeats, the numeral is omitted on subsequent rows (only the weekday shows, in `muted`).
- **Thumb:** 36×54 poster or micro placeholder.
- **Text:** `title` at 19, **wrapping to two lines, then clamped** (never a one-line ellipsis), then the original-title line (`muted`, only when different), then a caption such as "Dir. Kurosawa · 1957".
- **Right column (top to bottom):**
  - ink stars at 14px (the list minimum), or "9" in a 1px boxed Jost 500 at 13 tabular (10-point), or a 14px heart (Like)
  - 16px glyphs for rewatch ↻ and review ¶
  - the accession number `No. 0412` in caption
- **Row height** is a **minimum**, `min-height: var(--row-h)` (4.5rem / 3.5rem = 72 / 56 at 100%), with 6px block padding, so compact density at 130% text grows the row instead of overflowing it. At 115% and 130% the date column sets the day numeral and weekday at line-height 1. The 1px `rule` dividers start at the thumb column (they are inset from the date column).
- **Swipe right** opens the log sheet as a quick re-rate. **Swipe left** reveals Edit and Delete as boxed 72-wide actions (Delete is a `danger` text label, not a red fill). Delete asks for confirmation via a dialog.
- **Today's row:** the accent "now" dot (6px) sits left of the day numeral, 4px away. It is `aria-hidden`; a visually hidden "Today, " carries the meaning. Status dots are never named on a generic element (`<i aria-label>` is dropped by screen readers): the pending ring likewise has a hidden " · Waiting to sync".
- **Month header:**
  - `display` "NOVEMBER", bled off the left edge.
  - Right-aligned: `DIARY / 2026` in `label`, and the count `14 FILMS` in caption below it.
  - Then a 1px `ink` rule below (the only ink rule in the list), with 32 space above the header and 8 below the rule.

### 12.7 Film detail
- **Backdrop:** a TMDB still at 16:10, full-bleed, with grain and `--poster-treatment`. It fades into `bg` over the bottom 40%. If there is no still, a Still-archetype field in the edition cloths is used.
- **Title:**
  - ≤ 12 characters: `display` caps (it may bleed).
  - Otherwise: `headline`.
  - Then the original-title line in `accent-text` (the screen's accent use), then a caption such as "1957 · 110 min · Akira Kurosawa".
  - A chapter mark sits 12px below.
- **Primary action:**
  - Unlogged: "Log it ———›" (line-arrow).
  - Logged: the stamp `ACCESSIONED · No. 0214 · 12 MAR 2024` with the user's last rating, plus "Log again ———›".
  - The watchlist toggle is secondary (boxed hairline 40).
- **Ledger table:**
  - Rows pair a `LABEL` with a `body` 15 value on one line, separated by 1px `rule`, 44 tall, with the label column 112 wide.
  - Rows: Director, Year, Runtime, Country, Language, Original title, Accession.
- **Synopsis** is in `body-serif`. One marker word is allowed in the tagline line only, and only when the tab bar is hidden (detail is a pushed screen, so the tab bar hides).
- **Your history:** the diary rows for this film.
- **Double feature** (optional, at the end): "Pairs with" plus one cover and a reason line.

### 12.8 Stats
- **Stat block:**
  - a `label` above ("HOURS WATCHED")
  - the `numeral` below ("212")
  - the unit in Newsreader italic at 17 ("h"; Jost 300 italic in Bauhaus)
- Blocks sit side by side, separated by 1px vertical `rule`s, with 16 padding. Only **one** block is at 96; the others are at `headline` size (32).
- **Stats screen order:**
  1. **Hero (loose zone):**
     - The year's accession count as `numeral` 96, e.g. "86", with `FILMS IN 2026` in `label` and the numeral roll.
     - The Magic Hour shadows or the Cyanotype beam sit behind it.
     - The marker sits under the unit word or is used as the tab underline (§3.8).
  2. Secondary stat blocks: Hours, Directors, Countries, Rewatches.
  3. **365-dot calendar ("ticket-punch"):**
     - 53 columns × 7 rows of 4px dots on a 7px pitch (371 wide; it scrolls horizontally on screens < 400 with month labels in caption).
     - Empty days are a 1px `star-empty` ring. Watched days are `ink` filled. Rewatch-only days are a 1.5px `ink` ring. 5-star days are `marker` filled (this counts as the screen's marker, so the hero marker is then dropped).
  4. **Rating histogram:**
     - 10 half-star bins drawn as outlined 1px `ink` bars with an `ink` fill at 85% opacity up to the value.
     - Counts are labelled directly in caption above each bar, with the bin label (½ … 5) below. There are no axes and no solid black slabs.
  5. **Top directors as end credits:** centred, names as Cormorant Garamond 600 small caps at 16 (`--font-names`, from the precomposed lowercase, never uppercased in Jost, §5.1), counts in `label` style at 12px, with dotted leaders (`rule-strong`, 2px dots every 4px) running to a tabular count. The top 10 are shown.
  6. **Runtime dial:** a thin 1px circle, 160 across, with 60 ticks (each 5th tick is 8px, the rest 4px), an `ink` arc for the share of hours, and the hours numeral at 56 in the centre (the lock-screen echo).
  7. **Goal gauge (むちねこ):** a pill track (the one allowed non-keyword pill) 8px tall, with a 1px `ink` outline, an `ink` fill, and the readout `86 / 120` in caption tabular at the right.
  8. **Year in film card:**
     - A full-width arch frame (1px) containing Plate VIII (160) and the year as `numeral-xl` "2026".
     - The count beneath carries the marker when this card is viewed on its own (it has a pushed route `/year/2026` with no tab bar).
     - A sprocket rule sits above the calendar inside the card.
- **Shareable 9:16 "Programme" card** (1080×1920 export): the arch, plate, year, count, the top 5 films set as credits with fleurons, and the wordmark plus `intertitle` at the foot. It is exported via canvas. The share card may use the sprocket rule and ribbon.

### 12.9 Navigation
- **Tab bar:** 64 + safe-bottom, `bg`, with a 1px `rule` top border. Five cells: **TODAY · SHELF · LOG · DIARY · STATS**. Profile, Settings and Search live in the header.
  - The **Log cell** is ink in every edition. Its shape follows the corner style (§7), with a 20px "+" in `bg` and the label "LOG" below in `ink`.
  - The active tab has an `ink` label at weight 600 plus a **3px marker underline**, 24 wide, carrying a 1px `ink` line at its base. The ink line carries the 3:1 non-text contrast (the marker alone can be 1.5:1 on paper), and the weight change means state is never colour alone. In Matinée this is the ink block, which is fine because the marker is ink there.
  - Inactive tabs are `ink-2` (labels under 12px are never `muted`).
- **Header:** 52 tall.
  - Left: `label` (`SHELF / 312`, `DIARY / 2026`).
  - Centre: the wordmark, on Today only.
  - Right: search and settings icon buttons (44 hits), then the **sync status** dot.
- **Sync status line:** a `label` under the header on Today and Settings, e.g. `ON THIS PHONE · SYNCED 14:02`, with a 6px dot. The line is a `role="status"` live region, so a change from "2 waiting" to "synced" is announced; the dot is `aria-hidden` (the words carry the state). The header's sync dot sits in its own `role="status"` with a hidden "Synced".
  - A filled `ink` dot means synced. An `ink` ring means pending.
  - "SYNC PAUSED" with a `danger` dot means an error.
  - **Offline is never shown in an error colour.** It reads `ON THIS PHONE · OFFLINE` with an `ink` ring.

**Today screen (exactly one hero):**
1. **Loose zone (the hero is the arch with the count):**
   - The arch masthead (1px), spanning the gutter-to-gutter width, with the apex 24px below the header.
   - Inside it, from top to bottom: the wordmark in a 13px `wordmark` (it lives here, not in the header, on Today), then 32 space, then the **archive count** as `numeral` 96, e.g. "412" (it rolls on first view), then the `label` `FILMS IN THE ARCHIVE`, then the date line `SUNDAY · 29 NOVEMBER` in caption, then 24 space, then the line-arrow CTA "Log a film ———›".
   - There is no plate and no featured cover in the hero.
   - Magic Hour window shadows or the Cyanotype beam fall across the arch.
2. **Tight zone** (inside the arch's descending sides):
   - **TONIGHT:** one ledger row (thumb 48×72, title, original title, reason caption "On your watchlist for 214 days") with a 40px line-arrow "Log it".
   - **DOUBLE FEATURE:** two covers side by side at 96 wide, joined by a `&` in `quote` style, with a one-line reason in caption ("Same cinematographer · Asakazu Nakai"). Tapping a cover opens its detail. Reasons come from TMDB credits overlap, in priority order: cinematographer, composer, writer, director, decade + country.
   - **RECENTLY ACCESSIONED:** one library-shelf row of the last 8 logs.

**Other screens:**
- **Settings:** a pushed screen. Edition cards (mini phones, 2-up) come first, then refinements as ledger rows (`LABEL` + segmented control), then Reset to edition.

### 12.10 Rating displays
- **Stars:**
  - One drawn 5-point star with **slightly concave sides** (each edge bows 0.7 units toward the centre on a 24 grid) and a **1px outline** (its own icon, not a font glyph). Rated: `ink` at 85% inside a 1px `ink` line (`--star-fill`). Unrated: the 1px `star-empty` line alone. A half is the same glyph clipped on its vertical axis (`clip-path: inset(0 50% 0 0)`) over the empty outline, never a separate glyph.
  - Joins follow the corner style.
  - **Sizes: 14 (lists, the minimum), 20 (detail), 28 (sheet, the cap)**, with 2px gaps (4px at 28). **Below 14px, the numeral stands in:** "4½" in Newsreader 450 at 14 with a muted "/5" (cards, tiles). Stars are never the heaviest object on a page: in the sheet the readout numeral (Cormorant 400, 56) is the hero.
  - The accent appears only in edit mode in the sheet, on the active star, in the same glyph and hairline.
- **10-point:**
  - A hairline scale 0–10 (1px `rule-strong`) with 11 ticks: major (0, 5, 10) at 8px, minor at 4px, numbered in caption below major ticks.
  - The thumb is a 2px `ink` needle, 24 tall, with a 44 hit. Drag or tap to set it; arrow keys step by 1.
  - The large numeral readout is on the right.
  - In lists the value is "9" in Jost 500 at 13, tabular, in a 1px `rule-strong` box 24×20.
- **Like:** a heart that goes from outline to filled, with a "Liked" label (sheet, detail). In lists it is a 14px heart with visually hidden "Liked" text.

### 12.11 States
- **Empty:** a small arch (240 wide) containing the plate (160) and its caption, then a `quote` line with one marker word (for example "Every archive starts with one **film**."), then a line-arrow CTA. Because empty states replace the content, the tab marker and the empty-state marker can coexist only when this happens on a tab root. In that case the tab underline switches to `ink` (`--marker-tab: ink`) for that screen.
- **Loading / skeleton:**
  - 45° hatch fills (`repeating-linear-gradient(45deg, var(--color-rule) 0 1px, transparent 1px 6px)`) in cover and row shapes. There is no shimmer.
  - Under reduced motion the hatch is static (it is static anyway).
  - Spinners use the **leader ring** (24, or 48 for full-screen).
- **Offline page:** Plate VII (the Keeper), with the line "The projector's running; the internet isn't." in `quote` and "You can still log films; they'll sync later." in body. Local logging always works.
- **Sync:** see the §12.9 status line. Pending entries in Diary show a 6px `ink` ring at the end of the caption.
- **Confirmation:** the stamp (§4.3) replaces toasts for logs. Other confirmations use a toast: a boxed hairline strip (1px `rule-strong`, `surface`) 48 tall, 16 above the tab bar, with `label` text plus an "Undo" quiet button, auto-hiding after 5s (paused while focused).
- **Dialog:** `surface`, 1px `rule-strong` border, `--radius-dialog`, `--lift-1`, max-width 340, 24 padding. It has a `sheet-head` at 24, body text, and two actions (boxed secondary plus ink bar; destructive actions use a `danger` text label in a hairline box).
- **Error inline:** a `danger` caption plus the error icon. It never relies on colour alone.

---

## 13. Onboarding (three screens, live-themed)
1. **Plate I (240)** in an arch, the wordmark lock-up, and "A film journal, printed for one." in `quote`, with a marker on *one*. Then "Begin ———›". The step counter is a leader ring in the corner (1/3).
2. **Choose your edition:** four live mini-phones in a horizontal snap scroller, showing the Today screen in each edition with its name in `label` and a one-line mood in caption. Tap to pick.
3. **Import & start:** Plate VIII, with "Bring your history" (a CSV import, the Letterboxd export format, named neutrally as "CSV export from another diary") or "Start fresh ———›".

---

## 14. Accessibility
- **Contrast:** text ≥ 4.5:1 (muted included, on bg, surface, sunken and canvas; cover foil on its cloth). Non-text UI ≥ 3:1 (rule-strong and focus on bg **and** surface, star-empty, engraving). Magic Hour is checked against its worst wash stop in both modes. Every value is listed in §3, and the docs audit checks them live.
- **Text size:** every type token is rem, so the installed PWA follows the OS and browser text size. Settings adds 115% and 130%.
- **Status dots** (now, sync, pending) are `aria-hidden` with visually hidden text; `aria-label` is never put on a generic element.
- **Sideways scrollers** (the archive wall, the shelf row, the Tailwind block, wide tables) that actually overflow become `role="region"` with a name ("Contrast audit, scrolls sideways") and, when they hold no focusable children, `tabindex="0"` with the normal focus ring, so Safari and Firefox keyboard users can reach the hidden part. A right-edge fade is the affordance until the end is reached. Below 768px the contrast audit restacks as one card per role (role, threshold, then edition · mode: ratio pairs), with explicit table roles so the semantics survive.
- **Plate nav:** each numeral link is named "Plate 4: Four editions" (the roman numeral itself is `aria-hidden`; VoiceOver reads "I" as a pronoun). A scroll-spy sets `aria-current="true"` on the plate in view, drawn with the tab bar's marker underline, and on phones scrolls the strip so the current numeral is always visible.
- **Previews are pictures:** any non-interactive phone or surface preview is one `role=img` with a label, and its live DOM is `inert` (no tab stops, no landmarks, no headings in the outline). Preview tab bars and headers render as `div`, not `nav` / `header`.
- **Modal drawer:** while Settings is open, the page behind is `inert`; its triggers carry `aria-controls` and toggle `aria-expanded`.
- **Focus:** a 2px ring with a 2px bg gap, so it is visible on inverted and filled controls. Ticket notches never clip it.
- **Hit areas:** ≥ 44 everywhere (48 for primary), independent of visual size and density.
- **Minimum text** is 11px, placeholder covers included. Tracked caps below 12px are always `ink-2` or `ink`.
- **Text alternatives:**
  - The watched state is part of the cover's label ("Ugetsu, 1953, watched"); the punch itself is decorative.
  - Like has a label.
  - Stars are `role="img"` with an aria-label ("4½ out of 5"). The rater is a `slider` with `aria-valuetext`.
- **Bled headings** are decorative duplicates, and the accessible heading is complete.
- **Original-script lines** carry `lang` (ja, zh, ko, hi…).
- Texture, atmosphere and vignette switch off under reduced transparency. Motion follows §10. Forced colours follow §3.9.
- **Gesture alternatives:** every long-press and swipe has a visible alternative (the more icon menu, detail-page actions).

---

## 15. The design-system documentation page (`index.html`)

It is composed as a **spec-sheet poster** in the むちねこ manner and set in the default Cyanotype light edition. Sections are captioned **PLATE I–VIII** in `label` (+0.24em). There are no 01–09 numerals and no permanent sidebar. The desktop reference is 1440 wide, and mobile is 390.

**Page frame:**
- A 12-column grid with 6% outer margins and 24px gaps.
- 1px `rule` vertical column dividers at columns 4 and 8 in the opening plate.
- Every section opens with a corner-label pair: `PLATE III` on the left and a short descriptor on the right (`TYPE · NEWSREADER / JOST`).
- Sections are separated by sprocket rules. Section paddings alternate 96 / 64 / 128 (they never repeat consecutively).

**PLATE I · The Opening Plate** (100vh minimum on desktop)
- A sticky top bar on its own paper (hairline below once scrolled): `INTERTITLE / DESIGN SYSTEM 1.1` on the left, the I–VIII plate nav in the middle, `NOV 2026 · LOCAL-FIRST` and the docked "Make it yours" pill on the right. On phones it is one row: `INTERTITLE`, the numeral nav as a horizontal scroller with a fade, and the pill as a 44px icon.
- **One calm subject, on a 12-column grid** (after Margin's single-subject compositions and the "uncluttered" promise):
  - **Columns 1–5:** the wordmark at 88 (+0.32em, weight 300) above, then the corner-label pair, "A film journal, printed for one." in `quote` at 44/48 with a marker on *one* (the page's only marker in this plate), the body copy, a 96px line-arrow "Make it yours ———›" (opens the drawer), the edition meta (EDITION / TYPE / CORNERS), and **the hero plate: Pl. I at 400 wide**, the full-detail engraving, with its book-plate caption.
  - **Columns 7–11: one Today phone at 100%** (392 × 846, 1px `ink-2` outline at radius 44, no bezel or notch) standing in the masthead arch drawn once more as a hairline. The arch is the phone width + 96 across, its legs drop to a baseline 28px under the phone, and the phone's top sits 128px below the apex. A soft long shadow, never a tinted panel. Captioned "TODAY · 100%".
  - There is **no second or third phone and no scrim** here: the Shelf screen and the stamped Log sheet live in Plate VI. The phone is live DOM, so it re-themes with the drawer.
  - Phones and the plate stack on narrower screens; on phones the arch spans the gutter and the phone scales to fit.
- **Below, across the page:** four concept statements in body, each headed by a `label` (`THE ARCH`, `THE MARKER`, `THE PLATE`, `THE ARCHIVE GROWS`).
- **Bottom band:**
  - The palette as one spec-sheet row of eight 40px circles (ink, ink-2, muted, rule-strong, paper, marker, engraving), then a 1px rule and the accent labelled `ACCENT · YOURS`. Role name in `label`, hex in Jost 11px tabular at +0.12em, both centred (4 + 4 on phones).
  - The keyword row: outline pills reading *Laid paper · Engraving · Hairline · Bauhaus · Screening room · Local-first · Yours*. These are the page's only pills (because Cyanotype is Arch).
- **Mobile:** the label pair, then the wordmark (capped at 8.4vw so the tracked caps never widen the page), the quote, the copy and plate, the Today phone in its arch (full width minus gutters), the palette (wrapping 4 + 4) and the keywords.

**PLATE II · The Arch & The Plate**
- A large portal arch holding Pl. V (The Camera) at 400, with its book-plate caption (Pl. I is the hero plate in Plate I).
- Around it, the ornament kit laid out as a specimen: arch, marker, line-arrow (three lengths), chapter mark, punch, stamp (hairline and seal), leader ring, perforation, sprocket, fleuron, monogram. Each has a 1px leader line pointing to a corner label with its token name. Small ornaments (punch, perforation, sprocket, fleuron, monogram) are shown at 1× and 3× on a shared optical middle; the 3× portal monogram stands beside the 3× seal.
- Below, the full set of eight plates as a 4×2 strip at 160 with captions, plus the Matinée flat variants on hover or tap.
- The app icon (the lit portal) at 192 / 48 / 29, alongside the dark variant and the tested sun-disc alternate.

**PLATE III · Type**
- "412" set at up to 260 (`numeral-docs`), its optical left edge aligned to the column (never clipped), with a 96 / 56 / 30 waterfall beneath. On desktop the column is sticky beside the role table.
- Beside it, each role rendered in sequence with its spec to the right in caption tabular (family, weight, opsz, size/line-height, tracking).
- Then the four pairings as four composed cards. Each sets "THRONE OF BLOOD / 蜘蛛巣城", a diary row and a stat block in that pairing, with its mood name.

**PLATE IV · Editions**
- Four **mini-posters** (each 1/4 width on desktop, stacked on mobile).
- Each is fully rendered in its own edition: its plate, its archetype mix of covers, a marker word, its corner style, and its palette as a circle row.
- A tap or hover swap flips the poster between light and dark (a 200ms crossfade; there is also a visible "LIGHT | DARK" boxed switch for touch and keyboard).
- Beneath them is a collapsible **Audit** table holding every role × mode with its hex and contrast ratio, plus pass/fail marks for its threshold.

**PLATE V · The Shelf**
- A full-bleed Screening Room band (charcoal, vignette, breathing beam) containing the live archive carousel and the decade strip with counts.
- Then a cream band with the library shelf inside a portal arch (`--aw: min(100cqi, 600px)`): the dome holds Pl. II and the `INTERTITLE · SHELF / 312` title; three shelf rows start at the spring line, sized to the inner width minus 16px a side, centred, clipped by the arch, and the legs end on the last shelf rule. It shows all four cover archetypes and the neighbour rule. A caption calls out "no two identical neighbours".
- A covers specimen row shows each archetype at 240 / 120 / 64 / 36 wide.

**PLATE VI · Components at phone scale**
- The working prototype phone with leader-line callouts, then two more screens at phone scale: **Shelf**, and the **Log sheet just stamped** (no scrim: the sheet's own lift separates it).
- **Open paper, not cards.** The component groups (Log sheet, Buttons, Inputs, Ratings, Navigation, Diary, Stats, States, Film cards) are **not** bordered or filled panels — that read as Storybook. Each group is a full-width 1px `rule`, a label row (tracked caps left, token note right), then its specimens, on a **64px** vertical rhythm, two columns on desktop and one below 960. Only components that are themselves surfaces (the sheet, the tab bar) keep their fill.

**PLATE VII · Combinations**
- **A 4 × 4 matrix of specimen tiles at 100%** (about 260 × 180; editions label the rows, pairings the columns): each tile, in its edition's paper and ink, sets the 412 numeral, one headline and one diary row. Sixteen shrunken phones repeating one screen were illegible and showed no difference between pairings; tiles compare at a legible size. 2 columns below 1120, 1 below 768, each tile then captioned.
- **Corners × editions:** one column per corner style (square, ticket, arch), one row per edition, so each sheet edge and tab bar renders at about phone width (~360) and shows its real spacing; 2 columns below 1120 and 1 below 768, each captioned.
- A **stress strip:** Arthouse + compact + custom accent (#FF00AA, snapped) + Ticket + Magic Hour dark, beside Mincho + Square + Like mode in Cyanotype. Its caption: "Nothing breaks."

**PLATE VIII · Tokens**
- A compact table with the columns role · light · dark · Tailwind key, grouped by tier.
- Below it, the Tailwind preset code block, set in IBM Plex Mono 400 with ligatures off on `sunken`. Token names in the table are mono too. Below 600px the table restacks: the role name on its own line, then the light and dark swatch + hex pairs side by side, then the Tailwind name.

**Customisation drawer:**
- "Make it yours" docks in the sticky top bar as a 44px icon + label pill (icon only on phones) once Plate I's hero CTA has scrolled away. Nothing floats over body copy.
- It opens a 400-wide right drawer (or a bottom sheet on mobile, 85dvh) containing:
  - the edition cards first (2×2)
  - then the refinements: mode, accent swatches plus custom picker with guardrail note, type, corners, density, rating, texture, originals
  - then Reset to edition
- The whole page re-themes live via the `<html>` attributes. The choice persists in `localStorage` (wrapped in try/catch).

---

## 16. Tailwind mapping (for the build)

```js
// tailwind.config.js (preset)
colors: {
  bg:'var(--color-bg)', canvas:'var(--color-canvas)', surface:'var(--color-surface)', sunken:'var(--color-sunken)',
  ink:'var(--color-ink)', 'ink-2':'var(--color-ink-2)', muted:'var(--color-muted)',
  rule:'var(--color-rule)', 'rule-strong':'var(--color-rule-strong)', 'star-empty':'var(--color-star-empty)',
  accent:'var(--color-accent)', 'on-accent':'var(--color-on-accent)', 'accent-text':'var(--color-accent-text)',
  marker:'var(--color-marker)', 'on-marker':'var(--color-on-marker)', engraving:'var(--color-engraving)',
  focus:'var(--color-focus)', danger:'var(--color-danger)', success:'var(--color-success)',
  cloth:{1:'var(--color-cloth-1)',2:'var(--color-cloth-2)',3:'var(--color-cloth-3)',4:'var(--color-cloth-4)',5:'var(--color-cloth-5)',6:'var(--color-cloth-6)'},
  'label-band':'var(--color-label-band)', seal:'var(--color-seal)',
  // Text on a cover: text-foil-n on bg-cloth-n only (each >= 4.5:1). Bare foil is hairline ornament, never text.
  foil:{ DEFAULT:'var(--color-foil)', 1:'var(--color-foil-1)', 2:'var(--color-foil-2)', 3:'var(--color-foil-3)', 4:'var(--color-foil-4)', 5:'var(--color-foil-5)', 6:'var(--color-foil-6)' },
},
fontFamily: { display:'var(--font-display)', text:'var(--font-text)', ui:'var(--font-ui)', script:'var(--font-script-serif)', 'script-sans':'var(--font-script-sans)', numeral:'var(--numeral-family)' },
fontSize: { // each: [size, { lineHeight, letterSpacing, fontWeight }] read from --type-<role>-*
  label, caption, body, 'body-serif', title, quote, 'sheet-head', headline, display, numeral, 'numeral-xl', day, original },
borderRadius: { control:'var(--radius-control)', card:'var(--radius-card)', sheet:'var(--radius-sheet)', dialog:'var(--radius-dialog)', cover:'var(--radius-cover)', pill:'999px' },
spacing: { /* 4-based scale */ hit:'var(--hit)', gutter:'var(--gutter)', row:'var(--row-h)', tabbar:'calc(64px + var(--safe-bottom))' },
boxShadow: { 'lift-1':'var(--lift-1)', 'lift-sheet':'var(--lift-sheet)', 'lift-cover':'var(--lift-cover)' },
transitionDuration: { fast:'var(--dur-fast)', base:'var(--dur-base)', slow:'var(--dur-slow)', sheet:'var(--dur-sheet)', stamp:'var(--dur-stamp)', roll:'var(--dur-roll)' },
// Reduced motion: tokens.css §10 shortens these and sets --motion-ok and --motion-scale to 0. Write every keyframe transform against --motion-scale (and use motion-safe:) so it falls back to a fade.
transitionTimingFunction: { out:'var(--ease-out)', 'in-out':'var(--ease-in-out)', settle:'var(--ease-settle)' },
zIndex: { sticky:10, tabbar:20, sheet:40, stamp:50, dialog:60, drawer:70 },
screens: { sm:'390px', md:'768px', lg:'1120px' },
```

**Plugin utilities:**
- `.marker`: an opaque block via `background: linear-gradient(var(--color-marker),var(--color-marker)) no-repeat`, sized `calc(100% + 0.32em) 0.78em`, positioned at `-0.12em 0.42em`, with `box-decoration-break: clone` and `color: var(--color-on-marker)` when the marker is an inverted block.
- `.bleed-left`
- `.punch`
- `.perforation`
- `.sprocket`
- `.line-arrow` (with `--len`)
- `.chapter-mark`
- `.grain`
- `.atmos-wash`, `.atmos-shadow`, `.atmos-beam`
- `.hit` (the pseudo-element hit extender)
- `.focus-ring`

---

## 17. Decisions that resolve contradictions (the change log against the draft)

1. **Today's hero** is now the archive count inside the arch. The 96px date numeral, the projector plate and the Tonight stage have been removed from the hero. Tonight is a ledger row, and Double Feature and Recently Accessioned sit in the tight zone.
2. **Accession numbers** were added everywhere. The stamp reads `ACCESSIONED · No. 0413 · 29 NOV`. Binding covers show the real number for logged films.
3. **The log sheet no longer auto-dismisses at 1.2s.** The first star saves and stamps, Undo stays in the stamp until the sheet closes (1.1), the button becomes "Saved · Close", and after touch or mouse input the sheet closes after 4s of inactivity, with the timer reset by any touch.
4. **The Log tab** opens search-first, with Tonight and recent watchlist films as one-tap targets. It is ink in every edition (the Cyanotype-dark accent exception is gone).
5. **The arch** is limited to the masthead, the Year card, the empty-state frame and the Log tab cell (Arch corners). Other tab cells are plain, with a marker underline.
6. **The in-app ornament kit** is trimmed to arch, marker, plate, punch, line-arrow, chapter mark, stamp and leader ring. Sprocket, fleuron and ribbon are for docs and the share card only. Perforation appears only as part of the Ticket corner style.
7. **Screening Room's marker** changed from a red block to tungsten amber, so that red stays small type and seal only. The Tungsten accent was replaced by Ektachrome.
8. **All `rule-strong` values were raised to ≥ 3:1**, since the draft values were around 2.2:1. Screening dark muted and shu were brightened, Magic Hour star-empty and success were darkened, and Kodachrome and Shade teal were deepened. All of these were re-verified.
9. **10-point rating** shows the stored half-star integer directly (9, not 8.5), so it is lossless. Like-only films never show empty stars.
10. **Covers** now come in four archetypes (Binding, Label, Still, Leader), with edition-weighted mixes and a no-identical-neighbour rule.
11. **The owl plate was replaced** by "The Keeper" (a cat on film cans). Plates gained book-plate captions.
12. **Dark-mode weight compensation** of +100 is applied to display, numeral, quote and day. In compact density, numerals step down a size, never a weight.
13. **Ticket notches** are drawn as pseudo-element circles, not masks, so focus rings are never clipped.
14. **Font budget:** Newsreader and Jost always. Bodoni, Shippori and Zen Kaku load only with their pairing, and CJK and other scripts load on demand with subsetting. The app has no mono; IBM Plex Mono is for code in the docs only (§5.1).
15. **The original-title line** is `muted` in lists and `accent-text` only on the detail hero and the focused carousel item.
16. **App icon:** the *i* bar is primary, and the setting-sun disc is a documented alternate to test.
17. **Inactive tab labels** went from `muted` to `ink-2`, which satisfies the "caps < 12px never muted" rule.

**1.1 (review fixes)**
18. **Accent once per screen, Screening archive:** the active decade cell is the standard inverted ink cell; the focused item's original title is the accent.
19. **Accent guardrail:** chroma capped at 0.12, app-green hues turned to olive or verdigris, marker separation by hue rotation (skipped for achromatic markers). Kodachrome became Autochrome (olive), 30° clear of the Magic Hour marker.
20. **Contrast:** dark `rule-strong` raised to ≥ 3.05 on surface; light `muted` darkened to pass on sunken and canvas; every foil ≥ 4.5 on its cloth; Dusk checked against its lightest wash stop.
21. **Type in rem** and a Text size setting; Bodoni capped at opsz ~32, weight 500; Matinée numerals are Jost in Bookish too; Mincho gets dark-mode weight compensation.
22. **The ticket punch** is 6px and appears only where watched and unwatched films mix.
23. **Log sheet:** Undo lives until the sheet closes; no timed close after keyboard input; arrows preview, Enter saves; focus returns to the opener.
24. **Plates** gained three hatch tones, contour hatch and stroke-weight hierarchy; PL. VIII is now The Seat (no figure); sub-8px plate text was removed.

**1.2 (design review: the redo)**
25. **The monogram is the portal**, a 2:3 arch outline on a baseline, in the seal, at every spine and label foot, and as the app icon (a lit doorway). The bar-and-dot read as a lower-case *i*, and on seals and spines as the info icon (§4.2).
26. **The arch is a portal, never a dome:** a semicircle on the full width, straight legs to the last rule, content clipped and starting at the spring line. The library shelf is sized to the arch and centred; edition cards use a 4:5 portrait arch with the plate at 55% (§4.3).
27. **No broken placeholder art:** spines fit 9–11px, then two lines, then a short title, then year + monogram (never an ellipsis); stills raise their band to 30% when the title wraps; catalogue short titles below 120px; a non-breaking hyphen in *Dodes’ka‑den*; diary and list titles wrap to two lines (§9, §12.6).
28. **One calm hero:** one Today phone at 100% in the arch, the hero plate at 400 and the quote. The three overlapping phones and the scrim phone are gone; Shelf and the stamped sheet moved to Plate VI (§15).
29. **Components on open paper:** rule + label row + 64px rhythm, no boxed panels (§15).
30. **Stars:** one drawn concave-sided glyph with a 1px line, ink at 85%; 14–28px, the numeral below 14 and as the sheet's hero (§12.10).
31. **Plates are engravings:** three weights keyed to the light, two-angle hatching that steps by form, contours that follow volume, drawn outlines, tapered ground lines; the hero plate at 400 carries full detail (§4.4).
32. **Cormorant Garamond** sets Bookish display, headline, quote and numerals (400–500, tracking 0); Newsreader keeps body-serif, titles and sheet heads. Arthouse numerals: tracking 0, xl −0.01em, no glyph contact at 96/56/30 (§5).
33. **Small covers** (superseded in 1.3 by close-ups at 25–63px, item 44); stills come in five hashed scenes with ±15% horizon and sun (§9).
34. **Combinations** compare as 4 × 4 specimen tiles at 100%, and corners render at phone width (§15).
35. **Accent guardrail** steps 1b (neutral picks warmed to hue 70, C ≥ 0.05) and 4b (OKLab separation ≥ 0.08 from ink, ink-2 and muted) (§3.7).
36. **Reflow and text size:** QA at 320 / 375 / 768 / 1280 × 100 / 130%; segmented controls wrap with shared hairlines; rows use min-height and rem; the plates strip goes single-column below 360; the Tonight CTA collapses to its arrow (§11.2).
37. **Foil:** only `foil-1…6` may set text; the Tailwind preset exposes them; bare `foil` is ornament only (§3.2, §16).
38. **Accessibility:** archive arrows sit above the wall on solid discs; the log sheet always has Close (and Back to search when picked) and its timer pauses under keyboard/AT focus; status dots are hidden with text alternatives and sync is a live region; the whole diary row is the target; overflowing scrollers are named, focusable regions with a fade; plate-nav links are named and scroll-spied with `aria-current` (§12, §14).

**1.3 (review fixes)**
39. **One arch per screen in the hero:** below 768 the stage arch behind the phone is gone (a flat floor rule instead); on desktop the stage arch is 1.35 × the phone width, legs 68px clear. The Log cell sits wholly above its label; the screen fades its last 16px above the tab bar (§12.10, §15).
40. **Bookish is two families** (Cormorant Garamond + Jost); Newsreader only for long prose; one serif per screen (§5.1, §5.3).
41. **Code is mono** (IBM Plex Mono, ligatures off); the token table restacks below 600 (§15).
42. **Names with macrons** are Cormorant small caps, never uppercased Jost (§5.1, §12).
43. **Portals at 1 : 1.15** (edition posters and Plate II), the plate's optical middle at 45% of the height, the caption 16px under it. Edition posters show 4 covers, 3 below 1024, by explicit column count.
44. **Thumbs are close-ups:** at 25–63px each archetype shows a cropped close-up (binding ornament in its frame, still horizon and sun, the label bar, the leader ring); the initial only at ≤ 24px. 120px bindings drop the director line (§9).
45. **Accent guardrail:** gamut-mapped measurement, neutral picks toward the edition's own accent hue (or its ink accent on achromatic-marker editions), marker separation ≥ 0.12 OKLab, ink separation ≥ 0.08 with a hue turn and a curated snap as the last resort; the stress strip lists the hard cases (§3.7).
46. **Sheet:** stars at 28 in 48 × 56 cells; Like mode has one Like control; search covers every film (§12.5).
47. **Hit areas:** segmented controls and the switch no longer clip their 44px hit extenders (no overflow: hidden; the end cells carry the rounding). The docs header button is 36 visual with a 44 hit.
48. **Archive wall is one listbox** with a roving tab stop: arrows, Home and End move the selection, focus follows the featured tape, and a status line announces "Now showing" (§12.3).
49. **Contrast on every surface:** rule-strong and star-empty pass 3:1 on canvas and sunken as well as bg and surface (Cyanotype #857B69, Matinée #87817A, House Lights #807869); the ruled textarea is framed in rule-strong; the audit checks canvas and sunken.
50. **Forced colours:** selected states paint Highlight; the tab marker bar is CanvasText (§3.9).
51. **Reduced motion is in the tokens:** --motion-scale (§10).
52. **Reflow:** no shrink-scaled specimens (the kit goes to one column below 360, stamps wrap), the archive header wraps, edition names cap at 11vw; filler spines fade their cloth, not their text.
