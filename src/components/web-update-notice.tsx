import { useEffect, useRef } from "react";
import { toaster } from "~/components/ui/toaster";
import { useApp } from "~/features/app-state/use-app";

const UPDATE_TOAST_ID = "inkcard-web-update-notice";

function dismissPluginUpdate(): void {
  const api = Reflect.get(window, "pluginWebUpdateNotice_") as { dismissUpdate?: () => void } | undefined;
  api?.dismissUpdate?.();
}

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
            window.location.reload();
          },
        },
        onStatusChange: (details) => {
          if (details.status === "dismissing") {
            dismissPluginUpdate();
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
