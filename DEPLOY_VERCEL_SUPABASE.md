# Hướng dẫn đưa web lên Vercel + Supabase (Bảo mật, 50+ khách xem cùng lúc)

Web đã được chuẩn bị sẵn đầy đủ:
- **Trang chủ (Chủ đơn):** `https://ten-web.vercel.app/` — bắt buộc đăng nhập **Email + Mật khẩu** của riêng bạn.
- **Trang khách (Chỉ xem):** `https://ten-web.vercel.app/#/all` — hoàn toàn tách biệt khỏi trang chủ (không có nút/link về trang chủ, không có form đăng nhập, có sẵn nút **Copy link** và ô tìm kiếm tên khách không phân biệt dấu).
- **Cập nhật thời gian thực:** Bạn đăng đơn / dán QR / dán bill bên trang chủ → tất cả 50+ khách đang mở link `#/all` sẽ tự thấy ngay.
- **Chống hack / phá dữ liệu:** Bảo mật bằng **PostgreSQL Row Level Security (RLS)** + **Storage Policy** + **HTTP Security Headers** ([vercel.json](vercel.json)). Dù kẻ xấu mở F12 lấy key công khai cũng **không thể** sửa, thêm hay xóa bất kỳ đơn hàng, bill hay ảnh nào.

---

## Bước 1 — Tạo cơ sở dữ liệu miễn phí trên Supabase (~3 phút)

1. Vào https://supabase.com → đăng nhập → bấm **New project**.
2. Đặt tên project (vd: `int-don-qr`), chọn region gần Việt Nam (**Singapore**), đặt mật khẩu DB và bấm **Create new project**.
3. Chờ ~1 phút project khởi tạo xong, vào **SQL Editor** → **New query**.
4. Mở file [`supabase/schema.sql`](supabase/schema.sql), copy toàn bộ nội dung dán vào SQL Editor.
5. **QUAN TRỌNG:** Tìm dòng `'EMAIL_CHU_SHOP@GMAIL.COM'` trong file SQL và đổi thành **email admin thật của bạn**.
6. Bấm **Run**. Thấy `Success` là xong bảng dữ liệu, bảo mật RLS, kho lưu ảnh `qr-bills` và Realtime!

## Bước 2 — Tạo tài khoản Chủ đơn duy nhất & TẮT đăng ký công khai

1. Trong Supabase Dashboard → **Authentication** → **Providers** → **Email**:
   - **TẮT** mục **Allow new users to sign up** (để không ai tự đăng ký tài khoản admin được).
2. Vào **Authentication** → **Users** → bấm **Add user** → **Create new user**:
   - Nhập đúng **email admin** bạn đã điền ở Bước 1.
   - Đặt **mật khẩu mạnh** (ít nhất 12 ký tự).
   - Bật **Auto Confirm User** → bấm **Create user**.

## Bước 3 — Lấy 2 key kết nối Supabase

1. Trong Supabase → **Project Settings** (biểu tượng bánh răng) → **API** (hoặc **Data API**).
2. Copy 2 giá trị:
   - **Project URL** → dùng làm `VITE_SUPABASE_URL`
   - **anon / public key** → dùng làm `VITE_SUPABASE_ANON_KEY`
   - *(TUYỆT ĐỐI KHÔNG copy hoặc đưa `service_role` key lên frontend / Vercel!)*

## Bước 4 — Đẩy code lên GitHub & Deploy lên Vercel (~2 phút)

1. Tạo 1 repository mới (nên để **Private**) trên GitHub, rồi đẩy thư mục `d:\web1` lên:
   ```powershell
   git init
   git add .
   git commit -m "Deploy I.N.T QR orders with Supabase RLS"
   git branch -M main
   git remote add origin https://github.com/<tai-khoan>/<ten-repo>.git
   git push -u origin main
   ```
   *(File `.gitignore` đã chặn sẵn `.env` để không bao giờ lộ key!)*
2. Vào https://vercel.com → đăng nhập → **Add New… → Project** → chọn repo vừa đẩy.
3. Ở mục **Environment Variables**, thêm đúng 2 biến:
   - `VITE_SUPABASE_URL` = Project URL ở Bước 3
   - `VITE_SUPABASE_ANON_KEY` = anon public key ở Bước 3
4. Bấm **Deploy**.

## Bước 5 — Sử dụng

- **Trang của bạn (Chủ đơn):** `https://<ten-web>.vercel.app/`
  - Đăng nhập bằng email & mật khẩu đã tạo ở Bước 2.
  - Tạo đơn, dán mã QR, nhập tên + số lượng (tự nhân tỉ giá `3.950` ra tiền nhỏ ở góc), dán bill.
  - Góc dưới thanh bên có nhãn xanh **`Cloud trực tuyến`**, bấm **`Xem trang khách`** để mở tab mới kiểm tra giao diện khách hoặc bấm **`Copy link khách`**.
- **Link duy nhất gửi cho 50+ khách:** `https://<ten-web>.vercel.app/#/all`
  - Khách mở lên là thấy ngay tất cả đơn, gõ tên tìm đơn của mình (không cần dấu), phóng to/tải QR & bill, có nút **Copy link**.
  - **Không có bất kỳ nút/link nào liên quan đến trang chủ** và **không thể chỉnh sửa/phá dữ liệu**.

---

### Mẹo bảo mật thêm
- Trong Supabase → **Authentication → Attack Protection / Rate Limits**, bật giới hạn số lần thử đăng nhập để chống dò mật khẩu.
- Không chia sẻ mật khẩu Chủ đơn hoặc `service_role` key cho bất kỳ ai.
- Khi muốn chạy thử Supabase ngay trên máy trước khi lên Vercel, copy `.env.example` thành `.env`, điền 2 biến rồi khởi động lại `npm run dev`.
