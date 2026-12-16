/** Public surface of the sync feature (main.tsx calls startSync once). */
export { startSync, syncNow } from './engine'
export {
  isSyncConfigured,
  isAppleEnabled,
  getSupabase,
  initAuth,
  signInWithGoogle,
  signInWithApple,
  signInWithUsername,
  signUpWithUsername,
  signOut,
  FieldError,
} from './auth'
export { useLocalAccount, setLocalAccount, nameError, needsHomeScreen, startBackupNudges, LOCAL_NAME_MAX, type LocalAccount } from './localAccount'
export { useSyncRuntime, type SyncUser, type AuthMethod } from './store'
export { useSyncStatus, syncLine, deriveStatus, type SyncState, type SyncStatus } from './status'
