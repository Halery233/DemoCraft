import React from 'react';
import { Trans } from '@lingui/react/macro';
import { DownloadStatus } from 'csdm/common/types/download-status';
import { Spinner } from 'csdm/ui/components/spinner';
import { Tooltip } from 'csdm/ui/components/tooltip';
import { ExpiredIcon } from 'csdm/ui/icons/expired-icon';
import { DownloadIcon } from 'csdm/ui/icons/download-icon';
import { CheckCircleIcon } from 'csdm/ui/icons/check-circle-icon';
import { ExclamationTriangleIcon } from 'csdm/ui/icons/exclamation-triangle-icon';
import { FileCorruptedIcon } from 'csdm/ui/icons/file-corrupted-icon';

type Props = {
  status: DownloadStatus;
};

export function MatchDownloadStatus({ status }: Props) {
  const iconSize = 16;

  switch (status) {
    case DownloadStatus.Error:
      return (
        <Tooltip content={<Trans context="Download status">Error on download</Trans>}>
          <ExclamationTriangleIcon width={iconSize} className="text-red-400" />
        </Tooltip>
      );
    case DownloadStatus.NotDownloaded:
      return (
        <Tooltip content={<Trans context="Download status">Not downloaded</Trans>}>
          <DownloadIcon width={iconSize} className="text-orange-400" />
        </Tooltip>
      );
    case DownloadStatus.Downloading:
      return (
        <Tooltip content={<Trans context="Download status">Downloading…</Trans>}>
          <Spinner size={iconSize} />
        </Tooltip>
      );
    case DownloadStatus.Generating:
      return (
        <Tooltip content={<Trans context="Download status">Demo generating — try refreshing in a few minutes</Trans>}>
          <svg
            width={iconSize}
            height={iconSize}
            viewBox="0 0 16 16"
            fill="none"
            className="text-blue-500"
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M8 4.5V8L10.5 9.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </Tooltip>
      );
    case DownloadStatus.Expired:
      return (
        <Tooltip content={<Trans context="Download status">Expired</Trans>}>
          <ExpiredIcon width={iconSize} className="text-orange-400" />
        </Tooltip>
      );
    case DownloadStatus.Corrupted:
      return (
        <Tooltip content={<Trans context="Download status">Corrupted</Trans>}>
          <FileCorruptedIcon width={iconSize} className="text-orange-400" />
        </Tooltip>
      );
    default:
      return (
        <Tooltip content={<Trans context="Download status">Downloaded</Trans>}>
          <CheckCircleIcon width={iconSize} className="text-green-400" />
        </Tooltip>
      );
  }
}
