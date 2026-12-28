import React from 'react';
import { Trans } from '@lingui/react/macro';
import { WindowControls } from './window-controls/window-controls';
import { UpdateAvailableButton } from './update-available-button';

function AppBrand() {
  return (
    <div className="flex items-center gap-8 pl-12 select-none">
      <svg viewBox="0 0 24 24" className="size-16 shrink-0 text-blue-600" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="2" />
        <path d="M9.5 8.5L15.5 12L9.5 15.5V8.5Z" fill="currentColor" />
      </svg>
      <span className="text-caption font-semibold text-gray-900">
        <Trans>DemoCraft</Trans>
      </span>
    </div>
  );
}

export function TitleBar() {
  const onDoubleClick = async () => {
    if (!window.csdm.isMac) {
      return;
    }

    const isWindowMaximized = await window.csdm.isWindowMaximized();
    if (isWindowMaximized) {
      window.csdm.unMaximizeWindow();
    } else {
      window.csdm.maximizeWindow();
    }
  };

  return (
    <div
      onDoubleClick={onDoubleClick}
      className="relative z-10 flex h-(--title-bar-height) items-center justify-between overflow-hidden border-b border-b-gray-300 bg-gray-75 text-gray-900 drag"
    >
      <AppBrand />
      <div className="flex h-full items-center">
        <UpdateAvailableButton />
        {!window.csdm.isMac && <WindowControls />}
      </div>
    </div>
  );
}
