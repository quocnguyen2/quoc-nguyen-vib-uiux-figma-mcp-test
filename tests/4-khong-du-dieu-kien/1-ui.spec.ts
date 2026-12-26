import { test } from '@playwright/test';
import { SUITES } from '../../src/catalog';
import { BOTH, checks } from '../../src/checks';

test.describe(SUITES.reject, () => {
  test.describe('UI', { tag: '@UI' }, () => {
    for (const viewport of BOTH) {
      const check = checks('reject', viewport);
      test(...check.looksLikeDesign());
    }

  });
});
