import React from 'react';
import { Link } from 'react-router';
import { RoutePath } from 'csdm/ui/routes-paths';
import { Trans } from '@lingui/react/macro';
import { useVideos } from 'csdm/ui/videos/use-videos';
import { Message } from 'csdm/ui/components/message';
import { VideoEntry } from 'csdm/ui/videos/video-entry';
import { Content } from 'csdm/ui/components/content';
import { RemoveCompletedVideosButton } from './remove-completed-videos-button';
import { RemoveAllVideosButton } from './remove-all-videos-button';
import { ResumeOrPauseVideoQueueButton } from './resume-or-pause-video-queue-button';

export function Videos() {
  const videos = useVideos();

  return (
    <Content>
      <div className="mb-12 flex items-center justify-between border-b border-gray-300 pb-12">
        <h1 className="text-title">
          <Trans>Video queue</Trans>
        </h1>
        {window.csdm.isWindows && (
          <Link to={RoutePath.Studio}>
            <Trans>Recording studio</Trans>
          </Link>
        )}
      </div>
      {videos.length === 0 ? (
        <Message message={<Trans>No video generation in progress.</Trans>} />
      ) : (
        <>
          <div className="flex items-center gap-x-8">
            <ResumeOrPauseVideoQueueButton />
            <RemoveCompletedVideosButton />
            <RemoveAllVideosButton />
          </div>
          <div className="mt-12 flex flex-col gap-y-12">
            {videos.map((video) => {
              return <VideoEntry key={video.id} video={video} />;
            })}
          </div>
        </>
      )}
    </Content>
  );
}
