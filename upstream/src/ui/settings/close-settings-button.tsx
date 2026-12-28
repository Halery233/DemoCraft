import React from 'react';
import { useLingui } from '@lingui/react/macro';
import { useSettingsOverlay } from './use-settings-overlay';

export function CloseSettingsButton() {
  const { t } = useLingui();
  const { closeSettings } = useSettingsOverlay();

  return (
    <button
      type="button"
      aria-label={t`Close settings`}
      className="flex size-28 cursor-pointer items-center justify-center rounded-8 text-gray-600 transition-colors duration-85 hover:bg-gray-200 hover:text-gray-900"
      onClick={closeSettings}
    >
      <svg viewBox="0 0 16 16" className="size-16" fill="none" aria-hidden="true">
        <path d="M4 4L12 12M12 4L4 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </button>
  );
}
