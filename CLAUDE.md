# CLAUDE.md — Hướng dẫn riêng cho Claude Code

**Nguồn hướng dẫn chung là [AGENTS.md](AGENTS.md).** Hãy đọc file đó trước; file này chỉ bổ sung những điểm riêng cho Claude Code và không lặp lại nội dung.

## Trước khi chỉnh sửa

1. Đọc [AGENTS.md](AGENTS.md), [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md), [docs/HANDOFF.md](docs/HANDOFF.md), [docs/TODO.md](docs/TODO.md).
2. Đọc tài liệu kỹ thuật liên quan nhiệm vụ (ARCHITECTURE / DESIGN_SYSTEM / FEATURES / DEPLOYMENT).
3. Chạy `git status` và `git branch --show-current`. Code production ở `main` (đã hợp nhất từ `emlee-local-deploy` ngày 2026-12-11).
4. Chỉ đọc file cần thiết. `server.ts` (~1700 dòng) và vài file admin rất dài — dùng tìm kiếm/đọc theo đoạn.

## Cách làm việc với Claude Code

- Với nhiệm vụ nhiều bước (sửa file, chạy nhiều lệnh), lập kế hoạch ngắn trước, làm xong từng bước.
- Dùng công cụ đọc/tìm file thay cho `cat`/`grep` qua shell khi có thể.
- Mọi lệnh có thể ảnh hưởng production (`wrangler deploy`, `wrangler secret`, chạy `scripts/*` với key thật, ghi vào Supabase) **phải hỏi người dùng trước** — kể cả khi quyền cho phép chạy.
- Không in giá trị biến môi trường/secret ra màn hình hay tài liệu.
- Không dùng quyền chạy lệnh để vượt qua các quy tắc trong AGENTS.md mục 3 và 11.

## Sau mỗi nhiệm vụ (bắt buộc)

Thực hiện đúng AGENTS.md mục 12: build/lint → [docs/CHANGELOG.md](docs/CHANGELOG.md) → [docs/TODO.md](docs/TODO.md) → [docs/HANDOFF.md](docs/HANDOFF.md) → tài liệu kỹ thuật chỉ khi bị ảnh hưởng.

Trong `HANDOFF.md`, ghi rõ: nhánh và commit, file đã sửa, quyết định + lý do, việc dang dở, kết quả build/test, trạng thái deploy, bước tiếp theo. Không ghi "hoàn thành" nếu chưa kiểm thử.

## Khi gặp mâu thuẫn

Nếu tài liệu và source không khớp: điều tra, báo người dùng, rồi mới sửa. Nếu thiếu dữ liệu: đánh dấu **[CẦN XÁC MINH]**.
