import { Box, Flex, Icon, SimpleGrid, Text } from "@chakra-ui/react";
import { LuCpu, LuLayoutGrid, LuSmartphone, LuWrench } from "react-icons/lu";
import { useLocation, useNavigate } from "react-router";

const MOBILE_TABS = [
  { to: "/", label: "卡片", icon: LuLayoutGrid },
  { to: "/apps", label: "应用", icon: LuCpu },
  { to: "/tools", label: "硬件工具", icon: LuWrench },
  { to: "/device", label: "设备", icon: LuSmartphone },
] as const;

export function BottomNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const visible = pathname === "/" || pathname === "/apps" || pathname === "/tools" || pathname === "/device";
  if (!visible) return null;

  return (
    <Box
      as="nav"
      aria-label="主导航"
      className="bottom-nav-safe"
      display={{ base: "block", md: "none" }}
      position="sticky"
      bottom="0"
      w="full"
      zIndex={40}
      borderTopWidth="1px"
      borderColor="border.card"
      bg="bg.surface/95"
      backdropFilter="blur(12px)"
    >
      <SimpleGrid columns={4} h="14" maxW="540px" mx="auto" px="2">
        {MOBILE_TABS.map((tab) => {
          const active = pathname === tab.to;
          const TabIcon = tab.icon;
          return (
            <Flex
              key={tab.to}
              as="button"
              direction="column"
              align="center"
              justify="center"
              gap="0.5"
              cursor="pointer"
              color={active ? "brand.solid" : "fg.muted"}
              transition="color 0.15s"
              onClick={() => navigate(tab.to)}
            >
              <Flex
                align="center"
                justify="center"
                px="3"
                py="1"
                rounded="md"
                bg={active ? "red.500/10" : "transparent"}
                transition="background 0.15s"
              >
                <Icon boxSize="18px">
                  <TabIcon />
                </Icon>
              </Flex>
              <Text fontFamily="mono" fontSize="10.5px" fontWeight={active ? "bold" : "medium"} lineHeight="1">
                {tab.label}
              </Text>
            </Flex>
          );
        })}
      </SimpleGrid>
    </Box>
  );
}
