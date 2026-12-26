import { test } from '@playwright/test';
import { FIELDS, SUITES } from '../../src/catalog';
import { BOTH, checks, listOrNone, NONE } from '../../src/checks';

test.describe(SUITES.form, () => {
  test.describe('UX', { tag: '@UX' }, () => {
    for (const viewport of BOTH) {
      const check = checks('form-empty', viewport);
      test(...check.order('Các ô xếp đúng thứ tự như thiết kế', FIELDS.map((f) => f.id)));
      test(...check.value('Giới tính chọn sẵn là Nam', 'Giới tính chọn sẵn', 'Nam', ({ genderChecked }) =>
        genderChecked === 'gender-radio-1' ? 'Nam' : genderChecked === 'gender-radio-2' ? 'Nữ' : NONE));
      test(...check.behavior('gender-exclusive'));
      test(...check.noOverflowInUse());
    }

    for (const viewport of BOTH) {
      const check = checks('form-error', viewport);
      test(...check.value('Thông báo lỗi nằm ngay dưới ô bị lỗi', 'Ô có thông báo lỗi sai chỗ', NONE, ({ elements }) =>
        listOrNone(FIELDS.filter((f) => f.required).filter((f) => {
          const field = elements[f.id]?.box, message = elements[`${f.id}-error`]?.box;
          if (!field || !message) return true;
          const gap = message.y - (field.y + field.h);
          return gap < 0 || gap > message.h || Math.abs(message.x - field.x) > 2;
        }).map((f) => f.name))));
      test(...check.noOverflow());
    }

    for (const viewport of BOTH) {
      const check = checks('form-filled', viewport);
      test(...check.behavior('label-floats'));
      test(...check.noOverflow());
    }

    for (const viewport of BOTH) {
      const check = checks('form-empty', viewport);
      if (viewport === 'desktop') {
        test(...check.behavior('hover-loan'));
        test(...check.behavior('hover-city'));
      } else {
        test(...check.behavior('tap-loan'));
        test(...check.behavior('tap-city'));
      }
    }

  });
});
