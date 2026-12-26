import { test } from '@playwright/test';
import { FIELDS, SUITES } from '../../src/catalog';
import { BOTH, checks, listOrNone, NONE, outcomeOf } from '../../src/checks';
import { ESCAPED } from '../../src/site';

test.describe(SUITES.form, () => {
  test.describe('Workflow', { tag: '@Workflow' }, () => {
    for (const viewport of BOTH) {
      const check = checks('form-empty', viewport);
      test(...check.behavior('branch-locked'));
      test(...check.behavior('branch-unlocks'));
      test(...check.behavior('branch-per-city'));
    }

    for (const viewport of BOTH) {
      const check = checks('form-error', viewport);
      test(...check.value('Bấm Gửi khi form trống thì vẫn ở lại trang đăng ký', 'Đường dẫn', '/vn/vay-mua-nha/dang-ky', ({ url }) => new URL(url).pathname));
    }

    for (const viewport of BOTH) {
      const check = checks('form-filled', viewport);
      test(...check.value('Điền được tất cả các ô', 'Ô chưa có giá trị', NONE, ({ elements }) =>
        listOrNone(FIELDS.filter((f) => !elements[`${f.id}-value`]?.text?.trim()).map((f) => f.name))));
      test(...check.value('Bộ test không gửi dữ liệu nào tới ngân hàng', 'Request bị lọt', NONE, ({ blocked }) =>
        listOrNone([...blocked.filter((r) => r.startsWith(ESCAPED)), ...outcomeOf(viewport, 'escaped').problems])));
    }

  });
});
