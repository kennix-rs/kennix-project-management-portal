/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** `api` uses the KENNIX backend; anything else keeps the browser preview. */
  readonly VITE_DATA_MODE?: 'local' | 'api'
  /** The backend's API root, e.g. https://3-106-109-132.sslip.io/api/v1 */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
