# Chi tiết kỹ thuật

Cách chạy nằm ở [README](../README.md). File này nói về cấu trúc, tiêu chí so sánh và cách sửa bộ test.

## Chạy riêng một phần

```bash
npx playwright test --workers=8                                    # chạy tất cả nhanh hơn, không theo thứ tự
npm run test:form         # một màn hình: test:form, test:otp, test:success, test:reject, test:popup
npm run test:ui           # một nhóm: test:ui, test:ux, test:validation, test:workflow
npx playwright test --project=1-form-dang-ky --grep @UX             # một nhóm của một màn hình
npx playwright test --project=1-form-dang-ky --no-deps              # dùng lại bản đo cũ, không mở web
```

Chạy riêng một màn hình thì chỉ mở trang của màn hình đó. Lần chạy riêng cũng ghi đè báo cáo, nên chạy lại `npm test` để có báo cáo đủ.

## Bộ test

Mỗi màn hình là một thư mục, bên trong chia theo nhóm. Số thứ tự của thư mục cũng là thứ tự chạy và thứ tự trong báo cáo. File nào cũng chạy trên Desktop (1440) và Mobile (375).

```text
tests/
  1-form-dang-ky/          ui, ux, validation, workflow (form trống, báo lỗi, điền đủ)
  2-otp/                   ui, ux, validation
  3-ket-qua-thanh-cong/    ui, ux, validation, workflow
  4-khong-du-dieu-kien/    ui, ux, validation, workflow
  5-popup/                 ui, ux, validation (trùng hồ sơ, gửi quá số lần)
```

Trong mỗi thư mục, mỗi nhóm là một file, ví dụ `1-ui.spec.ts`. File `0-do-tren-web.setup.ts` chạy trước để mở web, đo và chụp một lần. OTP và popup không có nhóm Workflow vì nằm ngoài phạm vi kiểm tra.

| Nhóm | Kiểm tra gì |
|---|---|
| UI | Font, màu, nền, viền, ảnh, vị trí, kích thước, khoảng cách so với Figma |
| UX | Thứ tự trường, hover, nhãn nổi lên khi có giá trị, chọn Nam/Nữ, chỗ hiện thông báo lỗi, cuộn ngang, đóng OTP và popup |
| Validation | Nội dung chữ so với Figma, thông báo lỗi khi bỏ trống, lỗi biến mất khi điền đúng, nhập thiếu hoặc sai OTP |
| Workflow | Chi nhánh mở khóa sau khi chọn tỉnh, chuyển màn hình, không gửi dữ liệu đi |

| Màn hình | URL |
|---|---|
| Form đăng ký: trống, báo lỗi, điền đủ | `/vn/vay-mua-nha/dang-ky` |
| OTP | Hiện sau khi bấm Gửi, máy chủ giả lập |
| Đăng ký thành công | `/vn/vay-mua-nha/dang-ky/finish` |
| Không đủ điều kiện vay | `/vn/vay-mua-nha/dang-ky/reject` |
| Popup trùng hồ sơ, gửi quá số lần | Như trên |

Mỗi trạng thái màn hình có một test giao diện và một test nội dung chữ cho mỗi kích thước, bên trong so lần lượt từng thành phần. Test FAIL liệt kê mọi điểm khác, mỗi điểm kèm số ảnh dẫn chứng.

Trên web thật, bấm Gửi là tạo hồ sơ và phải giải reCAPTCHA. Vì vậy test giả lập câu trả lời của máy chủ ngay trong trình duyệt để xem OTP và popup: trang vẫn chạy mã thật của VIB, không có hồ sơ nào được gửi. Nếu OTP hoặc popup không hiện lên được thì các test so với thiết kế là Skipped. Popup trong Figma chỉ có chữ giữ chỗ, nên nội dung chữ của popup không được so. Hai URL `/vay-mua-nha/finish` và `/vay-mua-nha/reject` (thiếu `/dang-ky`) hiện trang 404.

## Tiêu chí PASS

| Mục so | So sánh | Sai số |
|---|---|---|
| Chữ | Nội dung chữ, kể cả lãi suất | Không. Chỉ bỏ qua khoảng trắng thừa |
| Hình thức | Font, cỡ chữ, độ đậm, màu, nền, bo góc, đường kẻ, ảnh | Cỡ chữ và độ đậm phải đúng. Màu lệch tối đa 2/255 mỗi kênh |
| Bố cục | Vị trí ngang, kích thước, khoảng cách dọc, thứ tự trường | 2px |

Khoảng cách dọc tính từ phần tử ngay phía trên, nên một chỗ lệch không làm mọi thứ bên dưới FAIL theo.

## Cách hoạt động

```mermaid
flowchart LR
  F[Figma] -->|Figma MCP, làm một lần| D[design/]
  W[vib.com.vn] -->|0-do-tren-web| C[captures/]
  D --> T[file spec của từng màn hình]
  C --> T
  T --> R[reports/ và báo cáo HTML]
```

- `design/raw/*.json`: vị trí, kích thước, chữ, font, màu của từng node, lấy bằng công cụ `use_figma` của Figma MCP. Riêng `otp-*` và `popup-*` được đo trên ảnh chụp bản vẽ mở bằng trình xem Figma trên web, vì gói Starter đã hết lượt gọi MCP.
- `src/catalog/`: danh sách phần tử cần kiểm tra. Mỗi phần tử có selector trên web, cách tìm trong Figma và các mục cần so.
- `src/checks.ts`: các kiểm tra dùng chung cho file spec.
- `src/behavior.ts`, `src/form-actions.ts`: các thao tác trên form và kết quả mong đợi.
- `src/submit-flow.ts`: bấm Gửi với máy chủ giả lập để mở OTP và popup, và hai trường hợp bị từ chối.
- `src/site.ts`, `src/capture.ts`: mở trang, đo, chụp, chặn gửi dữ liệu.
- `src/compare.ts`, `src/evidence.ts`: so sánh, tính sai số và ghép ảnh đối chứng.
- `src/customer-report.ts`: ghi `reports/bao-cao.html`.

Mỗi màn hình chỉ được mở và đo một lần cho mỗi thiết bị, sau đó mọi test đọc chung bản đo thay vì mở lại trang.

### Sửa ở đâu

| Khi cần | Sửa file |
|---|---|
| Web đổi selector, thêm hay bớt phần tử của form | `src/catalog/form.ts` |
| Như trên, ở hai trang kết quả | `src/catalog/result.ts` |
| Như trên, ở OTP và popup | `src/catalog/modal.ts` |
| Header dùng chung | `src/catalog/shared.ts` |
| Thêm test cho một màn hình | file spec trong thư mục màn hình đó |
| Thêm thao tác trên form | `src/behavior.ts`, rồi gọi `check.behavior(...)` trong file spec |
| Đổi sai số | `src/compare.ts` |
| Thêm màn hình | thư mục mới trong `tests/`, một dòng trong `playwright.config.ts` và một dòng trong `SUITES` và `STATES` ở `src/catalog/index.ts` |

### Cập nhật design

Cần một ứng dụng hỗ trợ MCP và tài khoản Figma có quyền xem file. `.mcp.json` đã khai báo server, đăng nhập Figma trong ứng dụng đó, rồi xuất lại node vào `design/raw/` theo đúng cấu trúc hiện có.

## An toàn

Đây là web thật của ngân hàng, nên bộ test:

- Không gửi hồ sơ nào. Nút Gửi chỉ được bấm lúc form trống, hoặc khi máy chủ đã được giả lập.
- Chặn mọi request không phải GET, WebSocket và URL có chứa dữ liệu đã điền.
- Chặn toàn bộ bên thứ ba ngay trước khi điền form.

## Giới hạn

- Thiếu ảnh xuất từ Figma cho header, banner và form trống trên mobile vì hết lượt gọi MCP của gói Starter. Ảnh đối chứng ở các vùng đó được vẽ lại từ số liệu và có ghi chú. Nội dung ảnh banner mobile chưa được so.
- Số liệu thiết kế của OTP và popup đo từ ảnh chụp, không phải xuất từ Figma, nên có thể lệch khoảng 1px. Font lấy theo hình chữ trong ảnh.
- Thẻ gợi ý ở trang kết quả đổi ngẫu nhiên mỗi lần tải, nên số điểm khác nhau có thể chênh vài điểm giữa các lần chạy.
- Họ tên mẫu trong Figma ("111A Pastuer") bị web báo sai định dạng, nên test điền "Nguyen Van A" và không so nội dung ô này. Tên chi nhánh cũng không so vì là dữ liệu thay đổi.
- Figma có vài chỗ không thống nhất giữa desktop và mobile. Các lỗi này có ghi chú trong báo cáo.
- Con trỏ chuột thật nằm trên cửa sổ Chrome có thể ảnh hưởng tới các test rê chuột và chạm. Test chạm tự thử lại tối đa 3 lần, nếu vẫn bị chen vào thì là Skipped.
- Test thao tác khi FAIL chỉ có ảnh web, vì yêu cầu nằm trong ghi chú của Figma chứ không có hình.
