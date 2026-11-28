import { Portal, Select, createListCollection } from "@chakra-ui/react";
import { useMemo } from "react";

export interface SelectFieldOption {
  value: string;
  label: string;
}

interface SelectFieldProps {
  options: SelectFieldOption[];
  value: string;
  onChange: (value: string) => void;
  size?: "xs" | "sm" | "md";
  disabled?: boolean;
  placeholder?: string;
  w?: string;
}

export function SelectField(props: SelectFieldProps) {
  const { options, value, onChange, size = "sm", disabled = false, placeholder = "请选择", w = "full" } = props;

  const collection = useMemo(() => createListCollection({ items: options }), [options]);

  return (
    <Select.Root
      collection={collection}
      size={size}
      w={w}
      disabled={disabled}
      value={value ? [value] : []}
      onValueChange={(details) => {
        const next = details.value[0];
        if (next !== undefined) onChange(next);
      }}
    >
      <Select.HiddenSelect />
      <Select.Control>
        <Select.Trigger bg="bg.inset" rounded="md">
          <Select.ValueText placeholder={placeholder} />
        </Select.Trigger>
        <Select.IndicatorGroup>
          <Select.Indicator />
        </Select.IndicatorGroup>
      </Select.Control>
      <Portal>
        <Select.Positioner>
          <Select.Content bg="bg.surface" borderColor="border.card" rounded="md">
            {collection.items.map((item) => (
              <Select.Item key={item.value} item={item}>
                {item.label}
                <Select.ItemIndicator />
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Positioner>
      </Portal>
    </Select.Root>
  );
}
