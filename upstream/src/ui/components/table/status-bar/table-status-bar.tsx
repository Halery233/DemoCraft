import type { ReactNode } from 'react';
import React from 'react';

type Props = {
  children: ReactNode;
};

export function TableStatusBar({ children }: Props) {
  return (
    <div className="mt-auto w-full border-t border-t-gray-300/30 bg-gray-75 px-16 py-10 text-caption text-gray-600 tabular-nums">
      <div className="flex flex-wrap items-center justify-end gap-4">{children}</div>
    </div>
  );
}
