import React from 'react';
import { Trans } from '@lingui/react/macro';
import { WindowControls } from './window-controls/window-controls';
import { UpdateAvailableButton } from './update-available-button';

export const TITLE_BAR_NAV_SLOT_ID = 'democraft-title-bar-nav-slot';

function AppBrand() {
  return (
    <div className="flex shrink-0 items-center gap-10 pl-20 select-none max-xl:pl-8 max-md:hidden">
      <span className="flex size-32 shrink-0 items-center justify-center rounded-full bg-gray-900 text-gray-50 shadow-xs">
        <svg viewBox="0 0 24 24" className="size-16 shrink-0" fill="none" aria-hidden="true">
          <path d="M8.5 6.5L17.5 12L8.5 17.5V6.5Z" fill="currentColor" />
        </svg>
      </span>
      <span className="text-[15px] font-semibold tracking-tight text-gray-900 max-xl:sr-only">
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
      className="relative z-20 flex h-(--title-bar-height) items-center justify-between bg-gray-50 text-gray-900 drag"
    >
      <AppBrand />
      <div
        id={TITLE_BAR_NAV_SLOT_ID}
        className="flex h-full min-w-0 flex-1 items-center justify-between gap-12 px-20 max-xl:gap-8 max-xl:px-8 max-md:gap-4 max-md:px-4"
      />
      <div className="flex h-full shrink-0 items-center">
        <UpdateAvailableButton />
        {!window.csdm.isMac && <WindowControls />}
      </div>
    </div>
  );
}
