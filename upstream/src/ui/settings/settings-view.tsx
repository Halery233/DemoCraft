import React, { useEffect, useRef } from 'react';
import { type ReactNode } from 'react';
import { SettingsTabs } from 'csdm/ui/settings/settings-tabs';
import { CloseSettingsButton } from './close-settings-button';
import { useSettingsOverlay } from './use-settings-overlay';

type Props = {
  children: ReactNode;
};

export function SettingsView({ children }: Props) {
  const content = useRef<HTMLDivElement>(null);
  const { category } = useSettingsOverlay();

  useEffect(() => {
    if (!content.current) {
      return;
    }

    content.current.scrollTop = 0;
    content.current.focus();
  }, [category]);

  return (
    <div className="flex h-full flex-1 justify-center overflow-hidden bg-gray-50 px-24">
      <div className="flex size-full max-w-[1160px] overflow-hidden">
        <SettingsTabs />
        <div
          ref={content}
          className="relative flex flex-1 flex-col overflow-y-auto bg-gray-50 py-20 pl-24 outline-hidden"
          tabIndex={-1}
        >
          <div className="sticky top-0 z-10 mb-12 flex justify-end">
            <div className="rounded-full border border-gray-300/40 bg-gray-75 p-4">
              <CloseSettingsButton />
            </div>
          </div>
          <div className="w-full rounded-20 border border-gray-300/30 bg-gray-75 p-24">{children}</div>
        </div>
      </div>
    </div>
  );
}
