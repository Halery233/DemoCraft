import React from 'react';
import type { ReactNode } from 'react';

type Props = {
  children: ReactNode;
};

export function Content({ children }: Props) {
  return (
    <div className="flex flex-1 [scrollbar-gutter:stable] flex-col overflow-y-auto px-24 py-16">
      <div className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col">{children}</div>
    </div>
  );
}

export function CenteredContent({ children }: Props) {
  return <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto p-16">{children}</div>;
}
