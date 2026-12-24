# src/look: the Love, Cinema v2 look

Everything visual in v2 comes from the e-app mockup (`public/mockups/e-app`, "loud") with f-calm's
`calm.css` on top ("calm", the default). The mockup CSS is ported nearly verbatim, so **screens emit the
mockup's own markup and class names** and the rules just apply. Copy the markup from the mockup's
`js/*.js` render functions; reach for the React primitives below wherever the mockup used a helper
(`giant()`, `heroArt()`, `posterCard()`, `toast()`, `openMenu()`…).

```ts
import { Giant, PosterCard, Stars, toast, useOverlay, setPalette } from '../look' // barrel: src/look/index.ts
```

The old v1 UI (`src/ui/*`, the editions theme) has been removed; `lib/editions.ts` survives only so old saved settings still parse.

---

## 1. CSS

`look.css` imports, in the mockup's order: `css/base.css`, `screens.css`, `motion.css`, `home.css`,
`library.css`, `system.css`, then `calm.css`, then `app.css` (React-only extras: `#root{display:contents}`,
text size, the not-found button row). Edit these copies, never the mockups. `src/index.css` only imports `look.css`.

Fonts: Fraunces (opsz, wght, SOFT, WONK, italic) + Inter Tight 500–800, one Google Fonts URL in
`index.html` (cached by the existing workbox `google-fonts` rule).

### Class conventions

| Class | Meaning |
|---|---|
| `.page` | One per screen: the root element every screen renders (`<div className="page">`). Entrances, focus and `.page .giant` selectors hang off it. |
| `.blk` | A printed block (rounded card, grain, gutter padding). Always with `.light` or `.dark`. |
| `.light` / `.dark` | Ground + type: light = paper ground, ink type; dark = ink ground, paper type. They set `--bg` / `--fg`; use those, never `--paper` / `--ink`, inside a block. |
| `.giant` | The huge lowercase display word. Render with `<Giant>`; never hand-write it. Modifiers: `.knock` (knock-out shadow), `.over` (sits over hero art), `.has-art`. |
| `.disp` | Display face (Fraunces, lowercase). `.disp.h4` = 24px row title; `.sec-t` = section title in a block. |
| `.cap` | Body caption (Inter Tight 700, small; uppercase in loud, sentence case in calm). |
| `.kick` | Kicker line above a giant (800, tracked). |
| `.meta` | Small tracked metadata line. |
| `.btn` | Pill button. Variants: `.primary` (fg on bg), `.ghost` (outline), `.popb` (pop fill), `.wide`, `.sm`. |
| `.ibtn` | Round icon button (top bar, sheets). |
| `.chips` > `.chip` | Scrollable chip row. Pressed state via `aria-pressed` / `aria-checked`. |
| `.seg.has-pill` | Segmented control with the sliding pill. Use `<Seg>`. |
| `.topbar` | Page-head bar. Use `components/Topbar.tsx`. |
| `.rise` + `style={{'--i': n}}` | Staggered rise-in during the page entrance. |
| `.pgrid` | Poster grid (`.pcw` cards). |
| `.sr-only` | Visually hidden. |

### Page structure

```tsx
<div className="page">
  <section className="blk light diary-head">      {/* the mockup's head class for this screen */}
    <Topbar />                                     {/* wordmark · search · palette (back on film pages) */}
    <Giant text="diary." fit={0.97} max={300} className="over knock" />
    <p className="cap rise" style={{ ['--i' as string]: 1 }}>…</p>
  </section>
  <section className="blk dark …">…</section>
</div>
```

Head classes the CSS knows: `today-hero`, `diary-head`, `shelf-head`, `stats-hero`, `set-head`,
`film-hero` (inside `<div class="film">`). Calm sizes those giants itself.

### Calm vs loud

`<html data-tone="calm|loud">` (settings.tone, default calm). **Copy is the same in both** (write calm copy:
lowercase, dry). Loud only changes CSS (uppercase caps, rounder blocks, louder motion, rotating badges)
 and one behaviour: **a film/show page reprints the whole shell in its own pair** (calm keeps the
app's pair and prints only the `.film` element). `useFilmPrint` handles both; nothing else branches on tone.
`calm.css` is scoped with `:where(html[data-tone="calm"]) …` so it adds no specificity. The calm minibar
(sticky page title) is mounted by the Layout and reads `.page .giant` itself.

Other `<html>` flags: `.grain` (paper grain), `.rm` (reduced motion), `data-shell="film"` (loud film print),
`data-text-scale`, `data-rating`, `data-originals`, `data-posters`.

---

## 2. Palette engine (`palette.ts`, data in `palettes.ts`)

Five two-ink pairs: `PALETTES[0..4]` = matinee, night bus, technicolor, last reel, drive-in, each
`{ name, blurb, paper, ink, pop, deep, popOn, popEdge }`, written to `--paper --ink --pop --deep --pop-on
--pop-edge`. `index.html`'s pre-paint script carries a copy of the hexes: **change both**.

| API | |
|---|---|
| `setPalette(n, { origin?, instant? })` | Change the app pair (persists in settings) with the squeegee reprint from `origin {x,y,dir:'ltr'\|'ttb'}`. |
| `pickPalette(n, origin)` → `'film' \| 'app'` | What the rail swatches call: on a loud film page prints just that film; else `setPalette`. |
| `printShell(n \| null, { animate, origin })` | Loud film pages: print the whole shell in `n`; `null` hands it back. Use `useFilmPrint` instead. |
| `shellPalette()`, `shownPalette()`, `filmPrintsShell()` | What's printed now / whether film pages reprint (loud). |
| `onPalette(fn(n, {shell, app}))` → unsubscribe | Listen to every reprint. |
| `applyColours(n)`, `setThemeColour(n)` | Low level: vars + the flat floods; `<meta theme-color>` = paper in calm, deep in loud. |
| `paletteStyle(n)` / `paletteVars(n)` | Inline vars for something printed in its own pair (`data-pal` + style). |
| `getHue(key)`, `autoPalette(key, posterSrc)` | Auto colour: nearest pair to the poster's dominant hue, read on a canvas through the proxied image, cached in localStorage `intertitle-hues`. |
| `contrast(a, b)`, `auditPalettes()` | WCAG contrast checks (`?audit` in the URL logs a table on reprint). |

The reprint uses a view transition (`ownTransition` flag so page-move code leaves it alone) with a 1.4s
watchdog fallback; without view transitions or with motion off it's instant.
`<DuoFilters/>` (rendered once by main.tsx) holds `#flat-paper` and `#flat-ink`, for title logos. Film art has no filter. Posters
and every other piece of film art print in their own colours, above the paper grain.

### Film pages

They wear the app's pair, like every other page. Only with `settings.autoColour` on (off by default) does a film
take its own pair and show the reprint sticker; everything below about a film's pair applies then.

```tsx
const key = 'movie:603'
useLogTarget(key)                                   // log ring / rail read "log this"
const { pair, setPair } = useFilmPair(key, media?.posterPath) // autoColour on: session pick > poster's; off: null
const print = useFilmPrint(pair, { originRef })     // loud: reprints shell; calm: {data-pal, style}
return <div className="film" data-key={key} {...print}>…</div>
const morph = useState(() => takeMorph(key))[0]     // arrived from a poster: start with its pixels, viewTransitionName 'poster'
```

See `src/features/detail/FilmPage.tsx` for a working example.

---

## 3. Primitives

| Component | Props (all optional unless noted) |
|---|---|
| `<Giant text>` | `text` (required; `\|` breaks lines), `as` h1\|h2\|p\|span (h1), `fit` share of width (.96), `max` px cap (320), `maxD` desktop cap, `lazy` (batched fit for long lists), `className`, `id`, `dot` (content inside the final "." e.g. a badge), `label` (sr text), `children` (extra markup inside, e.g. hero art), `style`, `ref`. Splits into per-letter spans and fits itself on mount, on resize and when fonts load. |
| `<Badge text>` | Rotating ring sticker. `className` (`alt` = pop), `len` (272), `pin` (selector of a giant, pins to its final period), `pinDx`, `pinDy`. Decorative. Hook form: `usePinBadge(badgeRef, giantRef, {dx,dy}, deps)`; imperative: `pinBadge`, `pinBadges`. |
| `<Sticker>` | Tilted label chip. `as` span\|button, `tilt` deg, aria props, `onClick`. |
| `<Img>` | `<img>` that fades in (`fade` → `ok`), always loads CORS, and asks TMDB for the size that's sharp in its box on this screen (`fitImageUrl`). Use `backdropUrl(path, 'w1280')` for wide stills. `exact` loads `src` as is. |
| `<HeroArt src>` | Art overlapping the giant. `src` (url or list), `shape` arch\|circle\|rect\|fan, `bleed` right\|left\|top\|bottom, `tilt`, `sticker` text, `w`/`wD`, `shapeClass`. |
| `<PosterCard mediaKey title>` | Exact mockup `.pcw > .pc` markup; its link label (`posterLabel`) speaks every fact the card prints. `year`, `posterPath` or `src`, `size` (w342), `stars` 0–5, `liked`, `rewatch`, `sub`, `flag`, `tag` 'a'\|'button', `to`, `onClick`, `menu`+`onMenu` (screen-owned menu; wrap in `[data-own-menu]`), `className`, `loading`. Links to the film/show page; long-press / right-click / ⋯ / '.' open the global quick menu. |
| `<PosterImg>` | The poster on its plate used inside cards (`src`). |
| `<Stars rating>` | Display, 0–5 in halves. `size` lg\|xl\|40. |
| `<StarsInput value onChange>` | Half-star slider (`.lg-stars`): drag, tap-to-clear, arrows, Home/End, digit keys (`digitKeys`). `id`, `label`. Entries store 1–10; divide by 2. |
| `<Seg options value onChange label>` | Segmented control with sliding pill. |
| `<Icon name>` | search, back, forward, share, heart, re, play, plus, check, x, undo, shuffle, dots, arrow, bookmark, palette, trash, pencil. |

Helpers: `starText`, `starWords`, `RATING_QUIPS`, `ratingFromDigit`, `snapRating`, `twoLines`, `fitGiants(scope)`,
`fitBatch`, `queueBatchFit`.

### Feedback + motion (`motion.ts`)

`animOK()` (motion allowed and tab visible) / `reduce()`; `haptic(pattern)` (only after a user gesture, honours
settings.haptics); `announce(msg)` (polite `#live` region); `countUp(scope)` (`[data-count]`); `boing(el)`;
`collapseOut(el, {ms, remove})` → Promise and `insertIn(el, before)` for list removals/insertions; `press(el)`;
`enter`, `quickRise`, `settleImages`; `SPRING`/`SOFT` easings; `clamp`, `wob`.

### Toast (`toastStore.ts`, host `Toast.tsx`)

```ts
toast('on the list.')
toast('logged.', { undo: () => restore(), action: { label: 'see it →', href: '/diary?uid=…' }, logged: true })
toast('a new print just came in.', { action: { label: 'reload', onClick: reload }, ms: 3_600_000 })
```

One toast at a time (a new one replaces it). Options: `undo` (button + ⌘/Ctrl+Z while up, never while typing),
`action {label, href | onClick}`, `ms` (3200; 8000 with undo), `speak` (screen-reader text), `logged` (log ring
whirls). Draining bar pauses on hover/focus; fling sideways or down to dismiss; spoken via `#live`.
`hideToast()`.

### Menus (`menuStore.ts`, host `PopMenu.tsx`)

`openMenu(items, { at: element | {x,y}, title })` with items `{ label, icon?, run, checked?, ariaLabel? }` or `{ section }`;
`closeMenu()`. A choice (sort, filter) passes `checked: true/false` instead of gluing " ✓" to its label: it becomes a
`menuitemradio` and the ✓ is drawn. `ariaLabel` names glyph labels (`starWords(n)` for "★★★★"). Each `{ section }`
heading names a `role="group"` around the items under it. Tab closes the menu and hands focus back to its opener. The **poster quick menu** (open, log it, ± want with undo, watch tonight with undo + "see it →")
is installed once by the Layout for every `.pc` card; screens get it for free.

### Film day + tonight (`filmDay.ts`, `useFilmDay()`)

`filmDay()` = today's date with a 4am rollover; `filmDayShift(n)`, `nightWord()`. Tonight's pick:
`getTonight()`, `setTonight(key, {add, pinned})` → undo fn, `clearTonight()`, `useTonight()` (db.meta
`today.tonight`). Tonight's pick has length chips: meta `today.length` = { date, len: 'any'|'2h'|'100m'|'ep' },
holding for the film day (features/today/logic.ts `lengthFor`). Suggestions turned down on the deck live in meta
`foryou.hidden` (features/today/hidden.ts). The deck's 'seen it' presets the log sheet to 'some time ago'
(features/log/keep.ts `presetLog`).

---

## 4. Overlays (search + log sheet)

They have URLs and sit over the screen they were opened from (router state `bg`; Today on a cold link):

| URL | |
|---|---|
| `/search?q=…` | search |
| `/log` | log sheet, pick a title |
| `/log/movie/603`, `/log/tv/1399?season=2&episode=3` | log sheet on a title's rating step |
| `/entry/:id` | log sheet editing an entry |

```ts
const o = useOverlay()
o.current            // 'search' | 'log' | null
o.openSearch('dune')
o.openLog({ mediaKey: 'movie:603' })   // or { entryId } or {} ; season / episode for tv
o.close()            // back if we pushed it, else replace to the screen underneath
o.setSearchQuery(q)  // keep ?q= in step (replace)
```

Markup shortcuts work anywhere, no wiring: `data-open-search` (value = query) and `data-open-log`
(value = media key, empty = pick). URL helpers: `paths.search`, `paths.log`, `searchFor(q)`, `logFor(key, ep)`,
`paths.entry(id)` (lib/routes.ts), `overlayPath()` (look/overlay.ts).

The overlay components (`features/search/SearchOverlay.tsx`, `features/log/LogSheet.tsx`) are mounted once by the
Layout with `{ open, … , onClose }`; use `useOverlayPresence(open)` for the open/close choreography
(`.sx.open` / `.lg.open`). While an overlay is up, `.app` is `inert`. Esc order: pop menu → log sheet → search;
the sheet can claim Esc first with `useOverlayEscape(() => handled)` (e.g. confirm a discard).

### Log target

`useLogTarget(key)` on a film/show page points the tab-bar ring ("log this"), the rail button and the `L` key at
that title. `setLogTarget` / `getLogTarget` / `useLogTargetValue` are the low-level store.

### Keyboard

⌘/Ctrl K and `/` search · `L` log (this title on a film page) · `g` then `t d s y m` jump (today, diary, shelf,
year, settings) · `?` lists keys · Esc closes. Phone: pull down at the top of a page to search.

---

## 5. Chrome + navigation (components/)

- `Layout.tsx`: rail (≥1000px), `.main#main > .view#view`, tab bar (<1000px), `#pull`, overlays, minibar (calm).
  Matches the screens itself (`<Routes location={screen}>`) so overlays keep the screen underneath. Per page:
  giants fitted, scroll restored per route (film pages pushed fresh start at the top), entrance (full once per
  route per session, quick after), document title, focus to the page's giant h1 (tab-bar/rail users keep their
  place and hear the title; going back focuses the control you left from, `components/focusMemo.ts`). First run
  redirects to `/welcome` until meta `onboarding.done`.
- `UpdatePrompt.tsx`: a waiting build reloads the app while it's in the background, never under a log sheet or
  long work: an import or erase takes `holdUpdates()` (`components/updateHold.ts`) and releases it when done.
- `.main` has scroll-padding for the tab bar, a showing toast and (calm) the slim header (`--minibar-h`), so
  keyboard focus never lands under them.
- `TabBar.tsx` / `Rail.tsx`: sliding pills (`syncPills()` re-places them), swatches + "film only" note.
- `Topbar.tsx`: page-head bar (`back`, `search`, `palette`, children).
- `look/nav.ts`: page moves are view transitions (direction from the screen order, poster → film morph and the
  way home). Every `navigate()` gets `viewTransition: true` unless it says otherwise; `skipNavTransition()`.
- Screens are `React.lazy` chunks in `src/screens/*` (named exports), preloaded on idle.

Routes: `/`, `/diary` (`?uid=`), `/shelf` (`?want`), `/stats`, `/year/:year`, `/film/:id`, `/show/:id`, `/person/:id`,
`/settings`, `/settings/account|data|about`, `/welcome` (bare), overlays above, `*` → not found.
Redirects: `/watchlist` → `/shelf?want`, `/settings/appearance` → `/settings`.

---

## 6. Settings (src/settings/settings.ts)

`useSettings()` → `[settings, set]`; `getSettings()`, `setSettings(patch)`, `subscribeSettings`. v2 fields:
`palette` 0–4 (0), `tone` calm|loud (calm), `motion` system|full|reduce (system), `grain` (true unless
Save-Data / reduced transparency), `autoColour` (false), `haptics` (true). Kept: `rating`, `region`,
`weekStart`, `originals`, `textScale`, `posters`. v1 edition fields still parse (texture "off" → grain off) but
style nothing. Saved in localStorage `intertitle-settings` (v3), synced across tabs; `index.html` paints tone,
palette, grain, motion and theme-color before React loads.
