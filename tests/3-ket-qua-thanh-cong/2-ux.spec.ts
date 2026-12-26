import { test } from '@playwright/test';
import { SUITES } from '../../src/catalog';
import { BOTH, checks } from '../../src/checks';

test.describe(SUITES.success, () => {
  test.describe('UX', { tag: '@UX' }, () => {
    for (const viewport of BOTH) {
      const check = checks('finish', viewport);
      test(...check.order('Các khối nội dung xếp đúng thứ tự như thiết kế', [
        'icon', 'title', 'message', 'message-2', 'divider', 'support', 'suggest-title', 'card-1', 'card-2', 'card-3', 'footer',
      ]));
      test(...check.noOverflow());
    }

  });
});
