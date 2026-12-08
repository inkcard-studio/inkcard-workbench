import { useState } from "react";
import { toaster } from "~/components/ui/toaster";
import { useApp } from "~/features/app-state/use-app";
import { getMinFirmwareForFormat, isFirmwareCompatible, validateInkAppBundle } from "~/infra/inkapp/helpers";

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
  const { ble, bleConnected, isVirtualDevice, uploading, firmwareVersion } = useApp();
  const canSendBle = bleConnected && !isVirtualDevice;

  const [deploying, setDeploying] = useState(false);
  const [deployPct, setDeployPct] = useState(0);
  const [busyText, setBusyText] = useState("");

  async function deployBundle(bundle: Uint8Array, appLabel: string, minFw?: string) {
    if (!canSendBle || deploying || uploading) return;

    const checked = validateInkAppBundle(bundle);
    if (!checked.ok) {
      toaster.create({
        title: `应用包校验失败：${checked.error}`,
        type: "error",
        duration: 4500,
        closable: true,
      });
      return;
    }

    const requiredMinFw = minFw ?? getMinFirmwareForFormat(checked.formatVer);
    if (!firmwareVersion) {
      toaster.create({
        title: "尚未读取到设备固件版本，请先稍候或刷新设备信息后再部署",
        type: "error",
        duration: 4500,
        closable: true,
      });
      return;
    }
    if (!isFirmwareCompatible(firmwareVersion, requiredMinFw)) {
      toaster.create({
        title: `${appLabel}需要固件 v${requiredMinFw} 及以上（当前设备为 ${firmwareVersion}），请先在「BLE OTA」升级固件`,
        type: "error",
        duration: 5000,
        closable: true,
      });
      return;
    }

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
    firmwareVersion,
    uploading,
    deploying,
    deployPct,
    busyText,
    deployBundle,
    downloadBundle: downloadInkAppBundle,
  };
}
