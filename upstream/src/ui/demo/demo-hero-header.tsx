import React, { useState } from 'react';
import { Trans, useLingui } from '@lingui/react/macro';
import type { Demo } from 'csdm/common/types/demo';
import type { ValveMatch } from 'csdm/common/types/valve-match';
import { TeamNumber } from 'csdm/common/types/counter-strike';
import { TeamText } from 'csdm/ui/components/team-text';
import { Tags } from 'csdm/ui/components/tags/tags';
import { useFormatDate } from 'csdm/ui/hooks/use-format-date';
import { useSecondsToFormattedMinutes } from 'csdm/ui/hooks/use-seconds-to-formatted-minutes';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';
import { useGetDemoSourceName } from 'csdm/ui/demos/use-demo-sources';
import { useDialog } from 'csdm/ui/components/dialogs/use-dialog';
import { ChecksumsTagsDialog } from 'csdm/ui/dialogs/checksums-tags-dialog';
import { useIsDemoInDatabase } from './use-is-demo-in-database';
import { useIsDemoAnalysisInProgress } from 'csdm/ui/analyses/use-is-demo-analysis-in-progress';
import { useNavigateToMatch } from 'csdm/ui/hooks/use-navigate-to-match';
import { useProcessDemosToAnalyze } from 'csdm/ui/hooks/use-process-demos-to-analyze';
import { isCounterStrikeStartable, useCounterStrike } from 'csdm/ui/hooks/use-counter-strike';
import { CounterStrikeRunningDialog } from 'csdm/ui/components/dialogs/counter-strike-running-dialog';
import { useClipboard } from 'csdm/ui/hooks/use-clipboard';
import { KebabMenu, KebabMenuItem } from 'csdm/ui/components/kebab-menu';
import { PreviousDemoLink } from './previous-demo-link';
import { NextDemoLink } from './next-demo-link';
import { DemoNameInput } from './demo-name-input';
import { roundNumber } from 'csdm/common/math/round-number';

type Props = {
  demo: Demo;
  valveMatch?: ValveMatch;
};

export function DemoHeroHeader({ demo, valveMatch }: Props) {
  const { t } = useLingui();
  const formatDate = useFormatDate();
  const secondsToFormattedMinutes = useSecondsToFormattedMinutes();
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const getDemoSourceName = useGetDemoSourceName();
  const { showDialog } = useDialog();
  const isDemoInDatabase = useIsDemoInDatabase();
  const isDemoAnalysisInProgress = useIsDemoAnalysisInProgress();
  const navigateToMatch = useNavigateToMatch();
  const processDemosToAnalyze = useProcessDemosToAnalyze();
  const { watchDemo, isKillCsRequired } = useCounterStrike();
  const { copyToClipboard } = useClipboard();
  const [showTechDetails, setShowTechDetails] = useState(false);
  const [isCheckingCs, setIsCheckingCs] = useState(false);

  const inDatabase = isDemoInDatabase(demo.checksum);
  const isAnalyzing = isDemoAnalysisInProgress(demo.checksum);
  const canWatch = isCounterStrikeStartable(demo.game);
  const shareCode = valveMatch?.sharecode || demo.shareCode;
  const tickrate = Math.round(demo.tickrate);
  const framerate = roundNumber(demo.frameRate);

  const onEditTagsClick = () => {
    showDialog(<ChecksumsTagsDialog checksums={[demo.checksum]} defaultTagIds={demo.tagIds} />);
  };

  const startWatchDemo = async () => {
    await watchDemo({ demoPath: demo.filePath });
  };

  const onWatchClick = async () => {
    setIsCheckingCs(true);
    const shouldKillCs = await isKillCsRequired();
    setIsCheckingCs(false);
    if (shouldKillCs) {
      showDialog(<CounterStrikeRunningDialog onConfirmClick={startWatchDemo} />);
    } else {
      await startWatchDemo();
    }
  };

  return (
    <section className="mb-12 flex flex-col gap-10 rounded-12 bg-gray-75 px-16 py-12">
      <div className="flex flex-wrap items-center justify-between gap-12">
        <div className="flex min-w-0 items-center gap-12">
          <div className="flex items-center gap-4">
            <PreviousDemoLink />
            <NextDemoLink />
          </div>
          <img
            src={getMapThumbnailSrc(demo.mapName, demo.game)}
            alt={demo.mapName}
            className="h-40 shrink-0 rounded-8 object-cover"
            style={{ width: 72 }}
          />
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-8">
              <h1 className="truncate text-subtitle text-gray-900">{demo.mapName}</h1>
              <span className="rounded-6 bg-gray-200 px-8 py-2 text-caption text-gray-800">
                {getDemoSourceName(demo.source)}
              </span>
              <Tags tagIds={demo.tagIds} onEditClick={onEditTagsClick} />
            </div>
            <div className="flex flex-wrap items-center gap-8 text-caption text-gray-600 tabular-nums">
              <span>{formatDate(demo.date, { timeZone: 'UTC' })}</span>
              <span>·</span>
              <span>{secondsToFormattedMinutes(demo.duration)}</span>
              <span>·</span>
              <button
                type="button"
                onClick={() => setShowTechDetails((value) => !value)}
                className="cursor-pointer text-blue-600 hover:underline"
              >
                {showTechDetails ? <Trans>Hide demo info</Trans> : <Trans>Demo info</Trans>}
              </button>
            </div>
          </div>
        </div>

        {valveMatch && (
          <div className="flex items-center justify-center gap-12 rounded-12 bg-gray-100/80 px-16 py-8">
            <TeamText className="text-body-strong" teamNumber={TeamNumber.CT}>
              {valveMatch.teamNameStartedCT}
            </TeamText>
            <div className="flex items-baseline gap-8 tabular-nums">
              <TeamText className="text-title" teamNumber={TeamNumber.CT}>
                {valveMatch.scoreTeamStartedCT}
              </TeamText>
              <span className="text-body text-gray-500">:</span>
              <TeamText className="text-title" teamNumber={TeamNumber.T}>
                {valveMatch.scoreTeamStartedT}
              </TeamText>
            </div>
            <TeamText className="text-body-strong" teamNumber={TeamNumber.T}>
              {valveMatch.teamNameStartedT}
            </TeamText>
          </div>
        )}

        <div className="flex items-center gap-8">
          {inDatabase ? (
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => void navigateToMatch(demo.checksum)}
              className="flex h-32 cursor-pointer items-center gap-8 rounded-8 bg-blue-600 px-12 text-body-strong text-white transition-colors duration-85 hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Trans context="Button">See match</Trans>
            </button>
          ) : (
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => void processDemosToAnalyze([demo])}
              className="flex h-32 cursor-pointer items-center gap-8 rounded-8 bg-blue-600 px-12 text-body-strong text-white transition-colors duration-85 hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isAnalyzing ? <Trans>Analyzing…</Trans> : <Trans context="Button">Analyze</Trans>}
            </button>
          )}

          {canWatch && (
            <button
              type="button"
              disabled={isCheckingCs}
              onClick={() => void onWatchClick()}
              className="flex h-32 cursor-pointer items-center gap-8 rounded-8 bg-gray-100 px-12 text-body-strong text-gray-900 transition-colors duration-85 hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg viewBox="0 0 16 16" className="size-12" fill="currentColor" aria-hidden="true">
                <path d="M4 2.8L13.2 8L4 13.2V2.8Z" />
              </svg>
              <span>
                <Trans context="Button">Watch</Trans>
              </span>
            </button>
          )}

          <div className="flex h-32 items-center rounded-8 bg-gray-100 px-4">
            <KebabMenu label={t`More actions`}>
              <KebabMenuItem onClick={() => window.csdm.browseToFile(demo.filePath)}>
                <Trans context="Button">Reveal in explorer</Trans>
              </KebabMenuItem>
              {shareCode && (
                <KebabMenuItem onClick={() => void copyToClipboard(shareCode)}>
                  <Trans context="Button">Copy share code</Trans>
                </KebabMenuItem>
              )}
              {inDatabase && (
                <KebabMenuItem onClick={() => void processDemosToAnalyze([demo])} isDisabled={isAnalyzing}>
                  <Trans context="Button">Analyze</Trans>
                </KebabMenuItem>
              )}
            </KebabMenu>
          </div>
        </div>
      </div>

      {showTechDetails && (
        <div className="grid grid-cols-1 gap-10 border-t border-t-gray-300 pt-10 text-caption text-gray-700 md:grid-cols-2 xl:grid-cols-3">
          <div className="min-w-0">
            <span className="text-gray-600">
              <Trans>Path:</Trans>{' '}
            </span>
            <span className="selectable break-all text-gray-900">{demo.filePath}</span>
          </div>
          <div className="min-w-0">
            <span className="text-gray-600">
              <Trans>Server name:</Trans>{' '}
            </span>
            <span className="selectable break-all text-gray-900">{demo.serverName}</span>
          </div>
          <div className="min-w-0 tabular-nums">
            <span className="text-gray-600">
              <Trans>Client name:</Trans>{' '}
            </span>
            <span className="selectable text-gray-900">{demo.clientName}</span>
            <span className="mx-8 text-gray-500">·</span>
            <span className="text-gray-600">
              <Trans>Tickrate:</Trans>{' '}
            </span>
            <span className="selectable text-gray-900">{tickrate}</span>
            <span className="mx-8 text-gray-500">·</span>
            <span className="text-gray-600">
              <Trans>Framerate:</Trans>{' '}
            </span>
            <span className="selectable text-gray-900">{framerate}</span>
          </div>
          <div className="md:col-span-2 xl:col-span-3">
            <DemoNameInput checksum={demo.checksum} currentName={demo.name} />
          </div>
        </div>
      )}
    </section>
  );
}
