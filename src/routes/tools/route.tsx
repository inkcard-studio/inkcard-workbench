import { Badge, Box, Card, Flex, HStack, Heading, Icon, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { LuArrowUpRight } from "react-icons/lu";
import { Link } from "react-router";
import { AppIcon } from "~/components/icon";
import { TOOL_LINKS } from "~/features/cards";
import { DOT_GRID_STYLES } from "~/theme";

const TOOL_TAGS: Record<string, string> = {
  "/tools/ota": "BLE · 0x1912",
  "/tools/sws": "WEB SERIAL · SWS",
  "/tools/uart": "NUS / 0xFFE0",
};

export function ToolsPage() {
  return (
    <Stack as="main" gap="5">
      <Card.Root bg="bg.surface" borderColor="border.card" rounded="lg" overflow="hidden">
        <Card.Body p={{ base: "4", md: "5" }} gap="1.5" {...DOT_GRID_STYLES}>
          <HStack gap="2">
            <Heading as="h2" fontFamily="serif" size="lg" fontWeight="semibold" letterSpacing="-0.02em">
              硬件工具箱
            </Heading>
            <Badge size="xs" variant="outline" colorPalette="red" fontFamily="mono" rounded="sm">
              STANDALONE
            </Badge>
          </HStack>
          <Text fontSize="xs" color="fg.muted" lineHeight="relaxed">
            固件无线 OTA、SWS 单线烧录与 BLE-UART 串口调试工具。每个工具均独立建立硬件连接，无需先连接卡片蓝牙。
          </Text>
        </Card.Body>
      </Card.Root>

      <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} gap={{ base: "3", md: "4" }}>
        {TOOL_LINKS.map((tool) => (
          <Card.Root
            key={tool.to}
            asChild
            bg="bg.surface"
            borderColor="border.card"
            rounded="lg"
            transition="all 0.14s ease"
            _hover={{ borderColor: "brand.solid", transform: "translateY(-1px)", shadow: "xs" }}
            _active={{ transform: "scale(0.99)" }}
          >
            <Link to={tool.to}>
              <Card.Body p="4" gap="3">
                <HStack justify="space-between" align="flex-start">
                  <Flex
                    boxSize="10"
                    flexShrink={0}
                    align="center"
                    justify="center"
                    rounded="md"
                    bg="bg.inset"
                    color="fg"
                    borderWidth="1px"
                    borderColor="border.card"
                  >
                    <AppIcon name={tool.icon} size={19} />
                  </Flex>
                  <Icon boxSize="15px" color="fg.subtle">
                    <LuArrowUpRight />
                  </Icon>
                </HStack>
                <Box>
                  <Text fontSize="sm" fontWeight="semibold" letterSpacing="-0.01em">
                    {tool.title}
                  </Text>
                  <Text fontSize="xs" color="fg.muted" mt="1" lineHeight="relaxed">
                    {tool.desc}
                  </Text>
                </Box>
                <Badge size="xs" variant="outline" fontFamily="mono" rounded="sm" alignSelf="flex-start">
                  {TOOL_TAGS[tool.to] ?? "TOOL"}
                </Badge>
              </Card.Body>
            </Link>
          </Card.Root>
        ))}
      </SimpleGrid>
    </Stack>
  );
}
