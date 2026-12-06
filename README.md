# Nerdvana

Ứng dụng web đọc PDF như sách, điều khiển bằng cử chỉ tay qua webcam (MediaPipe chạy ngay trong trình duyệt).
Dữ liệu lưu trong IndexedDB của trình duyệt; video webcam không rời khỏi máy.

## Dùng ngay (không cần cài gì)
Kéo thư mục `dist/` (đã build sẵn) vào https://app.netlify.com/drop.

## Phát triển (cần Node.js 20+)
```bash
npm install
npm run dev      # chạy thử tại http://localhost:5173
npm test         # test lớp cử chỉ và toán zoom/pan
npm run build    # tạo thư mục dist/ để đưa lên mạng
```

## Cấu trúc
```
src/gesture/      Lớp nhận diện cử chỉ: One Euro Filter, phân loại tư thế, máy trạng thái (không phụ thuộc giao diện)
src/vision/       Camera + MediaPipe Hand Landmarker (chỉ tải khi bật cử chỉ)
src/hooks/        useGestureControl: nối cử chỉ với "hành động đọc"
src/lib/          Toán zoom/pan, bố cục hai trang, điều hướng
src/services/     PDF.js (mở, render, ảnh bìa, lớp văn bản), thư viện sách
src/database/     Dexie (books, bookmarks, highlights, settings)
src/components/   shelf/ (giá sách), reader/ (phòng đọc), vision/ (camera, con trỏ ảo), ui/
public/mediapipe/ wasm + mô hình hand_landmarker.task
tests/            vitest
```

## Đã có (v0.4)
- Giá sách: nạp nhiều PDF, ảnh bìa, tìm, sắp xếp, xóa kèm dữ liệu, nhãn PDF scan.
- Phòng đọc: hai trang (bìa nằm nửa phải như sách thật) hoặc một trang; lật từng tờ có hiệu ứng 3D
  (lớp hoạt ảnh dùng ảnh trang trong bộ đệm, xong thì trả về lớp đọc); render sẵn trang lân cận.
- Zoom 100–400% quanh con trỏ (Ctrl+lăn, +/−, chữ L); pan bằng kéo chỗ trống / Space+kéo / chuột giữa, phím, con trỏ ảo chạm mép.
- Highlight: chọn chữ bằng chuột hoặc kéo chữ V, bám theo từ, 4 màu, bấm vào để xóa; lưu theo tỉ lệ trang.
- Bookmark, tự lưu trang/zoom/highlight.
- Cử chỉ: con trỏ, click chữ V, kéo chữ V để highlight, vuốt lật trang, zoom chữ L, hai tay tách/chụm để mở/gập sách.
- Camera 720p + zoom số (1–4×) và kéo chọn vùng nhận diện để dùng được ở xa; khung xem cỡ S/M/L.

- v0.4: đọc EPUB (giải nén bằng fflate, làm sạch HTML, chia trang cố định bằng CSS nhiều cột, highlight/lật trang như PDF);
  tệp gốc tách sang bảng `files` (DB v2, có nâng cấp từ v1); nạp tệp không bao giờ kẹt và báo lỗi rõ; con trỏ emoji; vệt sáng lấp lánh.

## Chưa có
Màn hình hiệu chỉnh lần đầu, chọn tay thuận, bộ kiểm thử thủ công theo AC01–AC16.

## Quyền riêng tư và bảo mật

- Toàn bộ chạy trong trình duyệt. Video camera được xử lý ngay trên máy (MediaPipe), không gửi đi đâu.
- Sách, bookmark, highlight lưu trong IndexedDB của trình duyệt từng người; người khác mở cùng link không thấy được.
- Không có máy chủ, tài khoản, khóa API hay theo dõi người dùng. Mô hình nhận diện tay và thư viện được đóng gói sẵn trong trang, không tải từ CDN.
- EPUB được lọc theo danh sách thẻ cho phép (bỏ script, sự kiện on*, liên kết, iframe, style, ảnh ngoài). PDF hiển thị bằng PDF.js, không chạy JavaScript hay form XFA trong PDF.
- Bản build có Content-Security-Policy: chỉ chạy mã của chính trang và không kết nối tới máy chủ khác.
