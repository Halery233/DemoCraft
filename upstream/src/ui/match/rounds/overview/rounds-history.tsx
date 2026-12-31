import type { ReactNode } from 'react';
import React from 'react';
import { useLingui } from '@lingui/react/macro';
import { RoundEndReasonIcon } from 'csdm/ui/icons/round-end-reason-icon';
import { useCurrentMatch } from 'csdm/ui/match/use-current-match';
import { TagIndicator } from 'csdm/ui/components/tags/tag-indicator';
import { useTags } from 'csdm/ui/tags/use-tags';
import { useEditRoundTags } from '../use-edit-round-tags';

function Tags({ tagIds, roundNumber, onClick }: { tagIds: string[]; roundNumber: number; onClick: () => void }) {
  const { t } = useLingui();
  const maxVisibleTagCount = 9;
  const allTags = useTags();
  const tags = allTags
    .filter((tag) => {
      return tagIds.includes(tag.id);
    })
    .slice(0, maxVisibleTagCount);

  return (
    <button
      type="button"
      onClick={onClick}
      title={t`Edit tags for round ${roundNumber}`}
      className="group flex size-full cursor-pointer items-center justify-center bg-gray-50 transition-colors hover:bg-gray-100"
    >
      {tags.length > 0 ? (
        <div className="flex flex-wrap justify-center gap-4 px-4">
          {tags.map((tag) => {
            return <TagIndicator key={tag.id} tag={tag} />;
          })}
        </div>
      ) : (
        <span className="text-caption text-gray-500 opacity-0 transition-opacity group-hover:opacity-100">+</span>
      )}
    </button>
  );
}

function Cell({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-center bg-gray-50">
      <span>{children}</span>
    </div>
  );
}

function TitleCell({ title }: { title: string }) {
  return (
    <Cell>
      <p className="mr-auto max-w-[248px] truncate px-8" title={title}>
        {title}
      </p>
    </Cell>
  );
}

export function RoundsHistory() {
  const { checksum, teamA, teamB, rounds } = useCurrentMatch();
  const { t } = useLingui();
  const openEditTags = useEditRoundTags(checksum);

  return (
    <div className="overflow-x-auto rounded-18 border border-gray-300/30 bg-gray-75 p-12">
      <div
        className="grid max-w-fit flex-none grid-flow-col grid-rows-[30px_repeat(3,35px)] gap-px overflow-hidden rounded-12 bg-gray-300/40"
        style={{
          gridTemplateColumns: `auto repeat(${rounds.length}, 40px)`,
        }}
      >
        <TitleCell title={t`Round`} />
        <TitleCell title={teamA.name} />
        <TitleCell title={teamB.name} />
        <TitleCell title={t`Tags`} />
        {rounds.map((round) => {
          return (
            <React.Fragment key={`round-${round.number}`}>
              <Cell>{round.number}</Cell>
              <Cell>{round.winnerTeamName === teamA.name && <RoundEndReasonIcon round={round} />}</Cell>
              <Cell>{round.winnerTeamName === teamB.name && <RoundEndReasonIcon round={round} />}</Cell>
              <Tags tagIds={round.tagIds} roundNumber={round.number} onClick={() => openEditTags(round)} />
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
