import { createHash } from 'node:crypto';
import { flat } from '../../src/normalize.ts';
export const hash = (s: string) => createHash('sha256').update(s).digest('hex');
export function contains(haystack: string, needle: string) {
  const norm = (s: string) =>
    flat(s)
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  const n = norm(needle);
  return !!n && (' ' + norm(haystack) + ' ').includes(' ' + n + ' ');
}
