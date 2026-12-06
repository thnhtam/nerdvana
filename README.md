<div align="center">

# 📖 Nerdvana

**Đọc sách bằng cử chỉ tay · Read books with hand gestures**

Ứng dụng web đọc PDF và EPUB như một cuốn sách thật: lật trang, phóng to, tô highlight chỉ bằng cử chỉ tay trước webcam.
Nhận diện tay chạy hoàn toàn trong trình duyệt, không cần cài đặt, không cần máy chủ.

[**▶ Dùng thử ngay**](https://thnhtam.github.io/nerdvana/) · [Tính năng](#tính-năng) · [Cử chỉ](#cử-chỉ-tay) · [Quyền riêng tư](#quyền-riêng-tư-và-bảo-mật)

[![Deploy](https://github.com/thnhtam/nerdvana/actions/workflows/deploy.yml/badge.svg)](https://github.com/thnhtam/nerdvana/actions/workflows/deploy.yml)
![Version](https://img.shields.io/badge/version-0.7.4-e8a33d)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![Nerdvana – phòng đọc hai trang](docs/images/reader.png)

</div>

## Giới thiệu

Nerdvana là một dự án thị giác máy tính (computer vision) làm vì tò mò và để học. Câu hỏi ban đầu rất đơn giản:
*có thể đọc sách trên máy tính mà không chạm vào chuột không?*

Webcam ghi hình bàn tay, mô hình **MediaPipe Hand Landmarker** tìm 21 điểm mốc trên mỗi bàn tay, rồi một bộ máy
trạng thái nhỏ biến chuyển động thành thao tác đọc sách: di con trỏ, click, vuốt lật trang, phóng to, chọn chữ.
Chuột và bàn phím vẫn luôn dùng được song song.

## Tính năng

| | |
|---|---|
| 📚 **Giá sách** | Nạp nhiều PDF / EPUB cùng lúc, ảnh bìa tự động, tìm theo tên, sắp xếp, theo dõi tiến độ đọc |
| 📖 **Phòng đọc** | Chế độ hai trang (bìa nằm bên phải như sách thật) hoặc một trang, lật từng tờ với hiệu ứng 3D. Lật bằng: bấm lề trang (vùng rộng ~15% mỗi bên, có gợi ý khi rê chuột), phím, vuốt ngang trên touchpad hoặc màn hình cảm ứng, cử chỉ tay. Bấm lật liên tục không bị nuốt lần bấm |
| 🔍 **Zoom & di chuyển** | Phóng 100–400% quanh vị trí con trỏ, kéo để di chuyển, tự cuộn khi đưa con trỏ ra mép |
| 🖍️ **Highlight** | Quét chọn chữ (tự bám theo từ), 4 màu. Bấm vào chỗ đã tô để xóa; nút 🧽 cục tẩy xóa cả trang hoặc cả cuốn, có hoàn tác |
| 🔖 **Bookmark & tự lưu** | Nhớ trang đang đọc, mức zoom, highlight cho từng cuốn |
| ✋ **Cử chỉ tay** | Con trỏ, click, vuốt lật trang, zoom, chọn chữ, mở / gập sách bằng hai tay. Khi tay trong khung, chỉ còn một con trỏ (con trỏ chuột tạm ẩn) |
| 🧪 **Chế độ thử cử chỉ** | Hiện vệt đường đi của tay, ✓/✗ kèm lý do cho từng lần vuốt và mở / gập sách, thanh độ nhạy, nút tải tệp ghi lại để phân tích |
| 🎥 **Đọc từ xa** | Camera 720p kèm zoom số 1–4× và chọn vùng nhận diện, để ngồi xa màn hình vẫn điều khiển được |
| ✨ **Cá nhân hóa** | Con trỏ emoji, vệt sáng lấp lánh, khung camera kéo thả sang góc bất kỳ |
| 🎄 **Giáng sinh** | Khung dây lá thông có quả châu, nơ, quả thông, đèn nhấp nháy, móc treo ngẫu nhiên; kéo được bằng chuột hoặc khép chữ V (co giãn, đung đưa theo vật lý lò xo rồi tự về chỗ); bông tuyết 6 cánh rơi phía sau trang sách. Tắt được trong menu ✨ |

<table>
<tr>
<td width="50%"><img src="docs/images/shelf.png" alt="Giá sách"><p align="center"><sub>Giá sách</sub></p></td>
<td width="50%"><img src="docs/images/flip.png" alt="Lật trang 3D"><p align="center"><sub>Lật trang có hiệu ứng 3D</sub></p></td>
</tr>
<tr>
<td colspan="2"><img src="docs/images/trainer.png" alt="Chế độ thử cử chỉ"><p align="center"><sub>⚙ Cài đặt → Chế độ thử: độ nhạy vuốt, thống kê, lý do từng lần vuốt, tải tệp ghi lại.</sub></p></td>
</tr>
<tr>
<td colspan="2"><img src="docs/images/gestures.png" alt="Điều khiển bằng cử chỉ tay"><p align="center"><sub>Bật cử chỉ: con trỏ tay (vòng tròn) và khung camera với các điểm mốc bàn tay. Ảnh camera được làm mờ trong ảnh minh họa.</sub></p></td>
</tr>
</table>

## Bắt đầu

1. Mở **https://thnhtam.github.io/nerdvana/** bằng Chrome, Edge hoặc Firefox trên máy tính.
2. Bấm **Thêm sách mẫu** để có sách hướng dẫn, hoặc **Thêm PDF / EPUB** để mở sách của bạn.
3. Mở sách, bấm **Bật cử chỉ** và cho phép dùng camera.
4. Bấm nút **?** trên thanh công cụ để xem nhanh các cử chỉ.

> Mẹo: ngồi chỗ đủ sáng. Nếu ngồi xa, tăng zoom ở khung camera rồi kéo khung vàng tới chỗ tay bạn.

## Cử chỉ tay

| Cử chỉ | Tác dụng |
|---|---|
| ☝️ Chỉ ngón trỏ | Di chuyển con trỏ. Như touchpad: nắm tay (hoặc hạ tay khỏi khung) rồi đặt tay lại, con trỏ đi tiếp từ chỗ cũ. Đổi sang kiểu Tuyệt đối trong ⚙ Cài đặt |
| ✌️ Dang chữ V rồi khép nhanh | Click: bấm mọi nút, ô màu, menu, ô tích, thanh trượt (con trỏ tự hút vào nút gần nhất trong 24px), hoặc bấm lề trang để lật. Khép V rồi kéo trên thanh trượt để chỉnh |
| ✌️ Khép chữ V, giữ rồi kéo trên chữ | Chọn chữ; mở hai ngón ra để tô highlight |
| ✌️ Khép chữ V sát dây trang trí rồi kéo | Kéo giãn dây lá thông (vòng sáng hiện chỗ nắm được) |
| 🤏 Chữ L (ngón cái + ngón trỏ), giữ 0,3 giây | Xòe ra để phóng to, chụm lại để thu nhỏ |
| 🖐️ Bàn tay mở, vuốt ngang khoảng một gang tay | Sang trái: trang sau · sang phải: trang trước. Đưa tay về thoải mái, không bị lật ngược |
| 🙌 Hai bàn tay mở, tách ra | Mở sách khi đang ở bìa |
| 🙌 Hai bàn tay đưa sát nhau (chạm / chồng lên nhau cũng được), giữ ~0,2 giây | Gập sách về bìa |

> Vuốt hay trượt? Mở ⚙ **Cài đặt** → **Chế độ thử** để xem lý do từng lần, chỉnh **Độ nhạy**, hoặc tải tệp ghi lại gửi cho người phát triển.

<details>
<summary><b>Phím tắt</b></summary>

| Phím | Tác dụng |
|---|---|
| `←` `→` | Lật trang (khi đang zoom: di chuyển trang, kể cả `↑` `↓`; cuộn tới sát mép thì bấm tiếp là lật) |
| `Space` · `Shift` + `Space` | Trang sau · trang trước |
| `PageUp` `PageDown` | Lật trang (cả khi đang zoom, giữ nguyên mức zoom) |
| Touchpad vuốt ngang hai ngón | Lật trang |
| `Ctrl` + lăn chuột · `+` `−` | Phóng to / thu nhỏ |
| `0` | Về 100% |
| `Space` + kéo · nút chuột giữa | Di chuyển trang khi đang zoom |
| `Home` | Về bìa |
| `B` | Thêm / bỏ bookmark |
| `Esc` | Đóng bảng đang mở |

</details>

## Cách hoạt động

```
Webcam ─▶ MediaPipe Hand Landmarker (WASM, trong trình duyệt)
            │ 21 điểm mốc / bàn tay
            ▼
        Gesture engine ── chuẩn hóa theo cỡ bàn tay, lọc One Euro,
            │             phân loại tư thế, máy trạng thái có trễ (hysteresis)
            ▼
        Sự kiện: cursor · click · drag · swipe · zoom · handsApart/Together
            ▼
        Phòng đọc: lật trang, zoom quanh con trỏ, chọn chữ, highlight
```

- **Con trỏ** lấy theo gốc ngón trỏ (ổn định hơn đầu ngón), lật gương, dùng 75% giữa khung hình để không phải với tay ra mép.
- **Bộ lọc One Euro** giữ con trỏ đứng yên khi tay run nhẹ nhưng vẫn bám kịp khi di nhanh.
- **Mọi ngưỡng tính theo cỡ bàn tay**, nên ngồi gần hay xa camera đều nhận diện như nhau.
- **Vuốt** được nhận theo từng "cú vuốt": bắt đầu khi tay đi nhanh, lật ngay khi đủ quãng (~1,3 cỡ tay) và tốc độ. Chịu được ảnh nhòe làm mất dấu tay vài khung hình, tay vuốt ra khỏi khung hình, bàn tay nghiêng / quay mu (nhận bàn tay mở theo độ dài các ngón). Vuốt ra phía ngoài người được nới ngưỡng vì tầm với ngắn hơn. Động tác đưa tay về sau khi vuốt bị bỏ qua.
- **Hai tay** che nhau khi chụm lại (camera chỉ còn thấy một tay) vẫn được tính là đang chụm.
- **Highlight** lưu theo tỉ lệ trang, nên đúng vị trí ở mọi mức zoom.
- **Trang trí** vẽ sẵn thành ảnh nhỏ; dây đứng yên thì không vẽ lại, đèn và tuyết chạy ở tần số thấp để nhường máy cho nhận diện tay.

## Công nghệ

| Phần | Thư viện |
|---|---|
| Giao diện | [React 19](https://react.dev), [TypeScript](https://www.typescriptlang.org), [Tailwind CSS 4](https://tailwindcss.com), [Vite](https://vite.dev) |
| Nhận diện tay | [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) (WASM + mô hình đóng gói sẵn) |
| PDF | [PDF.js](https://mozilla.github.io/pdf.js/) |
| EPUB | Tự viết: giải nén bằng [fflate](https://github.com/101arrowz/fflate), lọc HTML, chia trang bằng CSS nhiều cột |
| Lưu trữ | IndexedDB qua [Dexie](https://dexie.org) |
| Kiểm thử | [Vitest](https://vitest.dev) |
| Triển khai | GitHub Actions → GitHub Pages |

## Chạy trên máy

Cần [Node.js](https://nodejs.org) 22 trở lên (hoặc 20.19+).

```bash
git clone https://github.com/thnhtam/nerdvana.git
cd nerdvana
npm install
npm run dev      # mở http://localhost:5173
npm test         # kiểm thử bộ nhận diện cử chỉ, toán zoom/pan, bố cục trang
npm run build    # tạo thư mục dist/ để đưa lên mạng
```

Mỗi lần đẩy code lên nhánh `main`, GitHub Actions tự chạy test, build và cập nhật trang web.

<details>
<summary><b>Cấu trúc thư mục</b></summary>

```
src/gesture/      Bộ nhận diện cử chỉ: lọc One Euro, phân loại tư thế, máy trạng thái (không phụ thuộc giao diện)
src/vision/       Camera + MediaPipe Hand Landmarker (chỉ tải khi bật cử chỉ)
src/hooks/        useGestureControl: nối cử chỉ với thao tác đọc
src/lib/          Toán zoom/pan, bố cục hai trang, chọn chữ, tùy chọn giao diện
src/services/     PDF.js, đọc EPUB, giá sách, bộ đệm ảnh trang
src/database/     Dexie (books, files, bookmarks, highlights, settings)
src/components/   shelf/ (giá sách), reader/ (phòng đọc), vision/ (camera, con trỏ ảo), ui/
public/mediapipe/ WASM + mô hình hand_landmarker.task
public/samples/   Sách hướng dẫn mẫu (PDF + EPUB)
tests/            Vitest
```

</details>

## Quyền riêng tư và bảo mật

- 🔒 **Video không rời khỏi máy.** Camera được xử lý ngay trong trình duyệt; không có hình ảnh nào được gửi đi.
- 💾 **Sách là của riêng bạn.** Sách, bookmark và highlight lưu trong trình duyệt của từng người (IndexedDB). Người khác mở cùng link không thấy được.
- 🚫 **Không máy chủ, không tài khoản, không theo dõi.** Mọi thư viện và mô hình được đóng gói cùng trang, không tải từ CDN.
- 🧹 **Lọc nội dung sách.** EPUB chỉ giữ các thẻ an toàn (bỏ script, sự kiện, iframe, liên kết, ảnh ngoài). PDF không chạy JavaScript hay form XFA.
- 🛡️ **Content Security Policy.** Trang chỉ chạy mã của chính nó và không được kết nối tới máy chủ khác.

## Lộ trình

- [x] Giá sách, phòng đọc hai trang / một trang, lật trang 3D
- [x] Zoom quanh con trỏ, highlight, bookmark, tự lưu
- [x] Bộ cử chỉ: con trỏ, click, vuốt, zoom, chọn chữ, mở / gập sách bằng hai tay
- [x] Nhận diện từ xa (zoom số + chọn vùng), hỗ trợ EPUB
- [x] Vuốt nhận theo cú vuốt, gập sách chịu hai tay che nhau, chế độ thử cử chỉ có xuất log
- [x] Trang trí Giáng sinh tương tác, bảo mật CSP
- [ ] Chỉnh ngưỡng cử chỉ theo dữ liệu vuốt thật của người dùng
- [ ] Màn hình hiệu chỉnh lần đầu
- [ ] Bộ kiểm thử thủ công đầy đủ cho cử chỉ

## Giấy phép

Mã nguồn phát hành theo [giấy phép MIT](LICENSE).
Các thư viện đi kèm giữ giấy phép riêng: MediaPipe, PDF.js và Dexie theo Apache License 2.0; React và fflate theo MIT; Lucide theo ISC.
