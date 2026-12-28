import type { ReactNode } from 'react';
import React, { useEffect } from 'react';
import { useNavigate } from 'react-router';
import type { IpcRendererEvent } from 'electron';
import { Trans } from '@lingui/react/macro';
import { useWebSocketClient } from '../hooks/use-web-socket-client';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { ServerPushMessageName } from 'csdm/server/messages/server-push-message-name';
import { RoutePath, buildPendingDownloadPath } from '../routes-paths';
import { useArgument } from './use-argument';
import { ArgumentName } from 'csdm/common/argument/argument-name';
import { useNavigateToMatch } from 'csdm/ui/hooks/use-navigate-to-match';
import { useNavigateToDemo } from 'csdm/ui/hooks/use-navigate-to-demo';
import { useShowToast } from 'csdm/ui/components/toasts/use-show-toast';
import { useSettings } from 'csdm/ui/settings/use-settings';
import { useDispatch } from 'csdm/ui/store/use-dispatch';
import { downloadDemoSuccess } from 'csdm/ui/downloads/downloads-actions';
import { DownloadSource } from 'csdm/common/download/download-types';
import { Game } from 'csdm/common/types/counter-strike';
import { useRegisterGameVideoSequenceListener } from './web-socket-listeners/use-register-game-video-sequence-listener';

type Props = {
  children: ReactNode;
};

export function NavigationListener({ children }: Props) {
  const client = useWebSocketClient();
  const navigate = useNavigate();
  const navigateToMatch = useNavigateToMatch();
  const navigateToDemo = useNavigateToDemo();
  const showToast = useShowToast();
  const settings = useSettings();
  const dispatch = useDispatch();
  const demoPathArgument = useArgument(ArgumentName.DemoPath);
  // Registered here rather than with the other listeners because it navigates to the video page of the match.
  useRegisterGameVideoSequenceListener(client);

  useEffect(() => {
    const navigateToBans = async () => {
      await navigate(RoutePath.Ban);
    };

    const unListen = window.csdm.onNavigateToBans(navigateToBans);

    return () => {
      unListen();
    };
  }, [navigate]);

  useEffect(() => {
    const navigateToPendingDownloads = async () => {
      await navigate(buildPendingDownloadPath());
    };

    const unListen = window.csdm.onNavigateToPendingDownloads(navigateToPendingDownloads);

    return () => {
      unListen();
    };
  }, [navigate]);

  useEffect(() => {
    client.on(ServerPushMessageName.NavigateToDemo, navigateToDemo);

    return () => {
      client.off(ServerPushMessageName.NavigateToDemo, navigateToDemo);
    };
  }, [client, navigateToDemo]);

  useEffect(() => {
    client.on(ServerPushMessageName.NavigateToMatch, navigateToMatch);

    return () => {
      client.off(ServerPushMessageName.NavigateToMatch, navigateToMatch);
    };
  }, [client, navigateToMatch]);

  useEffect(() => {
    const sendNavigateToDemoOrMatch = async (demoPath: string) => {
      await client.send({
        name: RendererClientMessageName.NavigateToDemoOrMatch,
        payload: demoPath,
      });
    };
    const onOpenDemoFile = async (event: IpcRendererEvent, demoPath: string) => {
      await sendNavigateToDemoOrMatch(demoPath);
    };

    if (demoPathArgument !== undefined) {
      void sendNavigateToDemoOrMatch(demoPathArgument);
    }

    const unListen = window.csdm.onOpenDemoFile(onOpenDemoFile);

    return () => {
      unListen();
    };
  }, [client, demoPathArgument]);

  useEffect(() => {
    const unListen = window.csdm.onFaceitDemoDownloaded(({ demoPath, matchId }) => {
      showToast({
        id: `faceit-demo-${matchId ?? demoPath}`,
        type: 'success',
        content: <Trans>FACEIT demo downloaded and extracted.</Trans>,
      });

      void (async () => {
        try {
          const demo = await client.send({
            name: RendererClientMessageName.LoadDemoByPath,
            payload: demoPath,
          });
          if (matchId) {
            dispatch(
              downloadDemoSuccess({
                download: {
                  matchId,
                  fileName: matchId,
                  game: Game.CS2,
                  demoUrl: '',
                  source: DownloadSource.Faceit,
                  match: undefined as never,
                },
                demoChecksum: demo.checksum,
              }),
            );
          }
          if (settings.download.analyzeDownloadedDemos) {
            await client.send({
              name: RendererClientMessageName.AddDemosToAnalyses,
              payload: [demo],
            });
          }
        } catch (error) {
          logger.error('Failed to auto-load downloaded FACEIT demo');
          logger.error(error);
        }
      })();
    });

    return () => {
      unListen();
    };
  }, [client, dispatch, settings.download.analyzeDownloadedDemos, showToast]);

  return <>{children}</>;
}
