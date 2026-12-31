import type { ReactNode } from 'react';
import React from 'react';
import clsx from 'clsx';

type Props = {
  start?: ReactNode;
  center?: ReactNode;
  end?: ReactNode;
};

export function ActionBar({ start, center, end }: Props) {
  const hasCenter = center !== undefined;

  return (
    <div className="shrink-0 bg-gray-50 px-24 pt-10 pb-8">
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center gap-8">
        <div className="flex flex-1 flex-wrap items-center gap-8">{start}</div>
        {center && <div className="flex w-max items-center">{center}</div>}
        <div className={clsx('flex flex-wrap items-center gap-8', hasCenter && 'flex-1 justify-end')}>{end}</div>
      </div>
    </div>
  );
}
