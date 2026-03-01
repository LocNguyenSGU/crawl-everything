# Design: Universal Web Crawler Chrome Extension

**Date:** 2026-03-01  
**Status:** Approved

## Tổng quan

Chrome Extension (Manifest V3) cho phép crawl dữ liệu từ nhiều loại trang web một cách có cấu hình. Người dùng định nghĩa "Recipe" (công thức crawl) cho từng loại trang web, extension tự động navigate qua nhiều trang, extract DOM theo selector, gọi Gemini API để trích xuất JSON có cấu trúc.

## Kiến trúc

```
src/
├── background/service-worker.ts   ← Điều phối crawl session, gọi Gemini
├── content/content-script.ts      ← Extract DOM, Element Picker overlay
├── popup/
│   ├── popup.html
│   ├── popup.ts                   ← Dashboard: progress, live preview, export
│   └── popup.css
├── options/
│   ├── options.html
│   ├── options.ts                 ← Quản lý Recipes + Settings
│   └── options.css
└── shared/
    ├── types.ts                   ← TypeScript interfaces
    ├── storage.ts                 ← chrome.storage wrapper
    └── gemini.ts                  ← Gemini client + key rotation
```

## Core Concept: Recipe

Mỗi Recipe là một config định nghĩa cách crawl một loại trang web:

```typescript
interface Recipe {
  id: string
  name: string
  urlPattern: string              // regex match URL
  selectors: SelectorConfig[]
  pagination: PaginationConfig
  extractionPrompt: string
  delayMs: number
}

interface SelectorConfig {
  name: string
  selector: string
  multiple: boolean
}

type PaginationConfig =
  | { type: "url-param"; param: string; start: number; end?: number }
  | { type: "next-button"; selector: string }
```

## Gemini Key Rotation

- Settings lưu array API keys
- Khi gặp 429/503: tự động rotate sang key tiếp theo
- Hỗ trợ models: gemini-2.5-flash, gemini-3.0-flash, gemini-2.0-flash, gemini-1.5-pro

## UI

### Popup (3 tabs)
1. **Crawl tab**: chọn Recipe, set page range, Start/Stop, live progress log, preview item mới nhất
2. **Results tab**: list tất cả items đã extract, nút Export JSON
3. **Settings tab**: quản lý API keys, chọn model

### Options Page
- Recipe list (CRUD)
- Recipe editor: name, urlPattern, selectors, pagination, prompt
- Element Picker: click để chọn DOM element trực tiếp trên trang

## Message Passing

```
popup     → background: START_CRAWL, STOP_CRAWL, EXPORT_DATA
background → content:   EXTRACT_DOM { selectors }
content   → background: DOM_RESULT { html }
background → popup:     PROGRESS { page, total, latestItem, log }
content   → background: ELEMENT_PICKED { selector } (từ picker)
```

## Error Handling

| Lỗi | Xử lý |
|-----|-------|
| 429 API | Rotate key, retry |
| Tất cả key hết | Dừng, log lỗi |
| Selector không match | Skip, log cảnh báo |
| Tab bị đóng | Lưu checkpoint, có thể resume |
| HTML quá lớn | Truncate 50k chars, cảnh báo |
