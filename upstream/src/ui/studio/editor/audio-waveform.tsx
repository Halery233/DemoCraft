import React, { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import type { Waveform } from 'csdm/server/handlers/renderer-process/video/studio-waveform';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import type { EditorAudioClip } from './editor-types';

export const AudioWaveform = React.memo(function AudioWaveform({
  clip,
  width,
}: {
  clip: EditorAudioClip;
  width: number;
}) {
  const client = useWebSocketClient();
  const { path, trimIn, trimOut, muted, volume } = clip;
  const [loaded, setLoaded] = useState<{ path: string; data: Waveform }>();
  useEffect(() => {
    let cancelled = false;
    void client
      .send({ name: RendererClientMessageName.StudioWaveform, payload: path })
      .then((data) => {
        if (data && !cancelled) setLoaded({ path, data });
      })
      .catch(() => {
        // A missing waveform does not prevent playback or editing.
      });
    return () => {
      cancelled = true;
    };
  }, [client, path]);

  const data = loaded?.path === path ? loaded.data : undefined;
  const bars = Math.min(4096, Math.max(1, Math.floor(width / 3)));
  const shape = useMemo(() => {
    if (!data) return '';
    const { peaks, secondsPerPeak } = data;
    const start = trimIn / secondsPerPeak;
    const step = (trimOut - trimIn) / secondsPerPeak / bars;
    let result = '';
    for (let i = 0; i < bars; i++) {
      const end = Math.min(peaks.length, Math.ceil(start + (i + 1) * step));
      let peak = 0;
      for (let j = Math.max(0, Math.floor(start + i * step)); j < end; j++) peak = Math.max(peak, peaks[j]);
      const height = Math.max(0.5, (peak / 255) * 10);
      // oxlint-disable-next-line lingui/no-unlocalized-strings -- SVG path commands
      result += `M${i + 0.5} ${(10 - height).toFixed(1)}v${(height * 2).toFixed(1)}`;
    }
    return result;
  }, [data, trimIn, trimOut, bars]);

  if (!shape) return null;
  return (
    <svg
      className={clsx(
        'pointer-events-none absolute inset-x-0 bottom-2 h-20 w-full fill-none text-green-700 dark:text-green-400',
        muted || volume === 0 ? 'opacity-25' : 'opacity-80',
      )}
      aria-hidden="true"
      viewBox={`0 0 ${bars} 20`}
      preserveAspectRatio="none"
    >
      <path d={shape} stroke="currentColor" strokeWidth={0.72} />
    </svg>
  );
});
