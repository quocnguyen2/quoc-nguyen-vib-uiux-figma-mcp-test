import { test } from '@playwright/test';
import { SUITES } from '../../src/catalog';
import { BOTH, checks } from '../../src/checks';

test.describe(SUITES.reject, () => {
  test.describe('Validation', { tag: '@Validation' }, () => {
    for (const viewport of BOTH) {
      const check = checks('reject', viewport);
      test(...check.readsLikeDesign());
    }

  });
});
