import React from 'react';
import clsx from 'clsx';
import { Trans } from '@lingui/react/macro';
import type { StudioRequest } from 'csdm/server/handlers/renderer-process/video/studio-handler';

const activeStudioPhases = ['starting', 'checking', 'recording', 'pausing', 'cancelling', 'exporting'] as const;

export function isStudioPhaseActive(phase: string) {
  return (activeStudioPhases as readonly string[]).includes(phase);
}

export function isStudioPhaseRetryable(phase: string) {
  return phase === 'paused' || phase === 'interrupted' || phase === 'failed';
}

export function DurationLabel({ seconds }: { seconds: number }) {
  const safe = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(safe / 60);
  const remainder = safe % 60;
  if (minutes === 0) {
    return <Trans>{remainder} s</Trans>;
  }
  return (
    <Trans>
      {minutes}m {remainder}s
    </Trans>
  );
}

export function FileSizeLabel({ bytes }: { bytes: number }) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return <Trans>0 B</Trans>;
  }
  if (bytes < 1024) {
    const size = Math.round(bytes);
    return <Trans>{size} B</Trans>;
  }
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) {
    const size = kilobytes >= 10 ? kilobytes.toFixed(0) : kilobytes.toFixed(1);
    return <Trans>{size} KB</Trans>;
  }
  const megabytes = kilobytes / 1024;
  if (megabytes < 1024) {
    const size = megabytes >= 10 ? megabytes.toFixed(0) : megabytes.toFixed(1);
    return <Trans>{size} MB</Trans>;
  }
  const gigabytes = megabytes / 1024;
  const size = gigabytes >= 10 ? gigabytes.toFixed(0) : gigabytes.toFixed(1);
  return <Trans>{size} GB</Trans>;
}

export function PresetLabel({ preset }: { preset: StudioRequest['preset'] | 'imported' }) {
  switch (preset) {
    case 'clean':
      return <Trans>Clean</Trans>;
    case 'aurora':
      return <Trans>Aurora skybox</Trans>;
    case 'pov':
      return <Trans>First-person HUD</Trans>;
    case 'tactical':
      return <Trans>Tactical review</Trans>;
    case 'reflection':
      return <Trans>Reflections</Trans>;
    case 'rain':
      return <Trans>Rain</Trans>;
    case 'winter':
      return <Trans>Snow</Trans>;
    case 'storm':
      return <Trans>Night storm</Trans>;
    case 'imported':
      return <Trans>Imported</Trans>;
  }
}

function JobStatusIcon({ phase }: { phase: string }) {
  if (phase === 'completed') {
    return (
      <svg className="size-12 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M3.5 8.5L6.5 11.5L12.5 4.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (isStudioPhaseActive(phase)) {
    return (
      <svg className="size-12 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.35" />
        <circle cx="8" cy="8" r="2.5" fill="currentColor" />
      </svg>
    );
  }
  if (phase === 'paused' || phase === 'interrupted') {
    return (
      <svg className="size-12 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M5.5 4V12M10.5 4V12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (phase === 'failed') {
    return (
      <svg className="size-12 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M8 4.5V8.5M8 11.5H8.01M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (phase === 'cancelled') {
    return (
      <svg className="size-12 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M5 5L11 11M11 5L5 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className="size-12 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function JobStatusLabel({ phase }: { phase: string }) {
  switch (phase) {
    case 'ready':
      return <Trans>Ready</Trans>;
    case 'starting':
    case 'checking':
      return <Trans>Preparing</Trans>;
    case 'recording':
      return <Trans>Recording</Trans>;
    case 'pausing':
      return <Trans>Pausing</Trans>;
    case 'paused':
      return <Trans>Paused</Trans>;
    case 'cancelling':
      return <Trans>Cancelling</Trans>;
    case 'cancelled':
      return <Trans>Cancelled</Trans>;
    case 'exporting':
      return <Trans>Exporting</Trans>;
    case 'interrupted':
      return <Trans>Interrupted</Trans>;
    case 'completed':
      return <Trans>Completed</Trans>;
    default:
      return <Trans>Failed</Trans>;
  }
}

export function JobStatusBadge({ phase }: { phase: string }) {
  const isCompleted = phase === 'completed';
  const isActive = isStudioPhaseActive(phase);
  const isWarning = phase === 'paused' || phase === 'interrupted';
  const isFailed = phase === 'failed';
  const isNeutral = !isCompleted && !isActive && !isWarning && !isFailed;

  return (
    <span
      className={clsx('inline-flex shrink-0 items-center gap-4 rounded-6 px-8 py-2 text-caption whitespace-nowrap', {
        'bg-green-400/15 text-green-700': isCompleted,
        'bg-blue-600/15 text-blue-600': isActive,
        'bg-orange-400/15 text-orange-700': isWarning,
        'bg-red-500/15 text-red-600': isFailed,
        'bg-gray-200 text-gray-800': isNeutral,
      })}
    >
      <JobStatusIcon phase={phase} />
      <JobStatusLabel phase={phase} />
    </span>
  );
}
