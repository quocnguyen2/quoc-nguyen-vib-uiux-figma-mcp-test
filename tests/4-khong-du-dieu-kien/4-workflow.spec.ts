import { test } from '@playwright/test';
import { SUITES } from '../../src/catalog';
import { BOTH, checks, NONE } from '../../src/checks';

test.describe(SUITES.reject, () => {
  test.describe('Workflow', { tag: '@Workflow' }, () => {
    for (const viewport of BOTH) {
      const check = checks('reject', viewport);
      test(...check.value('Trang từ chối mở được và hiện đúng tiêu đề', 'Tiêu đề trang', 'Đăng ký không thành công!', ({ elements }) => elements.title?.text?.trim() || NONE));
      test(...check.rejects('low-loan', 'Vay dưới 300 triệu thì chuyển sang trang từ chối'));
      test(...check.rejects('no-collateral', 'Không có tài sản thế chấp thì chuyển sang trang từ chối'));
    }

  });
});
