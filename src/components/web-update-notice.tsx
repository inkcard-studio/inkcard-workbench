import { useEffect, useRef } from "react";
import { toaster } from "~/components/ui/toaster";
import { useApp } from "~/features/app-state/use-app";
import { dismissWebUpdateNotice, reloadWithFreshSw } from "~/infra/pwa/update";

const UPDATE_TOAST_ID = "inkcard-web-update-notice";

/**
 * Bridges `@plugin-web-update-notification/vite` (`hiddenDefaultNotification: true`)
 * to Chakra UI v3's Toaster so update alerts match the app's design system
 * and never interrupt an active BLE transfer.
 */
export function WebUpdateNotice() {
  const { uploading } = useApp();
  const uploadingRef = useRef(uploading);

  useEffect(() => {
    uploadingRef.current = uploading;
  }, [uploading]);

  useEffect(() => {
    const handleUpdate = () => {
      toaster.create({
        id: UPDATE_TOAST_ID,
        type: "info",
        title: "发现新版本",
        description: "工作台已发布更新，刷新页面即可启用最新功能与修复",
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
            void reloadWithFreshSw();
          },
        },
        onStatusChange: (details) => {
          if (details.status === "dismissing") {
            dismissWebUpdateNotice();
          }
        },
      });
    };

    document.body.addEventListener("plugin_web_update_notice", handleUpdate);
    return () => {
      document.body.removeEventListener("plugin_web_update_notice", handleUpdate);
    };
  }, []);

  return null;
}
