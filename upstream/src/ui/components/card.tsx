import React, { type ReactNode } from 'react';

type Props = {
  children: ReactNode;
};

export function Card({ children }: Props) {
  return (
    <div className="flex min-w-[152px] flex-col rounded-16 border border-gray-300/50 bg-gray-75 p-16">{children}</div>
  );
}
