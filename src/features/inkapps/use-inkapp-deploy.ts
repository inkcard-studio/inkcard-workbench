import { useState } from "react";
import { toaster } from "~/components/ui/toaster";
import { useApp } from "~/features/app-state/use-app";

export function downloadInkAppBundle(bundle: Uint8Array, filename: string) {
  const blob = new Blob([bundle.slice()], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function useInkAppDeploy() {
  const { ble, bleConnected, isVirtualDevice, uploading } = useApp();
  const canSendBle = bleConnected && !isVirtualDevice;

  const [deploying, setDeploying] = useState(false);
  const [deployPct, setDeployPct] = useState(0);
  const [busyText, setBusyText] = useState("");

  async function deployBundle(bundle: Uint8Array, appLabel: string) {
    if (!canSendBle || deploying || uploading) return;
    setDeploying(true);
    setDeployPct(2);
    setBusyText("同步当前时间与时区...");
    try {
      await ble.syncTime();
      await ble.uploadAppBundle(bundle, (pct, text) => {
        setDeployPct(pct);
        setBusyText(text);
      });
      setBusyText("触发 VM 首次运行并刷新屏幕...");
      const runRes = await ble.runInstalledApp();
      toaster.create({
        title: runRes.refreshRequested
          ? `${appLabel}已部署并开始刷屏（约 15 秒），次日 00:00 自动翻页`
          : `${appLabel}已部署到卡片应用槽`,
        type: "success",
        duration: 4000,
        closable: true,
      });
    } catch (err) {
      toaster.create({
        title: err instanceof Error ? err.message : String(err),
        type: "error",
        duration: 4500,
        closable: true,
      });
    } finally {
      setDeploying(false);
      setBusyText("");
      setDeployPct(0);
    }
  }

  return {
    canSendBle,
    isVirtualDevice,
    uploading,
    deploying,
    deployPct,
    busyText,
    deployBundle,
    downloadBundle: downloadInkAppBundle,
  };
}
