import { expect, it } from 'vitest';
import { suggestedRiserCount } from '$lib/utils/stairLevels';

it('suggests about 18 cm risers when the riser height is far off (#94)', () => {
  // 3 risers for 300 cm is 100 cm each: suggest 17 (17.6 cm).
  expect(suggestedRiserCount(300, 3)).toBe(17);
  // Too many: 30 risers for 260 cm is 8.7 cm each.
  expect(suggestedRiserCount(260, 30)).toBe(14);
});

it('stays quiet for a comfortable stair and within the field limits', () => {
  expect(suggestedRiserCount(300, 17)).toBeNull();
  expect(suggestedRiserCount(260, 14)).toBeNull();
  // A 20 m flight cannot get comfortable within 30 risers; the hint still offers the most there are.
  expect(suggestedRiserCount(2000, 14)).toBe(30);
  expect(suggestedRiserCount(2000, 30)).toBeNull();
  // One low step cannot get comfortable within 3 risers.
  expect(suggestedRiserCount(10, 3)).toBeNull();
});
