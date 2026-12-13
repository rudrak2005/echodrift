/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_POKI_DEV?: string;
  readonly VITE_BUILD_TAG?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
