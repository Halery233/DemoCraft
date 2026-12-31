import type { ReactNode } from 'react';
import React from 'react';

type Props = {
  children: ReactNode;
};

export function TabLinks({ children }: Props) {
  return (
    <div className="shrink-0 border-b border-b-gray-300/30 bg-gray-50 px-24">
      <div className="mx-auto flex h-48 w-full max-w-[1440px] list-none items-center gap-8 overflow-x-auto">
        {children}
      </div>
    </div>
  );
}
