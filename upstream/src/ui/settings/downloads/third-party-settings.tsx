import React, { type ReactNode } from 'react';
import { Trans } from '@lingui/react/macro';
import type { DownloadSettings } from 'csdm/node/settings/settings';
import { AutoDownloadThirdPartyDemos } from './auto-download-third-party-demos';

type Props = {
  name: string;
  logo: ReactNode;
  autoDownloadAtStartupSettingsKey: Extract<keyof DownloadSettings, `download${string}AtStartup`>;
  autoDownloadInBackgroundSettingsKey: Extract<keyof DownloadSettings, `download${string}InBackground`>;
  warning?: ReactNode;
  children?: ReactNode;
};

export function ThirdPartySettings({
  name,
  logo,
  warning,
  autoDownloadAtStartupSettingsKey,
  autoDownloadInBackgroundSettingsKey,
  children,
}: Props) {
  return (
    <section className="flex flex-col gap-12 rounded-12 bg-gray-100/80 p-16">
      <div className="flex flex-wrap items-center justify-between gap-12">
        <div className="flex items-center gap-10">
          <h3 className="text-body-strong text-gray-900">{name}</h3>
          {logo}
        </div>
        <fieldset className="flex min-w-0 flex-wrap items-center gap-x-20 gap-y-8">
          <legend className="sr-only">
            {name} <Trans>Auto-download options</Trans>
          </legend>
          <AutoDownloadThirdPartyDemos name={name} settingsKey={autoDownloadAtStartupSettingsKey} />
          <AutoDownloadThirdPartyDemos name={name} settingsKey={autoDownloadInBackgroundSettingsKey} />
        </fieldset>
      </div>
      {warning}
      {children}
    </section>
  );
}
