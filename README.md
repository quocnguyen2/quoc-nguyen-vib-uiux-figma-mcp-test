# Test UI/UX form vay mua nhà VIB theo Figma

Tool automation dùng Playwright để so form vay mua nhà trên web VIB với bản thiết kế Figma. Số liệu thiết kế được lấy qua Figma MCP Server. Chỗ nào web khác thiết kế thì test FAIL, kèm ảnh Figma và ảnh web đặt cạnh nhau.

## Yêu cầu bài test

| | |
|---|---|
| Đề bài | Viết tool automation ứng dụng Figma MCP Server test UI/UX form vay mua nhà |
| Figma | [Website form sample](https://www.figma.com/design/51trsuIqCxmapgxQO9hOCw/Website-form-sample--Copy-?node-id=1-34) |
| Web | https://www.vib.com.vn/vn/vay-mua-nha/dang-ky |
| Bài nộp | Link git code và hướng dẫn chạy |

## Xem báo cáo ngay, không cần chạy

1. Mở [reports/bao-cao.html](reports/bao-cao.html) trên GitHub.
2. Bấm nút **Download raw file** (biểu tượng mũi tên xuống, góc trên bên phải của file).
3. Mở file vừa tải bằng trình duyệt. Ảnh nằm sẵn trong file.

Đây là báo cáo của lần chạy gần nhất được lưu vào repo. Muốn có kết quả mới thì chạy theo một trong hai cách dưới đây. Hai cách cho cùng kết quả.

> Nhiều test FAIL là kết quả đúng, vì đó là những chỗ web khác thiết kế. Vì vậy `npm test` kết thúc với mã lỗi 1 và lần chạy trên GitHub hiện màu đỏ.

Cả hai cách đều không cần tài khoản Figma, access token hay MCP. Số liệu và ảnh thiết kế đã nằm trong thư mục `design/`.

## Cách 1: Chạy trên máy

Cần máy có màn hình desktop và vào được vib.com.vn. Web chặn trình duyệt chạy ẩn, nên test mở cửa sổ Chrome thật.

**Bước 1. Cài Node.js** (bỏ qua nếu đã có)

Mở terminal, gõ `node -v`. Nếu hiện `v20` trở lên thì sang bước 2. Nếu báo lỗi hoặc phiên bản thấp hơn:

- Mọi hệ điều hành: tải bản **LTS** tại [nodejs.org](https://nodejs.org) rồi cài như phần mềm bình thường.
- Hoặc trên Windows, chạy `winget install OpenJS.NodeJS.LTS`.

Cài xong thì **đóng terminal và mở lại**, gõ `node -v` để kiểm tra. Lệnh `npm` có sẵn khi cài Node.js.

**Bước 2. Cài Google Chrome** (bỏ qua nếu đã có): tải tại [google.com/chrome](https://www.google.com/chrome/).

**Bước 3. Tải code**

```bash
git clone https://github.com/quocnguyen2/quoc-nguyen-vib-uiux-figma-mcp-test.git
cd quoc-nguyen-vib-uiux-figma-mcp-test
```

Không có Git thì bấm **Code > Download ZIP** trên trang repo, giải nén, rồi mở terminal trong thư mục vừa giải nén.

**Bước 4. Cài thư viện** (chỉ cần làm lần đầu)

```bash
npm install
```

**Bước 5. Chạy test**

```bash
npm test
```

Mất khoảng 2 phút. Vài cửa sổ Chrome sẽ tự mở rồi tự đóng. Để yên chuột trong lúc chạy, vì con trỏ nằm trên cửa sổ Chrome có thể làm sai kết quả.

**Bước 6. Lấy báo cáo**

| Báo cáo | Cách mở |
|---|---|
| Tổng hợp: lỗi quan trọng nằm trên cùng, có ảnh đối chứng | Mở file `reports/bao-cao.html` trong thư mục project |
| Playwright: chi tiết từng test | Chạy `npm run report` |

Mỗi lần chạy lại, cả hai báo cáo được ghi đè.

## Cách 2: Chạy trên GitHub Actions

Cách này không cần cài gì, nhưng phải đăng nhập GitHub.

**Chạy**

1. Bấm **Fork** để tạo bản sao của repo về tài khoản của bạn, vì GitHub chỉ cho người có quyền ghi bấm chạy. Chủ repo bỏ qua bước này.
2. Vào tab **Actions**. Nếu GitHub hỏi, bấm nút đồng ý bật workflow.
3. Chọn **Test UI/UX** ở cột bên trái, bấm **Run workflow**, rồi bấm **Run workflow** lần nữa.

Mất khoảng 3 phút.

**Lấy báo cáo**

1. Mở lần chạy vừa xong. Xem lần chạy có sẵn thì vào [danh sách các lần chạy](https://github.com/quocnguyen2/quoc-nguyen-vib-uiux-figma-mcp-test/actions/workflows/test.yml), không cần fork.
2. Kéo xuống mục **Artifacts** ở cuối trang, bấm **bao-cao** để tải file zip.
3. Giải nén, rồi mở `reports/bao-cao.html` (tổng hợp) hoặc `playwright-report/index.html` (chi tiết từng test).

GitHub tự xóa file này sau một thời gian, mặc định là 90 ngày.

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

## An toàn

Test không gửi hồ sơ nào tới VIB. Mọi request gửi dữ liệu đều bị chặn, còn OTP và popup được mở bằng câu trả lời giả lập của máy chủ ngay trong trình duyệt.

Cấu trúc code, sai số cho phép, giới hạn và cách sửa bộ test: xem [docs/CHI-TIET.md](docs/CHI-TIET.md).
