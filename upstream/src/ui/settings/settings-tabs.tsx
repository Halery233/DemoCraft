import React from 'react';
import { Trans } from '@lingui/react/macro';
import { SettingsCategoryButton } from 'csdm/ui/settings/settings-category-button';
import { SettingsCategory } from './settings-category';
import { useAppUpdate } from 'csdm/ui/hooks/use-app-update';

function GroupLabel({ children }: { children: React.ReactNode }) {
  return <p className="mt-12 mb-4 px-10 text-caption text-gray-600">{children}</p>;
}

export function SettingsTabs() {
  const { hasRedDot } = useAppUpdate();

  return (
    <aside className="flex h-full shrink-0 flex-col border-r border-r-gray-300/45 bg-gray-50" style={{ width: 220 }}>
      <div className="flex items-center px-20 pt-16 pb-8">
        <h2 className="text-subtitle text-gray-900">
          <Trans>Settings</Trans>
        </h2>
      </div>
      <nav className="flex flex-1 flex-col gap-2 overflow-y-auto px-12 pb-16">
        <GroupLabel>
          <Trans>General</Trans>
        </GroupLabel>
        <SettingsCategoryButton category={SettingsCategory.UI}>
          <Trans>UI</Trans>
        </SettingsCategoryButton>
        <SettingsCategoryButton category={SettingsCategory.Folders}>
          <Trans>Folders</Trans>
        </SettingsCategoryButton>
        <SettingsCategoryButton category={SettingsCategory.Tags}>
          <Trans>Tags</Trans>
        </SettingsCategoryButton>
        <SettingsCategoryButton category={SettingsCategory.Maps}>
          <Trans>Maps</Trans>
        </SettingsCategoryButton>

        <GroupLabel>
          <Trans>Demos & Playback</Trans>
        </GroupLabel>
        <SettingsCategoryButton category={SettingsCategory.Download}>
          <Trans>Platform binding</Trans>
        </SettingsCategoryButton>
        <SettingsCategoryButton category={SettingsCategory.Playback}>
          <Trans>Playback</Trans>
        </SettingsCategoryButton>
        <SettingsCategoryButton category={SettingsCategory.Analyze}>
          <Trans>Analyze</Trans>
        </SettingsCategoryButton>
        <SettingsCategoryButton category={SettingsCategory.Video}>
          <Trans>Video</Trans>
        </SettingsCategoryButton>

        <GroupLabel>
          <Trans>System</Trans>
        </GroupLabel>
        <SettingsCategoryButton category={SettingsCategory.Ban}>
          <Trans>Ban</Trans>
        </SettingsCategoryButton>
        <SettingsCategoryButton category={SettingsCategory.Integrations}>
          <Trans>Integrations</Trans>
        </SettingsCategoryButton>
        <SettingsCategoryButton category={SettingsCategory.Database}>
          <Trans>Database</Trans>
        </SettingsCategoryButton>
        <SettingsCategoryButton category={SettingsCategory.About} hasDot={hasRedDot}>
          <Trans>About</Trans>
        </SettingsCategoryButton>
      </nav>
    </aside>
  );
}
