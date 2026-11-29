import {
  Badge,
  Button,
  CloseButton,
  Dialog,
  Field,
  HStack,
  Input,
  Portal,
  Spacer,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useState } from "react";
import { DEVICE_ALIAS_MAX_LEN } from "~/features/app-state/device-aliases";

export interface DeviceAliasDialogProps {
  open: boolean;
  rawName: string;
  initialAlias: string;
  onClose: () => void;
  onSave: (rawName: string, alias: string) => void;
}

interface DeviceAliasDialogFormProps {
  rawName: string;
  initialAlias: string;
  onClose: () => void;
  onSave: (rawName: string, alias: string) => void;
}

function DeviceAliasDialogForm(props: DeviceAliasDialogFormProps) {
  const { rawName, initialAlias, onClose, onSave } = props;
  const [draft, setDraft] = useState(initialAlias);

  const trimmedLen = Array.from(draft.trim()).length;

  function handleSubmit() {
    onSave(rawName, draft);
    onClose();
  }

  function handleClear() {
    onSave(rawName, "");
    onClose();
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handleSubmit();
      }}
    >
      <Dialog.Header pb="2">
        <Dialog.Title fontFamily="serif" fontSize="md" fontWeight="semibold">
          设置设备备注
        </Dialog.Title>
      </Dialog.Header>
      <Dialog.CloseTrigger asChild>
        <CloseButton size="xs" />
      </Dialog.CloseTrigger>

      <Dialog.Body pt="1" pb="4">
        <Stack gap="3">
          <HStack
            justify="space-between"
            rounded="md"
            borderWidth="1px"
            borderColor="border.card"
            bg="bg.inset"
            px="3"
            py="2"
          >
            <Text fontSize="xs" color="fg.muted">
              原始设备名称
            </Text>
            <Badge size="xs" variant="outline" fontFamily="mono" rounded="sm">
              {rawName}
            </Badge>
          </HStack>

          <Field.Root>
            <HStack w="full" justify="space-between" mb="1">
              <Field.Label fontSize="xs" fontWeight="medium" m="0">
                本地备注名称
              </Field.Label>
              <Text fontFamily="mono" fontSize="11px" color="fg.subtle">
                {trimmedLen}/{DEVICE_ALIAS_MAX_LEN}
              </Text>
            </HStack>
            <Input
              size="sm"
              bg="bg.surface"
              value={draft}
              maxLength={DEVICE_ALIAS_MAX_LEN}
              placeholder="如：书桌价签、门牌、车载挪车码"
              autoFocus
              onChange={(e) => setDraft(e.target.value)}
            />
            <Field.HelperText fontSize="11px" color="fg.subtle" mt="1.5">
              仅保存在本机浏览器中，不会修改设备蓝牙名称；留空保存可清除备注。
            </Field.HelperText>
          </Field.Root>
        </Stack>
      </Dialog.Body>

      <Dialog.Footer pt="0" gap="2">
        {initialAlias && (
          <Button
            type="button"
            size="xs"
            h="8"
            px="3"
            rounded="md"
            fontFamily="mono"
            variant="ghost"
            colorPalette="red"
            onClick={handleClear}
          >
            清除备注
          </Button>
        )}
        <Spacer />
        <Button
          type="button"
          size="xs"
          h="8"
          px="3"
          rounded="md"
          fontFamily="mono"
          variant="outline"
          onClick={onClose}
        >
          取消
        </Button>
        <Button type="submit" size="xs" h="8" px="3.5" rounded="md" fontFamily="mono" variant="solid" colorPalette="red">
          保存
        </Button>
      </Dialog.Footer>
    </form>
  );
}

export function DeviceAliasDialog(props: DeviceAliasDialogProps) {
  const { open, rawName, initialAlias, onClose, onSave } = props;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(e) => {
        if (!e.open) onClose();
      }}
      placement="center"
      size="sm"
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content
            rounded="lg"
            borderWidth="1px"
            borderColor="border.card"
            bg="bg.surface"
            shadow="lg"
            mx="4"
          >
            {open && rawName && (
              <DeviceAliasDialogForm
                key={`${rawName}:${initialAlias}`}
                rawName={rawName}
                initialAlias={initialAlias}
                onClose={onClose}
                onSave={onSave}
              />
            )}
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
