import { describe, expect, it } from 'vite-plus/test';
import { extractLoopbackHosts, parseWindowsProxyOverride, parseWindowsProxyServer } from './get-system-proxy-env';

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
