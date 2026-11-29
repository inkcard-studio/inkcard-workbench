interface WebUpdateNoticeApi {
  checkUpdate?: () => Promise<{ updated?: boolean; version?: string }>;
  dismissUpdate?: () => void;
}

export type UpdateCheckResult = "updated" | "latest" | "dev" | "error";

function getPluginApi(): WebUpdateNoticeApi | undefined {
  return Reflect.get(window, "pluginWebUpdateNotice_") as WebUpdateNoticeApi | undefined;
}

export function dismissWebUpdateNotice(): void {
  getPluginApi()?.dismissUpdate?.();
}

/**
 * Trigger Service Worker update check and wait briefly for any waiting worker
 * to take control before reloading, preventing stale cached HTML/JS after deploy.
 */
export async function reloadWithFreshSw(): Promise<void> {
  if ("serviceWorker" in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await Promise.race([
          reg.update(),
          new Promise<void>((resolve) => {
            window.setTimeout(resolve, 2500);
          }),
        ]);

        const worker = reg.waiting ?? reg.installing;
        if (worker) {
          // oxlint-disable-next-line unicorn/require-post-message-target-origin -- ServiceWorker.postMessage takes no targetOrigin
          worker.postMessage({ type: "SKIP_WAITING" });
          await new Promise<void>((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              resolve();
            };
            navigator.serviceWorker.addEventListener("controllerchange", finish, { once: true });
            window.setTimeout(finish, 1500);
          });
        }
      }
    } catch {
      // Fall through to normal reload if offline or SW unavailable
    }
  }
  window.location.reload();
}

/**
 * Actively check for a newer deployed build by querying both the web-update-notice
 * version manifest and the browser's Service Worker registration.
 */
export async function checkForWebUpdate(): Promise<UpdateCheckResult> {
  if (import.meta.env.DEV) {
    return "dev";
  }

  let swHasUpdate = false;
  let pluginHasUpdate = false;
  let anySucceeded = false;

  const swTask = (async () => {
    if (!("serviceWorker" in navigator)) return;
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    await reg.update();
    anySucceeded = true;
    if (reg.waiting || reg.installing) {
      swHasUpdate = true;
    }
  })();

  const pluginTask = (async () => {
    const api = getPluginApi();
    if (api?.checkUpdate) {
      const res = await api.checkUpdate();
      anySucceeded = true;
      if (res?.updated) {
        pluginHasUpdate = true;
      }
      return;
    }
    // Fallback direct check if plugin script isn't loaded
    const resp = await fetch(`./pluginWebUpdateNotice/web_version_by_plugin.json?t=${Date.now()}`, {
      cache: "no-store",
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    anySucceeded = true;
  })();

  const results = await Promise.allSettled([swTask, pluginTask]);
  if (swHasUpdate || pluginHasUpdate) {
    return "updated";
  }
  if (anySucceeded || results.some((r) => r.status === "fulfilled")) {
    return "latest";
  }
  return "error";
}
