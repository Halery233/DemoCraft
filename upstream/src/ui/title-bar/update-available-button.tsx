import React from 'react';
import { Trans } from '@lingui/react/macro';
import { AppUpdateStatus } from 'csdm/common/types/app-update';
import { UpdateIcon } from 'csdm/ui/icons/update-icon';
import { Tooltip } from 'csdm/ui/components/tooltip';
import { openAppUpdateSettings, useAppUpdate } from 'csdm/ui/hooks/use-app-update';

export function UpdateAvailableButton() {
  const { state, hasRedDot } = useAppUpdate();

  if (!hasRedDot) {
    return null;
  }

  const version = state.availableVersion ?? '';
  const tooltipContent =
    state.status === AppUpdateStatus.Downloaded ? (
      <Trans>Update v{version} ready to install</Trans>
    ) : (
      <Trans>New version v{version} available</Trans>
    );

  return (
    <div className="mr-4 flex items-center no-drag">
      <Tooltip content={tooltipContent} placement="bottom" delay={0} renderInPortal={true}>
        <button
          type="button"
          onClick={openAppUpdateSettings}
          className="relative flex size-28 cursor-pointer items-center justify-center rounded-4 text-gray-700 outline-hidden transition-colors duration-85 hover:bg-gray-200 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <UpdateIcon className="size-16" />
          <span
            className="pointer-events-none absolute top-4 right-4 size-8 rounded-full bg-red-500 ring-2 ring-gray-75"
            aria-hidden="true"
          />
        </button>
      </Tooltip>
    </div>
  );
}
