import React, { useState, type ReactNode } from 'react';
import { Trans } from '@lingui/react/macro';
import clsx from 'clsx';
import type { DownloadSettings } from 'csdm/node/settings/settings';
import { AutoDownloadThirdPartyDemos } from './auto-download-third-party-demos';
import { AutoDownloadThirdPartyDemosBackground } from './auto-download-third-party-demos-background';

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
  const [showAutoDownload, setShowAutoDownload] = useState(false);

  return (
    <section className="flex flex-col gap-12 rounded-12 bg-gray-100/80 p-16">
      <div className="flex items-center justify-between gap-10">
        <div className="flex items-center gap-10">
          <h3 className="text-body-strong text-gray-900">{name}</h3>
          {logo}
        </div>
        <button
          type="button"
          aria-expanded={showAutoDownload}
          onClick={() => setShowAutoDownload((prev) => !prev)}
          className="inline-flex cursor-pointer items-center gap-4 rounded-6 bg-gray-75 px-8 py-4 text-caption text-gray-600 transition-colors duration-85 hover:bg-gray-200 hover:text-gray-900"
        >
          <Trans>Auto-download options</Trans>
          <svg
            className={clsx('size-12 shrink-0 transition-transform duration-85', showAutoDownload && 'rotate-180')}
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M4 6L8 10L12 6"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
      {warning && <div>{warning}</div>}
      {children && <div>{children}</div>}
      {showAutoDownload && (
        <div className="flex flex-col divide-y divide-gray-200 rounded-8 bg-gray-75 px-12">
          <AutoDownloadThirdPartyDemos name={name} settingsKey={autoDownloadAtStartupSettingsKey} />
          <AutoDownloadThirdPartyDemosBackground name={name} settingsKey={autoDownloadInBackgroundSettingsKey} />
        </div>
      )}
    </section>
  );
}
