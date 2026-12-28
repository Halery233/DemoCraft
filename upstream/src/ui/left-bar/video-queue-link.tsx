import React from 'react';
import { Trans } from '@lingui/react/macro';
import { RoutePath } from 'csdm/ui/routes-paths';
import { LeftBarLink } from './left-bar-link';
import { PendingVideosBadge } from './pending-videos-badge';
import { VideoIcon } from '../icons/video-icon';

export function VideoQueueLink() {
  const targetUrl = window.csdm.isWindows ? RoutePath.Studio : RoutePath.Videos;

  return (
    <LeftBarLink
      icon={
        <div className="relative flex size-full items-center justify-center">
          {!window.csdm.isWindows && <PendingVideosBadge />}
          <VideoIcon />
        </div>
      }
      tooltip={
        window.csdm.isWindows ? (
          <Trans context="Tooltip">Recording studio</Trans>
        ) : (
          <Trans context="Tooltip">Videos</Trans>
        )
      }
      url={targetUrl}
    />
  );
}
