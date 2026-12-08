import { parseTrustProxy } from './app.config.js';

describe('parseTrustProxy', () => {
  it.each([
    [undefined, false],
    ['', false],
    ['false', false],
    ['true', true],
    ['1', 1],
    ['loopback', 'loopback'],
    ['10.0.0.0/8, 172.16.0.0/12', '10.0.0.0/8, 172.16.0.0/12'],
  ])('%j → %j', (value, expected) => {
    expect(parseTrustProxy(value)).toBe(expected);
  });
});
