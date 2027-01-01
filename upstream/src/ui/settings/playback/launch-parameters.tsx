import React from 'react';
import { Trans, useLingui } from '@lingui/react/macro';
import { TextInput } from 'csdm/ui/components/inputs/text-input';
import { usePlaybackSettings } from './use-playback-settings';

export function LaunchParameters() {
  const { launchParameters, updateSettings } = usePlaybackSettings();
  const { t } = useLingui();

  const onBlur = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const newLaunchParameters: string = event.target.value;
    if (newLaunchParameters !== launchParameters) {
      await updateSettings({
        launchParameters: event.target.value,
      });
    }
  };

  return (
    <section className="flex flex-col gap-10 rounded-12 border border-gray-300/50 p-16">
      <TextInput
        label={
          <span className="text-body-strong text-gray-900">
            <Trans context="Settings title">Launch parameters</Trans>
          </span>
        }
        onBlur={onBlur}
        defaultValue={launchParameters}
        placeholder={t({
          context: 'Input placeholder',
          message: 'Launch parameters',
        })}
      />
      <p className="text-caption text-gray-700">
        <Trans>
          Additional launch parameters added to the game when it starts (CS2 includes -worldwide by default; add
          -perfectworld if you need Perfect World mode)
        </Trans>
      </p>
    </section>
  );
}
