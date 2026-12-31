import React from 'react';
import { DownloadActions } from './download-actions';
import type { Download } from 'csdm/common/download/download-types';
import { useSecondsToFormattedMinutes } from 'csdm/ui/hooks/use-seconds-to-formatted-minutes';
import { useFormatDate } from 'csdm/ui/hooks/use-format-date';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';

type Props = {
  download: Download;
};

export function DownloadEntry({ download }: Props) {
  const { mapName, durationInSeconds, date } = download.match;
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const secondsToFormattedMinutes = useSecondsToFormattedMinutes();
  const formatDate = useFormatDate();

  return (
    <div className="mx-auto flex w-full max-w-[920px] items-center gap-16 rounded-18 border border-gray-300/45 bg-gray-75 p-16">
      <img
        className="h-[68px] w-[120px] shrink-0 rounded-12 object-cover"
        src={getMapThumbnailSrc(mapName, download.game)}
        alt={mapName}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <p className="selectable truncate text-body-strong text-gray-900">{mapName}</p>
        <div className="flex flex-wrap items-center gap-8 text-caption text-gray-600 tabular-nums">
          <span className="selectable">{formatDate(date)}</span>
          <span>·</span>
          <span className="selectable">{secondsToFormattedMinutes(durationInSeconds)}</span>
        </div>
      </div>
      <DownloadActions demoFileName={download.fileName} matchId={download.matchId} />
    </div>
  );
}
