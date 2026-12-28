import React from 'react';
import { Trans } from '@lingui/react/macro';
import { DownloadFolderPath } from './download-folder-path';
import { FaceitSettings } from './faceit-settings';
import { ValveSettings } from './valve-settings';
import { FiveEPlaySettings } from './5eplay-settings';
import { AnalyzeDownloadedDemos } from './analyze-downloaded-demos';

export function DownloadSettings() {
  return (
    <div className="flex flex-col gap-16">
      <section className="flex flex-col gap-12 rounded-12 bg-gray-100/80 p-16">
        <div className="flex flex-col gap-2">
          <h3 className="text-body-strong text-gray-900">
            <Trans>General download settings</Trans>
          </h3>
          <p className="text-caption text-gray-600">
            <Trans>Choose where downloaded demos are stored. Automatic downloads are disabled by default.</Trans>
          </p>
        </div>
        <DownloadFolderPath />
        <div className="border-t border-t-gray-200 pt-8">
          <AnalyzeDownloadedDemos />
        </div>
      </section>

      <ValveSettings />
      <FaceitSettings />
      <FiveEPlaySettings />
    </div>
  );
}
