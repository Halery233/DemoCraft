// One pair of listeners per zoomable chart, independent of key repeats and option updates.
export function bindChartZoom(
  target: Pick<Window, 'addEventListener' | 'removeEventListener'>,
  setLocked: (locked: boolean) => void,
) {
  let held = false;
  function down(event: KeyboardEvent) {
    if (held || event.key !== 'Shift' || event.repeat) return;
    held = true;
    setLocked(false);
  }
  function reset() {
    if (!held) return;
    held = false;
    setLocked(true);
  }
  function up(event: KeyboardEvent) {
    if (event.key === 'Shift' && !event.shiftKey) reset();
  }
  target.addEventListener('keydown', down);
  target.addEventListener('keyup', up);
  target.addEventListener('blur', reset);
  return () => {
    target.removeEventListener('keydown', down);
    target.removeEventListener('keyup', up);
    target.removeEventListener('blur', reset);
    reset();
  };
}
