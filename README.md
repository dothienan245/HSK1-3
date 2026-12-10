# Hán Ngữ 1-2-3

Ứng dụng web (PWA) học tiếng Trung HSK 1–3 (thang 6 cấp cũ) dành cho người Việt: 602 từ, 49 bài học, 54 mục văn hóa, ~1.600 file âm thanh dựng sẵn. Chạy trên máy tính và điện thoại, cài được lên màn hình chính, dùng offline, không cần tài khoản.

**Tính năng:** lộ trình bài học (từ mới · hội thoại · ngữ pháp · bên lề · luyện tập), ôn tập ngắt quãng, từ điển Việt ⇄ Trung (tìm bằng chữ Hán, pinyin, Hán Việt, tiếng Việt không dấu), luyện viết 3 bước (quan sát → tô → viết nhớ) và in lưới 田字格, luyện nghe thanh điệu, góc văn hóa (thơ, lịch sử, ẩm thực, phim, nhạc, hội họa), sao lưu/chuyển tiến độ bằng file.

**Cấu trúc:** `index.html`, `styles.css`, `app.js`, `sw.js` (offline), `data/` (từ vựng, chữ, văn hóa), `audio/` (mp3 + `index.js` ánh xạ câu → file). Không cần build — sửa file và đẩy lên là xong.

**Ghi công:** thứ tự nét do [Hanzi Writer](https://hanziwriter.org) (MIT) hiển thị, dữ liệu nét từ [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) (Arphic Public License). Âm thanh tạo bằng Matcha-TTS (k2-fsa) huấn luyện trên dữ liệu Biaobei, cách đọc được hiệu chỉnh theo pinyin của từng câu; dùng cho mục đích học tập phi thương mại. Hội thoại, giải thích và dịch nghĩa do ứng dụng tự biên soạn.

**Link ứng dụng:** https://dothienan245.github.io/HSK1-3/
