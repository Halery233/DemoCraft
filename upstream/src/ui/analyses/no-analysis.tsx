import React from 'react';
import { Link } from 'react-router';
import { Trans } from '@lingui/react/macro';
import { RoutePath } from 'csdm/ui/routes-paths';

export function NoAnalysis() {
  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-1 items-center justify-center p-24">
      <div className="flex w-full max-w-[420px] flex-col items-center gap-12 rounded-20 border border-gray-300/30 bg-gray-75 p-24 text-center">
        <div className="flex size-48 items-center justify-center rounded-full bg-gray-100 text-gray-600">
          <svg viewBox="0 0 24 24" className="size-20" fill="none" aria-hidden="true">
            <path
              d="M3 12H7L10 5L14 19L17 12H21"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <p className="text-body-strong text-gray-900">
          <Trans>No demo analysis in progress.</Trans>
        </p>
        <p className="text-caption text-gray-600">
          <Trans>New and downloaded demos will appear here while they are being parsed.</Trans>
        </p>
        <Link
          to={RoutePath.Demos}
          className="mt-4 inline-flex h-32 items-center rounded-full bg-gray-100 px-16 text-caption font-medium text-gray-900 no-underline transition-colors hover:bg-gray-200"
        >
          <Trans context="Tooltip">Matches</Trans>
        </Link>
      </div>
    </div>
  );
}
