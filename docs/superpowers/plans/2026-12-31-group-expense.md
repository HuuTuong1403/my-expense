# Chi tiêu nhóm — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Một nhóm cùng nhập chi tiêu vào một bảng qua một link, thấy nhau realtime, và biết ai phải trả ai bao nhiêu.

**Architecture:** `ExpenseGroup` giữ thành viên, link, chế độ và `version`; mỗi dòng là một `GroupExpense` chỉ lưu các ô nhập tay. Mọi lần ghi mở đầu bằng một cập nhật có điều kiện lên nhóm (kiểm tra quyền và tăng `version`) trong transaction. Phần chia, dòng tổng và thanh toán là hàm thuần, chạy ở máy người dùng. Server báo `{ version }` qua Ably để các máy tải lại; presence của Ably cho biết ai ở ô nào.

**Tech Stack:** Next.js 16.3, React 19.2, Mongoose 8, Zod 4, TanStack Query 5, Vitest. Thư viện mới duy nhất: `ably` (chỉ dùng ở client, nạp động).

**Spec:** `docs/superpowers/specs/2026-12-31-group-expense-design.md`

## Global Constraints

- Nhánh `feat/group-expense`. Text trên UI và thông báo lỗi bằng tiếng Việt; code bằng tiếng Anh.
- Action trả `ok`/`fail`, validate bằng Zod `safeParse`. Vai trò luôn lấy từ `lib/group-access.ts`, không tin vai trò do client gửi.
- Tiền là số nguyên VND. Ngày là `YYYY-MM-DD` giờ VN.
- Giới hạn: 2–20 người, 500 dòng mỗi nhóm, 50 nhóm mỗi người dùng; tên nhóm 1–60, tên người 1–30, Mục tối đa 200 ký tự.
- Không tạo `Transaction`, không đổi số dư ví.
- Không ghi `linkToken`, `channelKey`, cookie thiết bị vào log. `deviceHash` và `userId` của thành viên không trả về client.
- Qua Ably chỉ có `{ version }` và presence `{ rowId, column }`; không có tên, số tiền, ghi chú. Client không có quyền `publish`.
- Thiếu `ABLY_API_KEY` thì mọi thứ vẫn chạy, bảng tải lại mỗi 10 giây.
- Giao diện theo `docs/design/figma-plugin/preview-4.png`, `preview-5.png`, `preview-6.png`; dùng component có sẵn trong `components/ui`, không ghi đè bằng shadcn CLI.
- Đọc `node_modules/next/dist/docs/` trước khi dùng API của Next (cookies, headers, metadata, route group).
- Test qua `npm test` / `npm run test:integration`, không gọi `npx vitest`, không dùng `MONGODB_URI` trong `.env.local`, không in giá trị trong file đó. Lint có sẵn 12 lỗi và 8 cảnh báo; không được tăng.
- Commit message kết thúc bằng `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. Người tạo chuyển sang Người đọc đúng lúc người khác đang lưu ô: lần lưu bị từ chối, không ghi lọt (Task 3).
2. Hai người chọn cùng một tên cùng lúc: một người được, người kia thấy "Tên này vừa có người chọn" (Task 2).
3. Hai người sửa hai ô khác nhau của cùng một dòng cùng lúc: cả hai thay đổi còn nguyên (Task 3).
4. Số tiền không chia hết, nhập tay hết các ô, số tiền bị giảm xuống dưới tổng nhập tay: tổng vẫn đúng hoặc dòng báo lỗi và không tính (Task 1).
5. Dữ liệu mới về khi đang gõ dở: chữ đang gõ không mất, con trỏ không nhảy (Task 6, 8).

## File Structure

| File | Trách nhiệm |
|---|---|
| `lib/group-split.ts` | Chia dòng, dòng tổng, thanh toán (hàm thuần) |
| `models/expense-group.ts`, `models/group-expense.ts` | Schema |
| `lib/group-access.ts` | Vai trò của người gọi; điều kiện ghi theo vai trò |
| `lib/group-members.ts` | Tạo, sửa nhóm, nhận tên, gỡ, đổi link, đổi chế độ, xoá |
| `lib/group-rows.ts` | Thêm, sửa ô, xoá dòng |
| `lib/group-device.ts` | Cookie thiết bị và mã băm |
| `lib/group-realtime.ts` | Token Ably và báo thay đổi (server) |
| `lib/validations/group.ts`, `actions/groups.ts`, `actions/group-sheet.ts` | Validate; action của người tạo; action dùng chung cho link |
| `components/groups/*` | Danh sách, form, chia sẻ, bảng, thanh toán, hook realtime |
| `app/(app)/groups/*`, `app/(group)/nhom/[token]/page.tsx` | Trang trong app; trang mở từ link |

---

### Task 1: Chia tiền và thanh toán

**Files:**
- Create: `lib/group-split.ts`
- Modify: `types/index.ts`
- Test: `lib/group-split.test.ts`

**Interfaces:**
- Produces trong `types/index.ts`:

```ts
export type GroupMode = "read" | "edit";
export interface GroupMemberClient { id: string; name: string; joinedAt: string | null; claimed: boolean }
export interface GroupRowClient {
  id: string;
  date: string;
  /** Member id, "fund", or null when not chosen. */
  payer: string | null;
  what: string;
  amount: number;
  /** Only the cells typed by hand, by member id. */
  shares: Record<string, number>;
}
```

- Produces trong `lib/group-split.ts`:

```ts
export const FUND = "fund";
export type RowProblem = "over" | "under" | "payer";
export interface RowSplit { parts: Record<string, number>; problem: RowProblem | null }
export function splitRow(row: GroupRowClient, memberIds: string[]): RowSplit;

export interface Fund { enabled: boolean; perPerson: number }
export interface MemberTotal { spent: number; contributed: number; paid: number; due: number }
export interface GroupTotals {
  amount: number; contributed: number; paid: number;
  /** contributed − chi từ quỹ; 0 khi tắt quỹ. */
  fundLeft: number;
  members: Record<string, MemberTotal>;
  skipped: number;
}
export function groupTotals(rows: GroupRowClient[], memberIds: string[], fund: Fund): GroupTotals;

export interface Settlement { from: string; to: string; amount: number }
export function settle(totals: GroupTotals, memberIds: string[], fund: Fund): Settlement[];
```

`amount` 0 thì không có lỗi `over`/`under` khi không có ô nhập tay dương. Dòng có `problem` không tính vào `groupTotals`, chỉ tăng `skipped`; dòng 0 ₫ thiếu người chi không tăng `skipped`.

- [ ] **Step 1: Viết test đỏ** với `m = ["a","b","c","d"]`:
  - 640000 → mỗi người 160000; 100 cho 3 người → 34, 33, 33; 2 cho 3 người → 1, 1, 0.
  - 450000, `{ d: 0 }` → 150000 ×3 và 0. 200000, `{ a: 80000 }` → 80000, 40000 ×3.
  - 100, `{ a: 150 }` → `over`; bốn ô nhập tay tổng 90 trên 100 → `under`; bốn ô đều 0 trên 100 → `under`; payer `null` → `payer`.
  - Bộ dữ liệu mẫu trong `docs/design/figma-plugin/src/group.js`, quỹ 500000: `spent` 840000, 800000, 800000, 650000; `due` −300000, −150000, 100000, 150000; `fundLeft` 200000.
  - `settle` có quỹ: `[c→fund 100000, d→fund 150000, fund→a 300000, fund→b 150000]`. Không quỹ với `due` −300, −150, 100, 350: `[d→a 300, c→b 100, d→b 50]`. Mọi `due` bằng 0 → `[]`.
  - 200 bộ ngẫu nhiên có seed cố định: tổng `parts` bằng `amount` với dòng hợp lệ; áp hết `settle` thì mọi `due` về 0 và quỹ về 0; không quỹ thì số lượt ≤ số người − 1.
- [ ] **Step 2:** `npm test -- lib/group-split.test.ts`. Expected: FAIL vì chưa có module.
- [ ] **Step 3:** Cài đặt theo mục 3 của spec. Bằng nhau thì theo thứ tự cột để kết quả ổn định.
- [ ] **Step 4:** Chạy lại. Expected: PASS; `npx tsc --noEmit` sạch.
- [ ] **Step 5:** Commit `feat(groups): split rows and settle up`.

### Task 2: Nhóm, thành viên và quyền

**Files:**
- Create: `models/expense-group.ts`, `models/group-expense.ts`, `lib/group-access.ts`, `lib/group-members.ts`
- Test: `tests/integration/group-members.test.ts`

**Interfaces:**
- Consumes: `GroupMode`; `cleanPerson`, `personKey` từ `lib/debt.ts`; `withMongoTransaction`.
- Produces trong `lib/group-access.ts`:

```ts
export interface Visitor { userId: string | null; deviceHash: string | null }
export type GroupRef = { groupId: string } | { token: string };
export type GroupAccess =
  | { role: "owner" | "editor"; group: ExpenseGroupDoc; memberId: string }
  | { role: "reader" | "unnamed" | "full"; group: ExpenseGroupDoc; memberId: null };
/** null: không có nhóm, link cũ, hoặc groupId không phải của người gọi. */
export function resolveGroupAccess(ref: GroupRef, visitor: Visitor): Promise<GroupAccess | null>;
/** Điều kiện MongoDB để ghi dòng: chủ nhóm, hoặc đúng link + mode edit + đang giữ một tên. */
export function writeFilter(ref: GroupRef, visitor: Visitor): FilterQuery<IExpenseGroup> | null;
```

- Produces trong `lib/group-members.ts` (mọi hàm tăng `version`; hàm của chủ nhóm lọc theo `ownerId`):

```ts
export type GroupInput = { name: string; members: { id?: string; name: string }[]; fundEnabled: boolean; fundPerPerson: number };
export type UpdateResult = "ok" | "missing" | "changed" | { memberInUse: string; rows: number } | { fundRows: number };
export function createGroup(ownerId: string, input: GroupInput): Promise<string>;
export function updateGroup(ownerId: string, groupId: string, version: number, input: GroupInput): Promise<UpdateResult>;
export function setMode(ownerId: string, groupId: string, mode: GroupMode): Promise<boolean>;
export function rotateLink(ownerId: string, groupId: string): Promise<{ oldChannelKey: string } | null>;
export function releaseMember(ownerId: string, groupId: string, memberId: string): Promise<boolean>;
export function claimMember(token: string, memberId: string, visitor: Visitor): Promise<"ok" | "taken" | "missing" | "closed">;
/** Gắn tài khoản vào tên đang giữ bằng thiết bị; không làm gì nếu tài khoản đã có tên khác. */
export function linkAccount(groupId: string, visitor: Visitor): Promise<void>;
export function deleteGroup(ownerId: string, groupId: string): Promise<{ channelKey: string } | null>;
```

`updateGroup` nhận `version` của form: nếu danh sách thành viên hoặc quỹ đã bị sửa ở máy khác thì trả `"changed"`. Vì `version` cũng tăng khi có người nhập dòng, so theo trường riêng `settingsVersion` (chỉ tăng khi sửa nhóm); tham số `version` là giá trị này.

- [ ] **Step 1: Viết test đỏ** cho: tạo nhóm (thành viên đầu gắn `ownerId`, link 22 ký tự, mode `edit`); đủ năm vai trò và chủ nhóm mở bằng `token`; `groupId` của người khác → `null`; nhận tên hai lần song song → một `ok`, một `taken`; một thiết bị nhận tên thứ hai → vẫn giữ tên cũ; nhận tên khi mode `read` → `closed`; đăng nhập cùng tài khoản trên máy khác → `editor`; `linkAccount` khi tài khoản đã có tên khác; gỡ rồi nhận lại; đổi link → link cũ `null`, tên giữ nguyên; bớt người đang là payer hoặc có ô nhập 0 → `memberInUse` với đúng số dòng; tắt quỹ khi còn dòng quỹ → `fundRows`; không bớt được chủ nhóm; đổi tên giữ nguyên id; xoá nhóm xoá hết dòng.
- [ ] **Step 2:** `npm run test:integration -- tests/integration/group-members.test.ts`. Expected: FAIL vì chưa có module.
- [ ] **Step 3:** Cài đặt. `linkToken`, `channelKey` = `randomBytes(16).toString("base64url")`, có unique index cho `linkToken`. `updateGroup`: trong transaction, cập nhật nhóm có điều kiện trước rồi mới đếm dòng bị ảnh hưởng, để lần ghi dòng chen vào gặp write conflict.
- [ ] **Step 4:** Chạy lại. Expected: PASS.
- [ ] **Step 5:** Commit `feat(groups): groups, members and access`.

### Task 3: Ghi dòng chi

**Files:**
- Create: `lib/group-rows.ts`
- Test: `tests/integration/group-rows.test.ts`

**Interfaces:**
- Consumes: `writeFilter`, `Visitor`, `GroupRef`, hai model.
- Produces:

```ts
export type RowInput = Omit<GroupRowClient, "id"> & { id: string };
/** value của "share" là null: ô trở lại tự chia. */
export type CellChange =
  | { field: "date" | "what"; value: string }
  | { field: "payer"; value: string | null }
  | { field: "amount"; value: number }
  | { field: "share"; memberId: string; value: number | null };
export type WriteResult = { version: number; channelKey: string } | "denied" | "gone" | "full" | "invalid";
export function addRow(ref: GroupRef, visitor: Visitor, row: RowInput): Promise<WriteResult>;
export function setCell(ref: GroupRef, visitor: Visitor, rowId: string, change: CellChange): Promise<WriteResult>;
export function deleteRow(ref: GroupRef, visitor: Visitor, rowId: string): Promise<WriteResult>;
```

`invalid`: payer hoặc `memberId` không thuộc nhóm, hoặc payer `"fund"` khi tắt quỹ. `addRow` lặp lại cùng `id` trong cùng nhóm trả thành công và không ghi thêm; `id` của nhóm khác trả `"invalid"`. "Hoàn tác" xoá dùng lại `addRow` với `id` cũ.

- [ ] **Step 1: Viết test đỏ** cho: thêm, sửa từng loại ô, bỏ ô nhập tay, xoá, thêm lại cùng id; hai `setCell` song song vào hai ô của một dòng → còn cả hai; dòng thứ 501 → `full`; người đọc, người chưa có tên, link cũ, thiết bị đã bị gỡ → `denied` và database không đổi; `setMode("read")` chạy song song với 10 `setCell` → sau khi mode đã đổi không lần ghi nào thành công; ghi vào dòng của nhóm khác → `gone`; mỗi lần ghi tăng `version` đúng 1.
- [ ] **Step 2:** `npm run test:integration -- tests/integration/group-rows.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Cài đặt: bước đầu của mỗi transaction là `ExpenseGroup.findOneAndUpdate(writeFilter(...), { $inc: { version: 1 } })`; không khớp thì `"denied"`. `setCell` chỉ `$set`/`$unset` đúng trường đó. Kết quả không thành công phải huỷ transaction để `version` không tăng.
- [ ] **Step 4:** Chạy lại. Expected: PASS.
- [ ] **Step 5:** Commit `feat(groups): write sheet cells atomically`.

### Task 4: Action, cookie thiết bị và realtime phía server

**Files:**
- Create: `lib/group-device.ts`, `lib/group-realtime.ts`, `lib/validations/group.ts`, `actions/groups.ts`, `actions/group-sheet.ts`
- Modify: `proxy.ts` (cho qua `/nhom/`), `types/index.ts`
- Test: `lib/group-realtime.test.ts`, `tests/integration/group-actions.test.ts`

**Interfaces:**
- Consumes: Task 2, 3; `auth`, `requireUserId`, `connectDB`, `dateKey`, `objectId`.
- Produces trong `types/index.ts`:

```ts
export interface GroupSummary { id: string; name: string; memberNames: string[]; rowCount: number; total: number }
export interface GroupSheet {
  id: string; name: string; mode: GroupMode; version: number; settingsVersion: number;
  role: "owner" | "editor" | "reader"; memberId: string | null;
  members: GroupMemberClient[]; fundEnabled: boolean; fundPerPerson: number;
  rows: GroupRowClient[]; today: string;
  /** Chỉ có khi role là owner. */
  linkPath?: string;
}
export type GroupView =
  | { state: "sheet"; sheet: GroupSheet }
  | { state: "pick"; name: string; members: { id: string; name: string; claimed: boolean }[] }
  | { state: "full"; name: string; memberCount: number }
  | { state: "gone" };
export interface RealtimeGrant { token: string; channel: string; clientId: string }
```

- Produces trong `actions/groups.ts` (cần đăng nhập): `listGroupsAction()`, `createGroupAction(input)` → `{ id }`, `updateGroupAction(input)`, `setGroupModeAction(input)`, `rotateGroupLinkAction(input)`, `releaseMemberAction(input)`, `deleteGroupAction(input)`.
- Produces trong `actions/group-sheet.ts` (không bắt buộc đăng nhập, nhận `ref: GroupRef`): `getGroupViewAction(ref)`, `claimMemberAction({ token, memberId })`, `addRowAction({ ref, row })`, `setCellAction({ ref, rowId, change })`, `deleteRowAction({ ref, rowId })`, `getRealtimeGrantAction(ref)` → `RealtimeGrant | null`.
- Produces trong `lib/group-realtime.ts`:

```ts
export function realtimeConfigured(env?: Env): boolean;
/** JWT HS256 ký bằng node:crypto, hạn 1 giờ, capability cho đúng một kênh. */
export function realtimeToken(input: { channelKey: string; clientId: string; canEdit: boolean; now: Date }, env?: Env): string;
/** Không bao giờ throw; hết 3 giây thì bỏ. */
export function announce(channelKey: string, version: number): Promise<void>;
```

Câu lỗi: `denied` → "Bạn không còn quyền sửa bảng này"; `gone` → "Dòng này vừa bị xoá"; `full` → "Tối đa 500 dòng mỗi nhóm"; `taken` → "Tên này vừa có người chọn"; `closed` → "Nhóm đang ở chế độ Người đọc"; `memberInUse` → "Chưa bớt được {tên}: còn {n} dòng chi liên quan"; `fundRows` → "Còn {n} dòng chi từ quỹ, hãy đổi người chi trước"; `changed` → "Nhóm vừa được sửa ở máy khác, hãy kiểm tra lại".

- [ ] **Step 1: Viết test đỏ.** Unit: giải mã JWT thấy `kid`, `exp − iat = 3600`, `x-ably-clientId`, và `x-ably-capability` là `{"group:<key>":["subscribe"]}` cho người đọc, `["subscribe","presence"]` cho người sửa; không bao giờ có `publish`; thiếu khoá → `realtimeConfigured` là `false`. Integration (mock `auth`, `next/headers`): đủ bốn `state`; kết quả không chứa `deviceHash`, `userId`, `channelKey`, và chỉ chủ nhóm có `linkPath`; dữ liệu sai kiểu (số âm, số lẻ, ngày không có thật, `rowId` là object) trả `fail` tiếng Việt; nhận tên đặt cookie `httpOnly`, `sameSite: "lax"`; nhóm thứ 51 bị từ chối; `announce` hỏng thì lần ghi vẫn `success`; đổi link báo trên kênh **cũ**.
- [ ] **Step 2:** Chạy hai file test. Expected: FAIL.
- [ ] **Step 3:** Cài đặt. Gửi báo bằng `fetch` tới REST của Ably sau khi ghi xong, dùng `after()` của Next để không làm chậm lần lưu. `clientId` là `m-<memberId>` hoặc `d-<16 ký tự đầu của mã băm thiết bị>`; người đọc chưa có cookie thì đặt cookie khi xin giấy phép. `getGroupViewAction` gọi `linkAccount` khi có cả hai định danh.
- [ ] **Step 4:** Chạy lại, thêm toàn bộ unit và integration. Expected: PASS hết.
- [ ] **Step 5:** Commit `feat(groups): server actions and realtime grants`.

### Task 5: Trang của người tạo

**Files:**
- Create: `app/(app)/groups/page.tsx`, `components/groups/groups-manager.tsx`, `group-form-dialog.tsx`, `group-share-dialog.tsx`, `member-avatar.tsx`, `use-groups.ts`
- Modify: `components/layout/nav-links.tsx`, `components/layout/more-view.tsx`

**Interfaces:**
- Consumes: `actions/groups.ts`, `useAction`, `PageHeader`, `ConfirmDialog`.
- Produces: `GROUPS_QUERY_KEY`; `<GroupFormDialog sheet?={GroupSheet} open onOpenChange onSaved={(id) => void} />`; `<GroupShareDialog sheet={GroupSheet} open onOpenChange />`; `<MemberAvatar name index size?/>` (màu theo vị trí cột, lặp lại sau 8 màu); `memberColor(index): string`.

- [ ] **Step 1:** Danh sách, form tạo/sửa, chia sẻ theo màn 31–35. Nút +/− số người thêm hoặc bớt ô tên ở cuối. Ô chọn "Người có link là" có hai mục Người đọc, Người chỉnh sửa. Link hiển thị ghép từ `location.origin` và `linkPath`; có Sao chép và Chia sẻ (`navigator.share`, ẩn nếu không hỗ trợ). "Đổi link mới", "Gỡ" và "Xoá nhóm" hỏi lại.
- [ ] **Step 2:** Tạo xong chuyển tới `/groups/<id>?share=1`, trang đó mở sẵn hộp chia sẻ (trang làm ở Task 6; ở bước này có thể còn 404).
- [ ] **Step 3:** `npx tsc --noEmit`, `npm run lint`, `npm run build`. Expected: qua, lint không tăng.
- [ ] **Step 4:** Commit `feat(groups): list, form and sharing`.

### Task 6: Bảng nhập trên ô

**Files:**
- Create: `app/(app)/groups/[id]/page.tsx`, `components/groups/group-page.tsx`, `group-sheet-view.tsx`, `sheet-table.tsx`, `sheet-cell.tsx`, `sheet-footer.tsx`, `sheet-keypad.tsx`, `settlement-list.tsx`, `use-group-sheet.ts`
- Create: `lib/sheet-navigation.ts`, `lib/sheet-navigation.test.ts`

**Interfaces:**
- Consumes: `actions/group-sheet.ts`, `lib/group-split.ts`, `AmountKeypad`, `pressKey`, `keypadValue`, `AmountInput`, `DatePicker`, Task 5.
- Produces:

```ts
// lib/sheet-navigation.ts
export type SheetColumn = "date" | "payer" | "what" | "amount" | `share:${string}`;
export interface CellAt { rowId: string; column: SheetColumn }
export type Move = "next" | "previous" | "down";
/** null: đi quá ô cuối, bên gọi thêm dòng mới. */
export function moveCell(at: CellAt, move: Move, rowIds: string[], columns: SheetColumn[]): CellAt | null;

// components/groups/use-group-sheet.ts
export function useGroupSheet(ref: GroupRef): {
  view: GroupView | undefined; isError: boolean; refetch: () => void;
  addRow(): string; saveCell(rowId: string, change: CellChange): void; deleteRow(rowId: string): void;
  unsaved: ReadonlySet<string>; retry(cellKey: string): void;
};

// components/groups/group-sheet-view.tsx
<GroupSheetView sheet={GroupSheet} groupRef={GroupRef} others={{ memberId: string; at: CellAt }[]} onActiveCell={(at: CellAt | null) => void} />
```

- [ ] **Step 1:** Test đỏ rồi cài `moveCell`: sang ô kế, hết dòng thì xuống đầu dòng sau, lùi ở ô đầu tiên đứng yên, xuống ở dòng cuối trả `null`.
- [ ] **Step 2:** Bảng máy tính theo màn 43 và điện thoại theo màn 38–40, dùng thẻ `<table>` thật, cột đầu và dòng tổng `sticky`. Bàn phím, phép tính, nút theo mục 8 của spec. Rời ô mà giá trị không đổi thì không gửi.
- [ ] **Step 3:** `useGroupSheet`: hiện thay đổi ngay rồi mới gửi; thất bại vì mạng thì giữ chữ và đánh dấu "Chưa lưu"; bị từ chối thì báo và tải lại; xoá dòng có "Hoàn tác" qua `components/undo-toast.ts`. Dữ liệu mới về không đụng ô đang gõ và các ô chưa lưu. Tải lại mỗi 10 giây khi tab đang mở.
- [ ] **Step 4:** `settlement-list` theo màn 41: "X trả quỹ", "Quỹ hoàn X", hoặc "X trả Y"; cảnh báo quỹ âm và số dòng chưa hợp lệ.
- [ ] **Step 5:** Viết `scratchpad/repro/groups.mjs` theo mẫu `debts.mjs` (MongoDB tạm, cổng riêng). Kiểm tra ở 390px và 1440px, sáng và tối: tạo nhóm với dữ liệu mẫu và so từng số trong bảng; sửa bằng chuột, `Tab`, `Enter`, `Esc`, bàn phím số; ô nhập tay và bỏ nhập tay; dòng lỗi; quỹ bật/tắt; mất mạng khi lưu rồi thử lại; 20 người và tên dài không tràn trang.
- [ ] **Step 6:** `npx tsc --noEmit`, lint, unit, build, script. Expected: qua hết.
- [ ] **Step 7:** Commit `feat(groups): editable sheet`.

### Task 7: Trang mở từ link

**Files:**
- Create: `app/(group)/nhom/[token]/page.tsx`, `components/groups/group-link-page.tsx`, `group-link-header.tsx`, `pick-name.tsx`, `group-full.tsx`

**Interfaces:**
- Consumes: `getGroupViewAction`, `claimMemberAction`, `useGroupSheet`, `<GroupSheetView>`.

- [ ] **Step 1:** Trang theo màn 36, 37, 38, 44, ngoài `AppShell`. `metadata`: `robots` noindex, `referrer: "no-referrer"`. Chủ nhóm mở thì `redirect` tới `/groups/<id>`. Link sai hoặc cũ: "Link này không còn dùng được".
- [ ] **Step 2:** Nút "Đăng nhập" → `/login?callbackUrl=/nhom/<token>`; đã đăng nhập thì hiện "Vào app". Trang đăng ký giữ `callbackUrl` nếu trang đăng nhập đang dẫn sang đó.
- [ ] **Step 3:** Khi chế độ đổi lúc đang mở: sang Người đọc hiện "Người tạo vừa chuyển link sang Người đọc. Bạn vẫn xem được, chưa sửa được." và đóng ô đang gõ; sang Người chỉnh sửa thì vào bảng hoặc trang chọn tên.
- [ ] **Step 4:** Thêm vào `groups.mjs`, mỗi người một browser context: ba khách chọn tên, khách thứ tư thấy "Đã đủ người"; hai khách cùng chọn một tên; đóng rồi mở lại vào thẳng; đăng nhập rồi mở ở context khác vào thẳng; đổi chế độ hai chiều; đổi link; gỡ người; người đọc không gửi được lệnh ghi kể cả gọi action trực tiếp.
- [ ] **Step 5:** `npx tsc --noEmit`, lint, build, script. Expected: qua hết.
- [ ] **Step 6:** Commit `feat(groups): open a group from its link`.

### Task 8: Realtime ở client

**Files:**
- Create: `components/groups/use-group-realtime.ts`
- Modify: `package.json` (`ably`), `components/groups/use-group-sheet.ts`, `group-page.tsx`, `group-link-page.tsx`

**Interfaces:**
- Consumes: `getRealtimeGrantAction`.
- Produces: `useGroupRealtime(ref, { enabled, onChange }): { connected: boolean; others: { memberId: string; at: CellAt | null }[]; setActiveCell(at: CellAt | null): void }`.

- [ ] **Step 1:** Nạp `ably` bằng `import()`; `authCallback` gọi action xin giấy phép. Nhận tin thì gọi `onChange` sau 300 ms và bỏ qua `version` không mới hơn. Đã kết nối thì ngừng tải lại 10 giây; mất kết nối thì bật lại. Nối lại hoặc quay lại tab thì tải lại một lần. Vai trò hoặc kênh đổi thì đóng kết nối cũ, xin giấy phép mới.
- [ ] **Step 2:** Presence: vào bảng thì `enter`, đổi ô thì `update` (gộp trong 150 ms), rời trang thì `leave`. Bỏ chính mình khỏi `others`; `clientId` không khớp thành viên nào thì bỏ qua. Người đang xem hiện ở đầu trang; ô có người hiện viền màu và tên.
- [ ] **Step 3:** Trong `groups.mjs`, thay Ably bằng bản giả lập chạy cục bộ (chặn mạng ở trình duyệt và nhận báo từ server): thay đổi hiện ở máy kia dưới 2 giây; tên hiện đúng ô; đang gõ mà có tin mới thì chữ và con trỏ giữ nguyên; ngắt kết nối thì vẫn cập nhật trong 10 giây.
- [ ] **Step 4:** Nếu `.env.local` đã có `ABLY_API_KEY` thì chạy thêm một lượt với Ably thật (không in khoá). Chưa có thì ghi rõ trong báo cáo là chưa kiểm tra.
- [ ] **Step 5:** `npx tsc --noEmit`, lint, unit, build, script. Expected: qua hết.
- [ ] **Step 6:** Commit `feat(groups): live updates and cell presence`.

### Task 9: Tài liệu và kiểm tra toàn bộ

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Step 1:** Thêm mục "Chi tiêu nhóm" vào phần 2; `ABLY_API_KEY` vào biến môi trường; `ably` vào bảng công nghệ; `proxy.ts` phải cho qua `/nhom/`; action của link không dùng `requireUserId` mà dùng `resolveGroupAccess`; cập nhật danh sách trang, `actions/`, `models/`, `lib/`, `components/`.
- [ ] **Step 2:** Chạy song song `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run test:integration`; sau đó `npm run build` và mọi script trình duyệt (`ui.mjs`, `recurring.mjs`, `feat.mjs`, `debts.mjs`, `groups.mjs`). Expected: qua hết, lint không tăng.
- [ ] **Step 3:** Commit `docs: group expenses in CLAUDE.md`.
