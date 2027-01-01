import React, { useEffect, useState, type ReactNode } from 'react';
import ReactDOM from 'react-dom';
import clsx from 'clsx';
import { NavLink, useLocation } from 'react-router';
import { Trans, useLingui } from '@lingui/react/macro';
import { ThemeName } from 'csdm/common/types/theme-name';
import { buildPlayerPath, RoutePath } from 'csdm/ui/routes-paths';
import { useActivePlayerIdentity } from 'csdm/ui/hooks/use-active-player-identity';
import { useSettings } from 'csdm/ui/settings/use-settings';
import { useUpdateSettings } from 'csdm/ui/settings/use-update-settings';
import { useSettingsOverlay } from 'csdm/ui/settings/use-settings-overlay';
import { SettingsCategory } from 'csdm/ui/settings/settings-category';
import { useAppUpdate } from 'csdm/ui/hooks/use-app-update';
import { useAnalyses } from 'csdm/ui/analyses/use-analyses';
import { PendingDownloadsPopover } from 'csdm/ui/downloads/pending/pending-downloads-popover';
import { isAnalysisDoneStatus } from 'csdm/ui/analyses/analysis-status';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { SharedServerMessageName } from 'csdm/server/messages/shared-server-message-name';
import { usePinnedPlayerSteamId } from 'csdm/ui/settings/use-pinned-player-steamid';
import { isBlankString } from 'csdm/common/string/is-empty-string';
import { useContextMenu } from 'csdm/ui/components/context-menu/use-context-menu';
import { ContextMenu } from 'csdm/ui/components/context-menu/context-menu';
import { PinPlayerItem } from 'csdm/ui/components/context-menu/items/pin-player-item';
import { Tooltip } from 'csdm/ui/components/tooltip';
import { modifierKey } from 'csdm/ui/keyboard/keyboard-shortcut';
import { CogsIcon } from 'csdm/ui/icons/cogs-icon';
import { TITLE_BAR_NAV_SLOT_ID } from 'csdm/ui/title-bar/title-bar';

type PrimaryPillProps = {
  to: string;
  isActive: boolean;
  label: string;
  icon: ReactNode;
  badge?: number;
  badgeTone?: 'accent' | 'danger';
  onClick?: () => void;
};

function PrimaryPill({ to, isActive, label, icon, badge = 0, badgeTone = 'accent', onClick }: PrimaryPillProps) {
  return (
    <NavLink
      to={to}
      title={label}
      onClick={onClick}
      className={clsx(
        'relative inline-flex h-40 shrink-0 items-center justify-center gap-8 rounded-12 px-16 text-body font-medium no-underline transition-colors duration-85 no-drag max-xl:px-10 max-lg:size-32 max-lg:px-0',
        isActive
          ? 'bg-blue-500/15 font-semibold text-blue-700 dark:text-blue-400'
          : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900',
      )}
    >
      <svg
        className="size-20 shrink-0 fill-none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {icon}
      </svg>
      <span className="whitespace-nowrap max-lg:sr-only">{label}</span>
      {badge > 0 && (
        <span
          className={clsx(
            'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-4 text-[11px] font-semibold tabular-nums max-lg:absolute max-lg:-top-4 max-lg:-right-4',
            isActive
              ? 'bg-blue-700 text-white dark:bg-blue-400 dark:text-black'
              : badgeTone === 'danger'
                ? 'bg-red-500/20 text-red-400'
                : 'bg-blue-500/20 text-blue-400',
          )}
        >
          {badge}
        </span>
      )}
    </NavLink>
  );
}

type SecondaryPillProps = {
  to: string;
  label: ReactNode;
  end?: boolean;
  badge?: number;
  badgeTone?: 'accent' | 'danger';
};

function SecondaryPill({ to, label, end = true, badge = 0, badgeTone = 'accent' }: SecondaryPillProps) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        clsx(
          'inline-flex h-[34px] items-center gap-8 rounded-full px-16 text-caption font-medium no-underline transition-all duration-85 active:scale-[0.98]',
          isActive
            ? 'bg-gray-200 font-semibold text-gray-900'
            : 'bg-transparent text-gray-700 hover:bg-gray-100 hover:text-gray-900',
        )
      }
    >
      <span className="whitespace-nowrap">{label}</span>
      {badge > 0 && (
        <span
          className={clsx(
            'inline-flex h-16 min-w-16 items-center justify-center rounded-full px-4 text-[11px] font-semibold tabular-nums',
            badgeTone === 'danger' ? 'bg-red-500/20 text-red-400' : 'bg-blue-500/20 text-blue-400',
          )}
        >
          {badge}
        </span>
      )}
    </NavLink>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-16 shrink-0 fill-none" aria-hidden="true">
      <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M13.2 13.2L16.8 16.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function UserCircleIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-16 shrink-0" fill="none" aria-hidden="true">
      <circle cx="10" cy="7.2" r="3.1" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M4.5 16.2C5.4 13.6 7.4 12.2 10 12.2C12.6 12.2 14.6 13.6 15.5 16.2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ThemeToggleIcon({ isDark }: { isDark: boolean }) {
  if (isDark) {
    return (
      <svg viewBox="0 0 20 20" className="size-16 shrink-0" fill="none" aria-hidden="true">
        <circle cx="10" cy="10" r="3.4" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M10 2.6V4.2M10 15.8V17.4M2.6 10H4.2M15.8 10H17.4M4.8 4.8L5.9 5.9M14.1 14.1L15.2 15.2M15.2 4.8L14.1 5.9M5.9 14.1L4.8 15.2"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 20 20" className="size-16 shrink-0" fill="none" aria-hidden="true">
      <path
        d="M15.5 12.2A5.8 5.8 0 0 1 7.8 4.5a6.2 6.2 0 1 0 7.7 7.7Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TopNavigation() {
  const { t } = useLingui();
  const location = useLocation();
  const pathname = location.pathname;
  const settings = useSettings();
  const updateSettings = useUpdateSettings();
  const { openSettings, closeSettings } = useSettingsOverlay();
  const { hasRedDot, isDownloading } = useAppUpdate();
  const analyses = useAnalyses();
  const pinnedPlayerSteamId = usePinnedPlayerSteamId();
  const activeIdentity = useActivePlayerIdentity();
  const { showContextMenu } = useContextMenu();
  const client = useWebSocketClient();

  const portalTarget = document.getElementById(TITLE_BAR_NAV_SLOT_ID);

  const [{ count: newBanCount, lastPathname }, setBanData] = useState({
    count: 0,
    lastPathname: pathname,
  });

  useEffect(() => {
    const onNewBannedAccounts = (steamIds: string[]) => {
      setBanData((prevState) => ({ ...prevState, count: steamIds.length }));
    };

    client.on(SharedServerMessageName.NewBannedAccounts, onNewBannedAccounts);
    return () => {
      client.off(SharedServerMessageName.NewBannedAccounts, onNewBannedAccounts);
    };
  }, [client]);

  if (pathname !== lastPathname) {
    const shouldReset = lastPathname === RoutePath.Ban && pathname !== RoutePath.Ban;
    setBanData((prev) => ({
      count: shouldReset ? 0 : prev.count,
      lastPathname: pathname,
    }));
  }

  const pendingAnalysesCount = analyses.filter((analysis) => isAnalysisDoneStatus(analysis.status)).length;
  const isDark = settings.ui.theme === ThemeName.Dark;
  const shortcut = `${modifierKey}+,`;

  const isMatchesActive =
    pathname === '/' || pathname.startsWith(RoutePath.Demos) || pathname.startsWith(RoutePath.Matches);
  const isDownloadsActive = pathname.startsWith(RoutePath.Downloads);
  const isStudioActive = pathname.startsWith(RoutePath.Studio);
  const isAnalyticsActive =
    pathname.startsWith(RoutePath.PinnerPlayer) ||
    pathname.startsWith(RoutePath.Players) ||
    pathname.startsWith(RoutePath.Search) ||
    pathname.startsWith(RoutePath.Ban) ||
    pathname.startsWith(RoutePath.Analyses) ||
    pathname.startsWith(RoutePath.Teams);

  const isAnalyticsSubNavVisible =
    pathname === RoutePath.PinnerPlayer ||
    pathname === RoutePath.Players ||
    pathname === RoutePath.Search ||
    pathname === RoutePath.Ban ||
    pathname === RoutePath.Analyses;

  const isStudioSubNavVisible =
    window.csdm.isWindows &&
    (pathname === RoutePath.Studio || pathname === RoutePath.StudioSelect || pathname === RoutePath.StudioMedia);

  const analyticsBadgeCount = newBanCount > 0 ? newBanCount : pendingAnalysesCount;
  const analyticsBadgeTone = newBanCount > 0 ? 'danger' : 'accent';
  const analyticsDefaultTarget = RoutePath.Players;

  const toggleTheme = async () => {
    const nextTheme = isDark ? ThemeName.Light : ThemeName.Dark;
    document.documentElement.className = nextTheme === ThemeName.Dark ? 'dark' : '';
    await updateSettings({
      ui: {
        theme: nextTheme,
      },
    });
  };

  const onPinnedPlayerContextMenu = (event: React.MouseEvent<HTMLAnchorElement, MouseEvent>) => {
    if (isBlankString(pinnedPlayerSteamId)) {
      return;
    }

    showContextMenu(
      event.nativeEvent,
      <ContextMenu>
        <PinPlayerItem steamId={pinnedPlayerSteamId} />
      </ContextMenu>,
    );
  };

  const userProfileTarget = isBlankString(activeIdentity.steamId)
    ? RoutePath.PinnerPlayer
    : buildPlayerPath(activeIdentity.steamId);
  const userInitial = activeIdentity.name?.trim().charAt(0).toUpperCase() || '';

  const mainNavContent = (
    <>
      <nav className="flex min-w-0 items-center gap-4 no-drag max-md:gap-2" aria-label={t`Main navigation`}>
        <PrimaryPill
          to={RoutePath.Demos}
          isActive={isMatchesActive}
          icon={
            <>
              <rect x="3" y="4" width="18" height="16" rx="3" />
              <path d="M7 9h10M7 14h6" />
            </>
          }
          label={t({ message: 'Matches', context: 'Tooltip' })}
          onClick={closeSettings}
        />
        <PrimaryPill
          to={RoutePath.Downloads}
          isActive={isDownloadsActive}
          icon={<path d="M12 3v12m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />}
          label={t`Downloads`}
          onClick={closeSettings}
        />
        <PrimaryPill
          to={analyticsDefaultTarget}
          isActive={isAnalyticsActive}
          icon={<path d="M4 20h16M6 16v-5m6 5V4m6 12V8" />}
          label={t`Analytics`}
          badge={analyticsBadgeCount}
          badgeTone={analyticsBadgeTone}
          onClick={closeSettings}
        />
        {window.csdm.isWindows && (
          <PrimaryPill
            to={RoutePath.StudioSelect}
            isActive={isStudioActive}
            icon={
              <>
                <rect x="3" y="4" width="18" height="16" rx="3" />
                <path d="m10 9 5 3-5 3z" />
              </>
            }
            label={t`Studio`}
            onClick={closeSettings}
          />
        )}
      </nav>

      <div className="flex shrink-0 items-center gap-8 no-drag max-lg:gap-4 max-md:gap-2">
        <NavLink
          to={RoutePath.Search}
          title={t({ message: 'Search', context: 'Tooltip' })}
          onClick={closeSettings}
          className={({ isActive }) =>
            clsx(
              'inline-flex h-[38px] items-center justify-center gap-8 rounded-full px-16 text-caption font-medium no-underline transition-all duration-85 active:scale-[0.98] max-xl:size-32 max-xl:px-0',
              isActive
                ? 'bg-gray-200 font-semibold text-gray-900'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200 hover:text-gray-900',
            )
          }
        >
          <SearchIcon />
          <span className="whitespace-nowrap max-xl:sr-only">
            <Trans context="Tooltip">Search</Trans>
          </span>
        </NavLink>

        <PendingDownloadsPopover />

        <Tooltip
          content={isDark ? <Trans>Light mode</Trans> : <Trans>Dark mode</Trans>}
          placement="bottom"
          delay={150}
          renderInPortal={true}
        >
          <button
            type="button"
            onClick={() => void toggleTheme()}
            aria-label={isDark ? t`Light mode` : t`Dark mode`}
            className="inline-flex size-[38px] cursor-pointer items-center justify-center rounded-full bg-gray-100 text-gray-700 transition-all duration-85 hover:bg-gray-200 hover:text-gray-900 active:scale-[0.98] max-xl:size-32"
          >
            <ThemeToggleIcon isDark={isDark} />
          </button>
        </Tooltip>

        <Tooltip content={<Trans>Settings ({shortcut})</Trans>} placement="bottom" delay={150} renderInPortal={true}>
          <button
            type="button"
            onClick={() => openSettings(hasRedDot || isDownloading ? SettingsCategory.About : undefined)}
            aria-label={t`Settings`}
            className="relative inline-flex size-[38px] cursor-pointer items-center justify-center rounded-full bg-gray-100 text-gray-700 transition-all duration-85 hover:bg-gray-200 hover:text-gray-900 active:scale-[0.98] max-xl:size-32"
          >
            <CogsIcon className="size-16" />
            {(hasRedDot || isDownloading) && (
              <span
                className={clsx(
                  'pointer-events-none absolute top-2 right-2 size-8 rounded-full ring-2 ring-gray-50',
                  hasRedDot ? 'bg-red-500' : 'bg-blue-500',
                )}
                aria-hidden="true"
              />
            )}
          </button>
        </Tooltip>

        <Tooltip
          content={activeIdentity.name ? <span>{activeIdentity.name}</span> : <Trans context="Nav">Me</Trans>}
          placement="bottom"
          delay={150}
          renderInPortal={true}
        >
          <NavLink
            to={userProfileTarget}
            onClick={closeSettings}
            onContextMenu={onPinnedPlayerContextMenu}
            className={({ isActive }) =>
              clsx(
                'inline-flex h-[38px] items-center justify-center gap-8 rounded-full pr-16 pl-8 text-caption font-medium no-underline transition-all duration-85 active:scale-[0.98] max-xl:size-32 max-xl:px-0',
                isActive
                  ? 'bg-gray-200 font-semibold text-gray-900'
                  : 'bg-gray-100 text-gray-800 hover:bg-gray-200 hover:text-gray-900',
              )
            }
          >
            {activeIdentity.avatarUrl ? (
              <img
                src={activeIdentity.avatarUrl}
                alt={activeIdentity.name ?? ''}
                className="size-28 shrink-0 rounded-full object-cover"
              />
            ) : userInitial ? (
              <span className="flex size-28 shrink-0 items-center justify-center rounded-full bg-blue-500/20 text-caption font-semibold text-blue-400">
                {userInitial}
              </span>
            ) : (
              <span className="flex size-28 shrink-0 items-center justify-center rounded-full bg-gray-200 text-gray-700">
                <UserCircleIcon />
              </span>
            )}
            <span className="max-w-[132px] truncate whitespace-nowrap max-xl:sr-only">
              {activeIdentity.name ?? <Trans context="Nav">Me</Trans>}
            </span>
          </NavLink>
        </Tooltip>
      </div>
    </>
  );

  return (
    <>
      {portalTarget && ReactDOM.createPortal(mainNavContent, portalTarget)}

      {isAnalyticsSubNavVisible && (
        <div className="shrink-0 bg-gray-50 px-24 pt-8 pb-4">
          <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center gap-8">
            <div className="inline-flex flex-wrap items-center gap-4 rounded-full bg-gray-75 p-4">
              <SecondaryPill to={userProfileTarget} label={<Trans context="Nav">Me</Trans>} />
              <SecondaryPill to={RoutePath.Players} label={<Trans context="Tooltip">Players</Trans>} />
              <SecondaryPill to={RoutePath.Search} label={<Trans context="Tooltip">Search</Trans>} />
              <SecondaryPill
                to={RoutePath.Ban}
                label={<Trans context="Tooltip">VAC bans</Trans>}
                badge={newBanCount}
                badgeTone="danger"
              />
              {pendingAnalysesCount > 0 && (
                <SecondaryPill
                  to={RoutePath.Analyses}
                  label={<Trans context="Tooltip">Analyses</Trans>}
                  badge={pendingAnalysesCount}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {isStudioSubNavVisible && (
        <div className="shrink-0 bg-gray-50 px-24 pt-8 pb-4">
          <div className="mx-auto flex w-full max-w-[1480px] flex-wrap items-center gap-8">
            <div className="inline-flex flex-wrap items-center gap-4 rounded-full bg-gray-75 p-4">
              <SecondaryPill to={RoutePath.StudioSelect} label={<Trans>Clip selector</Trans>} />
              <SecondaryPill to={RoutePath.Studio} label={<Trans>Recording queue</Trans>} />
              <SecondaryPill to={RoutePath.StudioMedia} label={<Trans>Media library</Trans>} />
              <SecondaryPill to={RoutePath.StudioEditor} label={<Trans>Edit workstation</Trans>} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
