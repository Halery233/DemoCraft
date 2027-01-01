import { expect, it, vi } from 'vite-plus/test';
import { bindChartZoom } from './chart-zoom';

it('only toggles once per Shift press, relocks on blur and removes every listener', () => {
  const target = new EventTarget();
  const lock = vi.fn();
  const unbind = bindChartZoom(target, lock);
  const key = (type: string, key: string, repeat = false) =>
    target.dispatchEvent(Object.assign(new Event(type), { key, repeat, shiftKey: type === 'keydown' }));
  key('keydown', 'Shift');
  for (let i = 0; i < 100; i++) key('keydown', 'Shift', true);
  key('keyup', 'a');
  expect(lock.mock.calls).toEqual([[false]]);
  target.dispatchEvent(new Event('blur'));
  key('keyup', 'Shift');
  key('keydown', 'Shift');
  key('keyup', 'Shift');
  key('keydown', 'Shift');
  unbind();
  key('keyup', 'Shift');
  key('keydown', 'Shift');
  expect(lock.mock.calls).toEqual([[false], [true], [false], [true], [false], [true]]);
});
