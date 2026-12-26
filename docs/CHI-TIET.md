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

## Luồng hoạt động

```mermaid
flowchart TD
  subgraph A[Chuẩn bị, chỉ làm một lần]
    F[File Figma] -->|MCP server, access token| D[(design/raw và design/images)]
  end
  subgraph B[Mỗi lần chạy npm test]
    W[Web thật vib.com.vn] -->|0-do-tren-web.setup.ts: mở Chrome, thao tác, đo, chụp| C[(captures/)]
    D -->|expected| T[1-ui, 2-ux, 3-validation, 4-workflow]
    C -->|actual| T
    T --> R[reports/bao-cao.html và playwright-report/]
  end
```

1. **Lấy thiết kế:** `npm run design:update` đọc bản vẽ qua MCP, lưu thành file trong `design/`. Đây là expected result.
2. **Đo web:** file `0-do-tren-web.setup.ts` của từng màn hình mở Chrome, đưa trang về đúng trạng thái (trống, báo lỗi, điền đủ...), đo từng phần tử rồi lưu vào `captures/`. Đây là actual result.
3. **So sánh:** các file spec đọc hai bộ số liệu đó, không mở lại trang. Vì vậy bước này chạy nhanh và mọi test cùng dựa trên một lần đo.
4. **Báo cáo:** chỗ nào lệch thì cắt ảnh Figma và ảnh web cùng vùng, ghép cạnh nhau rồi đưa vào báo cáo.

Lúc chạy test không có lần gọi nào tới Figma. Nhờ vậy người chạy không cần token, kết quả không phụ thuộc giới hạn lượt gọi của Figma, và thiết kế không đổi giữa hai lần chạy.

## Gọi Figma API bằng access token

MCP (Model Context Protocol) là chuẩn để một chương trình gọi công cụ của chương trình khác. Lệnh `npm run design:update` lấy thiết kế qua MCP, dùng access token để gọi Figma API:

```mermaid
sequenceDiagram
  participant C as MCP client<br/>scripts/cap-nhat-design.mjs
  participant S as MCP server<br/>scripts/figma-mcp-server.mjs
  participant F as api.figma.com
  C->>S: Khởi động, kết nối qua stdio
  C->>S: get_nodes(fileKey, nodeIds)
  S->>F: GET /v1/files/:key/nodes, header X-Figma-Token
  F-->>S: Số liệu mọi màn hình
  S-->>C: JSON
  C->>S: get_images(fileKey, nodeIds)
  S->>F: GET /v1/images/:key, header X-Figma-Token
  F-->>S: Link ảnh PNG
  S-->>C: JSON
  C->>C: Đổi cấu trúc, tải ảnh, ghi vào design/
```

| Công cụ MCP | Tham số | Trả về |
|---|---|---|
| `get_nodes` | `fileKey`, `nodeIds` | Vị trí, kích thước, chữ, font, màu của từng node |
| `get_images` | `fileKey`, `nodeIds` | Link tải ảnh PNG của từng node |

Token nằm trong file `.env` và chỉ máy chủ MCP dùng tới, không có trong repo hay báo cáo. Hai công cụ đều chỉ đọc.

**Vì sao project có máy chủ MCP riêng:** máy chủ của Figma (`https://mcp.figma.com/mcp`) chỉ cho đăng nhập bằng trình duyệt (OAuth). Gửi access token tới đó thì nhận lỗi `401 Unauthorized`.

Lệnh trên không cần ứng dụng AI nào. Ai dùng VS Code, Cursor hay ứng dụng hỗ trợ MCP khác cũng gọi được hai công cụ này, vì máy chủ đã khai báo trong `.mcp.json` với tên `figma-token`.

`fileKey` là đoạn mã trong link Figma. Số liệu được lấy từ bản sao (`51trsuIqCxmapgxQO9hOCw`), vì tài khoản dùng để lấy số liệu không có quyền gọi API vào file của đề bài.

Script đi qua cây node của từng màn hình và ghi lại những thuộc tính sau. Tọa độ được trừ đi góc trên bên trái của màn hình, để so trực tiếp với tọa độ trên trang web.

| Trong JSON | Ý nghĩa | Lấy từ Figma |
|---|---|---|
| `b` | `[x, y, rộng, cao]` | `absoluteBoundingBox` |
| `text` | Nội dung chữ | `characters` |
| `s` | Từng đoạn chữ: font, kiểu, cỡ, chiều cao dòng, màu | `style`, `styleOverrideTable` |
| `f` | Màu nền | `fills` |
| `st`, `sw` | Màu và độ dày viền | `strokes`, `strokeWeight` |
| `r` | Bo góc | `cornerRadius` |

Màn hình nào ứng với node nào:

| File trong `design/raw/` | Desktop | Mobile |
|---|---|---|
| `form-empty` | `1:1944` | `1:2187` |
| `form-error` | `1:1978` | `1:2296` |
| `form-filled` | `1:2024` | `1:2239` |
| `finish` | `1:2104` | `1:2349` |
| `reject` | `1:2145` | `1:2396` |
| `otp` | `1:2186` | `1:2348` |
| `popup` | `1:2445` | `1:2446` |

Bản vẽ OTP và popup trên desktop chỉ có khung nổi, không có nền phía sau. Script đặt khung vào giữa một nền tối 1440 x 924 để so vị trí ngang với web.

## Expected result lấy từ đâu

Có ba nguồn:

| Nguồn | Dùng cho | Ví dụ |
|---|---|---|
| Số liệu trong `design/raw/` | Giao diện và nội dung chữ | Tiêu đề form cỡ 28px, chữ "Lãi suất 5.9%, trả gốc từ 0.1%", câu báo lỗi của từng ô |
| Ghi chú trong bản vẽ Figma | Một số test UX và Workflow | "Trên mobile/Tablet sẽ bỏ tất cả hiệu ứng hover", "Sau khi chọn Tỉnh/TP sinh sống: Sẽ enable field Chi nhánh tư vấn", "Không đủ đk vay (dưới 300tr hoặc không có tài sản thế chấp)" |
| Quy ước chung của form, Figma không ghi | Các thao tác còn lại | Ô OTP chỉ nhận số, sai OTP thì báo lỗi, bấm X thì đóng, trang không cuộn ngang |

Với nguồn thứ nhất, file test không chứa số liệu thiết kế. Mỗi phần tử được khai báo trong `src/catalog/`, gồm chỗ tìm trên web, chỗ tìm trong Figma và những mục cần so:

```ts
{
  key: 'digit-text',
  name: 'Số trong ô OTP',
  css: '.modal.otp .digit >> nth=0',      // tìm trên web
  design: measureNamed('Number'),         // tìm trong design/raw/otp-<thiết bị>.json
  checks: ['font', 'color'],              // chỉ so font và màu
}
```

`design` tìm node theo nội dung chữ, tên hoặc loại node, rồi `src/figma.ts` đổi sang cùng đơn vị với web: `Semi Bold` thành `600`, line-height `160%` của cỡ 16 thành `25.6px`, `rgba(...)` thành `rgb(...)`. Không tìm thấy node thì test báo lỗi, không bỏ qua.

Hai giá trị được ghi cố định vì bản xuất không thể hiện trực tiếp: màu nút "Gửi" và "Xác thực" (`#FDB814` trong `src/catalog/shared.ts`, nút có hai lớp màu chồng nhau mà script chỉ giữ một lớp) và chiều cao ô nhập (50px trong `src/catalog/form.ts`, Figma chỉ có đường kẻ ở đáy ô).

**Ví dụ một phép so:**

| Bước | Dòng lãi suất dưới tiêu đề, desktop |
|---|---|
| Expected, từ `form-empty-desktop.json`, node `1:1955` | "Lãi suất 5.9%, trả gốc từ 0.1%" |
| Actual, từ `captures/form-empty-desktop.json`, selector `#banner-form p` | "Lãi suất 9.5%, trả gốc từ 0.1%" |
| Kết quả của mục `text` | FAIL: nội dung chữ khác |

Dữ liệu dùng để điền form cũng lấy từ màn hình "điền đủ" trong Figma, trừ họ tên (xem [Giới hạn](#giới-hạn)).

## Test chạy dựa trên config nào

| File | Quy định |
|---|---|
| `playwright.config.ts` | Trình duyệt, thứ tự chạy, số luồng, báo cáo |
| `src/site.ts` | URL của từng trang, kích thước màn hình, những gì được phép gửi đi |
| `src/catalog/*.ts` | Phần tử cần kiểm tra, selector, mục cần so |
| `src/compare.ts` | Sai số cho phép |
| `package.json` | Các lệnh `npm run ...` |

Các thiết lập chính:

| Thiết lập | Giá trị | Lý do |
|---|---|---|
| `channel`, `headless` | `chrome`, `false` | Web trả 403 cho trình duyệt headless |
| Kích thước màn hình | 1440 x 1154 và 375 x 694 | Bằng khung Desktop và Mobile trong Figma |
| `projects` | Mỗi màn hình có hai project: `<tên>:setup` để đo và `<tên>` để so | Đo xong mới so, nhờ `dependencies` |
| `workers` | `1` | Chạy đúng số thứ tự thư mục. Trong bước đo, desktop và mobile vẫn chạy song song |
| `retries` | Bước đo thử lại tối đa 2 lần, test so sánh không thử lại | Trang có thể tải chậm, còn phép so thì lần nào cũng ra cùng kết quả |
| `timeout` | 120 giây cho bước đo | Đủ cho trang tải chậm |
| `serviceWorkers` | `block` | Để chặn được mọi request gửi dữ liệu |

Chạy test không cần biến môi trường hay file `.env`. File `.env` chỉ dùng cho `npm run design:update`.

## Vai trò của từng file

- `design/raw/*.json`, `design/images/*.png`: số liệu và ảnh thiết kế.
- `scripts/figma-mcp-server.mjs`: máy chủ MCP, dùng access token gọi Figma API.
- `scripts/cap-nhat-design.mjs`: MCP client, lấy số liệu và ảnh rồi ghi vào `design/`. Lệnh `npm test` không dùng hai file này.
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

Khi thiết kế thay đổi:

1. Trong Figma, vào Settings, mục Security, tạo personal access token với quyền `file_content:read`.
2. Chép `.env.example` thành `.env`, điền token vào `FIGMA_TOKEN`. File `.env` đã nằm trong `.gitignore`.
3. Chạy `npm run design:update`, rồi `npm test`.

Cũng làm được trên GitHub Actions, không cần máy cá nhân:

1. Vào **Settings > Environments > figma**, bấm **Add environment secret**, đặt tên `FIGMA_TOKEN` rồi dán token. Repo fork thì tự tạo environment `figma` trước.
2. Vào **Actions > Test UI/UX > Run workflow**, chọn ô **Lấy lại thiết kế từ Figma trước khi test**, rồi bấm chạy.
3. Thiết kế mới nằm trong thư mục `design/` của file **bao-cao**. Workflow không tự ghi vào repo, muốn dùng lâu dài thì chép vào `design/` rồi commit.

Mỗi lần cập nhật tốn hai lượt gọi Figma. Gói Starter giới hạn số lượt mỗi tháng, hết lượt thì script báo lỗi và giữ nguyên `design/` cũ.

File test không cần sửa, trừ khi chữ hoặc tên node dùng để tìm trong `src/catalog/` đã đổi. Nếu dùng file Figma khác thì sửa `FILE_KEY` và id các node ở đầu `scripts/cap-nhat-design.mjs`.

## An toàn

Đây là web thật của ngân hàng, nên bộ test:

- Không gửi hồ sơ nào. Nút Gửi chỉ được bấm lúc form trống, hoặc khi máy chủ đã được giả lập.
- Chặn mọi request không phải GET, WebSocket và URL có chứa dữ liệu đã điền.
- Chặn toàn bộ bên thứ ba ngay trước khi điền form.

## Giới hạn

- Thẻ gợi ý ở trang kết quả đổi ngẫu nhiên mỗi lần tải, nên số điểm khác nhau có thể chênh vài điểm giữa các lần chạy.
- Họ tên mẫu trong Figma ("111A Pastuer") bị web báo sai định dạng, nên test điền "Nguyen Van A" và không so nội dung ô này. Tên chi nhánh cũng không so vì là dữ liệu thay đổi.
- Figma có vài chỗ không thống nhất giữa desktop và mobile. Các lỗi này có ghi chú trong báo cáo.
- Con trỏ chuột thật nằm trên cửa sổ Chrome có thể ảnh hưởng tới các test rê chuột và chạm. Test chạm tự thử lại tối đa 3 lần, nếu vẫn bị chen vào thì là Skipped.
- Test thao tác khi FAIL chỉ có ảnh web, vì yêu cầu nằm trong ghi chú của Figma chứ không có hình.
