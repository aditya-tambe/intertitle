# Intertitle: audit and plan (December 2026)

A full pass over the app after the account step went in. It covers every screen, on three screen sizes and in three of the five colour pairings, plus a read through the code.

**How it was checked**
- **Screenshots** of every screen, taken in a fresh browser with a seeded diary (20 entries, 6 watchlist titles, a very long title and a 1950s Japanese film):
  - phone (390×844);
  - small phone (iPhone SE, 375×667);
  - desktop (1440×900).
  - Also matinee, last reel and drive-in, and the empty app before anything is logged.
- **Two code reviews**:
  - data, sync and offline;
  - CSS, contrast, responsive layout and accessibility.
- **Typecheck, 347 unit tests and lint** all pass.

Severity: **P0** loses data or blocks people · **P1** clearly broken or ugly, fix before inviting users · **P2** polish · **P3** nice to have.

---

## Objectives

1. **Nobody loses their diary.** Fix every path that can duplicate, drop or silently fail to back up entries (sync, import, erase, a full device).
2. **Every screen holds up on a small phone.** Nothing overlaps, clips or hides behind the tab bar at 375×667 or 360×640, or in landscape.
3. **The two-colour print look stays readable in all five pairings.** Text, hearts and focus rings meet contrast in every pairing, and posters never print as solid black or blank cards.
4. **One consistent voice and type system.** Lowercase display text everywhere, no Title Case leaks, no internal jargon (`/api`, `0.0.0`) on screen.
5. **Ready for real users.** Accounts are required and safe, the Worker can't be abused, and the free tiers hold.
6. **It feels like an app on a phone, not a website.** It is calm by default and loud only where it matters. Content is there when you arrive. There is one obvious way to do each thing, and the installed app looks the same as the browser.

## Phases

| Phase | What | Exit check |
|---|---|---|
| 1 · Safety ✅ | P0 data and sync items (section B, B1–B6) | The duplicate-import and second-account cases pass in a test (done 2026-12-07: `sync/engine.test.ts`) |
| 2 · Small screens ✅ | P1 layout items (A1–A12) | The screenshot sweep at 375×667 and 360×640 shows no overlaps (done 2026-12-07: an automatic overlap check over 107 screens, also at 375×553, landscape and tablet) |
| 3 · Contrast and print ✅ | P1 colour and poster items (A13–A20) | The contrast table passes in all five pairings (done 2026-12-07: `look/contrast.test.ts`, 10 pairs × 5 pairings plus CSS checks, and a screenshot sweep in all five pairings in calm and loud) |
| 4 · Polish ✅ | P2 visual items (A21–A38) | The screenshot sweep in all five pairings, on phone and desktop (done 2026-12-07: 215 screens at 375×667 and 1366×768 in all five pairings, calm and loud, plus 107 at 130% text size; the only overlap hits left are two desktop line-box touches with no visible collision) |
| 5 · Launch prep | Section C | Google consent screen in production; Worker rate limits live |
| 6 · Feels like an app ✅ | Section D (D1–D22). Do it after C1 and before inviting people. | On a 375×667 phone every screen shows its title and its main action on the first screen. One poster-size title per screen. No type over art on phones. Content shows within 300 ms of a tab tap. The installed app checklist (D13–D18) passes on a real iPhone and a real Android phone. (Done 2026-12-09 in code: 36 screens at 375×667, all with title and main action on the first screen, one poster title each, no type over art; desktop and onboarding unchanged; 427 tests, lint 37. **Still open:** the real-phone check of D13, D16 and D17.) |
| 7 · Phone visual bugs, second pass ✅ | Section E (E1–E20), found 2026-12-11: stills on three phone sizes, both tones, all five pairings; then every page move, sheet, swipe, save, menu and toast recorded frame by frame at 375×812; every flow tapped through; empty, keyboard-up, landscape, 130% text, reduced-motion, offline and slow-network states. | On 375×667, 360×640 and 390×844 in both tones: the film title sits within 20px of the poster; no page shows a tab bar in a different pairing from the page; no caption, toggle, chip or menu item prints in uppercase (kickers and stickers may); the year badge sits clear of the title; the pick's **log** button clears the tab bar on 360×640; the sweep report has no overlaps. Frame by frame: the diary never prints "untitled" on arrival; the save stamp stays inside the sheet and is gone when the sheet is; no menu is taller than the screen or over the tab bar; a cached poster appears without a fade; the toast never covers the buttons that raised it; the sheet's close button stays put with the keyboard up. (Done 2026-12-15. The stills sweep at 375×667 and 360×640 covered 72 screens; the only hit is the edit sheet's pinned save bar over content that scrolls under it, the same false positive as before. Every scene was re-recorded at 375×812: motion, flows, keyboard, landscape, 130% text, reduced motion, the update toast and a slow network. Offline needs the service worker, so it was rechecked on the live build after the deploy (2026-12-15, version ca6cabb7): today, diary, film pages, search and the log sheet all load offline; the slow-network and blocked-proxy states also pass. Measured: title 18px under the poster; **log** 38px above the tab bar at 360×640; badge and director names clear; diary filter menu 10–626px with the bar at 751px; no **untitled** frame on the pop; stamp gone with the sheet. The tab bar hiding on focus needs a real tap, since headless Chrome has no touch pointer or window focus; checked in the preview with touch emulation. Tests 427, lint at the 37 baseline, tsc and build clean.) |

---

## A. Visual problems

### Layout: overlaps, clipping, small screens

| # | P | Where | Problem | Fix |
|---|---|---|---|---|
| A1 | P1 | Onboarding "roll it." (`onboarding.css:286`) | The caption is fixed at `top: 566px`. On any screen under about 740px tall (iPhone SE, Android 360×640, iPhone Safari with its toolbar, laptops at 1366×768) it sits on top of the **back** and **open my diary** buttons. | ✅ **Done.** The caption sits above the nav, and the marquee moves up with it on shorter cards. |
| A2 | P1 | Onboarding "any exes?" | On a small phone the film strip runs down over the **import from letterboxd** and **start fresh** buttons. | ✅ **Done.** The strip ends above the buttons. |
| A3 | P1 | Onboarding "mood?" (`onboarding.css:133`) | On a small phone the second caption line ("pick a pairing…") is hidden behind the colour swatches. | ✅ **Done.** Every card now has at least 700px of layout height; a shorter phone draws the card at 700px and scales it down slightly (`.cin`, `DESIGN_H`), so captions and controls never collide. |
| A4 | P1 | Onboarding "wait." | **skip setup** sits on top of the photo, in thin blue on a busy image, and is hard to read. | ✅ **Done.** It has a paper fill. |
| A5 | P1 | Onboarding, landscape phones and tablets 768–899px | Every card is placed for a 375px-wide card. In landscape the content clips, and on tablets the search and swatches stretch to 736px. | ✅ **Done.** From 600px wide the card keeps its phone shape on the dark ground (framed); when it can't fit the height (landscape phones) the stage scrolls. |
| A6 | P1 | Onboarding top bar and nav (`onboarding.css:57`, `:107`) | They ignore the notch and home-indicator safe areas, so the home bar overlaps the buttons on iPhones. | ✅ **Done.** The top bar, giant, nav, swatches, import, account block and sheets all respect the notch and home indicator. |
| A7 | P1 | Film and show pages on a small phone | The year, runtime and director line, the genres and the ♥ / bookmark / trailer buttons sit under the tab bar on the first screen. | ✅ **Done.** Under 760px tall the hero starts higher, so the meta and the ♥ / bookmark / trailer row show on the first screen. The reprint sticker also moved clear of the search button. |
| A8 | P1 | Edit sheet (entry) | The date chips run off the right edge ("WED 7 O…") with no fade or scroll hint. The **save it** button truncates ("SAVE IT · ★★★★½ · W…"). | ✅ **Done.** The chip rows fade at the edge. A narrow save button keeps the verb and rating ("save it · ★★½") and drops the date and episode; the full sentence stays in its label. |
| A9 | P1 | Film page, long titles (`detail/logic.ts:309`) | Titles are cut to five lines with no ellipsis, and the cut changes the meaning: "dr. strangelove or: how i learned to **stop.**" | ✅ **Done.** A title too long for five lines drops its subtitle (`mainTitle`: "dr. strangelove."), and otherwise ends on "…". |
| A10 | P1 | Diary, backdrop cards | Long titles printed over the still overflow the card edge and are hard to read: outlined type on a photo. | ✅ **Done.** Solid paper band, main title only. |
| A11 | P2 | Today, "because you loved …" | A long title becomes a four-line giant heading ("dr. strangelove or: how i learned to stop worrying and love the bomb.") that pushes the rail far down. | ✅ **Done.** Main title, capped at two lines. |
| A12 | P2 | Settings "make it yours." hero | About 150px of empty paper between the title and the caption on phones. On a small phone the hero fills the whole first screen and the brush-stroke art looks broken. | ✅ **Done.** About 55px tighter. |
| A12b | P2 | Shelf / want header | The **your year →** pill crowds the fanned posters at top right. | ✅ **Done.** On phones the pill sits on the left under the wordmark. |
| A12c | P2 | Bottom of every long screen | The last section's content sits under the floating tab bar and log button when scrolled to the end. | ✅ **Done.** Already true (`.view` bottom padding); the sweep confirms every page's end, and the edit sheet's, clears the tab bar. |

### Colour and contrast (WCAG, all five pairings)

| # | P | Where | Problem | Fix |
|---|---|---|---|---|
| A13 | P1 | The "liked" heart everywhere (`base.css:233`, `screens.css:66`, `:178`) | Pop on paper fails 3:1 in every pairing. In **drive-in** it is 1.03:1, so the heart is invisible. | ✅ **Done.** Every pop heart has a 1.5px ink keyline drawn in screen pixels (`vector-effect: non-scaling-stroke`), so it reads at 12px too; pressed heart buttons keep an `--fg` border instead of a pop one. `--pop-edge` (pop marks with no keyline) is now the deep ink in every pairing. |
| A14 | P1 | Text dimmed with opacity (`film.css:25`, `home.css:199`, `diary.css:9` placeholder, the onboarding hints) | Ink at 70% on paper is 3.2:1 in matinee, technicolor and drive-in, below 4.5:1 for small text. | ✅ **Done.** All text opacities are gone (film stats, diary and log hints, menus, cast, import list, onboarding placeholders and hints). A test fails if a rule that sets type also sets opacity below 1. |
| A15 | P2 | Log button ring when focused (`system.css:77`) | Pop on ink is about 2:1 in matinee and technicolor. | ✅ **Done.** The focused log ring keeps paper text; a test fails if any :focus rule paints in pop. |
| A16 | P2 | Disabled **erase everything** (Data) | Flat grey, outside the two-colour look. | ✅ **Done.** Disabled buttons are a dotted ink outline at full strength (no fade). The **type erase to confirm** field label above it is the hint. |
| A17 | P2 | Android status bar / installed-app title bar (`palette.ts` setThemeColour) | Always the deep colour, even when the page is paper, so a dark navy bar sits over a light app. | ✅ **Done.** Status bar is paper in calm and deep in loud, in the pre-paint script, the manifest and on every tone change. |
| A18 | P2 | Film and show pages | The page reprints in the film's pairing (for example last reel). Sometimes the tab bar keeps the app's pairing (blue/yellow on cream/black), and a strip of the app colour shows below "more like this". *Partly unverified: may be timing.* | ✅ **Done.** Loud: tab bar, page ground and status bar all follow the film on every hop (checked film → film → back). Calm: only the film is printed, and it now also owns the ground under its last block, so no strip of the app colour shows above the tab bar. |

### Posters and images

| # | P | Where | Problem | Fix |
|---|---|---|---|---|
| A19 | P1 | Film hero, diary month art, shelf and year-card fans | The duotone filter turns dark posters into **solid black blocks** (Avengers: Doomsday) and white posters into **blank cards** (Dr. Strangelove, Dune: Part Three). | ✅ **Done.** Each poster is read once on a 24×36 canvas (`look/duoLevels.ts`). If the default print would be over 60% deep or 60% paper, a per-image brightness/contrast runs before the duotone so its darkest 15% prints deep and lightest 30% paper; a one-colour poster prints plain. Same levels on the year card PNG. Checked: Dr. Strangelove and Dune: Part Three now print their titles and figures; normal posters are untouched. |
| A20 | P2 | Fans of three posters (shelf header, year card) | When there are fewer than three posters, the fan shows an empty striped card. | ✅ **Done.** A poster that fails to load drops out of the fan, and a fan of one or two is centred and its tilt balanced. |
| A21 | P2 | Film hero on slow networks | The large cream rectangle shows before the image loads. | ✅ **Done.** While the poster loads (or if it never does) the hero shows a printed plate: deep ground, a paper halftone dot and the title's initial. |

### Type and copy consistency

| # | P | Where | Problem | Fix |
|---|---|---|---|---|
| A22 | P2 | Shelf, want, log, search, "more like this", top of the year | Titles show in TMDB's casing ("The Man with the Bag", "LA BOLA NEGRA") while the rest of the app is lowercase. | ✅ **Done.** Poster captions are lowercased in calm (loud keeps its uppercase kicker style), so TMDB casing never shows. |
| A23 | P2 | Diary rows | "2026 · Season 1" is capitalised. | ✅ **Done.** "season 1", "the whole show", "season 2 · all 10 episodes". |
| A24 | P2 | Show page, where to watch | Chips read "netflix." and "netflix standard with ads." (trailing full stops, near-duplicate providers). | ✅ **Done.** No full stops on provider chips; plan variants and channel resellers ("Netflix Standard with Ads", "Starz Amazon Channel", "Hulu (No Ads)") merge into the plain provider. |
| A25 | P2 | Stats, top directors | With one film each the list ranks arbitrarily ("adam shankman leads with 1 film"). Long names wrap to two huge lines. | ✅ **Done.** When every director has the same count nobody gets the giant size and the "leads with" line is hidden; it shows only for a real leader with 2+ films. |
| A26 | P2 | Stats, decades | A tall empty blue block above the posters; empty decades print as blank frames ("1970s · 0"). | ✅ **Done.** Only decades with titles are printed, and the frame heights range 96–180px instead of 90–270px. |
| A27 | P2 | Shelf, empty | "0 titles watched, one copy each. 0 titles waiting." reads oddly. | ✅ **Done.** An empty shelf shows only its empty state; a half-empty one says "nothing watched yet." / "nothing waiting." |
| A28 | P2 | Diary header on desktop | "swipe right to love, left to edit" shows on desktop with a mouse. | ✅ **Done.** The swipe hint shows only where the main pointer is touch. |
| A29 | P2 | About | "film data via **/api**" and "intertitle **0.0.0**" are internal details. | ✅ **Done.** "film data via a small proxy on this site" (or the proxy's host when it is elsewhere); the version reads "2.0.0 · built 7 dec 2026" (package version set to 2.0.0, build day injected). |
| A30 | P3 | Diary rows | The big day numbers overlap the poster thumbnails. It's on purpose, but "23" over a dark poster is hard to read. | ✅ **Done.** The day numerals get a heavier paper outline (.08em) where they cross the poster thumb. |

### Touch, focus and text size

| # | P | Where | Problem | Fix |
|---|---|---|---|---|
| A31 | P1 | The text-size setting (100 / 115 / 130%) | It only scales `rem`, and about 230 of roughly 257 font sizes are in `px`. Body text, buttons, chips, toasts and all of onboarding ignore it. | ✅ **Done.** Every font size up to 28px is now in rem (159 sizes), so 115% and 130% reach body text, buttons, chips, toasts and onboarding. Display type over 28px stays in px (it is fitted to width). A test fails on any small px size. |
| A32 | P1 | Inputs under 16px (`base.css:184`, `diary.css:7`, `onboarding.css:175`, `screens.css:266`) | iPhone Safari zooms the page when you tap them. | ✅ **Done.** Every text field is 16px (1rem) or more; a test checks all input and textarea rules. |
| A33 | P2 | Tap targets under 44px | Tag remove (32px), segmented controls and chips (36–40px). | ✅ **Done.** Chips, segmented controls, the tag remove button, "change" links and sheet tabs keep their drawn size but get an invisible hit area topped up to 44×44px. |
| A34 | P2 | Text under 11px | 8.5–9.5px labels on pop fills (`screens.css:165`, `:298`, `library.css:27`, onboarding search). | ✅ **Done.** 38 sizes under 11px raised to 11px; covered by the same type-size test. |
| A35 | P3 | Hover styles without a `(hover: hover)` guard | They stick after a tap on phones (`screens.css:107`, `:114`, `:394`, `base.css:294`). | ✅ **Done.** All 35 hover rules (including the desktop rail) sit inside `@media (hover: hover)`; a test fails on any unguarded :hover. |

### Long and non-Latin content

| # | P | Where | Problem | Fix |
|---|---|---|---|---|
| A36 | P2 | `<Giant>` headings (`look/type.tsx`) | Text is split per code point, so Hindi, Tamil, Thai and emoji break apart in giant type. | ✅ **Done.** Giant type splits by grapheme cluster (`Intl.Segmenter`), and scripts that join or stack (Devanagari, Tamil, Thai, Arabic) rise in whole words so they keep their shaping (`look/glyphs.ts`, tested). |
| A37 | P2 | Giant fitting (`fit.ts`) | No minimum font size, and lines only break at spaces. A Japanese or Chinese title shrinks to a tiny line. | ✅ **Done.** Giants have a 30px floor (or `data-min`); a title in a script without word spaces that would go below it prints at the floor and wraps between characters. Latin keeps shrinking. |
| A38 | P3 | Stats genre bubbles | "documentary" probably overflows the 77px bubble. *Unverified.* | ✅ **Done.** Genre bubbles size their word to fit: the font size is capped by the longest word's length and the bubble width. |

---

## B. Functional problems (from the code review)

| # | P | Where | Problem | Fix |
|---|---|---|---|---|
| B1 | **P0** | Onboarding order + `sync/engine.ts:188` | **Duplicated diary.** A returning user on a new phone imports Letterboxd at step 4, then signs in at step 5. Imported entries have new ids, so every entry ends up twice in the account and on every device. | ✅ **Done, by a different route.** The card order stays. Imported entries get stable ids (`db/ids.ts`), and the first sign-in (and "move them here") pulls the whole account *before* pushing, then merges local copies of the same watch into the account's row, keeping any review, rating, like or tags only this device had (`mergeLocalDuplicates`). This covers every order of import and sign-in, not just onboarding. |
| B2 | **P0** | `sync/owners.ts:316`, `auth.ts:240` | After signing out of account A with "keep a copy here", everything on the device is kept as A's, including films logged later. Signing in as B uploads none of it, yet the screen says "synced". | ✅ **Done.** "Keep a copy here" now files only the rows that exist at sign-out under the leaving account (`holdForOwner`); films logged afterwards go to the next account. The account page lists rows kept for another account, with "they're mine, move them here" (asks once and warns about shared devices; `adoptForeignRows`). |
| B3 | P1 | `engine.ts:194` | The first sign-in rebuilds the queue of unsent changes outside a single transaction. A film logged at that moment can lose its queued change and never sync. | ✅ **Done.** `prepareForUser` runs in one transaction. |
| B4 | P1 | Data → erase (`DataPage.tsx:203`) | Erasing while an import runs doesn't stop it, so films come back after "a clean slate". | ✅ **Done.** Erase is disabled while an import runs, with a note saying why. |
| B5 | P1 | `lib/storage.ts:45` | "Device full" errors are swallowed, so posters are never freed and saves keep failing with "that didn't save". | ✅ **Done.** `reportStorageError` is called for log save and delete, restore, import, retry and hand-matched films. A full device gets its own message instead of "that didn't save". |
| B6 | P1 | `engine.ts:93` | Rows the server rejects are hidden: the status still says synced. | ✅ **Done.** The account page says "your account turned down N changes" with **try again** (`retryRejected`), and the status line says "N not synced" instead of "synced". |
| B7 | P1 | Layout onboarding gate (`Layout.tsx:72`, `:279`) | The `?log=1` shortcut bypasses onboarding, and once one entry exists the gate never shows it again, so the **required account can be skipped**. People who used the app before this change also have no account. | ✅ **Done (2026-12-20).** The gate also asks for an account (signed in, a name on this device, or signed out here on purpose). A diary without one gets only the account card, and the shortcut waits until the welcome is done (`gateFor`). |
| B8 | P2 | `Layout.tsx:279` | Deep links lose `?query` and `#hash` after onboarding. | ✅ **Done (2026-12-20).** The whole address is kept, through a Google sign-in too, and "open my diary" goes back to it. |
| B9 | P2 | `auth.ts:243` | Signing out signs out **every device**. | ✅ **Done (2026-12-20).** `scope: 'local'`. |
| B10 | P2 | `backup.ts:187` | Erasing while signed in re-uploads the whole diary next launch, and every other device downloads everything again. | ✅ **Done (2026-12-20).** An erase keeps `sync.userId` and `sync.localOwner` and drops the pull cursor, so the account's copy comes down and nothing is uploaded again. |
| B11 | P2 | `LogSheet.tsx:273` | If taking the film off the watchlist fails after the entry saved, it says "that didn't save", and a retry duplicates the entry. | ✅ **Done (2026-12-20).** The removal is handled on its own: the toast says "logged … still on your watchlist." |
| B12 | P2 | `Want.tsx:157` | The watchlist mounts every card. Over 1,000 imported titles is slow on phones. | ✅ **Done (2026-12-20).** 120 at a time, as you scroll. |
| B13 | P2 | `localAccount.ts` | Backup nudges only run when sync is set up. On a copy without sync, a phone-only diary is never reminded. | ✅ **Done (2026-12-20).** The nudge runs on copies without sync too, and opens Data → backup there. |
| B14 | P3 | `lib/files.ts:4` | Backups use a download link, which is unreliable in iPhone home-screen apps. *Unverified.* | ✅ **Done (2026-12-20).** iPhone and iPad use the share sheet for backups and the CSV. Closing it no longer counts as saved. Still to be tried on a real iPhone. |

**Done in this round** (2026-12-07):
- Deep links (`/welcome?step=6`) now stop at the account card.
- The account card's own contrast and small-screen fit are fixed.

## C. Launch prep (outside the code)

| # | P | What |
|---|---|---|
| C1 | **P0** | **Worker abuse:** `/api/img/*` has no origin check or rate limit, so any site could spend the 100k requests/day. Add a Referer/origin check and a rate limit to `/img`, plus a Cloudflare rate-limiting rule. **Check and limit done 2026-12-20** (3000 uncached images a minute per visitor, and other sites are refused). Refused requests still count toward the daily 100k, and the Cloudflare rule needs a custom domain (C4), so that part is open. |
| C2 | P1 | Switch the Google consent screen to **In production** (otherwise only test users can sign in). |
| C3 | P1 | Supabase free plan pauses after a week with no activity and has no backups. Add a weekly keep-alive ping and a scheduled `pg_dump`, or move to Pro before real users. **Ping live since 2026-12-16 (daily). Backup script added 2026-12-20** (`supabase/backup.mjs`); it needs the database address filled in and a schedule on the owner's computer (supabase/README.md, "Backups"). |
| C4 | P2 | Name and domain: "Love, Cinema" / lovecinema.app. Check trademarks (IP India, USPTO) before buying. **Name changed in the app on 2026-12-15:** tab titles, the install name, the wordmark, the year card, the share image and screen-reader text. The database name, the `intertitle-*` storage keys, the Worker and its workers.dev address keep the old name, so nobody loses data. The domain and the trademark check are still open. |
| C5 | P2 | The workers.dev subdomain (`edmo-bio`) shows in the address bar. Rename it in the Cloudflare dashboard, or add the custom domain. |

## D. Feels like an app (phone)

Added 2026-12-09, after phone feedback: the flow feels like a hobby project, it isn't intuitive, the installed app looks inconsistent, something is missing, and the type is too loud and cuts off.

**How it was checked**
- The phone sweep at 375×667 and 360×640 with the seeded diary: 72 screens, each scrolled to the end.
- The empty app at 375×812, walked by hand.
- A read through the chrome, motion and service-worker code.

Phases 1–4 fixed bugs screen by screen. What's left is mostly not bugs. It is how the poster look is turned up on every screen at once.

### Why it reads as a hobby project: five causes

1. **Everything shouts.** About 30 headings are set as poster giants:
   - page titles;
   - section heads ("this week.", "tonight?", "top directors.", "decades.", "colours.", "feel.", "the rest.", "export.", "import.", "backup.", "erase.", "more like this.", "where to watch.", "you.");
   - empty states ("empty.", "bare shelf.");
   - the edit sheet's "3½.".

   A phone screen often holds three of them. With no quiet level, there is no hierarchy, and the eye has nowhere to land. Giants are also set to overlap art on purpose. On a phone that reads as clipping, not design.
2. **Pages behave like a website.**
   - On the first visit to each tab, the title rises letter by letter and every section fades up one after another (200 ms, then 70 ms more per item). Content is greyed or missing for 1–2.5 s: the shelf was still half faded at 2.6 s in the sweep.
   - Today is one long scroll of five unrelated sections.
   - Gestures are explained in printed sentences instead of being visible: "right for tonight · left to skip · ↑ if you've seen it", "swipe right to love, left to edit", "tap the same star to clear".
3. **The way around is unclear.**
   - Search appears twice on every screen: in the top bar and in the tab bar.
   - **Your year**, a main screen, has no tab. You reach it from a pill on Shelf or a button at the bottom of Today.
   - Settings hides behind a half-moon icon that reads as a dark-mode switch.
   - Logging has eight names: "log it", "watched it? log it", "seen it", ✓, "log last night", "log again", "log this", "log a film or show".
   - The rotating LOG IT seal is about 110 px wide, sits above the bar and covers content.
   - The tab bar floats 10 px up, so content shows under it and below it.
4. **The installed app isn't set up as one.**
   - iOS has no status-bar style.
   - The status bar keeps the app colour over film pages printed in another pairing, and over the dimmed backdrop of sheets.
   - The splash screen is always matinee butter.
   - There's no back gesture on iPhone.
   - Updates wait for a tap on a toast, so the installed app can run an older build than the browser tab. That alone makes the two look different.
5. **The motion that's missing is response, not entrance.** There's a lot of arrival motion: letter rises, fades, the print peel. There's little motion that answers a touch:
   - rows, list cards and settings rows don't react to a press;
   - the tab you tap doesn't acknowledge it;
   - saving a log doesn't show where the entry went;
   - the large title doesn't fold into the small header as you scroll.

   Apps feel alive because every touch gets an answer within 100 ms, not because pages arrive with a show.

### Type: too loud, cuts off

| # | P | Where | Problem | Fix |
|---|---|---|---|---|
| D1 | P1 | Every screen | About 30 poster giants. Up to three per phone screen. | ✅ **Done.** `look/css/scale.css` (phones, both tones). Page titles are capped at 80px (`--gmax`, read by `fit.ts`), film titles at 64px. Section giants and section heads are 30px, diary months 40px and `.h3` 26px. |
| D2 | P1 | Today, Shelf, film and show pages, edit sheet | Titles printed over art: <ul><li>"today." over the pick art and the shuffle button;</li><li>"shelf" under the **your year** pill and touching the watched / want tabs;</li><li>"signal." over the poster's own "Signal" lettering;</li><li>"avengers: doomsday." over the poster logo;</li><li>"3½." over the poster on the edit sheet.</li></ul> | ✅ **Done.** <ul><li>Today's pick sits under "today." as a full-width arch.</li><li>The film and show poster is smaller and the title has its own band under it.</li><li>The edit sheet's numeral sits beside the poster, under the title.</li><li>The shelf's **your year** pill is gone (year has a tab).</li><li>Settings' brush-stroke art is hidden on phones.</li></ul> |
| D3 | P1 | Your year, Today | Clipped type: <ul><li>"0 hours" is cut by the bottom of the blue card;</li><li>"tonight?" slides under the sticky "today." header;</li><li>on a small phone the pick's title ("you can see everything") is cut by the tab bar on the first screen.</li></ul> | ✅ **Done.** The year numerals fit their card, and "tonight?" is a 30px head. On a 375×667 phone the pick's title, meta and **log** button now show on the first screen. |
| D4 | P2 | Buttons | Two type voices fight: tracked uppercase sans buttons ("WATCHED IT? LOG IT") against lowercase everything else. | ✅ **Done.** Buttons, chips, segmented controls and stickers are lowercase semibold on phones. Onboarding keeps its own poster voice. |
| D5 | P2 | Settings, account, data, about | Utility screens are printed as posters ("account.", "your data.", "erase."). | ✅ **Done.** Settings sub-pages use a 40px plain title, section heads are 30px, and the settings art is gone on phones. The rows ("account & sync ›") were already list rows. |

### Flow and navigation

| # | P | Where | Problem | Fix |
|---|---|---|---|---|
| D6 | P1 | Tab bar | today · diary · log · search · shelf. Search is also in the top bar; your year has no tab. | ✅ **Done.** **today · diary · log · shelf · year** (`TabBar.tsx`). Search is in the top bar only. The half-moon is now your initial (`Topbar.tsx` YouButton: the username, email or local name). |
| D7 | P1 | Log button | The 110px rotating seal covers content and breaks the bar's outline. | ✅ **Done.** A 56px pop button in the bar. The ring reads "logged ✶" and only shows for the moment after a save. |
| D8 | P1 | Tab bar | Floats 10px up; content shows under and below it. | ✅ **Done.** Docked to the bottom edge with a 2px keyline, paper into the home-indicator area (`--tabh` 62px + safe area). |
| D9 | P1 | Everywhere | Eight names for logging. | ✅ **Done.** "log", "log again", "log last night", "save" everywhere: <ul><li>film page;</li><li>search;</li><li>menus;</li><li>the save button (`draft.ts`, tests updated);</li><li>the rail;</li><li>the deck's buttons are labelled skip · undo · log · tonight.</li></ul> |
| D10 | P1 | Today | Five stacked sections (pick hero, tonight deck, this week, because you loved, year teaser). The hero art takes the first screen. | ✅ **Done, adapted.** The deck and the pick both choose tonight from your list, and the deck also deals trending titles, so instead of merging the code they now read as one flow. The pick comes first; under it the deck is headed **something else?** (or **tonight.** once chosen, **tonight?** when there is no pick). The year teaser is removed (`Rows.tsx` YearBlock deleted). |
| D11 | P2 | Deck, diary rows, stars | Gestures are taught in sentences. | ✅ **Done.** <ul><li>The deck buttons carry visible labels.</li><li>On a touch screen, the first diary row slides open once to show the swipe (`useSwipeRows.ts`, remembered in localStorage).</li><li>The three instruction lines are removed.</li></ul> |
| D12 | P2 | Empty app | A new account's first screens are giant zeros: "0 logs. 0 hours. 0 regrets." and "bare shelf." with two big buttons. | ✅ **Done.** <ul><li>The empty year shows "fills in as you log." with a single **log your first** button instead of zeros.</li><li>The empty shelf keeps one action (bring your letterboxd).</li><li>The empty-state giants are capped at 30px.</li></ul> |

### The installed app

| # | P | Where | Problem | Fix |
|---|---|---|---|---|
| D13 | P1 | iPhone home-screen app (`index.html`) | No `apple-mobile-web-app-status-bar-style`, so iOS draws its own strip that doesn't match the page. | ✅ **Done, changed.** `black-translucent` would print a white clock on the light paper, so it is `default` (a dark clock) with `apple-mobile-web-app-capable`; the colour behind it comes from theme-color (D14). **Needs a check on a real iPhone.** |
| D14 | P1 | Film pages (calm), log and edit sheets, year card | The status bar stays the app's paper while the screen under it is the film's pairing, a dimmed backdrop, or the blue year card. | ✅ **Done.** `look/statusBar.ts` reads the colours painted at the top centre of the screen, blends translucent layers, and writes theme-color after every navigation, scroll, palette or tone change. Checked in the browser: <ul><li>a drive-in film page gives #0F5849;</li><li>the log sheet gives the dimmed backdrop (#716640);</li><li>Today gives paper.</li></ul> Unit tests are in `statusBar.test.ts`. |
| D15 | P1 | Updates (`UpdatePrompt.tsx`, `registerType: 'prompt'`) | The installed app keeps the old build until you tap the toast, so it can look different from the browser. | ✅ **Done.** `UpdatePrompt.tsx`: a waiting build takes over in the first 4 s after launch, or when the app goes to the background (never while a log or edit sheet is open), then says "updated. fresh print." The app also looks for a build each time it comes back to the front. |
| D16 | P2 | Splash (manifest, iOS) | <ul><li>Android: always butter, then it switches to your pairing.</li><li>iOS: no startup images, so it shows a white screen.</li></ul> | ✅ **Done.** <ul><li>The manifest `background_color` is the icon tile (#F2ECDF).</li><li>11 iPhone portrait launch screens (`npm run icons`, `pwa-assets.config.ts`) are linked in `index.html`, about 55 KB in total.</li></ul> **Needs a check on real phones.** |
| D17 | P2 | iPhone back | No browser back and no swipe-back gesture in a home-screen app. Only the small ‹ button. | ✅ **Done.** `look/edgeBack.ts`, only in the installed iPhone app (elsewhere the system already has a back gesture). A round arrow follows the finger from the left edge and fills past 72px; letting go presses the page's back button. Checked with simulated touches. **Needs a check on a real iPhone.** |
| D18 | P2 | Long-press | Long-pressing headings, buttons or posters outside cards selects text or opens the system image menu. | ✅ **Done.** No selection on chrome, buttons, chips, headings, posters or stickers, and no image callout on images and SVGs (`system.css`). Reviews and fields stay selectable. |

### Motion: what's missing

| # | P | Where | Problem | Fix |
|---|---|---|---|---|
| D19 | P1 | Every first visit | Content waits 1–2.5 s for letter rises and staggered fades. | ✅ **Done.** `motion.css` (phase 6 block): <ul><li>letters rise in 480ms (stagger capped at 160ms);</li><li>`.rise` sections no longer fade in;</li><li>below-fold headings no longer wait under the line (`entrances.ts`; counters and badges still play);</li><li>tab to tab is a 180ms wipe;</li><li>push and pop are unchanged.</li></ul> |
| D20 | P1 | Rows, cards, tabs, saves | Touches get little answer. | ✅ **Done.** <ul><li>Settings rows, the last-night stub, director rows, palette cards and film frames dip on press.</li><li>The chosen tab's icon pops.</li><li>After a save, the diary tab jumps and a pop dot lands on it (`toastStore.ts`).</li><li>Haptics were already on the star drag, the swipes and save.</li><li>Diary rows and deck cards follow the finger, so they get no press transition.</li></ul> |
| D21 | P2 | Poster grids | Posters arrive as grey boxes, then pop in. | ✅ **Done.** A loading poster is a halftone plate in the pairing (it used to be a grey mixed from no palette). The image fade is 220ms. |
| D22 | P2 | Page headers | The small sticky header ("today.") just appears with a hairline when the big title scrolls away. | ✅ **Done.** Calm's slim header now appears in place, and the title rises into it from below, instead of dropping in from above while the page title went up. |

---

## E. Phone visual bugs, second pass

Added 2026-12-11. The user still sees visual bugs on the phone after phase 6.

**How it was checked**
- The phone sweep with the seeded diary at 375×667, 360×640 and 390×844: 108 screens, each scrolled to the end, with the automatic overlap check.
- Every one of the five pairings in calm and loud at 375×667: 120 screens.
- Walked by hand at 375×812: scrolled states (the slim header), the log sheet with a search, the edit sheet scrolled to its end, the search page, the shelf's spines view, the poster long-press menu, a save (toast and tab dot), and the loud tone on today, film, diary and year.
- Desktop was not re-checked; nothing below is desktop-only.

**What's wrong, in one line each:** the film page wastes half the first screen; the tab bar clashes with film pages; the loud tone still shouts on a phone; and a handful of small collisions.

### Fix in this order

| # | P | Where | Problem | Fix |
|---|---|---|---|---|
| E1 | P1 | Film and show pages, every phone size, both tones | An empty band of about 85px between the poster and the title, so the hero fills the whole first screen with the title at the bottom and nothing in the middle. Measured at 375×812: poster bottom 322px, title top 407px. Cause: `scale.css` sets `.fh-type` padding-top as `58px + safe area + poster height + 18px`, but `.fh-type` already starts 72px down (the hero's padding plus the top bar), so the poster's offset is counted twice. | ✅ **Done.** `scale.css`: `.fh-type` starts under the poster only (`min(69vw, 450px) + 8px`; `min(60vw, 450px) + 8px` under 760px tall). The top bar's 58px was counted twice. 375×812: the title sits 18px under the poster. |
| E2 | P1 | Film and show pages when the film's pairing differs from the app's (most of them) | The page prints in the film's pairing (black and cream for *last reel*) but the tab bar stays in the app's (butter and cobalt): a yellow bar under a black page, and the slim header above in black. It is the most "website" moment left. | ✅ **Done.** Phones hide the tab bar on film and show pages. `Layout` sets `html[data-screen]`; `scale.css` hides `.tabbar` and sets `--tabh: 0`, so the page and the toast use the full height. It slides down on the push and up on the pop (`motion.css`, `::view-transition-*(tabbar):only-child`). Back, edge swipe and the page's own log button stay. |
| E3 | P1 | Loud tone on phones: every screen | Loud still prints every caption and control in uppercase with wide tracking: "FRIDAY · 11 DECEMBER · WEEK 50", "20 TITLES WATCHED, ONE COPY EACH. 6 TITLES WAITING.", "BRING YOUR LETTERBOXD HISTORY IN, TAKE A COPY OUT, OR START AGAIN.", poster captions "YOU CAN SEE EVERYTHING", "ON YOUR WATCHLIST SINCE TODAY.", toast "CLAYFACE AMENDED. SEE IT → UNDO". That is the "typography way too loud" complaint, word for word. Phase 6 (D4) only lowercased buttons, chips and segs. Also in **both** tones: the edit sheet's **LOVED IT / REWATCH** toggles (`.tog`), tag chips **#HOME ✕** (`.tagc`), the long-press menu items **NOT TONIGHT / LOG / FILM PAGE / DROP IT** (`.pop-menu button`), cast names (`.cast-n`), the diary row's swipe buttons (`.sr-acts button`). | ✅ **Done.** `scale.css`, phones, both tones: captions, meta, poster titles, toggles, tag chips, menu items, cast names (two lines at most), search row actions, toasts and their buttons, **change** and **more** now print as written, at .75–.9375rem. Kickers, menu section heads, stickers, badges and tab labels keep their capitals. |
| E4 | P1 | Year page, loud tone | The "2026 ✶ a very good year" badge sits on the last letters of **your year.** (`library.css` `.page .st-yr .dot .st-badge` puts it at the title's end at `bottom: -30%`; the 80px title cap made the line short enough to collide). Calm hides the badge. | ✅ **Done.** `scale.css`: on phones the badge sits above the title's right end (64px, `top: -74px`). Measured at 375×812 in loud: clear of every glyph and of the top bar. |
| E5 | P2 | Today, 360×640 (and any phone under 700px tall) | The pick's **log +** button, the page's main action, sits half under the tab bar on the first screen. Phase 6's exit check asks for it on the first screen. | ✅ **Done.** `scale.css`, `max-height: 700px`: the pick arch is 16:9, its top margin 14px, and the pick's quip line is hidden, so **log +** clears the tab bar. |
| E6 | P2 | Search page | The field draws two rings: its own border plus the focus ring (`base.css` `.field:focus-within` box-shadow), and the search text is drawn selected (grey) on open. The clear **×** inside the field sits 40px from the page's close **×**: two identical icons side by side. | ✅ **Done.** On phones a focused field thickens its own border (`inset` ring), not a second ring. Search opens with the caret at the end, no longer selecting the text. On phones the close button reads **done** (a text pill), not a second ×. |
| E7 | P2 | Year page, "top directors" | Names wrap to two lines ("brian / duffield", "christopher / nolan") because the display size and the "1 film" column don't fit 375px. | ✅ **Done.** On phones `Blocks.tsx` passes each director's name as one line and the fitter sizes it to the row. 375px: every name is on one line, 21–28px, clear of the count. |
| E8 | P2 | Shelf, spines view, phones | The first plank keeps 120px for the bookend, so a 375px plank holds four spines and a bookend, and each plank is 250px tall: twenty titles take five planks and 1500px, and the first plank reads as "four spines and a blob". | ✅ **Done.** `Spines.tsx` under 600px: spines are 32–48px wide and 130 + 13×stars tall, and the bookend reserve is 48px (20px on later planks). `scale.css`: planks are 200px and the bookend 34×104. |
| E9 | P3 | Settings → account; the data page | The **OR** divider and the USERNAME / PASSWORD labels are uppercase kickers. | ✅ **Done.** `settings.css` `.set-or` prints **or** as written (700 .875rem). The labels stay kickers. |
| E10 | P1 | Diary, every arrival (tab tap, back from a film) | The rows print **untitled** on blank blue plinths for the first 100–200ms, then the real titles and posters pop in. The media map (`useMediaMap`) resolves one tick after the entries. | ✅ **Done.** `useMediaMap` returns undefined until it has read the map for the *current* keys. The diary holds its months (and the load-more sentinel) until then. `Layout` retries the scroll restore as the page grows (up to 1.5s, or until you touch it). Back from a film: no frame shows **untitled**. |
| E11 | P1 | Log and edit sheets → save | The **logged. / amended.** stamp starts at 2.8× (a 700px orange disc that covers the whole phone for the first 350ms), sits for a full second, and then stays on screen **after the sheet has closed**, hanging over the today page for ~300ms (`.stamp-big` is `position: fixed; inset: 0` and the sheet closes at 1050ms while the stamp lives with the sheet's state). | ✅ **Done.** The stamp comes down from 1.6× (not 2.8×) in .42s. Phones get a 200px ring. The sheet closes after 760ms (was 1050), and `.lg:not(.open) .stamp-big` fades the stamp with the sheet. |
| E12 | P1 | Diary filter, shelf sort, search decade, row menus on a phone | A long pop menu is taller than the screen: the diary filter (15 items) runs from the status bar to past the tab bar, the shelf sort menu sits over the tab bar, and the last items are cut off. `PopMenu.tsx:85-106` clamps the position but never the height. | ✅ **Done.** `PopMenu` takes a showing tab bar as the floor when placing a menu. `scale.css` caps `.pop-menu` at the screen minus the tab bar, and a longer menu scrolls. The diary filter at 375×812 runs from 10px to 626px; the bar starts at 751px. |
| E13 | P1 | Every page with posters: shelf, log sheet, search, today's deck | Posters re-fade from the halftone placeholder on **every** arrival, even when the image is in the browser cache: `Img` (`look/type.tsx:177`) starts every mount at opacity 0 and waits for `onLoad`. Each tab tap shows 300–500ms of blue halftone plates where the shelf was a second ago. | ✅ **Done.** `Img` checks `complete && naturalWidth` before paint. An image already in the cache gets `ok` plus `no-fade` (`motion.css`), so only art still loading fades in. |
| E14 | P2 | Film and show pages → love / watchlist / trailer | The toast ("on your watchlist · see it · undo") lands exactly over the three hero buttons you just tapped, so the heart or bookmark you pressed is hidden until the toast goes. | ✅ **Done** with E2: there is no tab bar on film pages, so the toast sits at the bottom of the screen. At 375×812 the hero buttons end at 571px and the toast starts at about 717px. |
| E15 | P2 | Log and edit sheets with the keyboard up | Once you scroll to the review field the sheet's title, grab handle and **close** button scroll away with the content; with the keyboard up there is no way to dismiss the sheet except scroll back. | ✅ **Done.** Once the sheet scrolls past 72px, a slim sticky bar (**log.** / **edit.** plus close, `.lg-mini`) slides in at its top. The discard menu opens from that close button. Phones only. |
| E16 | P2 | Diary, search and settings fields with the keyboard up | The tab bar stays up above the keyboard, so on a 375×430 visual viewport the find field sits in a 70px strip between the keyboard and the tab bar. | ✅ **Done.** `scale.css`, phones with touch: while a text field in `#main` has focus, `html:has(...)` hides the tab bar. |
| E17 | P2 | Edit sheet at text size 130% | The quick-date row (`.lg-quick`) no longer fits: the picked date chip is clipped at the sheet's edge and the row can't scroll because the mask hides the overflow. | ✅ **Done.** On phones `.lg-quick` wraps (no mask, no sideways scroll), so the picked date is always in view at 130%. |
| E18 | P3 | Back from a film to the diary | For the first ~100ms of the pop the diary tab shows a bare blue pill with no icon or label while the content already sits in place (tab-pop animation starts from scale 0 after the pill). | ✅ **Done.** Coming back from a film, the tab bar gets `.snap` for a frame, so the pill and label are simply there. `tabpop` starts at .86 and runs .32s. |
| E19 | P3 | Today's deck after "tonight" | The deck keeps its full card height (≈420px) as a dashed empty box with "sorted. enjoy." in the middle, under the small tonight ticket. | ✅ **Done.** A spent deck drops its card ratio and folds to its note (`min-height: 184px`). |
| E20 | P3 | Film page in landscape on a phone (812×375) | The reprint pill and the poster run off the right edge of the hero. | ✅ **Done.** `scale.css`, landscape under 500px tall: the poster (`min(30vw, 48vh, 220px)`) sits beside the title inside the hero's right padding, with the pill on it. The "your no." badge moves from the title's corner to the poster's lower-left corner. At 812×375 everything is clear of the title and the top bar. |

### Checked and fine (2026-12-11)

- **The edit sheet's footer.** The automatic check flagged the review and tag fields under the save bar, but the sheet scrolls past its footer by hand (`.lg-sheet` scrolls, with 18px to spare). The harness only scrolls the page, not the sheet. No fix.
- **Poster captions in loud** ("DR." on the shelf): the second line was behind the tab bar in the screenshot, not clipped.
- **The diary's lead row** (numeral and title plates on the backdrop), the shelf's poster grid, the want page, the log sheet with results, the long-press menu's placement, the toast, the slim header on every tab, the year card, onboarding at five sizes, and the status-bar colour on film, sheet and today: fine.
- **All five pairings in calm:** no overlaps and nothing dimmed; the dark pairings (night bus, last reel) read the same as the light ones.
- **Motion recorded at 375×812 (2026-12-11, second pass):** page push and pop (card-out, 420ms), tab wipes (180ms), title rise, badge pop, hero art fade, the log sheet's open and close, row swipes left and right, deck drag and fling, star drag, the long-press menu grow, the palette and tone switches, and the reprint wipe: all land where they should, no half-drawn frames apart from E10, E11, E13 and E18.
- **Tap-through flows:** log from the tab (results, pick, rate, review, tags, save, toast, diary), edit an entry (date chips, delete, undo), film buttons and log from a film, diary filter and jump and find, shelf sort and spines and want sort, year card and reprint and year pick, settings (feel, text size), account (empty submit, make account, erase armed), search (shows, decade, mine, no results), the pick's shuffle, skip and tonight: everything works; the visual faults are the E rows above.
- **States:** every empty page (today, diary, shelf, want, year, log, search), keyboard-up (375×430) on diary find, log, review and search, landscape at 812×375, text size 130% on seven pages, reduced motion, the "updated. fresh print." toast: fine apart from E15–E17, E20.
- **Offline, slow network and a failing proxy** can't be shown on the dev server (no service worker there), so they were recorded on the live build (375×812): offline, every tab opens from the shell with its own line ("nothing on the list", "offline, so just your diary and list", the log sheet's "the full catalogue comes back when you're online"); a film you've opened before shows from the cache; on a throttled line the search page prints its skeleton plates at 400ms and the results by 1.1s, and a film page's title rises before its art; with the proxy blocked the search page says "tmdb isn't answering". Fine. Not verifiable headless: a never-opened film page with the phone truly offline (the service worker fetches outside the emulated page, so it still answered); check once by hand in airplane mode.
- **Desktop:** not re-checked this pass; none of E1–E20 touches the desktop rules.

---

## Checked and fine

- **Reduced motion and the "calm" setting** cover every CSS and script animation.
- **Database:**
  - schema migration v1→v2;
  - every write queues its sync change in the same transaction;
  - restoring a backup is all-or-nothing.
- **Server side:**
  - the newest write wins;
  - row-level security keeps every user to their own rows.
- **Offline:** the service worker serves deep links and the sign-in return offline.
- **Onboarding account step:**
  - keyboard, drag, menu and finish all stop at the account card;
  - the Google round trip keeps the three picks;
  - "keep it on this phone" saves the name;
  - the backup nudge toast appears after 10 films.
