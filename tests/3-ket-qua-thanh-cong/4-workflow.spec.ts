import { test } from '@playwright/test';
import { SUITES } from '../../src/catalog';
import { BOTH, checks, NONE } from '../../src/checks';

test.describe(SUITES.success, () => {
  test.describe('Workflow', { tag: '@Workflow' }, () => {
    for (const viewport of BOTH) {
      const check = checks('finish', viewport);
      test(...check.value('Trang thành công mở được và hiện đúng tiêu đề', 'Tiêu đề trang', 'Cảm ơn bạn đã đăng ký!', ({ elements }) => elements.title?.text?.trim() || NONE));
    }

  });
});
