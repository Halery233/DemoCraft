import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import clsx from 'clsx';
import { Trans, useLingui } from '@lingui/react/macro';
import { matchSearchTerms } from './match-overview-utils';
import { Status } from 'csdm/common/types/status';
import type { Demo } from 'csdm/common/types/demo';
import type { MatchTable } from 'csdm/common/types/match-table';
import { AnalysisStatus } from 'csdm/common/types/analysis-status';
import { DownloadStatus } from 'csdm/common/types/download-status';
import { ErrorCode } from 'csdm/common/error-code';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { useDispatch } from 'csdm/ui/store/use-dispatch';
import { useShowToast } from 'csdm/ui/components/toasts/use-show-toast';
import { downloadDemoSuccess } from 'csdm/ui/downloads/downloads-actions';
import { matchSelected as valveMatchSelected } from 'csdm/ui/downloads/valve/valve-actions';
import { matchSelected as faceitMatchSelected } from 'csdm/ui/downloads/faceit/faceit-actions';
import { matchSelected as fiveEPlayMatchSelected } from 'csdm/ui/downloads/five-eplay/5eplay-actions';
import { useDemosStatus } from './use-demos-status';
import { useDemosState } from './use-demos-state';
import { useDemosTable } from './table/use-demos-table';
import { LoadingDemosMessage } from './table/loading-demos-message';
import { NoDemos } from './table/no-demos';
import { Message } from 'csdm/ui/components/message';
import { useFolders } from 'csdm/ui/settings/folders/use-folders';
import { CenteredContent } from 'csdm/ui/components/content';
import { AddFolderButton } from 'csdm/ui/settings/folders/add-folder-button';
import { useMatches } from 'csdm/ui/matches/use-matches';
import { useMatchesStatus } from 'csdm/ui/matches/use-matches-status';
import { useFetchMatches } from 'csdm/ui/matches/use-fetch-matches';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';
import { useFormatDate } from 'csdm/ui/hooks/use-format-date';
import { useSecondsToFormattedMinutes } from 'csdm/ui/hooks/use-seconds-to-formatted-minutes';
import { useGetDemoAnalysisStatus } from 'csdm/ui/analyses/use-get-demo-analysis-status';
import { useNavigateToDemo } from 'csdm/ui/hooks/use-navigate-to-demo';
import { useNavigateToMatch } from 'csdm/ui/hooks/use-navigate-to-match';
import { useProcessDemosToAnalyze } from 'csdm/ui/hooks/use-process-demos-to-analyze';
import { isCounterStrikeStartable, useCounterStrike } from 'csdm/ui/hooks/use-counter-strike';
import { CounterStrikeRunningDialog } from 'csdm/ui/components/dialogs/counter-strike-running-dialog';
import { useDialog } from 'csdm/ui/components/dialogs/use-dialog';
import { getTeamScoreClassName } from 'csdm/ui/styles/get-team-score-class-name';
import { useTags } from 'csdm/ui/tags/use-tags';
import { TagIcon } from 'csdm/ui/icons/tag-icon';
import { ChecksumsTagsDialog } from 'csdm/ui/dialogs/checksums-tags-dialog';
import { useContextMenu } from 'csdm/ui/components/context-menu/use-context-menu';
import { DemoContextMenu } from './table/demo-context-menu';
import { RefreshDemosButton } from 'csdm/ui/demos/action-bar/refresh-demos-button';
import { AnalyzeNotaAnalyzedDemosButton } from './action-bar/analyze-not-analyzed-demos-button';
import { CurrentFolderSelect } from './current-folder-select';
import { DemosMapPerformanceCard, DemosOverviewBento, type PlayerMatchOutcome } from './demos-overview-bento';
import {
  useCrossPlatformOverview,
  type CrossPlatformMatchItem,
  type OriginFilter,
  type PlatformFilter,
} from './use-cross-platform-overview';

const RECENT_LIMIT = 6;

function OutcomePill({
  outcome,
  isAnalyzed,
  isAnalyzing,
}: {
  outcome: PlayerMatchOutcome;
  isAnalyzed: boolean;
  isAnalyzing: boolean;
}) {
  if (isAnalyzing) {
    return (
      <span className="inline-flex items-center rounded-6 bg-blue-500/10 px-8 py-4 text-caption font-medium text-blue-700 dark:text-blue-400">
        <Trans>Analyzing…</Trans>
      </span>
    );
  }
  if (outcome === 'win') {
    return (
      <span className="inline-flex items-center rounded-6 bg-green-500/10 px-8 py-4 text-caption font-medium text-green-700 dark:text-green-400">
        <Trans>Victory</Trans>
      </span>
    );
  }
  if (outcome === 'loss') {
    return (
      <span className="inline-flex items-center rounded-6 bg-red-500/10 px-8 py-4 text-caption font-medium text-red-700 dark:text-red-400">
        <Trans>Defeat</Trans>
      </span>
    );
  }
  if (outcome === 'tie') {
    return (
      <span className="inline-flex items-center rounded-6 bg-blue-500/10 px-8 py-4 text-caption font-medium text-blue-700 dark:text-blue-400">
        <Trans>Tied</Trans>
      </span>
    );
  }
  if (isAnalyzed) {
    return (
      <span className="inline-flex items-center gap-4 text-caption text-gray-700">
        <span className="size-[6px] rounded-full bg-green-500" aria-hidden="true" />
        <Trans>Analyzed</Trans>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-4 text-caption text-gray-700">
      <span className="size-[6px] rounded-full bg-gray-500" aria-hidden="true" />
      <Trans>Not analyzed</Trans>
    </span>
  );
}

function MultiKillBadge({ maxMultiKill }: { maxMultiKill: 0 | 3 | 4 | 5 }) {
  if (maxMultiKill === 5) {
    return (
      <span className="rounded-full bg-orange-500/15 px-8 py-2 text-caption font-semibold text-orange-400 tabular-nums">
        5K
      </span>
    );
  }
  if (maxMultiKill === 4) {
    return (
      <span className="rounded-full bg-blue-500/15 px-8 py-2 text-caption font-semibold text-blue-700 tabular-nums dark:text-blue-400">
        4K
      </span>
    );
  }
  if (maxMultiKill === 3) {
    return (
      <span className="rounded-full bg-gray-200 px-8 py-2 text-caption font-medium text-gray-800 tabular-nums">3K</span>
    );
  }
  return null;
}

type Props = {
  showAllMatches: boolean;
  mapFilter?: string;
  onOpenAllMatches: (mapName?: string) => void;
  onBackToOverview: () => void;
  onClearMapFilter: () => void;
};

export function DemosCardGrid({
  showAllMatches,
  mapFilter,
  onOpenAllMatches,
  onBackToOverview,
  onClearMapFilter,
}: Props) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const client = useWebSocketClient();
  const dispatch = useDispatch();
  const showToast = useShowToast();
  const status = useDemosStatus();
  const { progress } = useDemosState();
  const table = useDemosTable();
  const folders = useFolders();
  const matches = useMatches();
  const matchesStatus = useMatchesStatus();
  const fetchMatches = useFetchMatches();
  const allTags = useTags();
  const tagById = useMemo(() => new Map(allTags.map((tag) => [tag.id, tag])), [allTags]);
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all');
  const [originFilter, setOriginFilter] = useState<OriginFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (matchesStatus === Status.Idle) {
      void fetchMatches();
    }
  }, [matchesStatus, fetchMatches]);

  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const formatDate = useFormatDate();
  const secondsToFormattedMinutes = useSecondsToFormattedMinutes();
  const getDemoAnalysisStatus = useGetDemoAnalysisStatus();
  const navigateToDemo = useNavigateToDemo();
  const navigateToMatch = useNavigateToMatch();
  const processDemosToAnalyze = useProcessDemosToAnalyze();
  const { watchDemo, isKillCsRequired } = useCounterStrike();
  const { showDialog } = useDialog();
  const { showContextMenu } = useContextMenu();

  const matchByChecksum = useMemo(() => {
    const map = new Map<string, MatchTable>();
    for (const match of matches) {
      map.set(match.checksum, match);
    }
    return map;
  }, [matches]);

  const sortedDemos = useMemo(
    () =>
      table.isReady() ? table.getRows().toSorted((a: Demo, b: Demo) => Date.parse(b.date) - Date.parse(a.date)) : [],
    [table],
  );
  const overview = useCrossPlatformOverview(matches, sortedDemos, platformFilter);
  const demoByChecksum = useMemo(() => new Map(sortedDemos.map((demo) => [demo.checksum, demo])), [sortedDemos]);
  const siblingDemoPaths = useMemo(() => sortedDemos.map((demo) => demo.filePath), [sortedDemos]);
  const indexedItems = useMemo(() => {
    const scoped = showAllMatches ? overview.allItems : overview.items.slice(0, RECENT_LIMIT);
    return scoped.map((item) => {
      const demo = item.checksum ? demoByChecksum.get(item.checksum) : undefined;
      const match = item.checksum ? matchByChecksum.get(item.checksum) : undefined;
      const cardTagIds = match?.tagIds ?? demo?.tagIds ?? [];
      const visibleTags = cardTagIds.flatMap((id) => {
        const tag = tagById.get(id);
        if (!tag) return [];
        const name = tag.name === 'To watch' ? t`To watch` : tag.name === 'Watched' ? t`Watched` : tag.name;
        return [{ ...tag, name }];
      });
      const date = formatDate(item.date);
      const platformLabel = item.platform === 'other' ? t`Other` : item.platform;
      const terms = showAllMatches
        ? [
            item.mapName,
            platformLabel,
            date,
            demo?.name,
            match?.name,
            item.maxMultiKill ? `${item.maxMultiKill}K` : '',
            item.myScore !== undefined && item.enemyScore !== undefined ? `${item.myScore}:${item.enemyScore}` : '',
            ...visibleTags.map((tag) => tag.name),
          ]
            .join(' ')
            .toLowerCase()
        : '';
      return { item, date, platformLabel, cardTagIds, visibleTags, terms };
    });
  }, [overview.allItems, overview.items, showAllMatches, demoByChecksum, matchByChecksum, formatDate, tagById, t]);

  if (status === Status.Idle || status === Status.Loading || !table.isReady()) {
    return <LoadingDemosMessage progress={progress} />;
  }

  if (folders.length === 0 && overview.platformCounts.all === 0) {
    return (
      <CenteredContent>
        <div className="flex flex-col gap-y-8">
          <Message message={<Trans>No folders found.</Trans>} />
          <div className="flex justify-center">
            <AddFolderButton />
          </div>
        </div>
      </CenteredContent>
    );
  }

  if (status === Status.Error) {
    return <Message message={<Trans>An error occurred.</Trans>} />;
  }

  if (sortedDemos.length === 0 && overview.platformCounts.all === 0) {
    return (
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="mx-auto flex w-full max-w-match-table items-center justify-between gap-12 px-24 pt-16 pb-8">
          <CurrentFolderSelect />
          <RefreshDemosButton />
        </div>
        <NoDemos />
      </div>
    );
  }

  const onWatchClick = async (event: React.MouseEvent, demo: Demo) => {
    event.stopPropagation();
    const startWatch = async () => {
      await watchDemo({ demoPath: demo.filePath });
    };
    const shouldKillCs = await isKillCsRequired();
    if (shouldKillCs) {
      showDialog(<CounterStrikeRunningDialog onConfirmClick={startWatch} />);
    } else {
      await startWatch();
    }
  };

  const onQuickDownload = async (event: React.MouseEvent, item: CrossPlatformMatchItem) => {
    event.stopPropagation();
    const download = item.downloadPayload;
    if (!download) {
      return;
    }
    try {
      await client.send({
        name: RendererClientMessageName.AddDownload,
        payload: download,
      });
      showToast({
        id: `quick-download-${download.matchId}`,
        content: <Trans>Added to pending downloads</Trans>,
        type: 'info',
      });
    } catch (error) {
      if (error === ErrorCode.MatchAlreadyDownloaded) {
        dispatch(downloadDemoSuccess({ download, demoChecksum: '' }));
        showToast({
          id: 'download-demos-error',
          content: <Trans>This match is already in your downloads folder.</Trans>,
          type: 'info',
        });
        return;
      }

      let errorMessage: ReactNode;
      switch (error) {
        case ErrorCode.DownloadFolderNotDefined:
          errorMessage = <Trans>A download folder is required. You can change it from settings.</Trans>;
          break;
        case ErrorCode.DownloadFolderNotExists:
          errorMessage = <Trans>The download folder doesn't exist, please change it from the settings.</Trans>;
          break;
        case ErrorCode.MatchAlreadyInDownloadQueue:
          errorMessage = <Trans>This match is already in pending downloads.</Trans>;
          break;
        case ErrorCode.DemoLinkExpired:
          errorMessage = <Trans>The download link has expired.</Trans>;
          break;
        default:
          errorMessage = <Trans>An error occurred.</Trans>;
      }

      showToast({
        id: 'download-demos-error',
        content: errorMessage,
        type: 'error',
      });
    }
  };

  const onOpenCloudMatch = (item: CrossPlatformMatchItem) => {
    if (item.cloudMatchId) {
      if (item.platform === 'Valve') {
        dispatch(valveMatchSelected({ matchId: item.cloudMatchId }));
      } else if (item.platform === 'FACEIT') {
        dispatch(faceitMatchSelected({ matchId: item.cloudMatchId }));
      } else if (item.platform === '5EPlay') {
        dispatch(fiveEPlayMatchSelected({ matchId: item.cloudMatchId }));
      }
    }
    if (item.downloadRoute) {
      void navigate(item.downloadRoute);
    }
  };

  const openItem = (item: CrossPlatformMatchItem) => {
    if (
      item.checksum &&
      (item.origin === 'analyzed' || getDemoAnalysisStatus(item.checksum) === AnalysisStatus.InsertSuccess)
    ) {
      void navigateToMatch(item.checksum);
    } else if (item.origin !== 'cloud' && item.demoFilePath) {
      void navigateToDemo(item.demoFilePath);
    } else {
      onOpenCloudMatch(item);
    }
  };

  const renderMatchRow = (
    { item, date, platformLabel, cardTagIds, visibleTags }: (typeof indexedItems)[number],
    showTagsColumn: boolean,
  ) => {
    const localDemo = item.checksum ? demoByChecksum.get(item.checksum) : undefined;
    const analysisStatus = item.checksum ? getDemoAnalysisStatus(item.checksum) : undefined;
    const isAnalyzed = item.origin === 'analyzed' || analysisStatus === AnalysisStatus.InsertSuccess;
    const isAnalyzing =
      analysisStatus === AnalysisStatus.Pending ||
      analysisStatus === AnalysisStatus.Analyzing ||
      analysisStatus === AnalysisStatus.AnalyzeSuccess ||
      analysisStatus === AnalysisStatus.Inserting;
    const canWatch = localDemo ? isCounterStrikeStartable(localDemo.game) : false;
    const isCloud = item.origin === 'cloud';
    const activeRatingVal = item.rating2?.toFixed(2);
    const itemAdrVal = item.adr !== undefined && item.adr > 0 ? item.adr.toFixed(1) : undefined;
    const itemKdVal = item.kd !== undefined ? item.kd.toFixed(2) : undefined;

    const canDownloadCloud =
      isCloud &&
      item.downloadPayload !== undefined &&
      (item.downloadStatus === DownloadStatus.NotDownloaded ||
        item.downloadStatus === DownloadStatus.Error ||
        item.downloadStatus === DownloadStatus.Corrupted);
    const isDownloadingCloud = isCloud && item.downloadStatus === DownloadStatus.Downloading;
    const isExpiredCloud = isCloud && item.downloadStatus === DownloadStatus.Expired;

    const onOpenRow = () => openItem(item);

    return (
      <div
        key={item.id}
        role="button"
        tabIndex={0}
        onClick={onOpenRow}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onOpenRow();
          }
        }}
        onContextMenu={(event) => {
          if (!localDemo) return;
          event.preventDefault();
          event.stopPropagation();
          showContextMenu(
            event.nativeEvent,
            <DemoContextMenu
              demos={[{ ...localDemo, tagIds: cardTagIds }]}
              onCommentClick={() => void navigateToDemo(localDemo.filePath)}
              siblingDemoPaths={siblingDemoPaths}
            />,
          );
        }}
        className="group grid cursor-pointer grid-cols-[auto_1fr_auto] items-center gap-8 rounded-8 px-8 py-10 transition-colors duration-85 hover:bg-gray-100 focus-visible:outline-blue-500 md:grid-cols-12 md:gap-12"
      >
        <div
          className={clsx(
            'col-span-full flex min-w-0 items-center gap-12',
            showTagsColumn ? 'md:col-span-5 lg:col-span-4' : 'md:col-span-5',
          )}
        >
          <img
            src={getMapThumbnailSrc(item.mapName, item.game)}
            alt=""
            loading="lazy"
            className="aspect-video h-40 shrink-0 rounded-8 object-cover md:max-lg:h-32"
          />
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex items-center gap-4">
              <span title={item.mapName} className="truncate text-body-strong text-gray-900">
                {item.mapName}
              </span>
              <span className="inline-flex shrink-0 items-center rounded-full bg-gray-100 px-8 py-2 text-caption text-gray-700">
                {platformLabel}
              </span>
              {isCloud && (
                <span className="inline-flex shrink-0 items-center rounded-full bg-blue-500/12 px-8 py-2 text-caption text-blue-700 dark:text-blue-400">
                  <Trans>Cloud</Trans>
                </span>
              )}
            </div>
            {showTagsColumn && visibleTags.length > 0 && (
              <span className="hidden truncate text-caption text-gray-700 md:max-lg:block">
                {visibleTags.map((tag) => tag.name).join(' · ')}
              </span>
            )}
            <div className="flex items-center gap-4 text-caption whitespace-nowrap text-gray-700 tabular-nums">
              <span className="truncate" title={date}>
                {date}
              </span>
              {item.durationSeconds > 0 && (
                <>
                  <span>·</span>
                  <span>{secondsToFormattedMinutes(item.durationSeconds, 'short')}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 tabular-nums max-lg:gap-2 md:col-span-1">
          {item.myScore !== undefined && item.enemyScore !== undefined ? (
            <>
              <span
                className={clsx(
                  'text-body-strong',
                  item.outcome === 'win'
                    ? 'text-green-700 dark:text-green-400'
                    : item.outcome === 'loss'
                      ? 'text-red-700 dark:text-red-400'
                      : item.outcome === 'tie'
                        ? 'text-blue-700 dark:text-blue-400'
                        : getTeamScoreClassName(item.myScore, item.enemyScore),
                )}
              >
                {item.myScore}
              </span>
              <span className="text-caption text-gray-500">:</span>
              <span
                className={clsx(
                  'text-body-strong',
                  item.outcome !== 'unknown' ? 'text-gray-700' : getTeamScoreClassName(item.enemyScore, item.myScore),
                )}
              >
                {item.enemyScore}
              </span>
            </>
          ) : (
            <span className="text-caption text-gray-500">-</span>
          )}
        </div>

        <div className="flex items-center gap-8 whitespace-nowrap tabular-nums md:col-span-3">
          <div className="flex flex-col">
            {item.kills !== undefined && item.deaths !== undefined ? (
              <span className="text-body-strong text-gray-900">
                {item.kills} / {item.assists ?? 0} / {item.deaths}
              </span>
            ) : activeRatingVal ? (
              <span className="text-body-strong text-gray-900">{t`Rating ${activeRatingVal}`}</span>
            ) : (
              <span className="text-caption text-gray-500">-</span>
            )}
            <span className="text-caption text-gray-700">
              {itemAdrVal ? t`ADR ${itemAdrVal}` : itemKdVal ? t`K/D ${itemKdVal}` : ''}
            </span>
          </div>
          <MultiKillBadge maxMultiKill={item.maxMultiKill} />
        </div>

        {showTagsColumn && (
          <div className="col-span-full flex min-w-0 items-center gap-4 overflow-hidden empty:hidden md:hidden lg:col-span-1 lg:flex lg:empty:flex">
            {visibleTags.slice(0, 1).map((tag) => {
              return (
                <span
                  key={tag.id}
                  className="inline-flex max-w-full items-center gap-4 rounded-full bg-gray-100 px-8 py-2 text-caption text-gray-800"
                >
                  <span className="size-[6px] shrink-0 rounded-full" style={{ backgroundColor: tag.color }} />
                  <span className="truncate">{tag.name}</span>
                </span>
              );
            })}
            {visibleTags.length > 1 && (
              <span className="shrink-0 text-caption text-gray-700 tabular-nums">+{visibleTags.length - 1}</span>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-4 whitespace-nowrap max-md:col-start-3 max-md:row-start-2 md:col-span-3 md:max-lg:[&_button]:px-4">
          {localDemo ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                title={t`Tags`}
                aria-label={t`Tags`}
                onClick={(event) => {
                  event.stopPropagation();
                  showDialog(<ChecksumsTagsDialog checksums={[localDemo.checksum]} defaultTagIds={cardTagIds} />);
                }}
                className="flex size-28 cursor-pointer items-center justify-center rounded-6 text-gray-700 transition-colors hover:bg-gray-200 hover:text-gray-900"
              >
                <TagIcon className="size-16" />
              </button>
              {canWatch && (
                <button
                  type="button"
                  title={t`Watch`}
                  aria-label={t`Watch`}
                  onClick={(event) => void onWatchClick(event, localDemo)}
                  className="flex size-28 cursor-pointer items-center justify-center rounded-6 text-gray-700 transition-colors hover:bg-gray-200 hover:text-gray-900"
                >
                  <svg viewBox="0 0 16 16" className="size-16" fill="currentColor" aria-hidden="true">
                    <path d="M4 2.8L13.2 8L4 13.2V2.8Z" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                title={t`Reveal in explorer`}
                aria-label={t`Reveal in explorer`}
                onClick={(event) => {
                  event.stopPropagation();
                  window.csdm.browseToFile(localDemo.filePath);
                }}
                className="flex size-28 cursor-pointer items-center justify-center rounded-6 text-gray-700 transition-colors hover:bg-gray-200 hover:text-gray-900"
              >
                <svg viewBox="0 0 16 16" className="size-16" fill="none" aria-hidden="true">
                  <path
                    d="M2.5 4.5C2.5 3.9 2.9 3.5 3.5 3.5H6.3L7.5 4.8H12.5C13.1 4.8 13.5 5.2 13.5 5.8V11.5C13.5 12.1 13.1 12.5 12.5 12.5H3.5C2.9 12.5 2.5 12.1 2.5 11.5V4.5Z"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  />
                </svg>
              </button>
            </div>
          ) : isDownloadingCloud ? (
            <span className="rounded-full bg-blue-500/15 px-10 py-4 text-caption font-medium text-blue-700 dark:text-blue-400">
              <Trans>Downloading…</Trans>
            </span>
          ) : canDownloadCloud ? (
            <button
              type="button"
              onClick={(event) => void onQuickDownload(event, item)}
              aria-label={t({ message: 'Download', context: 'Button' })}
              title={t({ message: 'Download', context: 'Button' })}
              className="inline-flex size-28 cursor-pointer items-center justify-center rounded-6 text-blue-700 transition-colors hover:bg-blue-500/15 dark:text-blue-400"
            >
              <svg viewBox="0 0 16 16" className="size-16" fill="none" aria-hidden="true">
                <path
                  d="M8 2.8V10M8 10L5.2 7.2M8 10L10.8 7.2M3.2 12.5H12.8"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          ) : isExpiredCloud ? (
            <span className="text-caption text-gray-500">
              <Trans>Expired</Trans>
            </span>
          ) : null}

          {localDemo && !isAnalyzed && !isAnalyzing ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                void processDemosToAnalyze([localDemo]);
              }}
              className="flex h-30 cursor-pointer items-center rounded-6 bg-blue-500/15 px-8 text-caption font-medium text-blue-700 transition-colors duration-85 hover:bg-blue-500/25 dark:text-blue-400"
            >
              <Trans context="Button">Analyze</Trans>
            </button>
          ) : (
            <OutcomePill outcome={item.outcome} isAnalyzed={!isCloud && isAnalyzed} isAnalyzing={isAnalyzing} />
          )}
        </div>
      </div>
    );
  };

  const query = searchQuery.trim();
  const matchesSearch = matchSearchTerms(query);
  const scopedRows = showAllMatches
    ? indexedItems.filter(({ item, terms }) => (!mapFilter || item.mapName === mapFilter) && matchesSearch(terms))
    : [];
  const originRows =
    originFilter === 'all'
      ? scopedRows
      : scopedRows.filter(({ item }) => (item.origin === 'cloud') === (originFilter === 'cloud'));
  const counts = showAllMatches
    ? {
        all: originRows.length,
        Valve: originRows.filter(({ item }) => item.platform === 'Valve').length,
        FACEIT: originRows.filter(({ item }) => item.platform === 'FACEIT').length,
        '5EPlay': originRows.filter(({ item }) => item.platform === '5EPlay').length,
      }
    : overview.platformCounts;
  const platformOptions: Array<{ id: PlatformFilter; label: React.ReactNode; count: number }> = [
    { id: 'all', label: <Trans>All</Trans>, count: counts.all },
    { id: 'Valve', label: 'Valve', count: counts.Valve },
    { id: 'FACEIT', label: 'FACEIT', count: counts.FACEIT },
    { id: '5EPlay', label: '5EPlay', count: counts['5EPlay'] },
  ];

  const platformPicker = (
    <div className="inline-flex flex-wrap items-center gap-2 rounded-12 border border-gray-300/60 bg-gray-75 p-4">
      {platformOptions
        .filter((opt) => opt.id === 'all' || overview.platformCounts[opt.id] > 0 || opt.id === platformFilter)
        .map((opt) => (
          <button
            key={opt.id}
            type="button"
            aria-pressed={platformFilter === opt.id}
            onClick={() => setPlatformFilter(opt.id)}
            className="flex cursor-pointer items-center gap-4 rounded-8 px-10 py-4 text-caption font-medium text-gray-700 transition-colors hover:text-gray-900 aria-pressed:bg-blue-500/15 aria-pressed:text-blue-700 dark:aria-pressed:text-blue-400"
          >
            {opt.label}
            <span className="tabular-nums">{opt.count}</span>
          </button>
        ))}
    </div>
  );

  const openList = (mapName?: string) => {
    setOriginFilter('all');
    setSearchQuery('');
    onOpenAllMatches(mapName);
  };

  if (showAllMatches) {
    const mapScoped =
      platformFilter === 'all' ? scopedRows : scopedRows.filter(({ item }) => item.platform === platformFilter);
    const allCountInScope = mapScoped.length;
    const localCountInScope = mapScoped.filter(({ item }) => item.origin !== 'cloud').length;
    const cloudCountInScope = allCountInScope - localCountInScope;
    const filteredAllItems =
      originFilter === 'all'
        ? mapScoped
        : mapScoped.filter(({ item }) => (item.origin === 'cloud') === (originFilter === 'cloud'));
    const filteredCount = filteredAllItems.length;
    const hasFilters = query || mapFilter || originFilter !== 'all' || platformFilter !== 'all';

    return (
      <div key="list" className="flex-1 scrollbar-stable overflow-y-auto px-24 py-16 max-md:px-12">
        <div className="mx-auto flex w-full max-w-match-table flex-col gap-16">
          <header className="flex flex-wrap items-center justify-between gap-12">
            <div className="flex items-center gap-12">
              <button
                type="button"
                onClick={onBackToOverview}
                className="inline-flex h-32 cursor-pointer items-center gap-4 rounded-8 bg-gray-100 px-12 text-caption font-medium text-gray-800 transition-colors hover:bg-gray-200 hover:text-gray-900"
              >
                <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
                  <path
                    d="M12.5 5L7.5 10L12.5 15"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <Trans>Overview</Trans>
              </button>

              <h1 className="text-subtitle text-gray-900">
                <Trans>All matches</Trans>
              </h1>
              <span role="status" className="text-caption text-gray-700 tabular-nums">
                <Trans>{filteredCount} matches</Trans>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-8">
              <CurrentFolderSelect />
              <AnalyzeNotaAnalyzedDemosButton />
              <RefreshDemosButton />
            </div>
          </header>
          <section className="rounded-16 border border-gray-300/60 bg-gray-75 p-16 max-md:p-8">
            <div className="sticky top-0 z-10 mb-8 flex flex-wrap items-center gap-8 border-b border-gray-300/60 bg-gray-75 py-12">
              <div className="inline-flex flex-wrap items-center gap-2 rounded-12 bg-gray-100 p-4">
                {(
                  [
                    { id: 'all', label: <Trans>All ({allCountInScope})</Trans> },
                    { id: 'local', label: <Trans>Downloaded ({localCountInScope})</Trans> },
                    { id: 'cloud', label: <Trans>Cloud only ({cloudCountInScope})</Trans> },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={originFilter === opt.id}
                    onClick={() => setOriginFilter(opt.id)}
                    className="cursor-pointer rounded-8 px-10 py-4 text-caption font-medium text-gray-700 tabular-nums transition-colors hover:text-gray-900 aria-pressed:bg-gray-75 aria-pressed:text-gray-900 aria-pressed:shadow-xs dark:aria-pressed:bg-gray-300"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {platformPicker}
              {mapFilter && (
                <button
                  type="button"
                  onClick={onClearMapFilter}
                  className="inline-flex h-32 cursor-pointer items-center gap-8 rounded-full bg-blue-500/15 px-12 text-caption font-medium text-blue-700 transition-colors hover:bg-blue-500/25 dark:text-blue-400"
                >
                  <span>{mapFilter}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              <label className="ml-auto flex h-32 w-match-search min-w-0 items-center gap-8 rounded-8 border border-gray-300 bg-gray-50 px-8 text-gray-700 focus-within:border-blue-500">
                <svg
                  className="size-16 shrink-0 fill-none"
                  viewBox="0 0 20 20"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  aria-hidden="true"
                >
                  <circle cx="8.5" cy="8.5" r="5.5" />
                  <path d="m13 13 4 4" strokeLinecap="round" />
                </svg>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t`Filter map or platform…`}
                  aria-label={t`Filter map or platform…`}
                  className="min-w-0 flex-1 bg-transparent text-caption text-gray-900 outline-hidden placeholder:text-gray-700"
                />
              </label>
              <button
                type="button"
                disabled={!hasFilters}
                onClick={() => {
                  setSearchQuery('');
                  setPlatformFilter('all');
                  setOriginFilter('all');
                  onClearMapFilter();
                }}
                className="h-32 cursor-pointer rounded-8 px-8 text-caption font-medium text-blue-700 hover:bg-blue-500/10 disabled:cursor-default disabled:text-gray-600 disabled:hover:bg-transparent dark:text-blue-400 dark:disabled:text-gray-600"
              >
                <Trans context="Button">Reset</Trans>
              </button>
            </div>

            {filteredAllItems.length === 0 ? (
              <div className="py-24 text-center text-caption text-gray-700">
                <Trans>No matches found for this filter.</Trans>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="hidden grid-cols-12 gap-12 rounded-6 bg-gray-100/60 p-8 text-caption font-medium text-gray-700 md:grid">
                  <div className="col-span-5 lg:col-span-4">
                    <Trans>Map & platform</Trans>
                  </div>
                  <div className="col-span-1">
                    <Trans>Score</Trans>
                  </div>
                  <div className="col-span-3">
                    <Trans>Stats / ADR</Trans>
                  </div>
                  <div className="col-span-1 hidden lg:block">
                    <Trans>Tags</Trans>
                  </div>
                  <div className="col-span-3 text-right">
                    <Trans>Status</Trans>
                  </div>
                </div>
                {filteredAllItems.map((item) => renderMatchRow(item, true))}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  const recentMatches = indexedItems;
  const totalCrossMatches = overview.totalMatches;
  const analyzedCrossCount = overview.analyzedCount;

  return (
    <div className="flex-1 scrollbar-stable overflow-y-auto px-24 py-16 max-md:px-12">
      <div className="mx-auto flex w-full max-w-match-table flex-col gap-16">
        <header className="flex flex-wrap items-end justify-between gap-16">
          <div>
            <h1 className="text-subtitle tracking-tight text-gray-900">
              <Trans context="Tooltip">Matches</Trans>
            </h1>
            <p className="mt-4 text-caption text-gray-700 tabular-nums">
              {platformFilter === 'all' ? (
                <Trans>
                  {totalCrossMatches} matches across all platforms · {analyzedCrossCount} analyzed locally
                </Trans>
              ) : (
                <>
                  {platformFilter} · <Trans>{totalCrossMatches} matches</Trans> · <Trans>Analyzed demos</Trans>{' '}
                  {analyzedCrossCount}
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-10">
            {platformPicker}
            <CurrentFolderSelect />
            <RefreshDemosButton />
          </div>
        </header>

        <DemosOverviewBento data={overview} onOpen={openItem} />

        <div className="grid grid-cols-1 items-stretch gap-16 xl:grid-cols-12">
          <section className="min-w-0 rounded-16 border border-gray-300/60 bg-gray-75 p-16 max-md:p-8 xl:col-span-8">
            <div>
              <div className="mb-12 flex items-center justify-between gap-12">
                <div className="flex items-center gap-10">
                  <h2 className="text-body-strong text-gray-900">
                    <Trans>Recent matches</Trans>
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => openList()}
                  className="flex cursor-pointer items-center gap-4 rounded-8 bg-blue-500/10 px-12 py-8 text-caption font-medium text-blue-700 transition-colors hover:bg-blue-500/20 dark:text-blue-400"
                >
                  <Trans>View all {totalCrossMatches} matches</Trans>
                  <svg viewBox="0 0 20 20" className="size-16 fill-none" aria-hidden="true">
                    <path
                      d="m7 5 5 5-5 5"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </div>

              <div className="flex flex-col gap-4">
                <div className="hidden grid-cols-12 gap-12 rounded-6 bg-gray-100/60 p-8 text-caption font-medium text-gray-700 md:grid">
                  <div className="col-span-5">
                    <Trans>Map & platform</Trans>
                  </div>
                  <div className="col-span-1">
                    <Trans>Score</Trans>
                  </div>
                  <div className="col-span-3">
                    <Trans>Stats / ADR</Trans>
                  </div>
                  <div className="col-span-3 text-right">
                    <Trans>Status</Trans>
                  </div>
                </div>
                {recentMatches.map((item) => renderMatchRow(item, false))}
              </div>
            </div>
          </section>

          <div className="flex flex-col *:flex-1 xl:col-span-4">
            <DemosMapPerformanceCard mapStats={overview.mapStats} onSelectMap={openList} />
          </div>
        </div>
      </div>
    </div>
  );
}
