/**
 * The preview sign-ins (demo accounts and their shared password) are offered only in local dev
 * (`npm run dev`) and in the browser-only preview mode (no VITE_DATA_MODE=api). A build on the
 * live API neither shows them nor contains the password, unless VITE_PREVIEW_LOGINS=true
 * (`false` hides them everywhere). Kept as one compile-time constant so Vite drops the rest.
 */
export const SHOW_PREVIEW_LOGINS: boolean = import.meta.env.VITE_PREVIEW_LOGINS
  ? import.meta.env.VITE_PREVIEW_LOGINS === 'true'
  : import.meta.env.DEV || import.meta.env.VITE_DATA_MODE !== 'api'
