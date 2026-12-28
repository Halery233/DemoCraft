import React, { useEffect, useRef, ViewTransition } from 'react';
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
    <div className="flex h-full flex-1 overflow-hidden bg-gray-50 pt-(--title-bar-height)">
      <SettingsTabs />
      <ViewTransition default="page">
        <div
          ref={content}
          className="relative flex flex-1 flex-col overflow-y-auto bg-gray-50 px-24 py-20"
          tabIndex={-1}
        >
          <div className="sticky top-0 z-10 mb-8 flex justify-end">
            <div className="rounded-8 bg-gray-75 p-4">
              <CloseSettingsButton />
            </div>
          </div>
          <div className="mx-auto w-full max-w-[860px] rounded-12 bg-gray-75 p-20">{children}</div>
        </div>
      </ViewTransition>
    </div>
  );
}
