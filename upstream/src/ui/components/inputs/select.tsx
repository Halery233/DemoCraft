import React, { type ReactElement, type ReactNode } from 'react';
import { Select as BaseSelect } from '@base-ui/react/select';
import { CheckIcon } from 'csdm/ui/icons/check-icon';
import { ChevronDownIcon } from 'csdm/ui/icons/chevron-down-icon';

export type SelectOption<ValueType extends string | number = string> = {
  value: ValueType;
  label: ReactNode;
};

type Props<ValueType extends string | number = string> = {
  id?: string;
  isDisabled?: boolean;
  options: SelectOption<ValueType>[];
  value?: ValueType;
  label?: ReactNode;
  onChange: (value: ValueType) => void;
  renderItem?: (option: SelectOption<ValueType>) => ReactElement;
};

export function Select<ValueType extends string | number = string>({
  options,
  value,
  onChange,
  isDisabled = false,
  id,
  label,
  renderItem,
}: Props<ValueType>) {
  return (
    <BaseSelect.Root
      id={id}
      items={options}
      value={value}
      onValueChange={(newValue) => {
        if (newValue) {
          onChange(newValue);
        }
      }}
      disabled={isDisabled}
      multiple={false}
    >
      {label && <BaseSelect.Label className="cursor-default">{label}</BaseSelect.Label>}
      <BaseSelect.Trigger className="flex h-32 items-center rounded-12 border border-gray-300/70 bg-gray-100 pr-8 pl-12 text-gray-900 outline-hidden transition-colors duration-85 not-data-disabled:hover:border-gray-400 focus:border-blue-500 data-disabled:bg-gray-100/60 data-disabled:text-gray-600">
        <BaseSelect.Value
          className="flex-1 text-left"
          render={
            renderItem
              ? (props, state) => {
                  const option = options.find((option) => option.value === state.value);
                  if (!option) {
                    return <></>;
                  }

                  return renderItem(option);
                }
              : undefined
          }
        />
        <BaseSelect.Icon className="ml-4 flex items-center">
          <ChevronDownIcon className="size-16" />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner className="z-select outline-hidden" sideOffset={4} alignItemWithTrigger={false}>
          <BaseSelect.Popup className="max-h-[min(24rem,var(--available-height))] min-w-(--anchor-width) origin-(--transform-origin) overflow-y-auto rounded-12 border border-gray-300/70 bg-gray-75 p-4 shadow-2xl transition-[transform,scale,opacity] duration-100 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            <BaseSelect.List className="outline-hidden">
              {options.map((option) => {
                return (
                  <BaseSelect.Item
                    key={option.value}
                    value={option.value}
                    className="grid cursor-default grid-cols-[0.75rem_1fr] items-center gap-8 rounded-8 py-8 pr-16 pl-10 text-gray-800 outline-hidden select-none data-highlighted:bg-gray-200 data-highlighted:text-gray-900"
                  >
                    <BaseSelect.ItemIndicator className="col-start-1">
                      <CheckIcon className="size-12" />
                    </BaseSelect.ItemIndicator>
                    <BaseSelect.ItemText className="col-start-2">
                      {renderItem ? renderItem(option) : option.label}
                    </BaseSelect.ItemText>
                  </BaseSelect.Item>
                );
              })}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
