# Love, Cinema: the app

The PWA itself. Setup, deploy and the why are in the [root README](../README.md).

```bash
npm install
npm run dev        # http://localhost:5174 (run the Worker in ../worker too, for TMDB)
npm test           # vitest
npx tsc -b         # type-check
npm run lint       # oxlint
npm run build      # production build into dist/ (includes the service worker)
npm run preview    # serve dist/ on :4173
```

- Environment variables: [.env.example](.env.example). Copy it to `.env.local`. All of them are optional in development.
- The shared APIs every feature uses (db repos, TMDB client, UI kit, settings): [CONTRACTS.md](CONTRACTS.md).
- The design spec the UI follows: [../design-system/DESIGN-LANGUAGE.md](../design-system/DESIGN-LANGUAGE.md).
- Sync setup: [../supabase/README.md](../supabase/README.md).
