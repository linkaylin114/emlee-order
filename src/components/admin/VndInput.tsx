import type { ComponentPropsWithoutRef, KeyboardEvent } from 'react';

interface VndInputProps extends Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'inputMode' | 'value' | 'onChange' | 'pattern' | 'min' | 'max' | 'step'> {
  value?: number;
  onValueChange: (value: number | undefined) => void;
  positive?: boolean;
}

const thousands = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const separator = /[.,\s]/;
const digitsOnly = (text: string) => text.replace(/[^0-9]/g, '');

function moveAcrossSeparator(event: KeyboardEvent<HTMLInputElement>) {
  const field = event.currentTarget;
  const start = field.selectionStart;
  if (start === null || start !== field.selectionEnd) return;
  if (event.key === 'Backspace' && start > 0 && separator.test(field.value[start - 1])) {
    field.setSelectionRange(start - 1, start - 1);
  } else if (event.key === 'Delete' && start < field.value.length && separator.test(field.value[start])) {
    field.setSelectionRange(start + 1, start + 1);
  }
}

export function VndInput({ value, onValueChange, positive, onKeyDown, ...props }: VndInputProps) {
  const display = value === undefined ? '' : thousands.format(value);

  return (
    <input
      {...props}
      type="text"
      inputMode="numeric"
      pattern={positive ? '[1-9][0-9]*(?:[.][0-9]{3})*' : '[0-9]+(?:[.][0-9]{3})*'}
      value={display}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (!event.defaultPrevented) moveAcrossSeparator(event);
      }}
      onChange={(event) => {
        const field = event.currentTarget;
        const raw = field.value;
        const digits = digitsOnly(raw);
        const parsed = digits ? Number(digits) : undefined;
        if (/[^0-9.,\s]/.test(raw) || (parsed !== undefined && !Number.isSafeInteger(parsed))) {
          field.value = display;
          return;
        }

        const afterCaret = digitsOnly(raw.slice(field.selectionStart ?? raw.length)).length;
        const formatted = parsed === undefined ? '' : thousands.format(parsed);
        let caret = formatted.length;
        let remaining = afterCaret;
        while (caret > 0 && remaining > 0) {
          caret--;
          if (/[0-9]/.test(formatted[caret])) remaining--;
        }
        field.value = formatted;
        field.setSelectionRange(caret, caret);
        onValueChange(parsed);
      }}
    />
  );
}
