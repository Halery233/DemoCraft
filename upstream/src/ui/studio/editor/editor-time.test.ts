import { describe, expect, it } from 'vite-plus/test';
import { parseTimelineTime, playheadAfterEdit, preciseTime, stepTimelineFrame } from './editor-time';

describe('timeline navigation', () => {
  it('steps through 60 frames without accumulating rounding error', () => {
    let time = 0;
    for (let i = 0; i < 60; i++) time = stepTimelineFrame(time, 1, 60, 4);
    expect(time).toBe(1);
    for (let i = 0; i < 60; i++) time = stepTimelineFrame(time, -1, 60, 4);
    expect(time).toBe(0);
  });

  it('steps from between frames in either direction and clamps at the ends', () => {
    expect(stepTimelineFrame(0.04, 1, 30, 2)).toBe(2 / 30);
    expect(stepTimelineFrame(0.04, -1, 30, 2)).toBe(1 / 30);
    expect(stepTimelineFrame(0, -1, 60, 1)).toBe(0);
    expect(stepTimelineFrame(1.133, -1, 30, 1.133)).toBe(33 / 30);
    expect(stepTimelineFrame(0, -1, 30, 0)).toBe(0);
    expect(stepTimelineFrame(1, 1, 60, 1.01)).toBe(1.01);
  });

  it('keeps the last visible frame when the cut lands on or before the playhead', () => {
    expect(playheadAfterEdit(6.5, 24.642, 1.133, 30)).toBe(1.1);
    expect(playheadAfterEdit(1.133, 24.642, 1.133, 30)).toBe(1.1);
    expect(playheadAfterEdit(1, 2, 1, 60)).toBe(59 / 60);
    expect(playheadAfterEdit(1, 2, 0, 30)).toBe(0);
    expect(playheadAfterEdit(1, 1, 1, 60)).toBe(1);
    expect(playheadAfterEdit(0.5, 2, 1, 60)).toBe(0.5);
  });

  it('accepts minutes or seconds, including decimal commas, and carries across minutes', () => {
    expect(preciseTime(59.9999)).toBe('01:00.000');
    expect(parseTimelineTime('01:02.125')).toBe(62.125);
    expect(parseTimelineTime('62,125')).toBe(62.125);
    for (const invalid of ['1:60', '-3', 'abc', '', '2:3:4', '3.8888']) expect(parseTimelineTime(invalid)).toBeNull();
  });
});
