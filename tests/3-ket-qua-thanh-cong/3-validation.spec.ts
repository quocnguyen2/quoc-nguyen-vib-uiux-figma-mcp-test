import { test } from '@playwright/test';
import { SUITES } from '../../src/catalog';
import { BOTH, checks } from '../../src/checks';

test.describe(SUITES.success, () => {
  test.describe('Validation', { tag: '@Validation' }, () => {
    for (const viewport of BOTH) {
      const check = checks('finish', viewport);
      test(...check.readsLikeDesign());
    }

  });
});
