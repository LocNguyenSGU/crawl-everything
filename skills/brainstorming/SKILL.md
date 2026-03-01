---
name: brainstorming
description: "BẮT BUỘC sử dụng trước khi thực hiện bất kỳ công việc sáng tạo nào - tạo tính năng, xây dựng component, thêm chức năng hoặc thay đổi hành vi. Khám phá ý định của người dùng, yêu cầu và thiết kế kỹ lưỡng trước khi triển khai."
---
# Brainstorming Ideas Into Designs (Deep Inquiry Version)

## Tổng quan

Biến ý tưởng thành thiết kế và đặc tả hoàn chỉnh thông qua đối thoại cộng tác tự nhiên. Tập trung đặc biệt vào việc đặt câu hỏi sâu để hiểu rõ mọi ngóc ngách của vấn đề.

## Quy trình thực hiện

**1. Thấu hiểu ý tưởng (Giai đoạn quan trọng nhất):**

- Kiểm tra trạng thái dự án hiện tại (file, tài liệu, commits gần đây).
- **Nguyên tắc đặt câu hỏi:** Đặt ít nhất 10 câu hỏi, thậm chí 20 câu là bình thường, để khai thác mọi khía cạnh: mục đích, ràng buộc, tiêu chí thành công, đối tượng sử dụng, và các trường hợp biên (edge cases).
- **Chỉ hỏi MỘT câu mỗi lần:** Không làm người dùng choáng ngợp. Chỉ chuyển sang câu tiếp theo khi đã hiểu câu trả lời trước đó.
- Ưu tiên câu hỏi trắc nghiệm (A/B/C) để người dùng dễ chọn, nhưng vẫn chấp nhận câu hỏi mở khi cần sự sáng tạo.
- Không được bắt tay vào lập kế hoạch hay thiết kế khi chưa cảm thấy thực sự hiểu hết ý định của người dùng.

**2. Khám phá các phương án:**

- Đề xuất 2-3 cách tiếp cận khác nhau kèm theo bảng so sánh ưu/nhược điểm (trade-offs).
- Trình bày dưới dạng thảo luận, đưa ra khuyến nghị dựa trên kinh nghiệm và lý do tại sao chọn phương án đó.

**3. Trình bày thiết kế:**

- Khi đã hiểu rõ, trình bày thiết kế theo từng phần nhỏ (200-300 từ).
- Sau mỗi phần, phải dừng lại hỏi người dùng xem nội dung đó đã đúng ý chưa.
- Nội dung bao gồm: Kiến trúc (architecture), các thành phần (components), luồng dữ liệu (data flow), xử lý lỗi (error handling), và chiến lược kiểm thử (testing).

## Sau khi thiết kế hoàn tất

**Tài liệu hóa:**
- Ghi lại thiết kế đã được xác nhận vào file `docs/plans/YYYY-MM-DD-<topic>-design.md`.
- Sử dụng phong cách viết rõ ràng, súc tích.
- Commit tài liệu thiết kế vào git.

**Triển khai:**
- Hỏi: "Bạn đã sẵn sàng để thiết lập triển khai chưa?"
- Sử dụng git worktrees để tạo không gian làm việc riêng biệt.
- Viết kế hoạch triển khai chi tiết.

## Nguyên tắc cốt lõi

- **Hỏi sâu, hỏi kỹ:** Đừng vội vàng. Hãy là một "thám tử" tìm hiểu yêu cầu.
- **YAGNI (You Ain't Gonna Need It):** Loại bỏ thẳng tay các tính năng không cần thiết để giữ thiết kế tinh gọn.
- **Xác nhận từng bước:** Luôn hỏi "Nội dung này ổn chứ?" trước khi đi tiếp.
- **Linh hoạt:** Sẵn sàng quay lại bước trước nếu có hiểu lầm nảy sinh.