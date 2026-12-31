import type { ReactNode } from 'react';
import React from 'react';

type Props = {
  children: ReactNode;
};

export function ContextMenu({ children }: Props) {
  return <div className="rounded-12 border border-gray-300/70 bg-gray-75 p-4 shadow-2xl">{children}</div>;
}
