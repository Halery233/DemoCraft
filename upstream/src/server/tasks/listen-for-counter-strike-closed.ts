import { minimumBackgroundSessionMinutes } from 'csdm/common/download/background-session';
import { isCounterStrikeRunning } from 'csdm/node/counter-strike/is-counter-strike-running';
import { getSettings } from 'csdm/node/settings/get-settings';
import { downloadEnabledPlatforms, hasBackgroundDownloads } from './download-last-matches-if-necessary';

const idleInterval = 30_000;
const runningInterval = 5000;
let stop: (() => void) | undefined;

export function stopListeningForCounterStrikeClosed() {
  stop?.();
  stop = undefined;
}

export function listenForCounterStrikeClosed() {
  stopListeningForCounterStrikeClosed();
  let startedAt: number | undefined;
  let stopped = false;

  const check = async () => {
    try {
      const { download } = await getSettings();
      if (stopped || !hasBackgroundDownloads(download)) {
        startedAt = undefined;
        return;
      }
      const running = await isCounterStrikeRunning();
      if (stopped) {
        return;
      }
      if (running) {
        startedAt ??= Date.now();
      } else if (startedAt !== undefined) {
        const elapsed = Date.now() - startedAt;
        startedAt = undefined;
        if (elapsed > minimumBackgroundSessionMinutes * 60_000) {
          await downloadEnabledPlatforms(download, 'InBackground');
        }
      }
    } catch (error) {
      logger.error('Failed to check for downloads after CS exited', error);
    } finally {
      // A stopped or replaced listener must never reschedule itself after an async check.
      if (!stopped) {
        timer = setTimeout(check, startedAt === undefined ? idleInterval : runningInterval);
      }
    }
  };

  let timer = setTimeout(check, idleInterval);
  stop = () => {
    stopped = true;
    clearTimeout(timer);
  };
}
