import { Box, Flex } from "@chakra-ui/react";
import { useEffect, useRef } from "react";
import { renderSimFbToCanvas } from "~/infra/inkapp/simulator";
import type { SimRunResult } from "~/infra/inkapp/simulator";
import { DOT_GRID_STYLES } from "~/theme";
import type { ScreenProfile } from "~/types";

export interface InkAppPreviewCanvasProps {
  simResult: SimRunResult;
  screen: ScreenProfile;
  landscape: boolean;
  scale?: number;
}

export function InkAppPreviewCanvas(props: InkAppPreviewCanvasProps) {
  const { simResult, screen, landscape, scale = 1.55 } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (canvasRef.current && simResult.err === 0) {
      renderSimFbToCanvas(simResult.fb, canvasRef.current);
    }
  }, [simResult]);

  const maxW = landscape ? Math.round(screen.height * scale) : Math.round(screen.visibleW * 1.9);
  const aspectRatio = landscape ? `${screen.height} / ${screen.visibleW}` : `${screen.visibleW} / ${screen.height}`;

  return (
    <Flex
      justify="center"
      align="center"
      py="5"
      px="3"
      rounded="md"
      borderWidth="1px"
      borderColor="border.card"
      bg="bg.inset"
      {...DOT_GRID_STYLES}
    >
      <Box
        p="2"
        rounded="md"
        bg="bg.surface"
        borderWidth="1px"
        borderColor="border.emphasized"
        shadow="sm"
        maxW="full"
      >
        <canvas
          ref={canvasRef}
          className="epd-canvas"
          style={{
            width: `min(100%, ${maxW}px)`,
            aspectRatio,
            display: "block",
            borderRadius: "2px",
          }}
        />
      </Box>
    </Flex>
  );
}
