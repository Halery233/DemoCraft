import React from 'react';
import { NavLink } from 'react-router';
import clsx from 'clsx';
import { Trans } from '@lingui/react/macro';
import { RoutePath } from 'csdm/ui/routes-paths';
import { Checkbox } from 'csdm/ui/components/inputs/checkbox';
import { Button } from 'csdm/ui/components/buttons/button';
import { useSettings } from 'csdm/ui/settings/use-settings';
import { useUpdateSettings } from 'csdm/ui/settings/use-update-settings';
import { useDownloadFolderPath } from 'csdm/ui/settings/downloads/use-download-folder-path';
import { useShowDownloadFolderDialog } from 'csdm/ui/settings/downloads/use-show-download-folder-dialog';
import { usePendingDownloadCount } from './pending/use-pending-download-count';

function HubPill({ url, end, children }: { url: string; end?: boolean; children: React.ReactNode }) {
  return (
    <NavLink
      to={url}
      end={end}
      className={({ isActive }) =>
        clsx(
          'flex items-center gap-8 rounded-6 px-12 py-4 text-body-strong no-underline transition-colors duration-85',
          isActive ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-200 hover:text-gray-900',
        )
      }
    >
      {children}
    </NavLink>
  );
}

export function DemoHubTabs() {
  const pendingDownloadCount = usePendingDownloadCount();
  const { download } = useSettings();
  const updateSettings = useUpdateSettings();
  const downloadFolderPath = useDownloadFolderPath();
  const showDownloadFolderDialog = useShowDownloadFolderDialog();

  return (
    <div className="flex flex-wrap items-center justify-between gap-12 border-b border-b-gray-300 bg-gray-75 px-16 py-8">
      <nav className="inline-flex flex-wrap items-center gap-4 rounded-8 bg-gray-100 p-4">
        <HubPill url={RoutePath.Downloads} end={true}>
          Valve
        </HubPill>
        <HubPill url={`${RoutePath.Downloads}/${RoutePath.DownloadsFaceit}`}>FACEIT</HubPill>
        <HubPill url={`${RoutePath.Downloads}/${RoutePath.Downloads5EPlay}`}>5EPlay</HubPill>
        <HubPill url={`${RoutePath.Downloads}/${RoutePath.DownloadsPending}`}>
          <span>
            <Trans context="Link">Pending downloads</Trans>
          </span>
          {pendingDownloadCount > 0 && (
            <span className="rounded-full bg-blue-600/20 px-8 py-2 text-caption tabular-nums">
              {pendingDownloadCount}
            </span>
          )}
        </HubPill>
      </nav>

      <div className="flex flex-wrap items-center gap-12">
        <Checkbox
          label={<Trans>Auto-analyze downloaded demos</Trans>}
          isChecked={download.analyzeDownloadedDemos}
          onChange={(e) =>
            void updateSettings({
              download: {
                analyzeDownloadedDemos: e.target.checked,
              },
            })
          }
        />
        <Button onClick={showDownloadFolderDialog}>
          <Trans>Change download folder</Trans>
        </Button>
        {downloadFolderPath && (
          <Button onClick={() => window.csdm.browseToFolder(downloadFolderPath)}>
            <Trans>Open folder</Trans>
          </Button>
        )}
      </div>
    </div>
  );
}
