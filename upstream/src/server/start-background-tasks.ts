import { downloadLastMatchesIfNecessary } from 'csdm/server/tasks/download-last-matches-if-necessary';
import {
  listenForCounterStrikeClosed,
  stopListeningForCounterStrikeClosed,
} from './tasks/listen-for-counter-strike-closed';
import { checkForNewBannedSteamAccounts } from './tasks/check-for-new-banned-steam-accounts';

let scheduledTasksIntervalId: NodeJS.Timeout | null = null;

export async function startBackgroundTasks() {
  // Prevents starting background tasks multiple times.
  // e.g. when the renderer window is closed and opened again.
  if (scheduledTasksIntervalId) {
    return;
  }

  listenForCounterStrikeClosed();
  const runScheduledTasks = async () => {
    try {
      await checkForNewBannedSteamAccounts();
    } catch (error) {
      logger.error('Failed to run scheduled checks', error);
    }
  };

  // Register before yielding so concurrent renderer initializations cannot schedule duplicate work.
  const intervalInMs = 3_600_000; // 1 hour
  scheduledTasksIntervalId = setInterval(runScheduledTasks, intervalInMs);
  try {
    await downloadLastMatchesIfNecessary();
  } catch (error) {
    logger.error('Failed to initialize automatic downloads', error);
  }
  if (scheduledTasksIntervalId) {
    await runScheduledTasks();
  }
}

export function stopBackgroundTasks() {
  stopListeningForCounterStrikeClosed();
  if (scheduledTasksIntervalId) {
    clearInterval(scheduledTasksIntervalId);
  }
  scheduledTasksIntervalId = null;
}
