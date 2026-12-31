import React, { useId } from 'react';
import clsx from 'clsx';

type Props = {
  label?: React.ReactNode | undefined;
  name?: string | undefined;
  isChecked?: boolean;
  defaultChecked?: boolean;
  // Visual "partially checked" state, it can only be set through the DOM property.
  isIndeterminate?: boolean;
  isDisabled?: boolean;
  onChange?: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onBlur?: (event: React.FocusEvent<HTMLInputElement>) => void;
};

export function Checkbox({ label, isChecked, isIndeterminate = false, isDisabled, ...props }: Props) {
  const id = useId();

  return (
    <div className="flex flex-none items-center gap-x-8">
      <input
        id={id}
        ref={(input) => {
          if (input) {
            input.indeterminate = isIndeterminate;
          }
        }}
        type="checkbox"
        className={clsx(
          'size-16 shrink-0 cursor-pointer rounded-4 accent-blue-500 outline-offset-2 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-45',
        )}
        checked={isChecked}
        disabled={isDisabled}
        {...props}
      />
      {label && (
        <label
          htmlFor={id}
          className={clsx('cursor-pointer text-caption text-gray-700 hover:text-gray-900', isDisabled && 'opacity-45')}
        >
          {label}
        </label>
      )}
    </div>
  );
}
