import React from 'react';
import clsx from 'clsx';
import { Trans } from '@lingui/react/macro';
import { useSettingsOverlay } from 'csdm/ui/settings/use-settings-overlay';
import { LeftBarTooltip } from './left-bar-tooltip';
import { CogsIcon } from 'csdm/ui/icons/cogs-icon';
import { modifierKey } from '../keyboard/keyboard-shortcut';
import { useLeftBarCollapsed } from './left-bar-context';

export function SettingsButton() {
  const { openSettings } = useSettingsOverlay();
  const isCollapsed = useLeftBarCollapsed();
  const shortcut = `${modifierKey}+,`;

  const button = (
    <button
      type="button"
      className={clsx(
        'flex w-full cursor-pointer items-center rounded-8 text-gray-700 no-underline outline-hidden transition-colors duration-85 hover:bg-gray-200/70 hover:text-gray-900',
        isCollapsed ? 'justify-center p-10' : 'gap-10 px-10 py-8',
      )}
      onClick={() => openSettings()}
    >
      <span className="flex size-20 shrink-0 items-center justify-center">
        <CogsIcon />
      </span>
      {!isCollapsed && (
        <span className="truncate text-body-strong">
          <Trans>Settings</Trans>
        </span>
      )}
    </button>
  );

  if (isCollapsed) {
    return <LeftBarTooltip content={<Trans>Settings ({shortcut})</Trans>}>{button}</LeftBarTooltip>;
  }

  return button;
}
