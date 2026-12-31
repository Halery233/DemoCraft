import React from 'react';
import clsx from 'clsx';

type Props = {
  className: string;
};

export function TableStatusBarRectangle({ className }: Props) {
  return <span className={clsx('inline-block size-8 rounded-full', className)} aria-hidden="true" />;
}
