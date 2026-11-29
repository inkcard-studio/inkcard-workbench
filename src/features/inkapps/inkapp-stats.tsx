import { SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { useMemo } from "react";
import { INKAPP_SLOT_MAX_BYTES } from "~/infra/inkapp/isa";
import type { PackedInkApp } from "~/infra/inkapp/isa";
import { simUnixToDate } from "~/infra/inkapp/simulator";
import type { SimRunResult } from "~/infra/inkapp/simulator";

export interface InkAppStatsCardProps {
  packed: PackedInkApp;
  simResult: SimRunResult;
  tzOffsetMin: number;
  assetUnit?: string;
}

export function InkAppStatsCard(props: InkAppStatsCardProps) {
  const { packed, simResult, tzOffsetMin, assetUnit = "" } = props;

  const nextWakeLabel = useMemo(() => {
    if (!simResult.wakeUpdated || simResult.nextWakeTs === 0) return "未预约";
    const d = simUnixToDate(simResult.nextWakeTs, tzOffsetMin);
    return `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")} ${String(d.hour).padStart(2, "0")}:${String(d.minute).padStart(2, "0")}:${String(d.second).padStart(2, "0")}`;
  }, [simResult.wakeUpdated, simResult.nextWakeTs, tzOffsetMin]);

  return (
    <Stack gap="2">
      <SimpleGrid columns={3} gap="2" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="2.5">
        <Stack gap="0.5">
          <Text fontSize="10px" color="fg.subtle">
            包体大小
          </Text>
          <Text fontFamily="mono" fontSize="xs" fontWeight="semibold">
            {(packed.bundle.length / 1024).toFixed(2)} KB
          </Text>
        </Stack>
        <Stack gap="0.5">
          <Text fontSize="10px" color="fg.subtle">
            字节码 / 素材
          </Text>
          <Text fontFamily="mono" fontSize="xs" fontWeight="semibold">
            {packed.codeLen}B / {packed.assetCount}
            {assetUnit}
          </Text>
        </Stack>
        <Stack gap="0.5">
          <Text fontSize="10px" color="fg.subtle">
            VM 执行步数
          </Text>
          <Text fontFamily="mono" fontSize="xs" fontWeight="semibold">
            {simResult.stepsExecuted} 步
          </Text>
        </Stack>
      </SimpleGrid>

      <Text fontFamily="mono" fontSize="11px" color="fg.subtle">
        预约下次自动翻页：{nextWakeLabel} · 占应用槽{" "}
        {((packed.bundle.length / INKAPP_SLOT_MAX_BYTES) * 100).toFixed(1)}%
      </Text>
    </Stack>
  );
}
