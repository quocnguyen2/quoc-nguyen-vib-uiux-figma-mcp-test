import { test } from '@playwright/test';
import { SUITES } from '../../src/catalog';
import { BOTH, checks } from '../../src/checks';

test.describe(SUITES.form, () => {
  test.describe('Validation', { tag: '@Validation' }, () => {
    for (const viewport of BOTH) {
      const check = checks('form-empty', viewport);
      test(...check.readsLikeDesign());
    }

    for (const viewport of BOTH) {
      const check = checks('form-error', viewport);
      test(...check.readsLikeDesign());
      test(...check.behavior('empty-submit'));
    }

    for (const viewport of BOTH) {
      const check = checks('form-filled', viewport);
      test(...check.readsLikeDesign());
      test(...check.behavior('errors-clear'));
    }

  });
});
