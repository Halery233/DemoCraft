import fs from 'node:fs/promises';
import path from 'node:path';
import { isWindows } from 'csdm/node/os/is-windows';

type ProxyConfig = {
  httpProxy?: string;
  httpsProxy?: string;
};

function normalizeProxyUrl(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    return trimmed;
  }
  return `http://${trimmed}`;
}

export function parseWindowsProxyServer(proxyServer: string): ProxyConfig {
  const trimmed = proxyServer.trim();
  if (!trimmed) {
    return {};
  }

  if (!trimmed.includes('=')) {
    const url = normalizeProxyUrl(trimmed);
    return url ? { httpProxy: url, httpsProxy: url } : {};
  }

  const config: ProxyConfig = {};
  for (const part of trimmed.split(';')) {
    const [scheme, value] = part.split('=');
    if (!scheme || !value) continue;
    const key = scheme.trim().toLowerCase();
    const url = normalizeProxyUrl(value);
    if (!url) continue;
    if (key === 'http') {
      config.httpProxy = url;
    } else if (key === 'https') {
      config.httpsProxy = url;
    }
  }
  return config;
}

export function extractLoopbackHosts(hostsContent: string): string[] {
  const hosts = new Set<string>();
  for (const rawLine of hostsContent.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;
    const ip = parts[0];
    if (ip !== '127.0.0.1' && ip !== '::1') continue;
    for (const host of parts.slice(1)) {
      const normalized = host.trim().toLowerCase();
      if (normalized && normalized !== 'localhost') {
        hosts.add(normalized);
      }
    }
  }
  return [...hosts];
}

export function parseWindowsProxyOverride(proxyOverride: string): string[] {
  const entries: string[] = [];
  for (const rawItem of proxyOverride.split(';')) {
    const item = rawItem.trim();
    if (!item || item.toLowerCase() === '<local>') continue;
    if (item.startsWith('*.')) {
      entries.push(item.slice(1));
    } else {
      entries.push(item);
    }
  }
  return entries;
}

export async function getSystemProxyEnv(currentEnv: NodeJS.ProcessEnv = process.env): Promise<Record<string, string>> {
  if (!isWindows) {
    return {};
  }

  // Respect explicit user proxy environment variables if already configured.
  if (currentEnv.HTTP_PROXY || currentEnv.HTTPS_PROXY || currentEnv.http_proxy || currentEnv.https_proxy) {
    return {};
  }

  try {
    const { HKEY, enumerateValues } = await import('registry-js');
    // registry-js leaves holes in the array for value types it doesn't support (e.g. REG_BINARY, REG_QWORD).
    const values = enumerateValues(
      HKEY.HKEY_CURRENT_USER,
      'Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings',
    ).filter(Boolean);
    const proxyEnable = values.find((entry) => entry.name === 'ProxyEnable')?.data;
    const proxyServer = values.find((entry) => entry.name === 'ProxyServer')?.data;
    const proxyOverride = values.find((entry) => entry.name === 'ProxyOverride')?.data;

    if (proxyEnable !== 1 || typeof proxyServer !== 'string') {
      return {};
    }

    const parsed = parseWindowsProxyServer(proxyServer);
    if (!parsed.httpProxy && !parsed.httpsProxy) {
      return {};
    }

    const noProxyItems = new Set<string>(['localhost', '127.0.0.1', '::1']);
    const existingNoProxy = currentEnv.NO_PROXY || currentEnv.no_proxy;
    if (existingNoProxy) {
      for (const item of existingNoProxy.split(',')) {
        const trimmed = item.trim();
        if (trimmed) noProxyItems.add(trimmed);
      }
    }

    if (typeof proxyOverride === 'string') {
      for (const item of parseWindowsProxyOverride(proxyOverride)) {
        noProxyItems.add(item);
      }
    }

    // Hosts entries redirected to loopback (e.g. SteamCommunity 302) must bypass the external proxy
    // so they connect directly to the local accelerator while trusting the Windows root CA.
    const systemRoot = currentEnv.SystemRoot || 'C:\\Windows';
    const hostsPath = path.join(systemRoot, 'System32', 'drivers', 'etc', 'hosts');
    try {
      const hostsContent = await fs.readFile(hostsPath, 'utf8');
      for (const host of extractLoopbackHosts(hostsContent)) {
        noProxyItems.add(host);
      }
    } catch {
      // Ignore if hosts file is unreadable.
    }

    const result: Record<string, string> = {
      NO_PROXY: [...noProxyItems].join(','),
    };
    if (parsed.httpProxy) {
      result.HTTP_PROXY = parsed.httpProxy;
    }
    if (parsed.httpsProxy) {
      result.HTTPS_PROXY = parsed.httpsProxy;
    }
    return result;
  } catch (error) {
    logger.warn('Failed to read Windows system proxy settings');
    logger.warn(error);
    return {};
  }
}
