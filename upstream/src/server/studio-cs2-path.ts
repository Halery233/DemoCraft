import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { Game } from 'csdm/common/types/counter-strike';
import { getCounterStrikeExecutablePath } from 'csdm/node/counter-strike/get-counter-strike-executable-path';

export function getInsightConfigPath() {
  return path.join(process.env.APPDATA ?? '', 'CS2 Insight Agent', 'data', 'cs2-insight.config.json');
}

export async function readInsightConfigJson(): Promise<Record<string, unknown>> {
  try {
    const cfg = JSON.parse(await readFile(getInsightConfigPath(), 'utf8'));
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) throw new Error('Invalid Studio configuration');
    return cfg;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw error;
  }
}

export async function resolveStudioCs2Path(cfg: Record<string, unknown>) {
  const custom = typeof cfg.cs2_path === 'string' ? cfg.cs2_path.trim() : '';
  const cs2Path = custom || (await getCounterStrikeExecutablePath(Game.CS2).catch(() => ''));
  const cs2Ready =
    !!cs2Path &&
    path.basename(cs2Path).toLowerCase() === 'cs2.exe' &&
    (await stat(cs2Path).then(
      (file) => file.isFile(),
      () => false,
    ));
  return { cs2Path, cs2Ready };
}
