import React, { useState } from 'react';
import clsx from 'clsx';
import { Trans, useLingui } from '@lingui/react/macro';
import { ThemeName } from 'csdm/common/types/theme-name';
import { RoutePath } from 'csdm/ui/routes-paths';
import { useSettings } from 'csdm/ui/settings/use-settings';
import { useUpdateSettings } from 'csdm/ui/settings/use-update-settings';
import { AnalysesLink } from './analyses-link';
import { SettingsButton } from './settings-button';
import { PinnedPlayerLink } from './pinned-player-link';
import { PlayersLink } from './players-link';
import { BansLink } from './bans-link';
import { DemosLink } from './demos-link';
import { DownloadsLink } from './downloads-link';
import { SearchLink } from './search-link';
import { LeftBarContext } from './left-bar-context';
import { LeftBarLink } from './left-bar-link';
import { LeftBarTooltip } from './left-bar-tooltip';

const STORAGE_KEY = 'democraft.sidebar.collapsed';

function readInitialCollapsed() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function SectionLabel({ children, isCollapsed }: { children: React.ReactNode; isCollapsed: boolean }) {
  if (isCollapsed) {
    return <div className="my-8 h-px w-full bg-gray-300" />;
  }
  return <p className="mt-10 mb-4 px-10 text-caption text-gray-600">{children}</p>;
}

function CollapseIcon({ isCollapsed }: { isCollapsed: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
      <path
        d={isCollapsed ? 'M7.5 5L12.5 10L7.5 15' : 'M12.5 5L7.5 10L12.5 15'}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ClipSelectIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
      <rect x="3" y="4" width="14" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <path d="M7 4V16M13 4V16M3 8H7M13 8H17M3 12H7M13 12H17" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function RecordQueueIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="6.5" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="10" cy="10" r="2.8" fill="currentColor" />
    </svg>
  );
}

function MediaLibraryIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
      <path
        d="M3 6.2A1.7 1.7 0 0 1 4.7 4.5H8l1.6 1.8h5.7A1.7 1.7 0 0 1 17 8v6.3a1.7 1.7 0 0 1-1.7 1.7H4.7A1.7 1.7 0 0 1 3 14.3V6.2Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M8.5 9.2L12.5 11.4L8.5 13.6V9.2Z" fill="currentColor" />
    </svg>
  );
}

function EditorStationIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
      <path d="M3 6H17M3 10H12M3 14H15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="14.5" cy="10" r="2" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function ThemeToggleButton({ isCollapsed }: { isCollapsed: boolean }) {
  const settings = useSettings();
  const updateSettings = useUpdateSettings();
  const isDark = settings.ui.theme === ThemeName.Dark;

  const toggle = async () => {
    const nextTheme = isDark ? ThemeName.Light : ThemeName.Dark;
    document.documentElement.className = nextTheme === ThemeName.Dark ? 'dark' : '';
    await updateSettings({
      ui: {
        theme: nextTheme,
      },
    });
  };

  const label = isDark ? <Trans>Light mode</Trans> : <Trans>Dark mode</Trans>;
  const button = (
    <button
      type="button"
      onClick={() => void toggle()}
      className={clsx(
        'flex w-full cursor-pointer items-center rounded-8 text-gray-700 outline-hidden transition-colors duration-85 hover:bg-gray-200/70 hover:text-gray-900',
        isCollapsed ? 'justify-center p-10' : 'gap-10 px-10 py-8',
      )}
    >
      <span className="flex size-20 shrink-0 items-center justify-center">
        {isDark ? (
          <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
            <circle cx="10" cy="10" r="3.5" stroke="currentColor" strokeWidth="1.5" />
            <path
              d="M10 2.5V4M10 16V17.5M2.5 10H4M16 10H17.5M4.7 4.7L5.8 5.8M14.2 14.2L15.3 15.3M15.3 4.7L14.2 5.8M5.8 14.2L4.7 15.3"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
            <path
              d="M15.5 12.2A5.8 5.8 0 0 1 7.8 4.5a6.2 6.2 0 1 0 7.7 7.7Z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
      {!isCollapsed && <span className="truncate text-body-strong">{label}</span>}
    </button>
  );

  if (isCollapsed) {
    return <LeftBarTooltip content={label}>{button}</LeftBarTooltip>;
  }

  return button;
}

export function LeftBar() {
  const { t } = useLingui();
  const [isCollapsed, setIsCollapsed] = useState(readInitialCollapsed);

  const toggleCollapsed = () => {
    setIsCollapsed((previous) => {
      const next = !previous;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage restrictions.
      }
      return next;
    });
  };

  return (
    <LeftBarContext.Provider value={isCollapsed}>
      <aside
        className="flex h-full shrink-0 flex-col border-r border-r-gray-300 bg-gray-75 transition-all duration-150"
        style={{ width: isCollapsed ? 64 : 204 }}
      >
        <nav className="flex no-scrollbar flex-1 flex-col gap-2 overflow-y-auto px-8 pt-4 pb-8">
          <SectionLabel isCollapsed={isCollapsed}>
            <Trans>Library</Trans>
          </SectionLabel>
          <DemosLink />
          <DownloadsLink />

          <SectionLabel isCollapsed={isCollapsed}>
            <Trans>Analytics</Trans>
          </SectionLabel>
          <PinnedPlayerLink />
          <PlayersLink />
          <SearchLink />
          <BansLink />
          <AnalysesLink />

          {window.csdm.isWindows && (
            <div className="mt-12 border-t border-t-gray-300 pt-8">
              <SectionLabel isCollapsed={isCollapsed}>
                <Trans>Studio</Trans>
              </SectionLabel>
              <LeftBarLink
                icon={<ClipSelectIcon />}
                tooltip={<Trans>Clip selector</Trans>}
                url={RoutePath.StudioSelect}
              />
              <LeftBarLink
                icon={<RecordQueueIcon />}
                tooltip={<Trans>Recording queue</Trans>}
                url={RoutePath.Studio}
                end={true}
              />
              <LeftBarLink
                icon={<MediaLibraryIcon />}
                tooltip={<Trans>Media library</Trans>}
                url={RoutePath.StudioMedia}
              />
              <LeftBarLink
                icon={<EditorStationIcon />}
                tooltip={<Trans>Edit workstation</Trans>}
                url={RoutePath.StudioEditor}
              />
            </div>
          )}
        </nav>

        <div className="flex flex-col gap-2 border-t border-t-gray-300 p-8">
          <ThemeToggleButton isCollapsed={isCollapsed} />
          <SettingsButton />
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={isCollapsed ? t`Expand sidebar` : t`Collapse sidebar`}
            className={clsx(
              'flex w-full cursor-pointer items-center rounded-8 text-gray-600 transition-colors duration-85 hover:bg-gray-200/70 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-blue-600',
              isCollapsed ? 'justify-center p-10' : 'gap-10 px-10 py-8',
            )}
          >
            <span className="flex size-20 shrink-0 items-center justify-center">
              <CollapseIcon isCollapsed={isCollapsed} />
            </span>
            {!isCollapsed && (
              <span className="truncate text-caption">
                <Trans>Collapse sidebar</Trans>
              </span>
            )}
          </button>
        </div>
      </aside>
    </LeftBarContext.Provider>
  );
}
