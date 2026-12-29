import React, { useEffect, useMemo } from 'react';
import clsx from 'clsx';
import { Trans, useLingui } from '@lingui/react/macro';
import { DemoSource } from 'csdm/common/types/counter-strike';
import { Status } from 'csdm/common/types/status';
import type { Demo } from 'csdm/common/types/demo';
import { AnalysisStatus } from 'csdm/common/types/analysis-status';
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
import { useGetDemoSourceName } from './use-demo-sources';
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
import { FaceitLogo } from 'csdm/ui/logos/faceit-logo';
import { ValveLogo } from 'csdm/ui/logos/valve-logo';
import { TagIcon } from 'csdm/ui/icons/tag-icon';
import { ChecksumsTagsDialog } from 'csdm/ui/dialogs/checksums-tags-dialog';
import { useContextMenu } from 'csdm/ui/components/context-menu/use-context-menu';
import { DemoContextMenu } from './table/demo-context-menu';

function PlatformLogo({ source, label }: { source: DemoSource; label: string }) {
  if (source === DemoSource.FaceIt) {
    return <FaceitLogo className="h-16 w-auto" aria-label={label} />;
  }
  if (source === DemoSource.Valve) {
    return <ValveLogo className="h-12 w-auto" aria-label={label} />;
  }
  const whiteIconSources: DemoSource[] = [
    DemoSource.Esea,
    DemoSource.Esl,
    DemoSource.Esportal,
    DemoSource.Fastcup,
    DemoSource.Gamersclub,
    DemoSource.PerfectWorld,
    DemoSource.Popflash,
    DemoSource.Pracc,
    DemoSource.Renown,
    DemoSource.Xplay,
    DemoSource.Cevo,
  ];
  const fileName = whiteIconSources.includes(source) ? `${source}-white.png` : `${source}.png`;
  return (
    <img
      src={`file://${window.csdm.IMAGES_FOLDER_PATH}/sources/${fileName}`}
      alt={label}
      className="h-16 w-auto object-contain"
    />
  );
}

function StatusBadge({ status }: { status: AnalysisStatus | undefined }) {
  if (status === AnalysisStatus.InsertSuccess) {
    return (
      <span className="rounded-6 bg-green-600/85 px-8 py-2 text-caption text-white">
        <Trans>Analyzed</Trans>
      </span>
    );
  }
  if (
    status === AnalysisStatus.Pending ||
    status === AnalysisStatus.Analyzing ||
    status === AnalysisStatus.AnalyzeSuccess ||
    status === AnalysisStatus.Inserting
  ) {
    return (
      <span className="rounded-6 bg-blue-600/85 px-8 py-2 text-caption text-white">
        <Trans>Analyzing…</Trans>
      </span>
    );
  }
  if (status === AnalysisStatus.AnalyzeError || status === AnalysisStatus.InsertError) {
    return (
      <span className="rounded-6 bg-red-600/85 px-8 py-2 text-caption text-white">
        <Trans>Analyze error</Trans>
      </span>
    );
  }
  return (
    <span className="rounded-6 bg-black/60 px-8 py-2 text-caption text-white">
      <Trans>Not analyzed</Trans>
    </span>
  );
}

export function DemosCardGrid() {
  const { t } = useLingui();
  const status = useDemosStatus();
  const { progress } = useDemosState();
  const table = useDemosTable();
  const folders = useFolders();
  const matches = useMatches();
  const matchesStatus = useMatchesStatus();
  const fetchMatches = useFetchMatches();
  const allTags = useTags();
  const tagById = useMemo(() => new Map(allTags.map((tag) => [tag.id, tag])), [allTags]);

  useEffect(() => {
    if (matchesStatus === Status.Idle) {
      void fetchMatches();
    }
  }, [matchesStatus, fetchMatches]);
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const getDemoSourceName = useGetDemoSourceName();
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
    const map = new Map<string, (typeof matches)[number]>();
    for (const match of matches) {
      map.set(match.checksum, match);
    }
    return map;
  }, [matches]);

  if (status === Status.Idle || status === Status.Loading || !table.isReady()) {
    return <LoadingDemosMessage progress={progress} />;
  }

  if (folders.length === 0) {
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

  const rows = table.getRows();
  if (rows.length === 0) {
    return <NoDemos />;
  }

  const sortedDemos = rows.toSorted((a: Demo, b: Demo) => Date.parse(b.date) - Date.parse(a.date));
  const siblingDemoPaths = sortedDemos.map((item) => item.filePath);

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

  return (
    <div className="flex-1 overflow-y-auto p-16">
      <div className="grid grid-cols-1 gap-12 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {sortedDemos.map((demo) => {
          const analysisStatus = getDemoAnalysisStatus(demo.checksum);
          const isAnalyzed = analysisStatus === AnalysisStatus.InsertSuccess;
          const isAnalyzing =
            analysisStatus === AnalysisStatus.Pending ||
            analysisStatus === AnalysisStatus.Analyzing ||
            analysisStatus === AnalysisStatus.AnalyzeSuccess ||
            analysisStatus === AnalysisStatus.Inserting;
          const match = matchByChecksum.get(demo.checksum);
          const canWatch = isCounterStrikeStartable(demo.game);
          const sourceLabel = getDemoSourceName(demo.source);
          const cardTagIds = match?.tagIds ?? demo.tagIds;
          const visibleTags = cardTagIds
            .map((id) => tagById.get(id))
            .filter((tag): tag is NonNullable<typeof tag> => tag !== undefined);

          return (
            <article
              key={demo.filePath}
              onClick={() => void (isAnalyzed ? navigateToMatch(demo.checksum) : navigateToDemo(demo.filePath))}
              onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
                showContextMenu(
                  event.nativeEvent,
                  <DemoContextMenu
                    demos={[{ ...demo, tagIds: cardTagIds }]}
                    onCommentClick={() => void navigateToDemo(demo.filePath)}
                    siblingDemoPaths={siblingDemoPaths}
                  />,
                );
              }}
              className="group flex cursor-pointer flex-col overflow-hidden rounded-12 bg-gray-75 transition-colors duration-85 hover:bg-gray-100"
            >
              <div className="relative overflow-hidden bg-gray-200" style={{ height: 124 }}>
                <img
                  src={getMapThumbnailSrc(demo.mapName, demo.game)}
                  alt={demo.mapName}
                  className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/25 to-black/15" />

                <div className="absolute inset-x-8 top-8 flex items-start justify-between gap-8">
                  <div className="flex flex-col items-start gap-4">
                    <span className="rounded-6 bg-black/60 px-8 py-2 text-caption text-white">
                      {demo.game} · {sourceLabel}
                    </span>
                    <div
                      className="flex items-center rounded-6 bg-black/55 px-8 py-4 backdrop-blur-[2px]"
                      title={sourceLabel}
                    >
                      <PlatformLogo source={demo.source} label={sourceLabel} />
                    </div>
                  </div>
                  <div className="flex max-w-[60%] flex-wrap items-center justify-end gap-4">
                    {visibleTags.slice(0, 2).map((tag) => {
                      const tagName =
                        tag.name === 'To watch' ? t`To watch` : tag.name === 'Watched' ? t`Watched` : tag.name;
                      return (
                        <span
                          key={tag.id}
                          className="flex items-center gap-4 rounded-6 bg-black/65 px-8 py-2 text-caption text-white"
                        >
                          <span className="size-8 shrink-0 rounded-full" style={{ backgroundColor: tag.color }} />
                          <span className="max-w-[72px] truncate">{tagName}</span>
                        </span>
                      );
                    })}
                    {visibleTags.length > 2 && (
                      <span className="rounded-6 bg-black/65 px-8 py-2 text-caption text-white tabular-nums">
                        +{visibleTags.length - 2}
                      </span>
                    )}
                    <StatusBadge status={analysisStatus} />
                  </div>
                </div>

                <div className="absolute inset-x-12 bottom-8 flex items-end justify-between gap-8">
                  <h2 className="truncate text-subtitle text-white">{demo.mapName}</h2>
                  {match ? (
                    <div className="flex items-baseline gap-4 rounded-8 bg-black/65 px-10 py-2 tabular-nums">
                      <span
                        className={clsx('text-subtitle', getTeamScoreClassName(match.teamAScore, match.teamBScore))}
                      >
                        {match.teamAScore}
                      </span>
                      <span className="text-caption text-white/70">:</span>
                      <span
                        className={clsx('text-subtitle', getTeamScoreClassName(match.teamBScore, match.teamAScore))}
                      >
                        {match.teamBScore}
                      </span>
                    </div>
                  ) : (
                    <span className="rounded-6 bg-black/60 px-8 py-2 text-caption text-white tabular-nums">
                      {secondsToFormattedMinutes(demo.duration, 'short')}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-10 p-12">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-8 text-caption text-gray-600 tabular-nums">
                    <span>{formatDate(demo.date, { timeZone: 'UTC' })}</span>
                    <span>{secondsToFormattedMinutes(demo.duration, 'short')}</span>
                  </div>
                  <p className="truncate text-caption text-gray-500" title={demo.filePath}>
                    {demo.name}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-8 border-t border-t-gray-200 pt-10">
                  {isAnalyzed ? (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        void navigateToMatch(demo.checksum);
                      }}
                      className="flex h-28 cursor-pointer items-center rounded-8 bg-blue-600 px-10 text-caption text-white transition-colors duration-85 hover:bg-blue-700"
                    >
                      <Trans context="Button">See match</Trans>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={(event) => {
                        event.stopPropagation();
                        void processDemosToAnalyze([demo]);
                      }}
                      className="flex h-28 cursor-pointer items-center rounded-8 bg-blue-600 px-10 text-caption text-white transition-colors duration-85 hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isAnalyzing ? <Trans>Analyzing…</Trans> : <Trans context="Button">Analyze</Trans>}
                    </button>
                  )}

                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      title={t`Tags`}
                      onClick={(event) => {
                        event.stopPropagation();
                        showDialog(<ChecksumsTagsDialog checksums={[demo.checksum]} defaultTagIds={cardTagIds} />);
                      }}
                      className="flex size-28 cursor-pointer items-center justify-center rounded-8 bg-gray-100 text-gray-700 transition-colors duration-85 hover:bg-gray-200 hover:text-gray-900"
                    >
                      <TagIcon className="size-12" />
                    </button>
                    {canWatch && (
                      <button
                        type="button"
                        title={t`Watch`}
                        onClick={(event) => void onWatchClick(event, demo)}
                        className="flex size-28 cursor-pointer items-center justify-center rounded-8 bg-gray-100 text-gray-700 transition-colors duration-85 hover:bg-gray-200 hover:text-gray-900"
                      >
                        <svg viewBox="0 0 16 16" className="size-12" fill="currentColor" aria-hidden="true">
                          <path d="M4 2.8L13.2 8L4 13.2V2.8Z" />
                        </svg>
                      </button>
                    )}
                    <button
                      type="button"
                      title={t`Reveal in explorer`}
                      onClick={(event) => {
                        event.stopPropagation();
                        window.csdm.browseToFile(demo.filePath);
                      }}
                      className="flex size-28 cursor-pointer items-center justify-center rounded-8 bg-gray-100 text-gray-700 transition-colors duration-85 hover:bg-gray-200 hover:text-gray-900"
                    >
                      <svg viewBox="0 0 16 16" className="size-12" fill="none" aria-hidden="true">
                        <path
                          d="M2.5 4.5C2.5 3.9 2.9 3.5 3.5 3.5H6.3L7.5 4.8H12.5C13.1 4.8 13.5 5.2 13.5 5.8V11.5C13.5 12.1 13.1 12.5 12.5 12.5H3.5C2.9 12.5 2.5 12.1 2.5 11.5V4.5Z"
                          stroke="currentColor"
                          strokeWidth="1.4"
                        />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
