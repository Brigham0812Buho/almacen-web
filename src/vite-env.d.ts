/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  readonly VITE_CATALOG_TTL_MINUTES?: string
  readonly VITE_API_MODE?: 'api' | 'mock'
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
