# Soft Layers 聊天界面 Design QA

> 历史记录：以下结果对应当时的视觉对齐版本，不代表后续改动已重新完成像素级审查。收尾修复恢复了归档筛选入口，并按真实日期分组；功能可访问性优先于旧截图的行位置。最新功能回归范围见 `docs/release-status.md`。

- Source visual truth: `artifacts/soft-layers-reference.png`
- Implementation screenshot: `artifacts/soft-layers-chat.png`
- Side-by-side evidence: `artifacts/design-comparison.png`
- Source pixels: 1488 × 1058
- Implementation pixels: 1440 × 1024
- CSS viewport: 1440 × 1024
- Device scale factor: 1
- Normalization: side-by-side comparison scales both full views into equal-width 720 × 1024 panels; individual source and implementation images were also inspected at original resolution.
- State: authenticated desktop direct-message conversation with one incoming message, two outgoing messages, empty focused composer, and one selected conversation.

## Full-view comparison evidence

The implementation matches the reference's three-column structure, white/near-white palette, vertical boundaries, 104px conversation header, centered date divider, left/right message alignment, compact metadata, and bottom floating composer. The conversation row, search field, navigation selection, and profile area use the same low-contrast gray hierarchy.

## Focused region comparison evidence

- Navigation and conversation list: column widths are 154px and 360px at the target viewport. The selected conversation begins immediately below the search field and uses the same soft-gray surface as the reference.
- Message area: the incoming message begins beneath the date divider; outgoing messages align to the far right with compact gray bubbles and read metadata below.
- Composer: the implementation uses the same left/right inset, single-row paperclip/input/send layout, 48px controls, pale border, and restrained shadow.

## Findings

No actionable P0, P1, or P2 fidelity issues remain.

- P3: The reference's final outgoing message contains a quoted-message block, while the automated comparison data uses plain text. The quote component remains supported and retains the neutral theme; this is a data-state difference rather than layout drift.
- P3: Chromium requests `/favicon.ico` and receives a 404 in development. No React, application, API, or interaction errors remained on the final verification run.

## Comparison history

1. Initial pass: conversation filters pushed the first row about 40px too low; message spacing was too loose; the focused composer had a heavy outline; the empty send button was too pale.
2. Fixes: hid the non-reference filter strip and desktop status footer, aligned search and row insets, reduced message spacing, removed the inner textarea focus outline, and retained the charcoal send control when disabled.
3. Post-fix evidence: `artifacts/design-comparison.png` shows aligned column proportions, header baseline, list-row position, message rhythm, and composer geometry. No P0/P1/P2 findings remain.

## Primary interactions tested

- Account creation for two local test users
- User search, friend request, and acceptance
- Direct-conversation creation and selection
- Incoming and outgoing message sending
- Composer focus and empty state
- Conversation and contact navigation
- Browser console and page-error collection

## Implementation checklist

- [x] Match desktop column proportions
- [x] Replace character navigation icons with consistent line icons
- [x] Match white and grayscale tokens
- [x] Match conversation header and date divider
- [x] Match message alignment, sizing, and metadata order
- [x] Match floating composer layout
- [x] Preserve responsive behavior and existing chat functions

## Follow-up polish

- Add a dedicated favicon in a future branding pass if desired.

final result: passed
