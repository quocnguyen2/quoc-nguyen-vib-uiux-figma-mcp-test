import { test } from '@playwright/test';
import { STATES, SUITES } from '../../src/catalog';
import { BOTH, checks, listOrNone, NONE } from '../../src/checks';

test.describe(SUITES.popup, () => {
  test.describe('Validation', { tag: '@Validation' }, () => {
    for (const screen of ['popup-duplicate', 'popup-limit'] as const) {
      for (const viewport of BOTH) {
        const check = checks(screen, viewport);
        test(...check.value(`Có đủ tiêu đề và nội dung: ${STATES[screen]}`, 'Phần còn thiếu', NONE, ({ elements: { title, body } }) =>
          listOrNone([...(title?.text?.trim() ? [] : ['tiêu đề']), ...(body?.text?.trim() ? [] : ['nội dung'])])));
      }
    }
  });
});
