import React, { type ReactNode } from 'react';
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
    showCategory(category);
  };
  const isActive = currentCategory === category;

  return (
    <button
      type="button"
      className={clsx(
        'flex w-full cursor-pointer items-center justify-between gap-8 rounded-full px-12 py-8 text-left text-caption font-medium no-underline transition-all duration-85 active:scale-[0.99]',
        isActive ? 'bg-gray-900 font-semibold text-gray-50' : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900',
      )}
      onClick={onClick}
    >
      <p className="truncate">{children}</p>
      {hasDot && <span className="size-8 shrink-0 rounded-full bg-red-500" aria-hidden="true" />}
    </button>
  );
}
