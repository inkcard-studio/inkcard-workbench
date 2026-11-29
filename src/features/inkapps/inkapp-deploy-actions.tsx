import { Alert, Button, HStack, Icon, Progress, Stack, Text } from "@chakra-ui/react";
import { LuDownload, LuUpload } from "react-icons/lu";

export interface InkAppDeployActionsProps {
  canSendBle: boolean;
  isVirtualDevice: boolean;
  uploading: boolean;
  deploying: boolean;
  deployPct: number;
  busyText: string;
  appLabel: string;
  onDeploy: () => void;
  onDownload: () => void;
}

export function InkAppDeployActions(props: InkAppDeployActionsProps) {
  const {
    canSendBle,
    isVirtualDevice,
    uploading,
    deploying,
    deployPct,
    busyText,
    appLabel,
    onDeploy,
    onDownload,
  } = props;

  return (
    <Stack gap="2.5">
      {deploying && (
        <Stack gap="1.5">
          <HStack justify="space-between" fontSize="xs" fontFamily="mono">
            <Text color="fg.muted">{busyText || "部署中..."}</Text>
            <Text fontWeight="bold">{deployPct}%</Text>
          </HStack>
          <Progress.Root value={deployPct} size="sm" colorPalette="red">
            <Progress.Track rounded="full">
              <Progress.Range />
            </Progress.Track>
          </Progress.Root>
        </Stack>
      )}

      <HStack gap="2">
        <Button
          flex="1"
          size="sm"
          rounded="md"
          fontFamily="mono"
          colorPalette="red"
          loading={deploying}
          loadingText="部署中"
          disabled={!canSendBle || deploying || uploading}
          onClick={onDeploy}
        >
          <Icon boxSize="14px">
            <LuUpload />
          </Icon>
          一键部署并运行
        </Button>
        <Button
          size="sm"
          rounded="md"
          fontFamily="mono"
          variant="outline"
          onClick={onDownload}
          title="导出 .inkapp 二进制文件"
        >
          <Icon boxSize="14px">
            <LuDownload />
          </Icon>
          导出
        </Button>
      </HStack>

      {!canSendBle && (
        <Alert.Root status="info" size="sm" rounded="md">
          <Alert.Indicator />
          <Alert.Title fontSize="xs">
            {isVirtualDevice
              ? "虚拟测试设备不支持写入真实 Flash，请连接真实 InkCard 设备后部署。"
              : `请先在顶部连接蓝牙设备，即可一键同步时钟并部署${appLabel}。`}
          </Alert.Title>
        </Alert.Root>
      )}
    </Stack>
  );
}
