import { WeaponType } from 'csdm/common/types/counter-strike';
import { db } from 'csdm/node/database/database';

type CollateralKillCountRow = { collateralKillCount: number; checksum: string };
export type CollateralKillPerMatch = { [checksum: string]: number };

export async function fetchCollateralKillCountPerMatch(checksums: string[]): Promise<CollateralKillPerMatch> {
  if (checksums.length === 0) return {};
  const { count } = db.fn;

  const subQuery = db.with('collateral_kills', (db) => {
    return db
      .selectFrom('kills')
      .select('match_checksum as checksum')
      .where((eb) => eb('match_checksum', '=', eb.fn.any(eb.val(checksums))))
      .where('weapon_type', 'not in', [WeaponType.Equipment, WeaponType.Grenade, WeaponType.Unknown, WeaponType.World])
      .groupBy(['tick', 'killer_steam_id', 'match_checksum'])
      .having(count<number>('tick'), '>', 1);
  });

  const rows: CollateralKillCountRow[] = await subQuery
    .selectFrom('collateral_kills')
    .select(['checksum', count<number>('checksum').as('collateralKillCount')])
    .groupBy('checksum')
    .execute();

  const collateralKillCountPerMatch: CollateralKillPerMatch = {};
  for (const row of rows) {
    collateralKillCountPerMatch[row.checksum] = row.collateralKillCount;
  }

  return collateralKillCountPerMatch;
}
