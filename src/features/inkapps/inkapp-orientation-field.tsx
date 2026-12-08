import { Button, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import type { Orientation } from "~/types";

export interface InkAppOrientationFieldProps {
  value: Orientation;
  onChange: (next: Orientation) => void;
}

export function InkAppOrientationField(props: InkAppOrientationFieldProps) {
  const { value, onChange } = props;

  return (
    <Stack gap="1.5">
      <Text fontSize="xs" color="fg.muted">
        显示方向
      </Text>
      <SimpleGrid columns={2} gap="2">
        <Button
          size="xs"
          h="7"
          rounded="md"
          fontFamily="mono"
          variant={value === "landscape" ? "solid" : "outline"}
          colorPalette={value === "landscape" ? "red" : "gray"}
          onClick={() => onChange("landscape")}
        >
          横屏（横放）
        </Button>
        <Button
          size="xs"
          h="7"
          rounded="md"
          fontFamily="mono"
          variant={value === "portrait" ? "solid" : "outline"}
          colorPalette={value === "portrait" ? "red" : "gray"}
          onClick={() => onChange("portrait")}
        >
          竖屏（立放）
        </Button>
      </SimpleGrid>
    </Stack>
  );
}
