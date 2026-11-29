import { useEffect, useRef } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { toaster } from "~/components/ui/toaster";
import { useApp } from "~/features/app-state/use-app";
import { bindPwaUpdater } from "~/infra/pwa/update";

export const PWA_UPDATE_TOAST_ID = "inkcard-pwa-update-notice";
const CHECK_INTERVAL_MS = 3 * 60 * 1000;

/**
 * Native `vite-plugin-pwa` (`registerType: "prompt"`) update listener bridged
 * to Chakra UI v3's Toaster. Only prompts after the new Service Worker finishes
 * precaching all assets, and never interrupts an active BLE transfer.
 */
export function WebUpdateNotice() {
  const { uploading } = useApp();
  const uploadingRef = useRef(uploading);
  const regRef = useRef<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    uploadingRef.current = uploading;
  }, [uploading]);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      regRef.current = registration;
      bindPwaUpdater(registration, updateServiceWorker);
    },
    onRegisterError(error) {
      console.warn("PWA Service Worker registration failed:", error);
    },
  });

  useEffect(() => {
    bindPwaUpdater(regRef.current, updateServiceWorker);
  }, [updateServiceWorker]);

  // Periodically check for SW updates (every 3 min + on tab focus / reconnect)
  useEffect(() => {
    if (import.meta.env.DEV) return;
    const triggerCheck = () => {
      const reg = regRef.current;
      if (reg && !reg.waiting && navigator.onLine) {
        void reg.update().catch(() => undefined);
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") triggerCheck();
    };
    const timer = window.setInterval(triggerCheck, CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", triggerCheck);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", triggerCheck);
    };
  }, []);

  useEffect(() => {
    if (!needRefresh) return;
    toaster.create({
      id: PWA_UPDATE_TOAST_ID,
      type: "info",
      title: "发现新版本",
      description: "新版本资源已就绪，点击刷新即可立即启用",
      duration: Infinity,
      closable: true,
      action: {
        label: "立即刷新",
        onClick: () => {
          if (uploadingRef.current) {
            toaster.create({
              title: "蓝牙传输中，请等待刷图完成后再刷新",
              type: "warning",
              duration: 2800,
              closable: true,
            });
            return;
          }
          void updateServiceWorker(true);
        },
      },
      onStatusChange: (details) => {
        if (details.status === "dismissing") {
          setNeedRefresh(false);
        }
      },
    });
  }, [needRefresh, setNeedRefresh, updateServiceWorker]);

  return null;
}
