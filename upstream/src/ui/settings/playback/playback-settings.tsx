import React from 'react';
import { Trans } from '@lingui/react/macro';
import { LaunchParameters } from './launch-parameters';
import { Cs2Location } from './cs2-location';

export function PlaybackSettings() {
  return (
    <div className="flex flex-col gap-16">
      <div className="flex flex-col gap-4 rounded-12 bg-gray-100/80 p-16">
        <h3 className="text-subtitle text-gray-900">
          <Trans>Native CS2 demo playback</Trans>
        </h3>
        <p className="text-caption text-gray-600">
          <Trans>
            Watching a demo from a match page launches Counter-Strike 2 directly using your native in-game video and
            display settings without overriding resolution or window mode.
          </Trans>
        </p>
      </div>
      {!window.csdm.isMac && <Cs2Location />}
      <LaunchParameters />
    </div>
  );
}
