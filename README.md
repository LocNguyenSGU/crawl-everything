# Universal Web Crawler Extension

Chrome Extension (Manifest V3) cho phép crawl dữ liệu từ nhiều loại trang web bằng **Recipe** (công thức), extract DOM có chọn lọc, và dùng **Google Gemini API** để trích xuất JSON có cấu trúc.

## Tính năng

- **Recipe-based**: Mỗi loại trang web có 1 Recipe riêng (URL pattern + CSS selectors + prompt)
- **Tự động phân trang**: Hỗ trợ URL param (`?page=1→2→...`) hoặc click nút "Next"
- **Element Picker**: Click trực tiếp lên trang để chọn DOM element, extension tự tạo CSS selector
- **Gemini Key Rotation**: Nhiều API key, tự động chuyển key khi gặp lỗi 429
- **Live Dashboard**: Xem progress, log, preview JSON realtime trong khi đang crawl
- **Export**: Lưu toàn bộ dữ liệu ra file JSON một lần cuối

## Cài đặt

```bash
npm install
npm run build
```

Sau đó load `dist/` vào Chrome:
1. Mở `chrome://extensions`
2. Bật **Developer mode**
3. Click **Load unpacked** → chọn thư mục `dist/`

## Cấu hình Recipe

1. Click icon extension → **Settings tab** → thêm Gemini API keys
2. Click **⚙ Manage Recipes** để mở Options page
3. Tạo Recipe mới:
   - **Name**: tên dễ nhớ (vd: "GitHub PRs")
   - **URL Pattern**: regex match URL (vd: `github\.com/.+/pulls`)
   - **Selectors**: CSS selector DOM cần lấy — dùng 🎯 để click chọn trực tiếp
   - **Pagination**: chọn URL param (vd: `page`) hoặc Next button selector
   - **Extraction Prompt**: mô tả Gemini cần extract gì (vd: "Extract each PR's title, author, date, merge status as JSON array")

## Ví dụ: GitHub Pull Requests

```
URL Pattern:  github\.com/.+/pulls
Selector:     .js-navigation-container .Box-row  (multiple: true)
Pagination:   URL param → param: page
Prompt:       Extract each pull request's title, author username, date opened,
              labels, and status (open/closed/merged) as a JSON array.
```

## Cấu trúc project

```
src/
├── background/service-worker.ts   # Điều phối crawl, navigate tabs, gọi Gemini
├── content/content-script.ts      # Extract DOM + Element Picker overlay
├── popup/                         # UI popup: Crawl / Results / Settings tabs
├── options/                       # Options page: quản lý Recipes
└── shared/
    ├── types.ts                   # TypeScript interfaces
    ├── storage.ts                 # chrome.storage wrapper
    └── gemini.ts                  # Gemini client với key rotation
```

## Development

```bash
npm run dev    # watch mode, auto-rebuild khi thay đổi file
npm run build  # production build
```
