# Phân Tích Chuyên Sâu & Bộ Tiêu Chuẩn Giao Diện Hệ Thống ERP (Góc Nhìn Người Dùng Khó Tính Nhất)

> **Đối tượng sử dụng tài liệu:** Product Owner, Tech Lead, Frontend/Fullstack Developers.  
> **Góc nhìn đánh giá:** Ban Giám Đốc / Kế toán trưởng / Trưởng phòng Kinh doanh dùng ERP 8–10 giờ/ngày + Khách hàng mở link chứng từ trực tiếp trên điện thoại (Zalo, Safari, Chrome).  
> **Mục tiêu:** Chấm dứt tình trạng "mỗi trang một kiểu", nâng tầm thẩm mỹ đạt chuẩn SaaS quốc tế (Linear / Stripe / Odoo 18), tăng tốc độ thao tác thực chiến và giảm lỗi giao diện về 0.

---

## 1. "Soi lỗi" thực tế từ hệ thống hiện tại (7 điểm người dùng khó tính thấy ngay)

| # | Vấn đề hiện tại | Hệ quả thực tế với người dùng | Mức độ |
|---|---|---|---|
| **1** | **Lệch chuẩn độ rộng trang (Layout Drift)** — Một số trang bó hẹp `max-w-7xl mx-auto` bỏ trống 2 bên trên màn 1080p/2K, trong khi trang khác bung full-width. | Cảm giác phần mềm chắp vá, lãng phí không gian làm việc trên màn hình desktop lớn. | Cao |
| **2** | **Dark Mode bằng CSS override `!important` (~1.000 dòng trong `globals.css`)** | Chỉ cần dev thêm 1 class mới hoặc inline style (như `bg-white`, `bg-slate-50/75`) là sai màu, mất chữ trên nền giấy trắng (lỗi trang Public & khung preview Watermark vừa gặp). | Rất cao |
| **3** | **Top Header bị quá tải thị giác (12+ cụm nút cùng lúc)** — Search, `+`, Breadcrumb, lời chào, Sáng/Tối, Chat, Ngôn ngữ, Vào ca, Push, Phê duyệt, Chuông, Avatar, Đăng xuất. | Mắt bị phân tán, chật chội trên laptop 1366px/1440px, người dùng mới khó biết nút nào quan trọng. | Cao |
| **4** | **Bảng dữ liệu & cụm nút hành động chưa đồng bộ** — Nút siêu nhỏ (`h-6 text-[10px]`), nhiều icon đứng sát nhau (Xem, Sửa, In, Link, Xóa), trang có QuickView Drawer trang không. | Dễ bấm nhầm (đặc biệt trên trackpad/tablet), mỏi mắt khi xử lý 50–100 dòng hóa đơn/báo giá mỗi ngày. | Cao |
| **5** | **Thiếu cơ chế "An tâm thao tác" (Zero-Anxiety UX)** — Không đồng bộ cảnh báo *Chưa lưu thay đổi*, thiếu nút *Hoàn tác*, thiếu phím tắt `Ctrl+S`, đôi lúc thiếu trạng thái Empty/Error đẹp. | Người dùng sợ mất dữ liệu khi đang nhập liệu dài, phải cuộn lên đầu trang mới tìm thấy nút Lưu. | Trung bình |
| **6** | **Khung nhìn Preview & Tài liệu In chưa tách bạch với Theme app** — Ô xem trước chứng từ/watermark bị nhuộm đen khi bật Dark Mode. | Người dùng không tin tưởng kết quả in ra thực tế, phải xuất thử PDF nhiều lần mới dám gửi khách. | Cao |
| **7** | **Trải nghiệm Mobile & In-App Browser (Zalo/Messenger) chưa được đặt làm tiêu chuẩn hạng nhất** — Bảng rộng khó cuộn, nút bấm nhỏ `< 36px`, phụ thuộc vào `hover`. | Quản lý duyệt đơn/xem báo cáo hoặc khách ký báo giá trên điện thoại gặp khó khăn, giảm tỷ lệ chốt đơn. | Cao |

---

## 2. Kiến trúc chuẩn hóa cho Đội ngũ Coder (7 Trụ cột Bắt buộc)

### Trụ cột 1: Chuyển từ "Override Dark Mode" sang **Semantic Design Tokens**
Đội dev **ngừng dùng** hardcode màu theo kiểu `bg-white`, `text-slate-900` rồi viết CSS `!important` đè lại. Thay vào đó, định nghĩa và dùng đúng **6 tầng token ngữ nghĩa**:

```css
/* Quy ước dùng chung toàn bộ Internal ERP */
--bg-canvas      /* Nền trang tổng thể (Light: #f8fafc | Dark: #050914) */
--bg-surface     /* Nền Card / Table / Sidebar (Light: #ffffff | Dark: #0d1527) */
--bg-subtle      /* Nền khối phụ / Header bảng / Input (Light: #f1f5f9 | Dark: #0b1224) */
--border-default /* Viền mềm, tuyệt đối không dùng viền đen/đậm cứng */
--text-primary   /* Tiêu đề & số liệu chính (tương phản >= 7:1) */
--text-secondary /* Nhãn phụ, mô tả (tương phản >= 4.5:1) */
```

> [!IMPORTANT]
> **Quy tắc bất biến về Vùng Giấy Trắng (`Paper Surface`):** Mọi trang in, trang `/public/*` gửi khách hàng, và mọi khung **Live Preview A4** bên trong ERP bắt buộc bọc trong vùng cách ly `color-scheme: light only` (`.public-doc-shell` hoặc `.preserve-light`), tuyệt đối không kế thừa Dark Mode.

---

### Trụ cột 2: Chuẩn hóa đúng **4 Khuôn mẫu Trang (Page Archetypes)**
Mọi màn hình mới hoặc sửa lại đều phải chọn **1 trong 4 khuôn mẫu** dưới đây, cấm tự sáng tạo chiều rộng riêng:

1. **Full-Page Data Workspace (`w-full`)** — Dùng cho Danh sách: Báo giá, Hóa đơn, Đơn hàng, Khách hàng, Kho, Công việc.
   - Cấu trúc 4 tầng cố định: *Compact Page Header* → *KPI Summary Strip (tối đa 4–5 thẻ)* → *Unified Filter & Action Bar* → *Full-width Data Grid + Pagination*.
2. **Full-Page Split Workspace (`grid-cols-12`)** — Dùng cho Cài đặt hệ thống, Chi tiết chứng từ, Trình soạn thảo mẫu.
   - Chia **7/5** hoặc **8/4** trên desktop (`xl:`), cột phải là **Live Preview / Activity Timeline / Summary Rail** dính `sticky` theo cuộn.
3. **Executive BI Bento Grid (`12-col`)** — Dùng cho Dashboard, Executive BI, Báo cáo.
   - Nhịp lưới chuẩn `gap-4 / gap-5`, mỗi card có 1 thông điệp duy nhất (1 số lớn + 1 chỉ số so sánh kỳ trước + 1 biểu đồ gọn).
4. **External Client Paper Shell (`/public/*`)** — Dùng cho khách hàng bên ngoài.
   - *Sticky Top Action Bar* → *KPI Strip (ẩn khi in)* → *Tờ A4 sạch sẽ* → *Hành động chốt (VietQR / Copy 1 chạm / Ký điện tử)*.

---

### Trụ cột 3: Tối giản hóa Top Header (Giảm 50% nhiễu thị giác)
Một người dùng khó tính muốn thanh trên cùng **thoáng, dễ quét trong 1 giây**:

- **Giữ trực tiếp trên Header (tối đa 6 cụm):**
  1. `Global Search (Ctrl+K)` — mở Command Palette tìm nhanh *Khách hàng, Mã chứng từ, Chức năng, Lệnh tạo mới*.
  2. Nút `+` (`Quick Create`) — tạo nhanh Báo giá / Hóa đơn / Công việc / Khách hàng.
  3. `Breadcrumb` ngắn gọn (tối đa 3 cấp, cấp cuối in đậm).
  4. Cụm nghiệp vụ khẩn: `Vào/Ra ca` (nhân sự) + `Chờ duyệt` (nếu có pending > 0) + `Thông báo`.
  5. `Avatar User` (click mở dropdown).
- **Gom vào Dropdown của Avatar User:**
  - Chuyển chế độ **Sáng / Tối**, **Ngôn ngữ (VI/EN)**, **Bật/Tắt Push Notification**, **Hồ sơ cá nhân**, **Đăng xuất**.
  - Tránh đặt chữ *"Xin chào, Tên..."* chiếm chỗ trên thanh công cụ — chỉ cần hiện tên trong dropdown hoặc Dashboard.

---

### Trụ cột 4: Chuẩn hóa Bảng Dữ Liệu ERP (Power-User Data Grid)
80% thời gian nhân viên làm việc trên bảng. Bảng đạt chuẩn phải có:

- **Typography số liệu:** Mọi cột tiền tệ, số lượng, phần trăm, mã chứng từ, ngày tháng **bắt buộc dùng `tabular-nums`** và **căn phải** cho số tiền (căn trái cho chữ, căn giữa cho badge ngắn/STT).
- **Sticky thông minh:** `thead` luôn sticky khi cuộn dọc; cột **Mã chứng từ** sticky bên trái và cột **Thao tác** sticky bên phải khi cuộn ngang.
- **Quy tắc tối đa 3 nút thao tác trực tiếp trên 1 dòng:**
  - 1 nút chính phổ biến nhất (ví dụ: *Xem nhanh* hoặc *Chi tiết*).
  - 1 nút nghiệp vụ theo trạng thái (ví dụ: *Chốt đơn* / *Thu tiền*).
  - 1 nút menu `⋯` (`ActionMenuDropdown`) gom toàn bộ hành động phụ (*In PDF, Copy link Public, Gửi Email, Nhân bản*), và đặt hành động nguy hiểm (**Xóa / Hủy**) ở cuối cùng, ngăn cách bởi đường kẻ ngang và tô màu đỏ `text-rose-600`.
- **Chiều cao & độ bấm:** Dòng tối thiểu `44px`, nút bấm tối thiểu `h-8 (32px)` trên desktop và `h-10 (40px)` trên mobile — loại bỏ các nút siêu nhỏ `h-5 / h-6` gây mỏi tay và bấm nhầm.
- **Bộ lọc minh bạch:** Khi có bộ lọc đang áp dụng, hiển thị **Filter Chips** (bấm `×` để gỡ từng điều kiện) + nút **Đặt lại bộ lọc**.

---

### Trụ cột 5: Chuẩn hóa Form, Trạng thái & Phản hồi tức thì (Zero-Anxiety UX)
- **Dirty State Protection:** Mọi form dài (Cài đặt, Tạo/Sửa Báo giá, Hóa đơn, Hợp đồng) phải theo dõi `isDirty`:
  - Hiển thị badge *“Có thay đổi chưa lưu”* + nút **Hoàn tác**.
  - Cảnh báo xác nhận nếu người dùng đóng tab/rời trang khi chưa lưu.
  - Hỗ trợ phím tắt **`Ctrl + S` / `Cmd + S`** để lưu nhanh.
- **Chống bấm đúp & Phản hồi rõ:** Mọi nút Submit đều khóa `disabled` + hiển thị spinner + đổi nhãn (*Đang lưu...*) trong lúc gọi Server Action; kết quả luôn đi kèm Toast ngắn gọn nói rõ điều gì vừa xảy ra.
- **4 Trạng thái bắt buộc cho mọi màn hình / widget:**
  1. **Loading:** Dùng Skeleton giữ đúng khung bố cục (không nhảy layout / CLS).
  2. **Empty:** Icon nhẹ + tiêu đề thân thiện + 1 nút CTA chính (VD: *"Chưa có hóa đơn nào — Tạo hóa đơn đầu tiên"*).
  3. **Error:** Error Boundary thân thiện có nút *Thử tải lại*, không bao giờ để màn hình trắng.
  4. **Permission Denied:** Thông báo lịch sự thiếu quyền gì và liên hệ ai, thay vì lỗi 404 khó hiểu.

---

### Trụ cột 6: Hệ thống Màu Ngữ Nghĩa & Trạng Thái Thống Nhất
Không dùng màu theo cảm tính. Toàn hệ thống chỉ dùng **1 bảng quy ước trạng thái duy nhất**:

| Màu | Ngữ nghĩa chuẩn | Ví dụ áp dụng |
|---|---|---|
| **Emerald (`#059669`)** | Thành công, Hoàn tất, Đã duyệt, Đã thu đủ, CTA chính | Đã thanh toán, Đã phê duyệt, Nút Lưu / Tạo mới |
| **Blue / Sky** | Đang xử lý, Đã phát hành, Thông tin | Đã gửi KH, Đã xuất hóa đơn, Đang giao |
| **Teal / Indigo** | Quy trình vận hành, Chuyển đổi bước | Chốt đơn hàng, Dự án đang chạy |
| **Amber** | Cảnh báo nhẹ, Chờ hành động, Sắp đến hạn | Sắp đến hạn (≤ 3 ngày), Chờ phê duyệt, Thay đổi chưa lưu |
| **Rose / Red** | Quá hạn, Hủy, Từ chối, Hành động xóa không hoàn tác | Quá hạn thanh toán, Đã hủy, Xóa vĩnh viễn |
| **Slate** | Bản nháp, Đã lưu trữ, Tắt / Không hoạt động | Bản dự thảo (Draft), Đang tắt |

---

### Trụ cột 7: Tiêu chuẩn Trải nghiệm Khách Hàng & Mobile-First cho Mặt Tiền
- **Tốc độ & Sự nhẹ nhàng:** Các trang `/public/*` và `/portal/*` tuyệt đối không tải thư viện nội bộ (`pusher-js`, `sip.js`, biểu đồ nặng không dùng).
- **1-Tap Actions trên Mobile:** Trên màn hình khách hàng, những việc khách cần làm nhất phải nằm trong 1 chạm không cần zoom:
  - Quét **VietQR** hoặc **Copy STK / Số tiền / Nội dung CK** (có fallback cho Safari/iOS).
  - Bấm **Ký xác nhận điện tử** (vẽ tay mượt, không bị cuộn trang khi ký).
  - Bấm **Tải PDF / In A4** sắc nét trên mọi trình duyệt (Chrome, Safari, Firefox, Zalo In-App Browser).

---

## 3. Bộ Component Lõi Đội Dev Nên Đóng Gói Ngay (`app/components/ui/`)

Thay vì để mỗi lập trình viên tự copy-paste JSX dài hàng trăm dòng, hãy chuẩn hóa bộ 8 component tái sử dụng:

1. `<PageShell fullWidth header={...}>` — Chuẩn hóa padding, spacing và header toàn hệ thống.
2. `<StickySaveBar isDirty isSaving onReset />` — Thanh thông báo & lưu thay đổi cho mọi trang Form/Settings.
3. `<KpiStrip items={...} />` — Dải thẻ thống kê đồng bộ kích thước, font số `tabular-nums`, icon và xu hướng.
4. `<DataTableToolbar search filters activeChips onClearFilters actions />` — Thanh tìm kiếm & lọc thống nhất.
5. `<StatusPill status={...} />` — Map trạng thái tập trung 1 nơi (đảm bảo "Quá hạn" ở mọi phân hệ giống hệt nhau).
6. `<RowActions primary={...} secondary={...} danger={...} />` — Chuẩn hóa cột thao tác không quá 3 nút.
7. `<PaperPreviewFrame>` — Khung bọc `preserve-light` chuẩn A4 cho mọi màn hình xem trước mẫu in / watermark / email.
8. `<EmptyState icon title description action />` — Màn hình rỗng đồng bộ, tinh tế.

---

## 4. Checklist Kiểm Duyệt UI Bắt Buộc Trước Khi Merge Code (QA Gate)

Mỗi PR có thay đổi giao diện chỉ được merge khi đạt đủ **10/10 tiêu chí**:

- [ ] **Full-width & Responsive:** Kiểm tra ở 3 độ phân giải: `1920×1080` (Desktop lớn), `1366×768` (Laptop phổ thông), `390×844` (iPhone/Mobile) — không vỡ layout, không thừa khoảng trống vô lý, không bị thanh cuộn ngang toàn trang.
- [ ] **Song song Light & Dark Mode:** Chuyển qua lại Sáng/Tối tại chính trang vừa sửa — không mất chữ, không lóe mảng trắng lạc lõng, riêng vùng giấy in/preview phải giữ nền trắng sắc nét.
- [ ] **Số liệu thẳng hàng:** Toàn bộ cột số tiền/SL dùng `tabular-nums` và căn phải; tiền tệ format thống nhất.
- [ ] **Độ tương phản & Chữ rõ:** Không dùng chữ xám quá nhạt trên nền xám; nhãn quan trọng đọc rõ mà không cần nheo mắt.
- [ ] **Loading / Empty / Error:** Đều có giao diện chỉn chu, không màn hình trắng, không nhảy layout.
- [ ] **Chống double-submit & Dirty guard:** Nút Lưu có trạng thái loading; form quan trọng không để mất dữ liệu vô ý.
- [ ] **Bàn phím & Truy cập nhanh:** Tab đi đúng thứ tự logic, `Esc` đóng modal/drawer, không phụ thuộc hoàn toàn vào hover.
- [ ] **Hành động nguy hiểm tách biệt:** Xóa/Hủy luôn có hộp thoại xác nhận nêu rõ đối tượng bị xóa.
- [ ] **In & PDF (nếu có chứng từ):** Test `Ctrl+P` và nút *Tải PDF* trên Chrome + Safari — không mất chữ, không cắt đôi dòng chữ ký, watermark nằm sau chữ.
- [ ] **Không rò rỉ dữ liệu & script:** Route `/public/*` không mount widget nội bộ và mọi link chia sẻ đều mang `?token=` hợp lệ.

---

## 5. Lộ trình áp dụng thực tế cho đội ngũ (Không cần đập đi xây lại)

- **Giai đoạn 1 (1–2 tuần — Tác động thị giác lớn nhất):**
  - Dọn gọn **Top Header** (gom Sáng/Tối, Ngôn ngữ, Push, Đăng xuất vào User Menu).
  - Rà soát tất cả trang còn bị `max-w-* mx-auto` chuyển về **Full-Page** thống nhất (như vừa làm với `/settings`).
  - Ban hành 8 Component lõi ở Mục 3 và áp dụng **QA Gate** cho mọi tính năng mới.
- **Giai đoạn 2 (2–3 tuần — Nâng chuẩn chiều sâu):**
  - Đồng bộ toàn bộ cột thao tác bảng dữ liệu (chuẩn hóa chiều cao dòng, gom hành động phụ vào dropdown `⋯`).
  - Đồng bộ Đợt 2 các trang `/public/*` (Văn thư & Mua hàng) dùng chung `PublicDocumentShell`.
- **Giai đoạn 3 (Dài hạn — Chuẩn SaaS cấp cao):**
  - Rút gọn `globals.css` bằng cách chuyển dần các trang cũ sang **Semantic Design Tokens** thay vì hàng trăm rule `!important`.
  - Bổ sung **Command Palette (`Ctrl+K`)** nâng cao và phím tắt nghiệp vụ (`N` tạo mới, `Ctrl+S` lưu, `Esc` đóng).
