import type { Demo } from 'csdm/common/types/demo';
import { db } from 'csdm/node/database/database';
import { demoRowToDemo } from './demo-row-to-demo';
import { fetchChecksumTags } from '../tags/fetch-checksum-tags';

export async function fetchDemosByFilePaths(filePaths: string[]): Promise<Demo[]> {
  if (filePaths.length === 0) {
    return [];
  }

  const rows = await db
    .selectFrom('demos')
    .selectAll()
    .innerJoin('demo_paths', 'demo_paths.checksum', 'demos.checksum')
    .select(['demo_paths.file_path', 'demo_paths.checksum'])
    .leftJoin('comments', 'comments.checksum', 'demos.checksum')
    .select('comments.comment')
    .leftJoin('matches', 'matches.checksum', 'demos.checksum')
    .select('matches.analyze_date as analyzeDate')
    .where((eb) => eb('demo_paths.file_path', '=', eb.fn.any(eb.val(filePaths))))
    .execute();

  const tags = await fetchChecksumTags(rows.map((row) => row.checksum));
  return rows.map((row) => demoRowToDemo(row, row.file_path, tags.get(row.checksum) ?? [], row.comment));
}
