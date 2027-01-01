import { db } from 'csdm/node/database/database';
import type { CommentRow } from './comment-table';

export async function fetchComments(checksums: string[]) {
  const rows: CommentRow[] = await db
    .selectFrom('comments')
    .select(['checksum', 'comment'])
    .where((eb) => eb('checksum', '=', eb.fn.any(eb.val(checksums))))
    .execute();
  return new Map(rows.map((row) => [row.checksum, row.comment]));
}
