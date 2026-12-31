import React from 'react';
import { NavLink } from 'react-router';
import clsx from 'clsx';
import { Trans } from '@lingui/react/macro';
import { RoutePath } from 'csdm/ui/routes-paths';
import { Button } from 'csdm/ui/components/buttons/button';
import { useDownloadFolderPath } from 'csdm/ui/settings/downloads/use-download-folder-path';
import { useSettingsOverlay } from 'csdm/ui/settings/use-settings-overlay';
import { SettingsCategory } from 'csdm/ui/settings/settings-category';
import { useValveState } from './valve/use-valve-state';
import { useFaceitAccounts } from './faceit/use-faceit-accounts';
import { use5EPlayAccounts } from './five-eplay/use-5eplay-accounts';
import { useFaceitSessionStatus } from './faceit/use-faceit-session-status';

function HubPill({ url, end, children }: { url: string; end?: boolean; children: React.ReactNode }) {
  return (
    <NavLink
      to={url}
      end={end}
      className={({ isActive }) =>
        clsx(
          'flex h-[34px] items-center gap-8 rounded-full px-16 text-caption font-medium no-underline transition-all duration-85 active:scale-[0.98]',
          isActive ? 'bg-gray-200 font-semibold text-gray-900' : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900',
        )
      }
    >
      {children}
    </NavLink>
  );
}

export function DemoHubTabs() {
  const downloadFolderPath = useDownloadFolderPath();
  const { openSettings } = useSettingsOverlay();
  const valve = useValveState();
  const faceitAccounts = useFaceitAccounts();
  const fiveEPlayAccounts = use5EPlayAccounts();
  const { signedIn: faceitSignedIn } = useFaceitSessionStatus();

  const valveReady = Boolean(valve.currentSteamId || valve.matches.length > 0);
  const fiveEReady = fiveEPlayAccounts.length > 0;
  const boundCount = (valveReady ? 1 : 0) + (faceitAccounts.length > 0 ? 1 : 0) + (fiveEReady ? 1 : 0);
  const needsFaceitSignIn = faceitAccounts.length > 0 && faceitSignedIn === false;

  return (
    <div className="bg-gray-50 px-16 py-8">
      <div className="mx-auto flex w-full max-w-[1640px] flex-wrap items-center justify-between gap-12">
        <nav className="inline-flex flex-wrap items-center gap-4 rounded-full bg-gray-75 p-4">
          <HubPill url={RoutePath.Downloads} end={true}>
            <Trans>All</Trans>
          </HubPill>
          <HubPill url={`${RoutePath.Downloads}/${RoutePath.DownloadsValve}`}>Valve</HubPill>
          <HubPill url={`${RoutePath.Downloads}/${RoutePath.DownloadsFaceit}`}>FACEIT</HubPill>
          <HubPill url={`${RoutePath.Downloads}/${RoutePath.Downloads5EPlay}`}>5EPlay</HubPill>
        </nav>

        <div className="flex flex-wrap items-center gap-8">
          <Button onClick={() => openSettings(SettingsCategory.Download)}>
            <span
              className={clsx(
                'size-8 rounded-full',
                needsFaceitSignIn ? 'bg-orange-400' : boundCount > 0 ? 'bg-green-500' : 'bg-gray-400',
              )}
              aria-hidden="true"
            />
            {needsFaceitSignIn ? (
              <Trans>Platform binding · FACEIT sign-in needed</Trans>
            ) : boundCount > 0 ? (
              <Trans>Platform binding ({boundCount}/3)</Trans>
            ) : (
              <Trans>Platform binding</Trans>
            )}
          </Button>
          {downloadFolderPath && (
            <Button onClick={() => window.csdm.browseToFolder(downloadFolderPath)}>
              <Trans>Open folder</Trans>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
