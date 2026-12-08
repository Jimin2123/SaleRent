import { parseDuration } from './token.service.js';

describe('parseDuration', () => {
  it.each([
    ['30s', 30],
    ['30m', 1800],
    ['12h', 43200],
    ['7d', 604800],
  ])('%s → %i초', (value, expected) => {
    expect(parseDuration(value)).toBe(expected);
  });

  it.each(['', '7', '7w', '-1d', '1.5h'])('형식이 아니면 오류 (%j)', (value) => {
    expect(() => parseDuration(value)).toThrow();
  });
});
