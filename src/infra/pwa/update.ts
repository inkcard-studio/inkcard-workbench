export type PwaUpdateCheckResult = "updated" | "latest" | "dev" | "unsupported" | "error";

type ApplyUpdateFn = (reloadPage?: boolean) => Promise<void>;

let swRegistration: ServiceWorkerRegistration | null = null;
let applyUpdateFn: ApplyUpdateFn | null = null;

export function bindPwaUpdater(reg: ServiceWorkerRegistration | null, updater: ApplyUpdateFn): void {
  if (reg) {
    swRegistration = reg;
  }
  applyUpdateFn = updater;
}

/**
 * Activate the waiting Service Worker and reload the page.
 * Guaranteed to serve the freshly precached version on the first reload.
 */
export async function applyPwaUpdate(): Promise<void> {
  if (applyUpdateFn) {
    await applyUpdateFn(true);
    return;
  }
  window.location.reload();
}

function waitForWorkerInstalled(worker: ServiceWorker, timeoutMs = 15000): Promise<boolean> {
  if (worker.state === "installed") return Promise.resolve(true);
  if (worker.state === "redundant") return Promise.resolve(false);
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      worker.removeEventListener("statechange", onStateChange);
      window.clearTimeout(timer);
      resolve(ok);
    };
    const onStateChange = () => {
      if (worker.state === "installed") done(true);
      else if (worker.state === "redundant" || worker.state === "activated") done(false);
    };
    const timer = window.setTimeout(() => done(false), timeoutMs);
    worker.addEventListener("statechange", onStateChange);
  });
}

/**
 * Actively trigger Service Worker update check and wait for any newly discovered
 * worker to finish precaching before reporting "updated".
 */
export async function checkForPwaUpdate(): Promise<PwaUpdateCheckResult> {
  if (import.meta.env.DEV) {
    return "dev";
  }
  if (!("serviceWorker" in navigator)) {
    return "unsupported";
  }

  try {
    const reg = swRegistration ?? (await navigator.serviceWorker.getRegistration()) ?? null;
    if (!reg) {
      return "unsupported";
    }
    swRegistration = reg;

    if (reg.waiting) {
      return "updated";
    }

    await reg.update();

    if (reg.waiting) {
      return "updated";
    }

    if (reg.installing) {
      const installed = await waitForWorkerInstalled(reg.installing);
      if (installed && (reg.waiting || navigator.serviceWorker.controller)) {
        return "updated";
      }
    }

    return "latest";
  } catch {
    return "error";
  }
}
