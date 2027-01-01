import React from 'react';
import { Trans } from '@lingui/react/macro';
import { Switch } from 'csdm/ui/components/inputs/switch';
import { Tooltip } from 'csdm/ui/components/tooltip';
import { useShowToast } from 'csdm/ui/components/toasts/use-show-toast';
import { useSettings } from '../use-settings';
import { useUpdateSettings } from '../use-update-settings';
import type { DownloadSettings } from 'csdm/node/settings/settings';
import { minimumBackgroundSessionMinutes } from 'csdm/common/download/background-session';

type Props = {
  name: string;
  settingsKey: Extract<keyof DownloadSettings, `download${string}AtStartup` | `download${string}InBackground`>;
};

export function AutoDownloadThirdPartyDemos({ name, settingsKey }: Props) {
  const { download } = useSettings();
  const updateSettings = useUpdateSettings();
  const showToast = useShowToast();
  const atStartup = settingsKey.endsWith('AtStartup');
  const minutes = minimumBackgroundSessionMinutes;

  const onChange = async (isChecked: boolean) => {
    try {
      await updateSettings({ download: { [settingsKey]: isChecked } });
    } catch {
      showToast({ content: <Trans>An error occurred</Trans>, type: 'error' });
    }
  };

  const description = atStartup ? (
    <Trans>Automatically download {name} demos at application startup.</Trans>
  ) : (
    <div className="flex flex-col gap-4">
      <Trans>Automatically download {name} demos in the background.</Trans>
      <span className="text-gray-700">
        <Trans>CS2</Trans> &gt; <Trans context="Minutes timestamp in timelines">{minutes} min</Trans> →{' '}
        <Trans context="Button">Close</Trans> <Trans>CS2</Trans>
      </span>
    </div>
  );

  return (
    <Tooltip content={description} delay={200}>
      <label className="flex cursor-pointer items-center gap-8 py-4 text-caption text-gray-800">
        <span className="sr-only">{name}</span>
        {atStartup ? (
          <Trans context="Settings title">Startup download</Trans>
        ) : (
          <Trans context="Settings title">Background download</Trans>
        )}
        <Switch isChecked={download[settingsKey]} onChange={onChange} />
      </label>
    </Tooltip>
  );
}
