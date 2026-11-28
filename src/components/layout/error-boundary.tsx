import { Badge, Box, Button, Card, Container, Flex, HStack, Heading, Icon, Stack, Text } from "@chakra-ui/react";
import { useState } from "react";
import { LuCheck, LuCopy, LuHouse, LuRefreshCw, LuTriangleAlert } from "react-icons/lu";
import { isRouteErrorResponse, useNavigate, useRouteError } from "react-router";
import { toaster } from "~/components/ui/toaster";
import { DOT_GRID_STYLES } from "~/theme";

export function RouteErrorBoundary() {
  const error = useRouteError();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  let code = "ERROR";
  let title = "页面遇到了一点问题";
  let description = "应用渲染时发生了未预期的异常，你可以尝试返回首页或刷新页面。";
  let details = "";

  if (isRouteErrorResponse(error)) {
    code = `HTTP ${error.status}`;
    if (error.status === 404) {
      title = "页面不存在";
      description = "当前访问的地址没有对应页面，可能已被移动或链接有误。";
    } else {
      title = error.statusText || "请求异常";
    }
    details = typeof error.data === "string" ? error.data : JSON.stringify(error.data, null, 2);
  } else if (error instanceof Error) {
    code = error.name || "RUNTIME ERROR";
    title = "页面渲染出错";
    description = error.message || description;
    details = error.stack || error.message;
  } else if (error) {
    details = String(error);
  }

  async function handleCopyError() {
    if (!details) return;
    try {
      await navigator.clipboard.writeText(`${code}: ${title}\n${details}`);
      setCopied(true);
      toaster.create({ title: "错误信息已复制", type: "success", duration: 1800 });
      setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      console.warn("Failed to copy error details:", err);
    }
  }

  return (
    <Flex minH="100dvh" w="full" align="center" justify="center" bg="bg.canvas" px="4" py="8">
      <Container maxW="520px" p="0">
        <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" overflow="hidden" shadow="sm">
          <Flex
            direction="column"
            align="center"
            gap="3"
            py="7"
            px="5"
            borderBottomWidth="1px"
            borderColor="border.card"
            {...DOT_GRID_STYLES}
          >
            <Flex
              boxSize="12"
              align="center"
              justify="center"
              rounded="lg"
              bg="red.500/10"
              color="red.500"
              borderWidth="1px"
              borderColor="red.500/25"
            >
              <Icon boxSize="22px">
                <LuTriangleAlert />
              </Icon>
            </Flex>
            <Badge size="xs" variant="subtle" colorPalette="red" fontFamily="mono" rounded="sm">
              {code}
            </Badge>
            <Stack gap="1" textAlign="center">
              <Heading as="h1" size="md" fontFamily="serif" fontWeight="medium" letterSpacing="-0.02em">
                {title}
              </Heading>
              <Text fontSize="xs" color="fg.muted" lineHeight="relaxed" maxW="380px">
                {description}
              </Text>
            </Stack>
          </Flex>

          <Card.Body p="5" gap="4">
            <HStack w="full" gap="2.5">
              <Button flex="1" size="sm" colorPalette="red" onClick={() => void navigate("/", { replace: true })}>
                <Icon boxSize="14px">
                  <LuHouse />
                </Icon>
                返回首页
              </Button>
              <Button flex="1" size="sm" variant="outline" onClick={() => window.location.reload()}>
                <Icon boxSize="14px">
                  <LuRefreshCw />
                </Icon>
                刷新页面
              </Button>
            </HStack>

            {details && (
              <Stack gap="1.5" rounded="md" borderWidth="1px" borderColor="border.card" bg="bg.inset" p="3">
                <HStack justify="space-between">
                  <Text fontSize="xs" fontWeight="semibold" color="fg.muted">
                    错误详情
                  </Text>
                  <Button size="2xs" variant="ghost" onClick={() => void handleCopyError()}>
                    <Icon boxSize="12px" color={copied ? "green.500" : undefined}>
                      {copied ? <LuCheck /> : <LuCopy />}
                    </Icon>
                    {copied ? "已复制" : "复制"}
                  </Button>
                </HStack>
                <Box
                  maxH="36"
                  overflowY="auto"
                  fontFamily="mono"
                  fontSize="11px"
                  color="fg.muted"
                  whiteSpace="pre-wrap"
                  wordBreak="break-all"
                >
                  {details}
                </Box>
              </Stack>
            )}
          </Card.Body>
        </Card.Root>
      </Container>
    </Flex>
  );
}
