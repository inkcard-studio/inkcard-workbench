import { Alert, Box, CloseButton, Code, Container, Flex, Text } from "@chakra-ui/react";
import { Fragment, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { BottomNav } from "~/components/layout/bottom-nav";
import { Topbar } from "~/components/layout/topbar";
import { WebUpdateNotice } from "~/components/web-update-notice";
import { ZED_DIVIDER_SLASH_STYLES } from "~/theme";

type BrowserWarningKind = "ios-pwa" | "no-ble" | null;

function detectBrowserWarning(): BrowserWarningKind {
  if (typeof window === "undefined" || typeof navigator === "undefined") return null;
  const nav = navigator as Navigator & { standalone?: boolean; bluetooth?: unknown };
  if (nav.bluetooth) return null;
  const isIos =
    /iPad|iPhone|iPod/i.test(nav.userAgent) || (nav.platform === "MacIntel" && (nav.maxTouchPoints ?? 0) > 1);
  const isStandalone = nav.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches === true;
  if (isIos && isStandalone) return "ios-pwa";
  return "no-ble";
}

export function RootLayout() {
  const { pathname } = useLocation();
  const [browserWarning, setBrowserWarning] = useState<BrowserWarningKind>(() => detectBrowserWarning());

  useEffect(() => {
    if (pathname) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [pathname]);

  return (
    <Flex direction="column" minH="100dvh" w="full" overflowX="clip">
      <Topbar />
      {/* Zed.dev #divider-slash: 14px 45° hatched architectural band between header and content */}
      <Box
        display={{ base: "none", md: "block" }}
        w="full"
        px={{ base: "0", md: "4", lg: "6" }}
        borderBottomWidth="1px"
        borderColor="border.card"
        {...ZED_DIVIDER_SLASH_STYLES}
      >
        <Box mx="auto" maxW="1120px" h="3.5" borderInlineWidth="1px" borderColor="border.card" position="relative">
          <Box
            position="absolute"
            bottom="-3.5px"
            left="-3.5px"
            boxSize="6px"
            transform="rotate(45deg)"
            borderWidth="1px"
            borderColor="border.emphasized"
            bg="bg.surface"
            pointerEvents="none"
          />
          <Box
            position="absolute"
            bottom="-3.5px"
            right="-3.5px"
            boxSize="6px"
            transform="rotate(45deg)"
            borderWidth="1px"
            borderColor="border.emphasized"
            bg="bg.surface"
            pointerEvents="none"
          />
        </Box>
      </Box>
      <Flex flex="1" direction="column" w="full" px={{ base: "0", md: "4", lg: "6" }}>
        <Container
          maxW="1120px"
          flex="1"
          display="flex"
          flexDirection="column"
          position="relative"
          borderInlineWidth={{ base: "0", md: "1px" }}
          borderColor="border.card"
          px={{ base: "3", sm: "5", lg: "8" }}
          pt={{ base: "3.5", md: "6" }}
          pb={{ base: "6", md: "10" }}
          gap="4"
        >
          {browserWarning && (
            <Alert.Root status="warning" variant="subtle" rounded="md">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description fontSize="xs" lineHeight="relaxed">
                  {browserWarning === "ios-pwa" ? (
                    <Fragment>
                      检测到当前处于 <Text as="b">iOS 主屏幕 PWA 模式</Text>，Safari 蓝牙插件（如{" "}
                      <Code size="xs">beacio</Code>）在主屏幕 PWA 中无法生效。请直接在 <Text as="b">Safari</Text>{" "}
                      中打开本页并启用 <Code size="xs">beacio</Code>（或使用 <Code size="xs">SHX Browser</Code>）。
                    </Fragment>
                  ) : (
                    <Fragment>
                      当前浏览器不支持 <Text as="b">Web Bluetooth</Text> 蓝牙连接：桌面端 / Android 请使用{" "}
                      <Text as="b">Chrome</Text> 或 <Text as="b">Edge</Text>；iOS / iPadOS 请在{" "}
                      <Text as="b">Safari</Text> 中安装启用 <Code size="xs">beacio</Code> 插件（或使用{" "}
                      <Code size="xs">SHX Browser</Code>）。
                    </Fragment>
                  )}
                </Alert.Description>
              </Alert.Content>
              <CloseButton pos="relative" top="-1" insetEnd="-1" size="xs" onClick={() => setBrowserWarning(null)} />
            </Alert.Root>
          )}
          <Flex flex="1" direction="column" minW="0">
            <Outlet />
          </Flex>
        </Container>
      </Flex>
      <BottomNav />
      <WebUpdateNotice />
    </Flex>
  );
}
