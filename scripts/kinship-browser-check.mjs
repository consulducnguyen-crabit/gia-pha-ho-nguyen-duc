// Kiểm tra trình duyệt cho hộp "Xưng hô" ở trang cây, chỉ dùng DỮ LIỆU GIẢ trên emulator cục bộ.
// Chạy: npm run test:browser:kinship (tự bật Vite; ảnh chụp ghi vào SHOT_DIR nếu có đặt).
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { chromium, expect } from "@playwright/test";
import { parseDsl } from "./gia-pha/dsl.ts";
import { buildImportPlan } from "./gia-pha/import-plan.ts";

if (
  process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080" ||
  process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099"
)
  throw Error("Đặt đúng hai biến emulator cục bộ; không dùng hệ thống thật.");

const URL_BASE = "http://127.0.0.1:5173";
// Dữ liệu hoàn toàn giả. Hai người cùng tên "Giả Văn Trùng" để kiểm phân biệt trong gợi ý.
const source = [
  "P|ts|Cụ Giả Thủy Tổ|M|CLAN|I|I||",
  "P|bo|Giả Văn Bình|M|CLAN|II|I|b=1950|",
  "P|chu|Giả Văn Đức|M|CLAN|II|I|b=1955|",
  "P|toi|Giả Văn An|M|CLAN|III|I|b=1980|",
  "P|t1|Giả Văn Trùng|M|CLAN|III|I|b=1982|",
  "P|t2|Giả Văn Trùng|M|CLAN|IV|I|b=2005|",
  "P|lac|Người Giả Ngoài|F|SPOUSE|||b=1990|",
  // 12 tên gần giống và một tên khớp chính xác đứng cuối: kiểm xếp gợi ý và dòng "Còn N kết quả".
  ...Array.from(
    { length: 12 },
    (_, n) => `P|g${n}|Giả Lan Anh ${n}|F|SPOUSE||||`,
  ),
  "P|gx|Giả Lan An|F|SPOUSE||||",
  "K|ts|-|bo,chu",
  "K|bo|-|toi",
  "K|chu|-|t1",
  "K|toi|-|t2",
  "B|I|Chi Một|ts||",
].join("\n");
const plan = buildImportPlan(parseDsl(source), "import-browser-fake");
const snapshot = plan.docs.find((d) => d.path === "treeSnapshots/main").data;
const requireAdmin = createRequire(
  resolve(import.meta.dirname, "..", "functions", "package.json"),
);
const { initializeApp } = requireAdmin("firebase-admin/app");
const { getFirestore } = requireAdmin("firebase-admin/firestore");
const db = getFirestore(initializeApp({ projectId: "demo-gia-pha" }));

async function up() {
  try {
    return (await fetch(URL_BASE)).ok;
  } catch {
    return false;
  }
}
// Vite đang chạy sẵn thì không rõ cấu hình của nó: từ chối để chắc chắn đang dùng emulator.
if (await up())
  throw Error("Cổng 5173 đang có tiến trình khác; hãy dừng Vite trước.");
const vite = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "--host",
    "127.0.0.1",
    "--port",
    "5173",
    "--strictPort",
  ],
  {
    env: { ...process.env, VITE_USE_EMULATORS: "true" },
    stdio: "ignore",
  },
);
let browser;
try {
  for (let i = 0; i < 100 && !(await up()); i++)
    await new Promise((done) => globalThis.setTimeout(done, 200));
  execFileSync(process.execPath, ["scripts/seed.mjs"], { stdio: "inherit" });
  await db.doc("treeSnapshots/main").set(snapshot);

  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {}),
  });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(URL_BASE);
  await page
    .getByLabel("Số điện thoại", { exact: true })
    .fill("thanhvien@example.test");
  await page.getByLabel("Mật khẩu").fill("Demo-only-2026!");
  await page.getByRole("button", { name: "Đăng nhập →" }).click();
  await page.getByRole("link", { name: "Cây gia phả", exact: true }).click();

  const open = page.getByRole("button", { name: "Xưng hô", exact: true });
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Xưng hô giữa hai người" });
  await expect(dialog).toBeVisible();
  const first = dialog.getByRole("combobox", { name: "Người gọi" });
  const second = dialog.getByRole("combobox", { name: "Người được gọi" });
  const submit = dialog.getByRole("button", { name: "Xem cách xưng hô" });
  await expect(first).toBeFocused();

  // Chưa chọn người: lỗi cạnh từng ô, focus vào ô đầu.
  await submit.click();
  await expect(
    dialog.getByText("Hãy chọn một người trong danh sách gợi ý."),
  ).toHaveCount(2);
  await expect(first).toBeFocused();

  // Khớp chính xác đứng đầu; còn bị cắt thì báo số còn lại.
  await first.fill("gia lan an");
  await expect(dialog.getByRole("option").first()).toContainText("Giả Lan An");
  await expect(dialog.getByRole("option").first()).not.toContainText("Anh");
  await expect(dialog.getByText("Còn 5 kết quả, gõ thêm")).toBeVisible();

  // Bấm/kéo thanh cuộn không làm ô nhập mất focus (mousedown trên danh sách bị chặn mặc định).
  await first.fill("gia");
  const list = dialog.getByRole("listbox", { name: "Gợi ý cho người gọi" });
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(
    true,
  );
  expect(
    await list.evaluate(
      (el) =>
        !el.dispatchEvent(
          new el.ownerDocument.defaultView.MouseEvent("mousedown", {
            bubbles: true,
            cancelable: true,
          }),
        ),
    ),
  ).toBe(true);
  // Tab khi danh sách đang cuộn được: sang thẳng ô kế tiếp, không rơi về body.
  await first.press("Tab");
  await expect(second).toBeFocused();
  await first.focus();

  // Đang hiện "Không tìm thấy": Esc đầu chỉ đóng thông báo, hộp thoại còn nguyên.
  await first.fill("zzzz");
  const none = dialog.getByText("Không tìm thấy thành viên phù hợp.");
  await expect(none).toBeVisible();
  await first.press("Escape");
  await expect(none).toHaveCount(0);
  await expect(dialog).toBeVisible();

  // Gõ không dấu ra gợi ý; chọn bằng bàn phím.
  await first.fill("gia van an");
  await expect(first).toHaveAttribute("aria-expanded", "true");
  await expect(dialog.getByRole("option")).toHaveCount(1);
  await first.press("ArrowDown");
  await expect(first).toHaveAttribute("aria-activedescendant", /-0$/);
  await first.press("Enter");
  await expect(dialog.getByRole("group", { name: "Người gọi" })).toContainText(
    "con của Giả Văn Bình",
  );

  // Esc khi danh sách mở chỉ đóng danh sách, hộp thoại còn nguyên.
  await second.fill("trung");
  await expect(dialog.getByRole("option")).toHaveCount(2);
  await second.press("Escape");
  await expect(second).toHaveAttribute("aria-expanded", "false");
  await expect(dialog).toBeVisible();

  // Hai người trùng tên phân biệt được bằng đời và cha.
  await second.press("ArrowDown");
  const options = dialog.getByRole("option");
  await expect(options.nth(0)).toContainText("Đời 3");
  await expect(options.nth(0)).toContainText("con của Giả Văn Đức");
  await expect(options.nth(1)).toContainText("Đời 4");
  await expect(options.nth(1)).toContainText("con của Giả Văn An");

  // Trùng người.
  await second.fill("gia van an");
  await second.press("Enter");
  await submit.click();
  await expect(dialog.getByText("Hãy chọn hai người khác nhau.")).toBeVisible();

  // Kết quả "... là Chú".
  await dialog
    .getByRole("group", { name: "Người được gọi" })
    .getByRole("button", { name: "Đổi" })
    .click();
  await expect(second).toBeFocused();
  await second.fill("gia van duc");
  await second.press("Enter");
  await submit.click();
  const result = dialog.locator(".kinship-result");
  await expect(result).toContainText(
    "Giả Văn An gọi Giả Văn Đức là Chú, xưng Cháu.",
  );
  await expect(result).toContainText(
    "Căn cứ: Bố của Giả Văn An là Giả Văn Bình. Ông Bình và Giả Văn Đức là anh em cùng cha, đều là con của Cụ Giả Thủy Tổ. Ông Bình sinh năm 1950, Giả Văn Đức sinh năm 1955, nên ông Bình là vai anh, Giả Văn Đức là vai em. Vì vậy Giả Văn Đức là chú của Giả Văn An.",
  );
  await expect(result).toContainText("ưu tiên nếp nhà");
  expect(page.url()).toMatch(/#\/tree$/); // không đưa tên/id vào URL

  // 360/768/1280: không tràn ngang (cả trang lẫn hộp thoại), hộp nằm trong màn hình.
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const size = await dialog.evaluate((el) => ({
      inner: el.scrollWidth - el.clientWidth,
      page:
        el.ownerDocument.documentElement.scrollWidth -
        el.ownerDocument.documentElement.clientWidth,
      left: el.getBoundingClientRect().left,
      right: el.getBoundingClientRect().right,
    }));
    expect(size.inner, `hộp tràn ngang ở ${width}px`).toBeLessThanOrEqual(0);
    expect(size.page, `trang tràn ngang ở ${width}px`).toBeLessThanOrEqual(0);
    expect(size.left).toBeGreaterThanOrEqual(0);
    expect(size.right).toBeLessThanOrEqual(width);
    if (process.env.SHOT_DIR)
      await page.screenshot({
        path: `${process.env.SHOT_DIR}/kinship-${width}.png`,
      });
  }

  // Màn thấp: bấm xem xong thì câu trả lời được cuộn vào tầm nhìn.
  await page.setViewportSize({ width: 360, height: 480 });
  await submit.click();
  await expect(result.locator(".kinship-answer")).toBeInViewport({
    ratio: 1,
  });
  await page.setViewportSize({ width: 1280, height: 800 });

  // Không quan hệ.
  await dialog
    .getByRole("group", { name: "Người được gọi" })
    .getByRole("button", { name: "Đổi" })
    .click();
  await second.fill("nguoi gia ngoai");
  await second.press("Enter");
  await expect(result).toBeEmpty(); // đổi người thì xóa kết quả cũ
  await submit.click();
  await expect(result).toContainText("Chưa tìm thấy quan hệ họ hàng giữa");

  // Esc đóng hộp, focus về nút; mở lại thì trống; nút Đóng cũng trả focus.
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  await open.click();
  await expect(first).toHaveValue("");
  await dialog.getByRole("button", { name: "Đóng" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();

  // Hàng công cụ có thêm nút: không tràn ngang ở các bề rộng, kể cả dải hẹp của bố cục hai cột.
  for (const width of [360, 768, 820, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page
      .locator("html")
      .evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow, `tràn ngang ở ${width}px`).toBeLessThanOrEqual(0);
    if (process.env.SHOT_DIR)
      await page.screenshot({
        path: `${process.env.SHOT_DIR}/kinship-toolbar-${width}.png`,
      });
  }
  expect(errors).toEqual([]);
  console.log("Browser: kinship dialog passed (360/768/1280).");
} finally {
  await browser?.close();
  vite.kill();
}
