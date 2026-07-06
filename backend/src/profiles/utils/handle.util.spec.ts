import { normalizeHandle } from './handle.util';

describe('normalizeHandle', () => {
  it('lowercases mixed-case handles', () => {
    expect(normalizeHandle('Jane_Dev')).toBe('jane_dev');
  });
});
