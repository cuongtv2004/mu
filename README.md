# Lịch MU

App web cài lên điện thoại (iPhone và Android), dùng cá nhân.

## Đưa lên mạng (làm một lần, miễn phí)

1. Repository: [cuongtv2004/mu](https://github.com/cuongtv2004/mu) (để **Public**).
2. Vào **Settings → Pages**, mục **Source** chọn **GitHub Actions**.
3. Đưa toàn bộ nội dung thư mục này lên nhánh `main`, gồm cả thư mục `.github`.
4. Mở tab **Actions**, chờ tác vụ "Cập nhật và đăng app" chuyển xanh.
   Nếu tác vụ báo lỗi vì bước 2 làm sau, bấm **Re-run all jobs**.
5. App nằm ở `https://cuongtv2004.github.io/mu/`.

## Cài lên điện thoại

- **iPhone:** mở link bằng Safari → Chia sẻ → **Thêm vào MH chính**.
- **Android:** mở link bằng Chrome → menu ⋮ → **Thêm vào màn hình chính** / **Cài đặt ứng dụng**.

## Dữ liệu

| Mục | Nguồn | Khi nào mới |
|---|---|---|
| Lịch, tỉ số, bảng xếp hạng, đội 1 | ESPN | Mỗi lần mở app hoặc bấm Cập nhật |
| Tỉ số trận đang đá | ESPN | 30 giây một lần khi app đang mở |
| Đội hình ra sân chính thức | ESPN | Khoảng 1 tiếng trước trận, app hỏi lại mỗi phút |
| Đội hình dự kiến | App tự tính từ 6 trận gần nhất và tin chấn thương | Mỗi lần cập nhật |
| Diễn biến, thống kê sau trận | ESPN | Khi mở trận; trận đang đá thì 30 giây một lần |
| Chấn thương đội 1 | Fantasy Premier League | GitHub lấy 2 lần/ngày |
| U21, U18, cho mượn | Wikipedia | Mỗi ngày một lần khi mở app, hoặc bấm Cập nhật |

Mạng nào không vào được ESPN (ví dụ một số mạng 4G) thì app tự dùng bản GitHub lưu sẵn, GitHub hẹn 15 phút một lần nhưng thực tế có thể vài tiếng mới chạy, và báo giờ của bản lưu.

Sang mùa mới app tự nhận lịch và giải đấu, không cần cài lại.
ESPN không cam kết giữ nguyên nguồn này; nếu một mục báo "Chưa tải được" nhiều ngày thì cần sửa `app.js`.
