import { Box, Button, Flex, HStack, Text } from "@chakra-ui/react";
import { useEffect, useRef } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { useApp } from "~/features/app-state/use-app";

const CHECK_INTERVAL_MS = 60 * 60 * 1000;

export function PwaUpdatePrompt() {
  const { uploading } = useApp();
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        registrationRef.current = registration;
      }
    },
  });

  useEffect(() => {
    const checkUpdate = () => {
      if (navigator.onLine && registrationRef.current) {
        void registrationRef.current.update();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        checkUpdate();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("online", checkUpdate);
    const timer = window.setInterval(checkUpdate, CHECK_INTERVAL_MS);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("online", checkUpdate);
      window.clearInterval(timer);
    };
  }, []);

  if (!needRefresh) return null;

  return (
    <Flex
      role="status"
      aria-live="polite"
      position="fixed"
      insetX="4"
      bottom="4"
      zIndex={50}
      mx="auto"
      maxW="528px"
      align="center"
      justify="space-between"
      gap="3"
      rounded="lg"
      borderWidth="1px"
      borderColor="border.card"
      bg="bg.surface"
      px="4"
      py="3"
      shadow="lg"
    >
      <Box minW="0">
        <Text fontSize="sm" fontWeight="semibold">
          发现新版本
        </Text>
        <Text fontSize="xs" color="fg.muted" truncate>
          {uploading ? "蓝牙传输中，完成后可点击更新" : "点击更新以启用最新功能与修复"}
        </Text>
      </Box>
      <HStack flexShrink={0} gap="2">
        <Button size="xs" variant="ghost" onClick={() => setNeedRefresh(false)}>
          稍后
        </Button>
        <Button
          size="xs"
          colorPalette="red"
          disabled={uploading}
          onClick={() => {
            void updateServiceWorker(true);
          }}
        >
          立即更新
        </Button>
      </HStack>
    </Flex>
  );
}
