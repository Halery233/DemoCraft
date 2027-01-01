export function stepTimelineFrame(seconds: number, direction: -1 | 1, fps: number, duration: number) {
  const rate = fps > 0 ? fps : 60;
  // A cut or a seek may sit between two frames. Step to the next boundary in the requested direction.
  const frame = seconds * rate;
  const next = direction === 1 ? Math.floor(frame + 1e-6) + 1 : Math.ceil(frame - 1e-6) - 1;
  return Math.max(0, Math.min(duration, next / rate));
}

// The end timestamp is exclusive. Preserve an intentional stop at the end on unrelated edits.
export function playheadAfterEdit(seconds: number, previousEnd: number, end: number, fps: number) {
  if (seconds > end || (seconds === end && previousEnd > end)) {
    return stepTimelineFrame(end, -1, fps, end);
  }
  return seconds;
}

export function preciseTime(seconds: number) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const minutes = Math.floor(ms / 60000);
  const whole = Math.floor(ms / 1000) % 60;
  return `${String(minutes).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
}

export function parseTimelineTime(text: string) {
  const match = /^(?:(\d+):([0-5]?\d)|(\d+))(?:[.,](\d{1,3}))?$/.exec(text.trim());
  if (!match) return null;
  const seconds = Number(match[1] ?? 0) * 60 + Number(match[2] ?? match[3]) + Number('0.' + (match[4] ?? '0'));
  return Number.isFinite(seconds) ? seconds : null;
}
