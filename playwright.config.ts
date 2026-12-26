import { defineConfig, PlaywrightTestConfig, Project } from '@playwright/test';

const realChrome: PlaywrightTestConfig['use'] = {
  channel: 'chrome',
  headless: false,
  serviceWorkers: 'block',
  launchOptions: { args: ['--hide-scrollbars'] },
};

/** Bước setup mở web, đo và chụp một lần. Các file spec chỉ đọc bản đo nên không mở trình duyệt. */
const screen = (folder: string): Project[] => [
  {
    name: `${folder}:setup`,
    testDir: `./tests/${folder}`,
    testMatch: '**/*.setup.ts',
    // Một trang tải chậm sẽ làm mọi test của màn hình đó không chạy, nên cho thêm thời gian và thử lại.
    timeout: 120_000,
    retries: 2,
    // Cần Chrome thật có cửa sổ vì web trả 403 cho trình duyệt chạy ẩn.
    use: realChrome,
  },
  { name: folder, testDir: `./tests/${folder}`, dependencies: [`${folder}:setup`] },
];
export default defineConfig({
  testDir: './tests',
  // Một luồng để chạy đúng số thứ tự của thư mục. Cần nhanh hơn thì thêm --workers=8.
  workers: 1,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', title: 'Form vay mua nhà VIB so với Figma', mergeFiles: true, noSnippets: true, noCopyPrompt: true }], ['./src/customer-report.ts']],
  // Mỗi màn hình là một project, trùng tên thư mục trong tests/. Nhóm test là tag: @UI, @UX, @Validation, @Workflow.
  projects: [
    ...screen('1-form-dang-ky'),
    ...screen('2-otp'),
    ...screen('3-ket-qua-thanh-cong'),
    ...screen('4-khong-du-dieu-kien'),
    ...screen('5-popup'),
  ],
});
