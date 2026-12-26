# Test UI/UX form vay mua nhà VIB theo Figma

Tool automation dùng Playwright để so form vay mua nhà trên web VIB với bản thiết kế Figma. Số liệu thiết kế được lấy qua Figma MCP Server. Chỗ nào web khác thiết kế thì test FAIL, kèm ảnh Figma và ảnh web đặt cạnh nhau.

## Yêu cầu bài test

| | |
|---|---|
| Đề bài | Viết tool automation ứng dụng Figma MCP Server test UI/UX form vay mua nhà |
| Figma | [Website form sample](https://www.figma.com/design/51trsuIqCxmapgxQO9hOCw/Website-form-sample--Copy-?node-id=1-34) |
| Web | https://www.vib.com.vn/vn/vay-mua-nha/dang-ky |
| Bài nộp | Link git code và hướng dẫn chạy |

## Hướng dẫn chạy

**1. Chuẩn bị**

- [Node.js](https://nodejs.org) 20 trở lên
- Google Chrome
- Máy có màn hình desktop và vào được vib.com.vn. Web chặn trình duyệt chạy ẩn, nên test mở cửa sổ Chrome thật.

Không cần tài khoản Figma, access token hay MCP. Số liệu và ảnh thiết kế đã nằm trong thư mục `design/`.

**2. Tải code và cài đặt**

```bash
git clone https://github.com/quocnguyen2/quoc-nguyen-vib-uiux-figma-mcp-test.git
cd quoc-nguyen-vib-uiux-figma-mcp-test
npm ci
```

**3. Chạy test**

```bash
npm test
```

Mất khoảng 2 phút. Vài cửa sổ Chrome sẽ tự mở rồi tự đóng, đừng bấm vào chúng trong lúc chạy.

**4. Xem kết quả**

- Mở `reports/bao-cao.html` bằng trình duyệt: báo cáo tổng hợp, lỗi quan trọng nằm trên cùng, có ảnh đối chứng. Repo có sẵn báo cáo của lần chạy gần nhất nên xem được ngay mà chưa cần chạy.
- `npm run report`: báo cáo Playwright, chi tiết từng test.

> Nhiều test FAIL là kết quả đúng, vì đó là những chỗ web khác thiết kế. `npm test` cũng kết thúc với mã lỗi 1 vì lý do này.

## Kiểm tra những gì

Mỗi test chạy trên desktop (1440px) và mobile (375px).

| Màn hình | UI | UX | Validation | Workflow |
|---|:-:|:-:|:-:|:-:|
| 1. Form đăng ký | ✓ | ✓ | ✓ | ✓ |
| 2. Màn hình OTP | ✓ | ✓ | ✓ | |
| 3. Đăng ký thành công | ✓ | ✓ | ✓ | ✓ |
| 4. Không đủ điều kiện vay | ✓ | ✓ | ✓ | ✓ |
| 5. Popup trùng hồ sơ, gửi quá số lần | ✓ | ✓ | ✓ | |

Chạy riêng một màn hình: `npm run test:form`, `test:otp`, `test:success`, `test:reject`, `test:popup`. Chạy riêng một nhóm: `npm run test:ui`, `test:ux`, `test:validation`, `test:workflow`.

## Figma MCP được dùng thế nào

1. Công cụ `use_figma` của Figma MCP đọc bản vẽ: vị trí, kích thước, chữ, font, màu của từng thành phần. Kết quả lưu vào `design/`. Bước này chỉ làm một lần.
2. Khi chạy test, Playwright mở web thật, đo đúng các thành phần đó rồi so với `design/`.

Riêng OTP và popup được đo từ ảnh chụp bản vẽ trên web Figma, vì gói Figma miễn phí đã hết lượt gọi MCP. File `.mcp.json` chỉ dùng khi cần lấy lại số liệu.

## Chạy trên GitHub Actions

Vào tab **Actions**, chọn **Test UI/UX**, bấm **Run workflow**. Mất khoảng 3 phút. Báo cáo nằm ở mục **Artifacts** cuối trang của lần chạy ([các lần chạy](https://github.com/quocnguyen2/quoc-nguyen-vib-uiux-figma-mcp-test/actions/workflows/test.yml)). Lần chạy hiện màu đỏ khi web khác thiết kế.

## An toàn

Test không gửi hồ sơ nào tới VIB. Mọi request gửi dữ liệu đều bị chặn, còn OTP và popup được mở bằng câu trả lời giả lập của máy chủ ngay trong trình duyệt.

Cấu trúc code, sai số cho phép, giới hạn và cách sửa bộ test: xem [docs/CHI-TIET.md](docs/CHI-TIET.md).
