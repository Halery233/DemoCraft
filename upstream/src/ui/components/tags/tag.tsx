import React from 'react';
import { useLingui } from '@lingui/react/macro';
import { useTags } from 'csdm/ui/tags/use-tags';

type Props = { id: string };

export function Tag(props: Props) {
  const { t } = useLingui();
  const tags = useTags();
  const tag = tags.find((tag) => tag.id === props.id);
  if (tag === undefined) {
    return null;
  }

  let displayName = tag.name;
  if (tag.name === 'To watch') {
    displayName = t`To watch`;
  } else if (tag.name === 'Watched') {
    displayName = t`Watched`;
  }

  return (
    <div className="flex items-center gap-8 rounded-6 bg-gray-100 px-8 py-4">
      <span
        className="size-8 shrink-0 rounded-full"
        style={{
          backgroundColor: tag.color,
        }}
      />
      <p className="text-caption text-gray-900">{displayName}</p>
    </div>
  );
}

type TooltipProps = {
  tagIds: string[];
};

export function TagsTooltip({ tagIds }: TooltipProps) {
  return (
    <div className="flex flex-wrap gap-8">
      {tagIds.map((tagId) => {
        return <Tag key={tagId} id={tagId} />;
      })}
    </div>
  );
}
