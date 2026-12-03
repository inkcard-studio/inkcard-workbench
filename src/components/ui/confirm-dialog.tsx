import { Button, type ButtonProps, Checkbox, createOverlay, Dialog, HStack, Portal, Text } from "@chakra-ui/react";
import { useState } from "react";

const CONFIRM_DIALOG_OVERLAY_ID = "global-confirm-dialog";

const handleCloseConfirm = () => {
  void confirmOverlay.close(CONFIRM_DIALOG_OVERLAY_ID);
};

export type ConfirmDialogProps = {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  confirmColorPalette?: ButtonProps["colorPalette"];
  /** 传入文案即启用强力确认：需勾选复选框后才允许点击确认按钮（适用于不可逆操作） */
  requireConfirmCheck?: string;
  onConfirm: () => Promise<void> | void;
};

export const confirmOverlay = createOverlay<ConfirmDialogProps>((props) => {
  const {
    title,
    description,
    confirmLabel,
    cancelLabel,
    confirmColorPalette = "red",
    requireConfirmCheck,
    onConfirm,
    ...dialogProps
  } = props;
  const [submitting, setSubmitting] = useState(false);
  const [checked, setChecked] = useState(false);

  const canConfirm = !requireConfirmCheck || checked;

  const handleConfirm = async () => {
    if (submitting || !canConfirm) {
      return;
    }
    setSubmitting(true);
    try {
      await onConfirm();
      await confirmOverlay.close(CONFIRM_DIALOG_OVERLAY_ID);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root
      {...dialogProps}
      placement="center"
      size={requireConfirmCheck ? "md" : "sm"}
      role="alertdialog"
      closeOnInteractOutside={!submitting}
      closeOnEscape={!submitting}
    >
      <Portal>
        <Dialog.Backdrop bg="blackAlpha.500" backdropFilter="blur(4px)" />
        <Dialog.Positioner p="4">
          <Dialog.Content rounded="2xl" bg="bg.panel" borderWidth="1px" borderColor="border" shadow="xl">
            <Dialog.Header>
              <Dialog.Title fontFamily="serif" fontSize="lg" fontWeight="semibold">
                {title}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Text fontSize="sm" color="fg.muted" lineHeight="1.7">
                {description}
              </Text>
            </Dialog.Body>
            <Dialog.Footer justifyContent={requireConfirmCheck ? "space-between" : "flex-end"} flexWrap="wrap" gap="3">
              {requireConfirmCheck && (
                <Checkbox.Root
                  size="sm"
                  colorPalette={confirmColorPalette}
                  checked={checked}
                  onCheckedChange={(details) => setChecked(details.checked === true)}
                  cursor="pointer"
                >
                  <Checkbox.HiddenInput />
                  <Checkbox.Control rounded="md" />
                  <Checkbox.Label fontSize="xs" color="fg.muted" fontWeight="normal">
                    {requireConfirmCheck}
                  </Checkbox.Label>
                </Checkbox.Root>
              )}

              <HStack gap="2" ms="auto">
                <Button size="sm" variant="ghost" rounded="xl" disabled={submitting} onClick={handleCloseConfirm}>
                  {cancelLabel ?? "取消"}
                </Button>
                <Button
                  size="sm"
                  colorPalette={confirmColorPalette}
                  rounded="xl"
                  loading={submitting}
                  disabled={!canConfirm}
                  onClick={() => void handleConfirm()}
                >
                  {confirmLabel}
                </Button>
              </HStack>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
});

export function openConfirmDialog(props: ConfirmDialogProps) {
  return confirmOverlay.open(CONFIRM_DIALOG_OVERLAY_ID, props);
}
