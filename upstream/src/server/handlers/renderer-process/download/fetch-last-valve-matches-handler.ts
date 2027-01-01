import { refreshValveMatches } from 'csdm/server/tasks/refresh-valve-matches';

export async function fetchLastValveMatchesHandler() {
  await refreshValveMatches();
}
