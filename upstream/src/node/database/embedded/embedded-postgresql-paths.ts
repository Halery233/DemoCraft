import fs from 'node:fs';
import path from 'node:path';
import { getStaticFolderPath } from 'csdm/node/filesystem/get-static-folder-path';
import { getAppFolderPath } from 'csdm/node/filesystem/get-app-folder-path';
import { isWindows } from 'csdm/node/os/is-windows';

export type ExecutableName = 'initdb' | 'pg_ctl' | 'postgres';

const ASCII_ONLY_REGEX = /^[\x20-\x7E]+$/;

// On Windows, PostgreSQL's initdb/postgres binaries receive non-ASCII paths in the system ANSI codepage (e.g. GBK),
// which causes "FATAL: invalid byte sequence for encoding UTF8" when installed in a Chinese folder or Chinese username.
// Creating an NTFS directory junction under C:\Users\Public\DemoCraft\pg-links gives PostgreSQL a pure-ASCII path
// without requiring admin privileges or duplicating files on disk.
function ensureAsciiDirectoryPath(targetPath: string, linkName: string): string {
  if (!isWindows || ASCII_ONLY_REGEX.test(targetPath)) {
    return targetPath;
  }

  try {
    fs.mkdirSync(targetPath, { recursive: true });
    const publicBase =
      process.env.PUBLIC && ASCII_ONLY_REGEX.test(process.env.PUBLIC) ? process.env.PUBLIC : 'C:\\Users\\Public';
    const linksRoot = path.join(publicBase, 'DemoCraft', 'pg-links');
    fs.mkdirSync(linksRoot, { recursive: true });
    const linkPath = path.join(linksRoot, linkName);

    let needsCreate = true;
    try {
      const stat = fs.lstatSync(linkPath);
      if (stat.isSymbolicLink()) {
        const currentTarget = fs.readlinkSync(linkPath);
        if (path.resolve(currentTarget).toLowerCase() === path.resolve(targetPath).toLowerCase()) {
          needsCreate = false;
        } else {
          fs.unlinkSync(linkPath);
        }
      } else {
        fs.rmSync(linkPath, { recursive: true, force: true });
      }
    } catch {
      // Link does not exist yet
    }

    if (needsCreate) {
      fs.symlinkSync(targetPath, linkPath, 'junction');
    }

    return linkPath;
  } catch (error) {
    logger.warn(`Failed to create ASCII junction for PostgreSQL path ${targetPath}`);
    logger.warn(error);
    return targetPath;
  }
}

export function getEmbeddedPostgreSqlBinariesFolderPath() {
  const realPath = path.join(getStaticFolderPath(), 'postgres');
  return ensureAsciiDirectoryPath(realPath, 'postgres-bin');
}

export function getEmbeddedPostgreSqlExecutablePath(name: ExecutableName) {
  return path.join(getEmbeddedPostgreSqlBinariesFolderPath(), 'bin', isWindows ? `${name}.exe` : name);
}

// Folder holding everything the embedded server writes: the data folder, its password and the log file.
export function getEmbeddedDatabaseFolderPath() {
  const realPath = path.join(getAppFolderPath(), 'postgres');
  return ensureAsciiDirectoryPath(realPath, 'postgres-data');
}

export function getEmbeddedDatabaseDataFolderPath() {
  return path.join(getEmbeddedDatabaseFolderPath(), 'data');
}

export function getEmbeddedDatabasePasswordFilePath() {
  return path.join(getEmbeddedDatabaseFolderPath(), 'password');
}

// Output of pg_ctl start and everything the server logs afterwards, it holds the current session only.
export function getEmbeddedDatabaseLogFilePath() {
  return path.join(getEmbeddedDatabaseFolderPath(), 'postgresql.log');
}
