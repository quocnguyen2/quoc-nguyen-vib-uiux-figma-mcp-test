import { test } from '@playwright/test';
import { SUITES } from '../../src/catalog';
import { BOTH, checks } from '../../src/checks';

test.describe(SUITES.otp, () => {
  test.describe('UI', { tag: '@UI' }, () => {
    for (const viewport of BOTH) {
      const check = checks('otp', viewport);
      test(...check.looksLikeDesign());
    }
  });
});
