/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface ImportMetaEnv {
  /** TMDB proxy base when the app is hosted apart from its Worker. Unset: '/api' on this origin (dev server, or the Worker serving the app). */
  readonly VITE_API_URL?: string
  /** "1": load TMDB images straight from image.tmdb.org instead of through the proxy. */
  readonly VITE_IMG_DIRECT?: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  /** '1' shows "Sign in with Apple". */
  readonly VITE_AUTH_APPLE?: string
  /** Domain for username accounts' synthetic emails (default users.intertitle.app); supabase/README.md §3a. */
  readonly VITE_USERNAME_EMAIL_DOMAIN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** Injected by vite.config.ts `define` (package.json version). */
declare const __APP_VERSION__: string
declare const __APP_BUILT__: string
