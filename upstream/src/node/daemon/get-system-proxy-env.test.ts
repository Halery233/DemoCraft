import { describe, expect, it, vi } from 'vite-plus/test';
import {
  extractLoopbackHosts,
  getSystemProxyEnv,
  parseWindowsProxyOverride,
  parseWindowsProxyServer,
} from './get-system-proxy-env';

vi.mock('csdm/node/os/is-windows', () => ({ isWindows: true }));
vi.mock('registry-js', () => {
  // registry-js leaves holes for the value types it does not support, such as REG_BINARY and REG_QWORD.
  const values: unknown[] = [];
  values[1] = { name: 'ProxyEnable', type: 'REG_DWORD', data: 1 };
  values[3] = { name: 'ProxyServer', type: 'REG_SZ', data: '127.0.0.1:7890' };
  values[4] = { name: 'ProxyOverride', type: 'REG_SZ', data: '*.local;<local>' };
  return { HKEY: { HKEY_CURRENT_USER: 'HKEY_CURRENT_USER' }, enumerateValues: () => values };
});

describe('getSystemProxyEnv', () => {
  it('reads the proxy when the registry key has values of unsupported types', async () => {
    const env = await getSystemProxyEnv({ SystemRoot: 'missing' } as unknown as NodeJS.ProcessEnv);
    expect(env).toEqual({
      HTTP_PROXY: 'http://127.0.0.1:7890',
      HTTPS_PROXY: 'http://127.0.0.1:7890',
      NO_PROXY: 'localhost,127.0.0.1,::1,.local',
    });
  });
});

describe('get-system-proxy-env helpers', () => {
  it('parses single host:port proxy server values', () => {
    expect(parseWindowsProxyServer('127.0.0.1:7890')).toEqual({
      httpProxy: 'http://127.0.0.1:7890',
      httpsProxy: 'http://127.0.0.1:7890',
    });
  });

  it('parses per-protocol Windows proxy server values', () => {
    expect(parseWindowsProxyServer('http=127.0.0.1:8080;https=127.0.0.1:8443')).toEqual({
      httpProxy: 'http://127.0.0.1:8080',
      httpsProxy: 'http://127.0.0.1:8443',
    });
  });

  it('extracts loopback-mapped domains from hosts content', () => {
    const hosts = [
      '# comment',
      '127.0.0.1 localhost',
      '127.0.0.1 api.steampowered.com #S302',
      '::1 steamcommunity.com',
      '192.168.1.10 local.dev',
    ].join('\n');
    expect(extractLoopbackHosts(hosts)).toEqual(['api.steampowered.com', 'steamcommunity.com']);
  });

  it('parses Windows proxy override patterns', () => {
    expect(parseWindowsProxyOverride('localhost;127.*;*.local;<local>')).toEqual(['localhost', '127.*', '.local']);
  });
});
