import { describe, it, expect } from 'vitest';
import { stripFences } from '../../src/lib/llm';

describe('stripFences', () => {
  it('strips ```json fences', () => {
    expect(stripFences('```json\n{"a":1}\n```')).toBe('{"a":1}');
  });
  it('strips bare ``` fences', () => {
    expect(stripFences('```\n{"a":1}\n```')).toBe('{"a":1}');
  });
  it('leaves bare JSON alone', () => {
    expect(stripFences('{"a":1}')).toBe('{"a":1}');
  });
  it('trims whitespace', () => {
    expect(stripFences('   \n{"a":1}\n   ')).toBe('{"a":1}');
  });
});
