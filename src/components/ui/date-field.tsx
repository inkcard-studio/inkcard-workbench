import { DatePicker, Input, Portal, parseDate } from "@chakra-ui/react";
import type { DateValue } from "@chakra-ui/react";
import { useMemo, useSyncExternalStore } from "react";
import { LuCalendar } from "react-icons/lu";

interface DateFieldProps {
  value: string;
  onChange: (value: string) => void;
  size?: "xs" | "sm" | "md";
  disabled?: boolean;
  placeholder?: string;
}

const MOBILE_MEDIA_QUERY = "(pointer: coarse), (max-width: 767px)";

function subscribeMobileQuery(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mql = window.matchMedia(MOBILE_MEDIA_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getMobileSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

function getServerSnapshot(): boolean {
  return false;
}

function formatIsoDate(date: DateValue): string {
  const y = String(date.year).padStart(4, "0");
  const m = String(date.month).padStart(2, "0");
  const d = String(date.day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseIsoDateInput(raw: string): DateValue | undefined {
  const trimmed = raw.trim().replace(/\//g, "-");
  if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(trimmed)) return undefined;
  const [y, m, d] = trimmed.split("-");
  try {
    return parseDate(`${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`);
  } catch {
    return undefined;
  }
}

export function DateField(props: DateFieldProps) {
  const { value, onChange, size = "sm", disabled = false, placeholder = "YYYY-MM-DD" } = props;
  const isMobile = useSyncExternalStore(subscribeMobileQuery, getMobileSnapshot, getServerSnapshot);

  const parsedValue = useMemo<DateValue[]>(() => {
    const parsed = parseIsoDateInput(value);
    return parsed ? [parsed] : [];
  }, [value]);

  if (isMobile) {
    return (
      <Input
        size={size}
        rounded="md"
        bg="bg.inset"
        fontFamily="mono"
        type="date"
        disabled={disabled}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  return (
    <DatePicker.Root
      openOnClick
      locale="zh-CN"
      size={size}
      w="full"
      disabled={disabled}
      value={parsedValue}
      format={(date) => formatIsoDate(date)}
      parse={(str) => parseIsoDateInput(str)}
      onValueChange={(details) => {
        const next = details.value[0];
        onChange(next ? formatIsoDate(next) : "");
      }}
    >
      <DatePicker.Control>
        <DatePicker.Input bg="bg.inset" rounded="md" fontFamily="mono" placeholder={placeholder} />
        <DatePicker.IndicatorGroup>
          <DatePicker.Trigger>
            <LuCalendar />
          </DatePicker.Trigger>
        </DatePicker.IndicatorGroup>
      </DatePicker.Control>
      <Portal>
        <DatePicker.Positioner>
          <DatePicker.Content bg="bg.surface" borderColor="border.card" rounded="lg" shadow="lg">
            <DatePicker.View view="day">
              <DatePicker.Header />
              <DatePicker.DayTable />
            </DatePicker.View>
            <DatePicker.View view="month">
              <DatePicker.Header />
              <DatePicker.MonthTable />
            </DatePicker.View>
            <DatePicker.View view="year">
              <DatePicker.Header />
              <DatePicker.YearTable />
            </DatePicker.View>
          </DatePicker.Content>
        </DatePicker.Positioner>
      </Portal>
    </DatePicker.Root>
  );
}
