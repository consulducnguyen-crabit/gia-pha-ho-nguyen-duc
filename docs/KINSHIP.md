# Xưng hô giữa hai người (trang Cây gia phả)

Nút **Xưng hô** ở tab "Sơ đồ cây" mở hộp chọn hai người (gợi ý khi gõ, không cần dấu) và trả lời "A gọi B là X, xưng Y". Tính hoàn toàn trên trình duyệt từ ảnh chụp `treeSnapshots/main`; không ghi dữ liệu, không đổi rules, không đưa tên hay mã người vào URL, log hay `localStorage`. Không gắn với tài khoản đăng nhập và không hiện ở trang hồ sơ.

Mã: `src/kinship.ts` (hàm thuần), `src/KinshipDialog.tsx`. Kiểm thử: `tests/kinship.test.ts`, `scripts/kinship-browser-check.mjs` (`npm run test:browser:kinship`). Nguồn cách gọi: `docs/reference/xung-ho-mien-bac.md`.

## Quy tắc

- Đời đo bằng số bước cha/mẹ–con, không dùng trường "đời". Bên nội/ngoại theo cạnh đầu từ người gọi (bố hay mẹ), không suy từ họ tên.
- Huyết thống: lên tổ tiên chung gần nhất của từng đường (sâu tối đa 40, tối đa 8 đường tới mỗi tổ tiên).
- Anh chị em họ, bác/chú/cậu/cô/dì: theo **vai** của hai người con của tổ tiên chung, không theo tuổi của hai người được hỏi.
- Hàng ông bà: mô tả "ông chú/bà cô" hay "ông cậu/bà dì" theo giới của ông/bà nối (em của bà nội là ông cậu), còn "bên nội/ngoại" theo cạnh đầu.
- Vai trên/dưới: năm sinh nếu cả hai có, khác nhau và không bị cờ "mâu thuẫn năm sinh"; nếu không thì theo thứ tự trong gia phả (kèm ghi chú). Thứ tự ở cha và mẹ trái nhau thì ghi "Bác hoặc Chú".
- Con nuôi tính như con đẻ, có ghi chú.
- Qua hôn nhân: tối đa một bước vợ/chồng ở mỗi đầu. Chồng của cô hoặc dì gọi là **Chú** (không dùng "Dượng"). Vợ/chồng của bố/mẹ mà không phải cha/mẹ của người gọi (chỉ ghi là "khác" khi người gọi đã có mẹ/bố còn lại trong gia phả, nếu không thì ghi "gia phả chưa ghi mẹ/bố"), con riêng của vợ/chồng, vợ chồng và ông bà thông gia: **chỉ mô tả**, không đưa từ gọi.
- Nhiều đường quan hệ: trực hệ, rồi huyết thống gần, nội trước ngoại, đẻ trước nuôi, một bước hôn nhân, hai bước, thông gia. Hiện quan hệ chính và tối đa 4 quan hệ khác.

## Giới hạn

- **Thứ tự sinh khi thiếu năm sinh:** người được thêm hoặc đổi cha/mẹ trong app nằm cuối mảng quan hệ, nên bị coi là vai dưới dù có thể là anh/chị. Cách sửa: bổ sung năm sinh.
- **Giới tính** lúc nạp dữ liệu có thể được đoán từ tên; sai giới tính thì sai từ gọi. Giới tính chưa rõ được suy từ vai cha/mẹ, nếu vẫn không rõ thì nêu cả hai cách gọi.
- Chỉ tính được trên quan hệ đã ghi. Thiếu cha/mẹ hoặc vợ/chồng thì báo "chưa tìm thấy".
- Cưới trong họ nhiều đời có thể vượt trần 8 đường tới một tổ tiên, hoặc chuỗi dài hơn 40 đời: phần vượt bị bỏ. Ghi chú "có thể còn quan hệ xa chưa xét" chỉ hiện khi không tìm được quan hệ huyết thống hoặc vợ chồng; vì vậy mục "Ngoài ra còn quan hệ" có thể thiếu một quan hệ xa mà không có cảnh báo.
- Gợi ý hiện tối đa 8 người (khớp chính xác và trọn từ đứng trước), kèm số kết quả còn lại. Hai người trùng tên được phân biệt bằng cha mẹ, vợ/chồng, con hoặc thứ tự con; bản ghi trùng hoàn toàn, không có quan hệ nào thì không phân biệt được.
- Không xét thứ tự vợ cả/vợ lẽ, ly hôn hay nếp xưng hô riêng của từng nhà.
