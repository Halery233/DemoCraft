import { db } from '../database';

export async function fetchDownloadedMatchIds() {
  const rows = await db.selectFrom('download_history').select('match_id').execute();
  return new Set(rows.map(({ match_id }) => match_id));
}
