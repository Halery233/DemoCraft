import React from 'react';
import { useLingui } from '@lingui/react/macro';
import type { CellProps } from 'csdm/ui/components/table/table-types';
import { useTags } from 'csdm/ui/tags/use-tags';

type Props = CellProps<{ tagIds: string[] }>;

export function PlayerTagsCell({ data }: Props) {
  const { t } = useLingui();
  const tags = useTags();
  const matchedTags = data.tagIds
    .map((id) => tags.find((tag) => tag.id === id))
    .filter((tag): tag is NonNullable<typeof tag> => tag !== undefined);

  if (matchedTags.length === 0) {
    return <span className="text-caption text-gray-500">—</span>;
  }

  return (
    <div className="flex items-center gap-4 overflow-hidden">
      {matchedTags.slice(0, 2).map((tag) => {
        const name = tag.name === 'To watch' ? t`To watch` : tag.name === 'Watched' ? t`Watched` : tag.name;
        return (
          <span
            key={tag.id}
            className="inline-flex max-w-[100px] items-center gap-4 rounded-4 bg-gray-100 px-8 py-2 text-caption text-gray-900"
          >
            <span className="size-8 shrink-0 rounded-full" style={{ backgroundColor: tag.color }} />
            <span className="truncate">{name}</span>
          </span>
        );
      })}
      {matchedTags.length > 2 && (
        <span className="text-caption text-gray-500 tabular-nums">+{matchedTags.length - 2}</span>
      )}
    </div>
  );
}
