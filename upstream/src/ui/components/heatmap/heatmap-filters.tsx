import React, { type ReactNode } from 'react';

type Props = {
  children: ReactNode;
};

export function HeatmapFilters({ children }: Props) {
  return (
    <div className="flex w-[340px] shrink-0 flex-col gap-y-12 overflow-y-auto rounded-16 border border-gray-300/35 bg-gray-75 p-16">
      {children}
    </div>
  );
}
