import React from 'react';
import clsx from 'clsx';
import { Trans } from '@lingui/react/macro';
import { useSettingsOverlay } from 'csdm/ui/settings/use-settings-overlay';
import { LeftBarTooltip } from './left-bar-tooltip';
import { CogsIcon } from 'csdm/ui/icons/cogs-icon';
import { modifierKey } from '../keyboard/keyboard-shortcut';
import { useLeftBarCollapsed } from './left-bar-context';
import { useAppUpdate } from 'csdm/ui/hooks/use-app-update';
import { SettingsCategory } from 'csdm/ui/settings/settings-category';

export function SettingsButton() {
  const { openSettings } = useSettingsOverlay();
  const isCollapsed = useLeftBarCollapsed();
  const { hasRedDot, isDownloading } = useAppUpdate();
  const shortcut = `${modifierKey}+,`;

  const button = (
    <button
      type="button"
      className={clsx(
        'flex w-full cursor-pointer items-center rounded-8 text-gray-700 no-underline outline-hidden transition-colors duration-85 hover:bg-gray-200/70 hover:text-gray-900',
        isCollapsed ? 'justify-center p-10' : 'gap-10 px-10 py-8',
      )}
      onClick={() => openSettings(hasRedDot || isDownloading ? SettingsCategory.About : undefined)}
    >
      <span className="relative flex size-20 shrink-0 items-center justify-center">
        <CogsIcon />
        {isCollapsed && (hasRedDot || isDownloading) && (
          <span
            className={clsx(
              'pointer-events-none absolute -top-2 -right-2 size-8 rounded-full ring-2 ring-gray-75',
              hasRedDot ? 'bg-red-500' : 'bg-blue-500',
            )}
            aria-hidden="true"
          />
        )}
      </span>
      {!isCollapsed && (
        <span className="flex min-w-0 flex-1 items-center justify-between gap-8">
          <span className="truncate text-body-strong">
            <Trans>Settings</Trans>
          </span>
          {(hasRedDot || isDownloading) && (
            <span
              className={clsx('size-8 shrink-0 rounded-full', hasRedDot ? 'bg-red-500' : 'bg-blue-500')}
              aria-hidden="true"
            />
          )}
        </span>
      )}
    </button>
  );

  if (isCollapsed) {
    return <LeftBarTooltip content={<Trans>Settings ({shortcut})</Trans>}>{button}</LeftBarTooltip>;
  }

  return button;
}
