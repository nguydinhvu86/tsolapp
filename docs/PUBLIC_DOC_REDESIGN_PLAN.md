# Kế Hoạch Sửa Lỗi Ẩn Chữ / Trắng Trang & Nâng Cấp Giao Diện Public Chứng Từ ERP

> **Workspace:** `C:\Users\ceotr\.gemini\antigravity\scratch\tsolapp`  
> **Phạm vi thực hiện:** Làm và kiểm thử dưới **Local** trước (không đụng Production).  
> **Trạng thái:** Đã hoàn tất điều tra nguyên nhân gốc rễ, chờ chốt 2 tùy chọn ở cuối file rồi triển khai code.

---

## 1. Phân tích nguyên nhân gốc rễ (Đã xác minh trực tiếp trên mã nguồn)

### Nguyên nhân #1 (Chính — gây hiện tượng "trắng mất nội dung / giống như bị ẩn chữ đi", có trình duyệt bị có trình duyệt không)
**Rò rỉ Obsidian Cyber Dark Mode (`html[data-app-theme="dark"]`) + Auto Dark Mode trình duyệt vào tờ giấy trắng `.a4-document`:**

1. Tại `app/globals.css` (dòng 1397–1423), khi `<html data-app-theme="dark">` được bật:
   - `--text-main` đổi thành `#f8fafc` (**màu trắng**).
   - `body` đổi thành `color: #f8fafc`.
   - `h1..h6` ăn `color: var(--text-main)` (dòng 135–163).
   - Tuy các rule Tailwind trong `globals.css` đã có `:not(.a4-document *):not(.print-wrapper *)`, **nhưng chưa hề reset `--text-main` và `color` về `#0f172a` cho `.print-wrapper` và `.a4-document`**.
2. Tại 3 trang public bán hàng:
   - `app/public/sales/estimate/[id]/page.tsx` (dòng 176–185)
   - `app/public/sales/invoice/[id]/page.tsx` (dòng 157–166)
   - `app/public/sales/order/[id]/page.tsx` (dòng 155–164)
   - Khối `.a4-document` đặt `backgroundColor: 'white'` nhưng **không khai báo `color: '#0f172a'`** (khác với `app/public/sales/payments/[id]/page.tsx` dòng 148 đã có `text-slate-900`).
3. Toàn bộ chữ kế thừa màu bên trong `.a4-document` (`<h3>`, `<h4>`, thông tin khách hàng, `<th>`, `<td>`, nhãn `<tfoot>`, chữ ký `DocumentSignatureBlock`, `Ghi chú`) chuyển thành **chữ màu trắng `#f8fafc` trên nền giấy trắng `white`** ⇒ nhìn như mất sạch nội dung / ẩn chữ (chỉ khi bôi đen mới thấy).
4. **Vì sao trình duyệt này bị, trình duyệt kia không?**
   - **Trình duyệt đang đăng nhập tài khoản ERP bật Dark Mode:** `app/layout.tsx` (dòng 86–94) gọi `getUserTheme()` và gắn `data-app-theme="dark"` lên `<html>` **kể cả ở route `/public/*`** → bị ẩn chữ. Mở trình duyệt khác / ẩn danh (chưa đăng nhập) thì `initialTheme = 'light'` → hiện bình thường.
   - **Trình duyệt của khách bật Auto Dark Mode / Force Dark** (Zalo/Messenger In-App Browser Dark Mode, Samsung Internet, Chrome Android Force Dark, Cốc Cốc/Edge Force Dark, extension Dark Reader): do trang public **không khóa `color-scheme: light only`** và không set `color` tường minh trên `.a4-document`, trình duyệt tự đảo màu chữ sang trắng trong khi giữ nền giấy `white`.

---

### Nguyên nhân #2 (Mở link trên trình duyệt khác bị 404 / mất quyền xem + Copy fail trên Safari)
1. Cơ chế Anti-IDOR tại `lib/public-access.ts` yêu cầu người xem chưa đăng nhập phải có `?token=...` hợp lệ.
2. Một số điểm vẫn tạo/mở link **thiếu `?token=`**:
   - Nút Link Public ở danh sách:
     - `app/sales/estimates/SalesEstimateClient.tsx` (dòng 1600): `/public/sales/estimate/${est.id}`
     - `app/sales/orders/SalesOrderClient.tsx` (dòng 912): `/public/sales/order/${o.id}`
     - Nhân viên đang đăng nhập mở được nên copy thẳng URL trên thanh địa chỉ gửi khách → khách mở bằng trình duyệt của họ bị 404.
   - Link chèn trong **SendEmailModal** (thiếu `?token=`):
     - `app/sales/estimates/[id]/SalesEstimateDetailClient.tsx` (dòng 1903, 1906)
     - `app/sales/invoices/[id]/SalesInvoiceDetailClient.tsx` (dòng 2365)
     - `app/sales/orders/[id]/SalesOrderDetailClient.tsx` (dòng 652, 655)
3. Tại `lib/copy-public-link.ts` (dòng 29–35): gọi `await getSignedPublicLink(...)` trước rồi mới gọi `navigator.clipboard.writeText(url)`. Trên **Safari / iOS**, sau khi `await` thì user-gesture bị hết hạn nên `clipboard.writeText` có thể thất bại âm thầm. Cần bổ sung fallback (`ClipboardItem` với Promise / `execCommand('copy')` fallback).

---

### Nguyên nhân #3 (Watermark đè chữ + PDF trắng trang + Layout/Dữ liệu chưa đồng bộ)
1. **Watermark đè lên nội dung (`app/components/ui/Watermark.tsx` dòng 117, 135):**
   - Đặt `position: absolute; zIndex: 1`, trong khi nội dung chứng từ trong `estimate`, `invoice`, `order`, `payments` là `position: static` (không có `position: relative; zIndex: 2`). Dễ che chữ hoặc lỗi vẽ layer trên Safari/iOS WebKit.
2. **Nút Tải PDF xuất file trắng xóa trên Safari/Mobile/Firefox (`app/components/ui/PrintButton.tsx` dòng 50–54):**
   - Dùng `html2canvas` với `scale: 4` → vượt giới hạn kích thước `<canvas>` của trình duyệt mobile/Safari/Firefox ⇒ xuất PDF trắng tinh 0 chữ.
   - Các trang `estimate`, `invoice`, `order` chưa truyền `inline={true}` vào `<PrintButton />` nên nút nổi `position: fixed; top: 24px; right: 24px` đè lên góc trên bên phải chứng từ.
   - `@media print` dùng `body * { visibility: hidden }` kết hợp `body { display: flex }` hay gây trắng trang 1 trên Firefox/Safari.
3. **Trang Public vẫn gánh script nội bộ ERP (`app/layout.tsx` dòng 106–108):**
   - Mount `PushNotificationListener` (`pusher-js`), `CallListener`, `WebRTCDialer` (`sip.js`) lên cả route `/public/*`.
4. **Thiếu sót dữ liệu & trải nghiệm trên trang Hóa đơn công nợ (`app/public/sales/invoice/[id]/page.tsx`):**
   - Dòng 178 chỉ in `settingsMap['COMPANY_TAX_CODE']` (cần fallback `settingsMap['COMPANY_TAX_CODE'] || settingsMap['COMPANY_TAX']`).
   - Chưa hiển thị số tiền **Đã thanh toán**, **Còn phải thanh toán** và **Mã VietQR** (dù nội bộ đã có `getDefaultCompanyBankAccount()` và template `https://img.vietqr.io/image/...` trong `app/sales/invoices/[id]/SalesInvoiceDetailClient.tsx`).
5. **Responsive Mobile kém:**
   - 3 trang `estimate`, `invoice`, `order` dùng `padding: 20mm` cố định, nền xám `#e2e8f0`, font `Times New Roman`, bảng 6–9 cột `white-space: nowrap` không bọc `overflow-x: auto`.

---

## 2. Đề xuất thiết kế giao diện Public mới (Đẹp – Xinh tươi – Chuyên nghiệp – Dual-Mode)

Thiết kế hệ thống component dùng chung dưới `app/public/_components/` cho trải nghiệm **Xem Web/Mobile hiện đại** kết hợp **In/Lưu PDF chuẩn A4 sắc nét**:

### A. Nền tảng kỹ thuật & Chống ẩn chữ 100%
- Khóa tuyệt đối **Light Mode** cho toàn bộ trang `/public/*`:
  - Trong `globals.css`: ép `.public-doc-shell`, `.print-wrapper`, `.a4-document` có `color-scheme: light only; color: #0f172a; --text-main: #0f172a; --text-muted: #475569;` kể cả khi `html[data-app-theme="dark"]`.
  - Ở `ThemeProvider` / `MainLayout` / `RootLayout`: không áp dark theme lên route `/public/*` và không mount `WebRTCDialer`, `CallListener`, `PushNotificationListener` trên `/public/*`.
- Đặt `Watermark` ở `z-index: 0` và bọc toàn bộ nội dung chứng từ trong lớp `position: relative; z-index: 2`.
- Nâng cấp `PrintButton`:
  - Tính `scale` an toàn (`2` tối đa theo giới hạn chiều cao canvas), tự nhận diện `landscape` cho Báo giá `PROJECT_BREAKDOWN`.
  - Chuẩn hóa `@media print` sạch sẽ không dùng `body * { visibility: hidden }` (chỉ ẩn `.no-print` và reset `body { display: block }`).
- Thêm `export const dynamic = 'force-dynamic'` cho các trang `/public/sales/*` để khách luôn thấy dữ liệu mới nhất.

### B. Thẩm mỹ tươi sáng & Phân màu theo từng phân hệ
- **Nền trang web dịu mắt:** Gradient tươi sáng `from-emerald-50/70 via-slate-50 to-slate-100` (đồng điệu thương hiệu TSOL Emerald `#059669`).
- **Typography hiện đại:** Dùng bộ font sans-serif tiếng Việt sắc nét (`Plus Jakarta Sans` / `Inter` / `Be Vietnam Pro`) + `tabular-nums` cho cột số tiền, giữ badge thuế `KCT` rõ ràng.
- **Màu nhấn & Badge trạng thái từng phân hệ:**
  - **Báo giá ERP (`/public/sales/estimate/[id]`):** Accent Emerald (`#059669`), badge trạng thái + đếm ngược hạn hiệu lực (*Còn hiệu lực X ngày* / *Đã phê duyệt* / *Hết hiệu lực*). Hỗ trợ đủ 3 mẫu: Tiêu chuẩn, Có hình ảnh, Dự toán Dự án (Vật tư + Nhân công).
  - **Hóa đơn công nợ (`/public/sales/invoice/[id]`):** Accent Blue/Emerald (hoặc Amber khi sắp đến hạn, Rose khi quá hạn, Emerald khi đã thu đủ).
  - **Đơn đặt hàng (`/public/sales/order/[id]`):** Accent Teal/Indigo + thanh tiến độ trực quan (*Dự thảo → Chốt đơn → Hoàn thành*).
  - **Phiếu thu (`/public/sales/payments/[id]`):** Accent Emerald + huy hiệu xác nhận *"ĐÃ THU TIỀN"* thanh lịch.

### C. Cấu trúc 4 phần rõ ràng (Ẩn phần tương tác khi in A4)
1. **Sticky Top Action Bar (`.no-print`):**
   - Trái: Logo thu gọn + Loại chứng từ + Mã chứng từ + Status Pill.
   - Phải: `PublicShareButton` (chỉ hiện với nhân viên), nút **Tải PDF** & **In A4** (`inline`), nút **Ký xác nhận** (cuộn mượt xuống phần ký nếu khách chưa ký).
2. **KPI Summary Strip (`.no-print`, cực tiện trên điện thoại):**
   - *Báo giá:* Tổng cộng • Ngày lập • Hiệu lực đến • Người phụ trách.
   - *Hóa đơn công nợ:* Tổng hóa đơn • Đã thanh toán • **Còn phải thanh toán** (nổi bật) • Hạn thanh toán.
   - *Đơn hàng:* Tổng giá trị • Ngày đặt • Trạng thái • Người phụ trách.
   - *Phiếu thu:* Số tiền đã thu • Hình thức • Ngày lập • Tham chiếu.
3. **Tờ Chứng Từ A4 Card (`.a4-document`):**
   - Dải màu nhấn mảnh trên cùng, Header Công ty & Logo cân đối, 2 thẻ Thông tin Khách hàng / Thông tin Chứng từ rõ ràng (tự xếp dọc 1 cột trên Mobile).
   - Bảng sản phẩm có tiêu đề dễ đọc, dòng xen kẽ dịu mắt (`zebra striping`), bọc `overflow-x-auto` trên Mobile.
   - Khu vực Tổng tiền nổi bật, Ghi chú gọn gàng, Chữ ký điện tử (`DocumentSignatureBlock`) rõ trạng thái.
4. **Khối Thanh Toán & VietQR (`PublicBankPaymentCard`):**
   - Hiển thị thông tin chuyển khoản (`BANK_INFO_CONTENT`) + nút **Copy nhanh 1 chạm**.
   - Riêng **Hóa đơn công nợ** (khi còn dư nợ > 0 và có cấu hình ngân hàng từ `getDefaultCompanyBankAccount()`): hiển thị trực tiếp **mã VietQR** điền sẵn số tiền còn nợ + nội dung mã hóa đơn, kèm nút Copy STK / Số tiền / Nội dung CK.

---

## 3. Danh sách file dự kiến sửa / tạo mới (dưới Local)

### Tạo mới (Shared Public UI)
- `app/public/_components/PublicDocumentShell.tsx` — Khung bọc chung, khóa Light Mode, print CSS chuẩn, nền gradient sáng.
- `app/public/_components/PublicToolbar.tsx` — Thanh công cụ cố định trên cùng (Logo, mã, status pill, Share, Print/PDF, Ký nhanh).
- `app/public/_components/PublicSummaryStrip.tsx` — Dải thẻ KPI tóm tắt nhanh (ẩn khi in).
- `app/public/_components/PublicBankPaymentCard.tsx` — Khối thông tin chuyển khoản + Copy nhanh + VietQR cho hóa đơn công nợ.
- `app/public/error.tsx` — Error boundary thân thiện tránh trắng trang nếu có lỗi runtime.

### Chỉnh sửa lõi (Fix triệt để bug ẩn chữ, PDF, link token)
- `app/globals.css` — Reset `--text-main`, `--text-muted`, `color`, `color-scheme: light only` cho `.public-doc-shell`, `.print-wrapper`, `.a4-document` trong Dark Mode.
- `app/layout.tsx` & `app/components/providers/ThemeProvider.tsx` — Không áp Dark Mode & không mount widget nội bộ (`WebRTCDialer`, `CallListener`, `PushNotificationListener`) khi ở route `/public/*`.
- `app/components/ui/Watermark.tsx` — Đưa về `zIndex: 0` (để không đè lên nội dung).
- `app/components/ui/PrintButton.tsx` — Sửa `scale` an toàn tránh canvas trắng, hỗ trợ `landscape` cho `PROJECT_BREAKDOWN`.
- `lib/copy-public-link.ts` — Bổ sung fallback copy cho Safari/iOS.
- `app/sales/estimates/SalesEstimateClient.tsx`, `app/sales/orders/SalesOrderClient.tsx`, `app/sales/estimates/[id]/SalesEstimateDetailClient.tsx`, `app/sales/invoices/[id]/SalesInvoiceDetailClient.tsx`, `app/sales/orders/[id]/SalesOrderDetailClient.tsx` — Đảm bảo link public mở/copy/gửi email đều có `?token=` hợp lệ.

### Áp dụng giao diện mới
- **Đợt 1 (4 phân hệ Bán hàng cốt lõi):**
  - `app/public/sales/estimate/[id]/page.tsx`
  - `app/public/sales/invoice/[id]/page.tsx`
  - `app/public/sales/order/[id]/page.tsx`
  - `app/public/sales/payments/[id]/page.tsx`
- **Đợt 2 (Tùy chọn nếu user muốn đồng bộ toàn bộ `/public/*`):**
  - Văn thư: `app/public/quotes/[id]/page.tsx`, `contracts/[id]`, `contract-appendices/[id]`, `handovers/[id]`, `payment-requests/[id]`, `dispatches/[id]`
  - Mua hàng: `app/public/purchasing/orders/[id]/page.tsx`, `bills/[id]`, `payments/[id]`

---

## 4. Điểm cần xác nhận trước khi bắt đầu code tại Workspace mới
1. **Phạm vi triển khai:** Làm trước **4 phân hệ Bán hàng cốt lõi** (*Báo giá ERP, Hóa đơn công nợ, Đơn hàng, Phiếu thu*) hay đồng bộ luôn cả nhóm **Văn thư & Mua hàng**?
2. **VietQR trên Hóa đơn công nợ public:** Xác nhận hiển thị tự động mã VietQR (điền sẵn số tiền còn phải thanh toán & mã hóa đơn) khi hóa đơn còn dư nợ.
