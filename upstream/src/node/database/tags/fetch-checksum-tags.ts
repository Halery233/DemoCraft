import { db } from 'csdm/node/database/database';

export async function fetchChecksumTags(checksums: string[]) {
  const tags = new Map<string, string[]>();
  if (checksums.length === 0) return tags;
  const rows = await db
    .selectFrom('checksum_tags')
    .select(['checksum', 'tag_id'])
    .where((eb) => eb('checksum', '=', eb.fn.any(eb.val(checksums))))
    .execute();
  for (const row of rows) {
    const group = tags.get(row.checksum);
    if (group) group.push(String(row.tag_id));
    else tags.set(row.checksum, [String(row.tag_id)]);
  }
  return tags;
}
