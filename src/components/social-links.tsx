import { Button, HStack, Icon } from "@chakra-ui/react";
import { SiBilibili, SiGithub } from "react-icons/si";
import { AUTHOR_LINKS } from "~/features/cards";

interface SocialLinksProps {
  align?: "center" | "left";
}

export function SocialLinks(props: SocialLinksProps) {
  const { align = "center" } = props;
  return (
    <HStack flexWrap="wrap" gap="2.5" justify={align === "left" ? "flex-start" : "center"}>
      <Button asChild size="sm" variant="outline" rounded="full">
        <a href={AUTHOR_LINKS.github} target="_blank" rel="noopener noreferrer">
          <Icon boxSize="15px">
            <SiGithub />
          </Icon>
          GitHub 开源仓库
        </a>
      </Button>
      <Button asChild size="sm" variant="outline" colorPalette="pink" rounded="full">
        <a href={AUTHOR_LINKS.bilibili} target="_blank" rel="noopener noreferrer">
          <Icon boxSize="15px">
            <SiBilibili />
          </Icon>
          Bilibili 主页
        </a>
      </Button>
    </HStack>
  );
}
