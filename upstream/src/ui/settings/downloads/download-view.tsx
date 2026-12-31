import React from 'react';
import { Trans } from '@lingui/react/macro';
import { FaceitSettings } from './faceit-settings';
import { ValveSettings } from './valve-settings';
import { FiveEPlaySettings } from './5eplay-settings';

export function DownloadSettings() {
  return (
    <div className="flex flex-col gap-16">
      <div className="flex flex-col gap-2">
        <h2 className="text-subtitle text-gray-900">
          <Trans>Platform binding</Trans>
        </h2>
        <p className="text-caption text-gray-600">
          <Trans>
            Connect your Valve, FACEIT, and 5EPlay accounts to auto-sync match history on startup and download demos in
            one click.
          </Trans>
        </p>
      </div>

      <ValveSettings />
      <FaceitSettings />
      <FiveEPlaySettings />
    </div>
  );
}
