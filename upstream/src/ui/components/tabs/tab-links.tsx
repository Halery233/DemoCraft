import type { ReactNode } from 'react';
import React from 'react';

type Props = {
  children: ReactNode;
};

export function TabLinks({ children }: Props) {
  return (
    <div className="flex border-b border-b-gray-300 bg-gray-75">
      <div className="flex h-40 w-full list-none items-center gap-4 overflow-x-auto px-16">{children}</div>
    </div>
  );
}
