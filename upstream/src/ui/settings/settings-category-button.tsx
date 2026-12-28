import React, { startTransition, type ReactNode } from 'react';
import clsx from 'clsx';
import type { SettingsCategory } from './settings-category';
import { useSettingsOverlay } from './use-settings-overlay';

type Props = {
  children: ReactNode;
  category: SettingsCategory;
  hasDot?: boolean;
};

export function SettingsCategoryButton({ children, category, hasDot = false }: Props) {
  const { category: currentCategory, showCategory } = useSettingsOverlay();

  const onClick = () => {
    startTransition(() => {
      showCategory(category);
    });
  };
  const isActive = currentCategory === category;

  return (
    <button
      type="button"
      className={clsx(
        'flex w-full cursor-pointer items-center justify-between gap-8 rounded-8 px-10 py-8 text-left text-body-strong no-underline transition-colors duration-85',
        isActive ? 'bg-blue-600/12 text-blue-600' : 'text-gray-700 hover:bg-gray-200/70 hover:text-gray-900',
      )}
      onClick={onClick}
    >
      <p className="truncate">{children}</p>
      {hasDot && <span className="size-8 shrink-0 rounded-full bg-red-500" aria-hidden="true" />}
    </button>
  );
}
