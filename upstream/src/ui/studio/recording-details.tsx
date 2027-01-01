import React, { useEffect, useState } from 'react';
import { Plural, Trans } from '@lingui/react/macro';

export function RecordingFailure({ error }: { error: string }) {
  switch (error.replace(/^(?:ValueError|FileNotFoundError): /, '')) {
    case 'worker-exit':
      return <Trans>The recorder closed unexpectedly. Resume to record the remaining clips.</Trans>;
    case 'Demo missing':
      return <Trans>The demo file was moved or deleted. Restore it, then try again.</Trans>;
    case 'Missing recording resources':
      return <Trans>Files needed for the chosen visual effects are missing.</Trans>;
    case 'Missing spectator slot':
      return <Trans>The player could not be located in this demo, so their view cannot be recorded.</Trans>;
    case 'Preset or queue changed':
      return <Trans>The recording settings changed after planning. Save them again, then retry.</Trans>;
    case 'Invalid media':
      return <Trans>Some recorded videos could not be read.</Trans>;
    case 'Incomplete recordings':
      return <Trans>The recording stopped before every clip was finished.</Trans>;
    case 'Recording output path is missing':
      return <Trans>OBS did not return a video file.</Trans>;
    case 'Recording finished, but saving it to the library failed':
      return <Trans>The clip was recorded but could not be saved to the library. Check the disk space.</Trans>;
    default:
      return error;
  }
}

export function RecordingTimeLeft({ finishAt }: { finishAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const minutes = Math.ceil((finishAt - now) / 60_000);
  if (minutes <= 1) {
    return <Trans>Less than a minute left</Trans>;
  }
  return <Plural value={minutes} one="About # minute left" other="About # minutes left" />;
}
