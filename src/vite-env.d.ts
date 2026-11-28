/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_ENABLE_VIRTUAL_DEVICE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
