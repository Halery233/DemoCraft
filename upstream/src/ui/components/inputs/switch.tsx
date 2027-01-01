import React from 'react';

type Props = {
  id?: string;
  isChecked: boolean;
  onChange: (isChecked: boolean) => void;
};

export function Switch({ id, isChecked, onChange }: Props) {
  return (
    <input
      type="checkbox"
      id={id}
      onChange={(event) => onChange(event.target.checked)}
      checked={isChecked}
      className="relative h-20 w-40 shrink-0 cursor-pointer appearance-none rounded-full bg-gray-300 transition-colors duration-150 before:absolute before:top-4 before:left-4 before:size-12 before:rounded-full before:bg-gray-700 before:transition-transform before:duration-150 checked:bg-blue-700 checked:before:translate-x-20 checked:before:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
    />
  );
}
