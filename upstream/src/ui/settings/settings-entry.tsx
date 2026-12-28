import type { ReactNode } from 'react';
import React from 'react';

type Props = {
  description?: string | ReactNode;
  title: string | ReactNode;
  interactiveComponent: ReactNode;
};

export function SettingsEntry({ title, interactiveComponent, description }: Props) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-16 border-b border-b-gray-200 py-12 last:border-b-0">
      <div className="min-w-0 flex-1 pr-12">
        <p className="text-body-strong text-gray-900">{title}</p>
        {description && <div className="mt-4 text-caption text-gray-600">{description}</div>}
      </div>
      <div className="shrink-0">{interactiveComponent}</div>
    </div>
  );
}
