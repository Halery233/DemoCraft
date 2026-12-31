import React from 'react';
import { Trans } from '@lingui/react/macro';
import { FoldersList } from './folders-list';
import { AddFolderButton } from './add-folder-button';
import { DemoArchiveExtractionSettings } from './demo-archive-extraction-settings';
import { DownloadFolderPath } from '../downloads/download-folder-path';

export function FoldersSettings() {
  return (
    <div className="flex flex-col gap-y-20">
      <section className="flex flex-col gap-12 rounded-16 bg-gray-100/70 p-16">
        <div className="flex flex-col gap-2">
          <h3 className="text-body-strong text-gray-900">
            <Trans>Default download folder</Trans>
          </h3>
          <p className="text-caption text-gray-600">
            <Trans>
              New demos downloaded from Valve, FACEIT, and 5EPlay are saved here and automatically added to your scanned
              library below.
            </Trans>
          </p>
        </div>
        <DownloadFolderPath />
      </section>

      <DemoArchiveExtractionSettings />

      <div>
        <div className="mb-8 flex items-center justify-between gap-12">
          <div>
            <h2 className="text-subtitle text-gray-900">
              <Trans>Scanned demo folders</Trans>
            </h2>
            <p className="mt-2 text-caption text-gray-600">
              <Trans>DemoCraft scans these folders to list your local replays in Matches.</Trans>
            </p>
          </div>
          <AddFolderButton />
        </div>
        <FoldersList />
      </div>
    </div>
  );
}
