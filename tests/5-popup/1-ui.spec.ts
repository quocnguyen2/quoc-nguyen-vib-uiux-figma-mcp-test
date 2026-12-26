import { test } from '@playwright/test';
import { SUITES } from '../../src/catalog';
import { BOTH, checks } from '../../src/checks';

test.describe(SUITES.popup, () => {
  test.describe('UI', { tag: '@UI' }, () => {
    for (const screen of ['popup-duplicate', 'popup-limit'] as const) {
      for (const viewport of BOTH) {
        const check = checks(screen, viewport);
        test(...check.looksLikeDesign());
      }
    }
  });
});
