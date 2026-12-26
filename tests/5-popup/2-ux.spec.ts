import { test } from '@playwright/test';
import { STATES, SUITES } from '../../src/catalog';
import { BOTH, checks, NONE } from '../../src/checks';

test.describe(SUITES.popup, () => {
  test.describe('UX', { tag: '@UX' }, () => {
    for (const screen of ['popup-duplicate', 'popup-limit'] as const) {
      for (const viewport of BOTH) {
        const check = checks(screen, viewport);
        test(...check.onModal(screen, `Bấm nút X thì đóng ${STATES[screen]}`));
        test(...check.value(`Nút đóng nằm trong khung: ${STATES[screen]}`, 'Vị trí nút đóng', 'trong khung, góc trên bên phải', ({ elements: { dialog, close } }) =>
          !dialog || !close ? NONE : close.box.y < dialog.box.y ? 'ngoài khung, phía trên' : 'trong khung, góc trên bên phải', 'dialog', 'close'));
        if (viewport === 'mobile') {
          test(...check.value(`Popup phủ toàn màn hình: ${STATES[screen]}`, 'Vùng popup che', 'toàn màn hình', ({ elements: { dialog } }) =>
            !dialog ? NONE : dialog.box.y <= 2 ? 'toàn màn hình' : 'chỉ phần dưới màn hình', 'dialog'));
        }
        test(...check.noOverflow());
      }
    }
  });
});
