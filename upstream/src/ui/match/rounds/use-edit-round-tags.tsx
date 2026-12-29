import React, { useCallback } from 'react';
import { Trans } from '@lingui/react/macro';
import type { Round } from 'csdm/common/types/round';
import { useDialog } from 'csdm/ui/components/dialogs/use-dialog';
import { TagsDialog } from 'csdm/ui/dialogs/tags-dialog';
import type { UpdateRoundTagsPayload } from 'csdm/server/handlers/renderer-process/tags/update-round-tags-handler';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { useDispatch } from 'csdm/ui/store/use-dispatch';
import { useShowToast } from 'csdm/ui/components/toasts/use-show-toast';
import { roundTagsUpdated } from 'csdm/ui/tags/tags-actions';

export function useEditRoundTags(checksum: string) {
  const client = useWebSocketClient();
  const dispatch = useDispatch();
  const showToast = useShowToast();
  const { showDialog } = useDialog();

  return useCallback(
    (round: Round) => {
      const onTagIdsUpdated = async (tagIds: string[]) => {
        try {
          const payload: UpdateRoundTagsPayload = {
            checksum,
            roundNumber: round.number,
            tagIds,
          };
          await client.send({
            name: RendererClientMessageName.UpdateRoundTags,
            payload,
          });

          dispatch(
            roundTagsUpdated({
              checksum,
              roundNumber: round.number,
              tagIds,
            }),
          );
        } catch {
          showToast({
            content: <Trans>An error occurred.</Trans>,
            id: 'update-round-tags-error',
            type: 'error',
          });
        }
      };

      showDialog(<TagsDialog onTagIdsUpdated={onTagIdsUpdated} defaultTagIds={round.tagIds} />);
    },
    [checksum, client, dispatch, showDialog, showToast],
  );
}
