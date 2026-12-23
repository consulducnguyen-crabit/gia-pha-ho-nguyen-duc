import { describe, expect, it } from "vitest";
import { parseDsl } from "../scripts/gia-pha/dsl";
import { buildImportPlan } from "../scripts/gia-pha/import-plan";
import {
  kinship,
  MAX_PATHS,
  personDetails,
  searchPeople,
} from "../src/kinship";
import { buildIndex, parseSnapshot, type TreeIndex } from "../src/treeModel";

// Dữ liệu hoàn toàn giả, đi qua đúng bộ dựng ảnh chụp của script nạp.
function build(lines: string[]): TreeIndex {
  const plan = buildImportPlan(parseDsl(lines.join("\n")), "import-test");
  return buildIndex(
    parseSnapshot(plan.docs.find((d) => d.path === "treeSnapshots/main")!.data),
  );
}
const P = (id: string, sex: string, born = "", cat = "CLAN", attr = "") =>
  `P|${id}|Giả ${id}|${sex}|${cat}|||${[born && `b=${born}`, attr].filter(Boolean).join(";")}|`;

/*
 * cao → ky → cu → ong (+ba) → bac (trưởng), bo, chu (út), co
 * ba → cha mẹ là ongngoaiCu; mẹ "me" là con ông bà ngoại (onn, ban) cùng bacme (anh), cau, di.
 * bo+me → toi, anh, em. bo+kế (ke) → khac.
 */
const family = [
  P("cao", "M"),
  P("ky", "M"),
  P("cu", "M"),
  P("ong", "M", "1920"),
  P("ba", "F", "", "SPOUSE"),
  P("bac", "M", "1945"),
  P("bo", "M", "1950"),
  P("chu", "M", "1955"),
  P("co", "F", "1960"),
  P("vobac", "F", "", "SPOUSE"),
  P("thim", "F", "", "SPOUSE"),
  P("chongco", "M", "", "SPOUSE"),
  P("onn", "M"),
  P("ban", "F", "", "SPOUSE"),
  P("bacme", "M", "1948", "EXTERNAL"),
  P("me", "F", "1952", "SPOUSE"),
  P("cau", "M", "1958", "EXTERNAL"),
  P("di", "F", "1962", "EXTERNAL"),
  P("mo", "F", "", "SPOUSE"),
  P("chongdi", "M", "", "SPOUSE"),
  P("anh", "M", "1975"),
  P("toi", "M", "1978"),
  P("em", "F", "1982"),
  P("ke", "F", "", "SPOUSE"),
  P("khac", "M", "1990"),
  // Con của bác sinh SAU con của chú: vai vẫn theo cha.
  P("conbac", "M", "1995"),
  P("conchu", "M", "1970"),
  P("voanh", "F", "", "SPOUSE"),
  P("chongem", "M", "", "SPOUSE"),
  P("vo", "F", "1980", "SPOUSE"),
  P("bovo", "M", "", "SPOUSE"),
  P("mevo", "F", "", "SPOUSE"),
  P("chivo", "F", "1976", "SPOUSE"),
  P("chongchivo", "M", "", "SPOUSE"),
  P("con", "M", "2000"),
  P("condau", "F", "", "SPOUSE"),
  P("chau", "F", "2025"),
  P("chaure", "M", "", "SPOUSE"),
  P("chat", "M", "2045"),
  P("chut", "M", "2065"),
  P("thongcha", "M", "", "SPOUSE"),
  P("lac", "M"),
  "K|cao|-|ky",
  "K|ky|-|cu",
  "K|cu|-|ong",
  "K|ong|ba|bac,bo,chu,co",
  "K|onn|ban|bacme,me,cau,di",
  "K|bo|me|anh,toi,em",
  "K|bo|ke|khac",
  "K|bac|vobac|conbac",
  "K|chu|thim|conchu",
  "K|bovo|mevo|chivo,vo",
  "K|toi|vo|con",
  "K|thongcha|-|condau",
  "K|con|condau|chau",
  "K|chaure|chau|chat",
  "K|chat|-|chut",
  "U|chongco|co",
  "U|mo|cau",
  "U|chongdi|di",
  "U|voanh|anh",
  "U|chongem|em",
  "U|chongchivo|chivo",
];
const idx = build(family);
const calls = (a: string, b: string, index = idx) => {
  const r = kinship(index, a, b)!;
  return [r.primary.call, r.primary.self];
};
const main = (a: string, b: string, index = idx) =>
  kinship(index, a, b)!.primary;

describe("trực hệ", () => {
  it.each([
    ["toi", "bo", "Bố", "Con"],
    ["toi", "me", "Mẹ", "Con"],
    ["bo", "toi", "Con", "Bố"],
    ["me", "toi", "Con", "Mẹ"],
    ["toi", "ong", "Ông", "Cháu"],
    ["toi", "ba", "Bà", "Cháu"],
    ["ong", "toi", "Cháu", "Ông"],
    ["toi", "cu", "Cụ", "Cháu"],
    ["cu", "toi", "Cháu", "Cụ"],
    ["toi", "cao", "Cụ", "Cháu"],
  ])("%s gọi %s là %s", (a, b, call, self) => {
    expect(calls(a, b)).toEqual([call, self]);
  });
  it("nội/ngoại, chắt, kỵ và chút chít ghi ở mô tả", () => {
    expect(main("toi", "ong").description).toBe("ông nội");
    expect(main("toi", "onn").description).toBe("ông ngoại");
    expect(main("toi", "ban").description).toBe("bà ngoại");
    expect(main("toi", "cu").description).toContain("chắt");
    expect(main("toi", "ky").description).toBe("kỵ, cách 4 đời");
    expect(main("ong", "toi").description).toBe("cháu nội");
    expect(main("onn", "toi").description).toBe("cháu ngoại");
    expect(main("toi", "chat").description).toBe("chắt");
    expect(main("toi", "chut").description).toBe("chút/chít, cách 4 đời");
    expect(main("toi", "chau").description).toBe("cháu nội");
  });
});

describe("anh chị em và họ", () => {
  it("ruột theo năm sinh, cùng cha khác mẹ", () => {
    expect(calls("toi", "anh")).toEqual(["Anh", "Em"]);
    expect(calls("toi", "em")).toEqual(["Em", "Anh"]);
    expect(main("toi", "anh").description).toBe("anh ruột");
    expect(main("toi", "khac").description).toBe("em cùng cha khác mẹ");
    expect(kinship(idx, "toi", "anh")!.others).toEqual([]);
  });
  it("anh chị em họ theo vai cha mẹ, kể cả khi tuổi ngược", () => {
    expect(calls("toi", "conbac")).toEqual(["Anh", "Em"]); // 1995 nhưng là con bác
    expect(calls("toi", "conchu")).toEqual(["Em", "Anh"]); // 1970 nhưng là con chú
    expect(main("toi", "conbac").description).toBe("anh họ");
  });
  it("bác, chú, cô, cậu, dì", () => {
    expect(calls("toi", "bac")).toEqual(["Bác", "Cháu"]);
    expect(calls("toi", "chu")).toEqual(["Chú", "Cháu"]);
    expect(calls("toi", "co")).toEqual(["Cô", "Cháu"]);
    expect(calls("toi", "bacme")).toEqual(["Bác", "Cháu"]);
    expect(calls("toi", "cau")).toEqual(["Cậu", "Cháu"]);
    expect(calls("toi", "di")).toEqual(["Dì", "Cháu"]);
    expect(calls("chu", "toi")).toEqual(["Cháu", "Chú"]);
    expect(main("toi", "chu").description).toBe("chú (em của bố)");
  });
  it("bác/chú họ và hàng ông bà", () => {
    // con của "con" so với con của bác và con của chú (cùng hàng với bố của người gọi).
    expect(calls("con", "conbac")).toEqual(["Bác", "Cháu"]);
    expect(calls("con", "conchu")).toEqual(["Chú", "Cháu"]);
    expect(main("con", "conbac").description).toBe("bác họ");
    expect(calls("con", "bac")).toEqual(["Ông", "Cháu"]);
    expect(main("con", "bac").description).toContain("ông bác");
    expect(main("con", "chu").description).toContain("ông chú");
    expect(main("con", "co").description).toContain("bà cô");
    expect(main("con", "cau").description).toContain("ông cậu");
    expect(main("con", "di").description).toContain("bà dì");
    expect(calls("chau", "chu")).toEqual(["Cụ", "Cháu"]);
    expect(calls("bac", "con")).toEqual(["Cháu", "Ông"]);
  });
});

describe("qua hôn nhân", () => {
  it.each([
    ["toi", "vobac", "Bác"],
    ["toi", "thim", "Thím"],
    ["toi", "chongco", "Chú"],
    ["toi", "mo", "Mợ"],
    ["toi", "chongdi", "Chú"],
    ["toi", "voanh", "Chị"],
    ["toi", "chongem", "Em"],
    ["bo", "condau", "Cháu"],
    ["ong", "vo", "Cháu"],
    ["vo", "bo", "Bố"],
    ["vo", "me", "Mẹ"],
    ["vo", "anh", "Anh"],
    ["vo", "em", "Em"],
    ["bovo", "toi", "Con"],
    ["voanh", "thim", "Thím"],
  ])("%s gọi %s là %s", (a, b, call) => {
    expect(calls(a, b)[0]).toBe(call);
  });
  it("chị dâu, anh rể, em dâu, con dâu, cháu rể và vế xưng", () => {
    expect(main("toi", "voanh").description).toBe("chị dâu");
    expect(main("em", "voanh").description).toBe("chị dâu");
    expect(main("toi", "chongem").description).toBe("em rể");
    expect(calls("voanh", "toi")).toEqual(["Em", "Chị"]);
    expect(main("bo", "vo").description).toBe("con dâu");
    expect(calls("vo", "bo")).toEqual(["Bố", "Con"]);
    expect(main("con", "chaure").description).toBe("con rể");
    expect(main("toi", "chaure").description).toBe("cháu rể");
    expect(calls("toi", "thim")).toEqual(["Thím", "Cháu"]);
    expect(main("toi", "chongco").description).not.toContain("Dượng");
    // Chị vợ: con bà chị đằng vợ.
    expect(calls("toi", "chivo")).toEqual(["Chị", "Em"]);
  });
  it("vợ chồng chỉ mô tả", () => {
    expect(main("toi", "vo")).toMatchObject({
      call: null,
      description: "Giả vo là vợ của Giả toi.",
    });
  });
  it("vợ khác của bố chỉ mô tả", () => {
    expect(main("toi", "ke")).toMatchObject({
      call: null,
      description: "Giả ke là vợ khác của bố của Giả toi.",
    });
    expect(main("ke", "toi").call).toBeNull();
    expect(main("ke", "toi").description).toContain("là con của Giả bo");
  });
  it("chị em dâu, cọc chèo", () => {
    expect(calls("vobac", "thim")).toEqual(["Em", "Chị"]);
    expect(calls("thim", "vobac")).toEqual(["Chị", "Em"]);
    // chongchivo lấy chị, toi lấy em: theo vai của vợ.
    expect(calls("toi", "chongchivo")).toEqual(["Anh", "Em"]);
    expect(calls("chongchivo", "toi")).toEqual(["Em", "Anh"]);
  });
  it("thông gia không đưa từ gọi", () => {
    for (const [a, b] of [
      ["toi", "thongcha"],
      ["thongcha", "toi"],
      ["vo", "thongcha"],
    ]) {
      const r = main(a, b);
      expect(r.call).toBeNull();
      expect(r.description).toContain("thông gia");
    }
  });
  it("không quan hệ; hai đầu trùng nhau", () => {
    expect(kinship(idx, "toi", "lac")).toBeNull();
    expect(kinship(idx, "toi", "toi")).toBeNull();
  });
  it("chiều ngược đối xứng cho mọi cặp có từ gọi", () => {
    const ids = [...idx.snapshot.persons.keys()];
    for (const a of ids)
      for (const b of ids) {
        if (a === b) continue;
        const r = kinship(idx, a, b)?.primary;
        const back = kinship(idx, b, a)?.primary;
        expect(!!r, `${a}-${b}`).toBe(!!back);
        if (r?.call)
          expect([back!.call, back!.self], `${a}-${b}`).toEqual([
            r.self,
            r.call,
          ]);
      }
  });
});

describe("dữ liệu thiếu hoặc đặc biệt", () => {
  it("không có năm sinh thì theo thứ tự gia phả, có ghi chú", () => {
    const i = build([
      P("b", "M"),
      P("x", "M"),
      P("y", "M"),
      P("c", "M"),
      "K|b|-|x,y",
      "K|y|-|c",
    ]);
    expect(calls("y", "x", i)).toEqual(["Anh", "Em"]);
    expect(main("y", "x", i).notes.join()).toContain("thứ tự trong gia phả");
    expect(calls("c", "x", i)).toEqual(["Bác", "Cháu"]);
  });
  it("người được thêm sau nằm cuối mảng quan hệ bị coi là em", () => {
    const i = build([P("b", "M"), P("x", "M"), P("y", "M"), "K|b|-|x"]);
    i.snapshot.relations.push({
      parentId: "b",
      childId: "y",
      role: "FATHER",
      adoptive: false,
      lineage: true,
    });
    const later = buildIndex(i.snapshot);
    expect(calls("x", "y", later)).toEqual(["Em", "Anh"]);
  });
  it("BIRTH_CONFLICT bỏ qua năm sinh", () => {
    const i = build([
      P("b", "M"),
      P("x", "M", "1990", "CLAN", "fl=BIRTH_CONFLICT"),
      P("y", "M", "1980"),
      "K|b|-|x,y",
    ]);
    expect(calls("y", "x", i)).toEqual(["Anh", "Em"]);
  });
  it("thứ tự cha và mẹ trái nhau thì không đoán bác hay chú", () => {
    const i = build([
      P("b", "M"),
      P("m", "F", "", "SPOUSE"),
      P("x", "M"),
      P("y", "M"),
      P("c", "M"),
      "K|b|m|x,y",
      "K|y|-|c",
    ]);
    const rows = i.snapshot.relations;
    const mothers = rows.filter((r) => r.parentId === "m").reverse();
    i.snapshot.relations = [
      ...rows.filter((r) => r.parentId !== "m"),
      ...mothers,
    ];
    const r = main("c", "x", buildIndex(i.snapshot));
    expect(r.call).toBe("Bác hoặc Chú");
    expect(r.notes.join()).toContain("Chưa xác định được ai vai trên");
  });
  it("thiếu giới tính: suy từ vai cha/mẹ, không được thì nêu cả hai", () => {
    const i = build([
      P("b", "M"),
      P("bo", "M", "1960"),
      P("x", "?", "1965"),
      P("z", "?", "1950"),
      P("m", "?", "", "SPOUSE"),
      P("c", "M"),
      P("d", "?"),
      "K|b|-|z,bo,x",
      "K|bo|m|c",
      "K|z|-|d",
    ]);
    expect(calls("c", "x", i)).toEqual(["Chú/Cô", "Cháu"]);
    expect(main("c", "x", i).notes.join()).toContain("Chưa rõ giới tính");
    expect(main("c", "m", i).call).toBe("Mẹ"); // suy từ role MOTHER
    expect(main("z", "bo", i).call).toBe("Em");
    expect(main("bo", "z", i).call).toBe("Anh"); // z có role FATHER
    expect(main("bo", "x", i).call).toBe("Em");
    expect(main("x", "d", i).call).toBe("Cháu");
  });
  it("con nuôi tính như con đẻ, có ghi chú", () => {
    const i = build([P("b", "M"), P("x", "M"), P("y", "M"), "K|b|-|x,y:A"]);
    expect(calls("x", "y", i)).toEqual(["Em", "Anh"]);
    expect(main("x", "y", i).notes.join()).toContain("con nuôi");
  });
  it("nhiều đường quan hệ: trực hệ/gần trước, còn lại liệt kê thêm", () => {
    // Hai anh em họ lấy nhau: mô tả vợ chồng là chính, quan hệ họ nằm ở phần thêm.
    const i = build([
      P("g", "M"),
      P("s", "M", "1950"),
      P("t", "M", "1955"),
      P("x", "M", "1980"),
      P("y", "F", "1982"),
      "K|g|-|s,t",
      "K|s|-|x",
      "K|t|-|y",
      "U|x|y",
    ]);
    const r = kinship(i, "x", "y")!;
    expect(r.primary.call).toBeNull();
    expect(r.others.map((k) => k.call)).toContain("Em");
    // Cha là con chú lấy con bác: con của họ gọi ông theo cả hai bên, nội đứng trước.
    const j = build([
      P("g", "M"),
      P("s", "M", "1950"),
      P("t", "M", "1955"),
      P("x", "M", "1980"),
      P("y", "F", "1982"),
      P("c", "M"),
      "K|g|-|s,t",
      "K|s|-|y",
      "K|t|-|x",
      "K|x|y|c",
    ]);
    const c = kinship(j, "c", "s")!;
    expect(c.primary.description).toBe("ông ngoại");
    expect(c.others.map((k) => k.call)).toContain("Ông");
    const g = kinship(j, "c", "g")!;
    expect(g.primary.call).toBe("Cụ");
  });
  it("cưới trong họ nhiều đời: số đường bị chặn, vẫn trả kết quả", () => {
    // Mỗi đời hai anh em lấy nhau nên số đường lên tổ tiên nhân đôi mỗi đời.
    const lines = [P("a0", "M"), P("b0", "F", "", "SPOUSE")];
    for (let n = 1; n <= 20; n++)
      lines.push(
        P(`a${n}`, "M"),
        P(`b${n}`, "F"),
        `K|a${n - 1}|b${n - 1}|a${n},b${n}`,
      );
    const i = build(lines);
    expect(2 ** 19).toBeGreaterThan(MAX_PATHS);
    expect(kinship(i, "a20", "a19")!.primary.call).toBe("Bố");
    expect(kinship(i, "a20", "b20")).not.toBeNull();
    // Đã có quan hệ huyết thống (đường ngắn được giữ trước) thì không cảnh báo thừa.
    expect(main("a20", "a0", i).notes.join()).not.toContain("chưa xét");
  });
  it("trùng tên thì kèm đời", () => {
    const i = build([
      "P|b|Giả Trùng|M|CLAN||||",
      "P|x|Giả Trùng|M|CLAN||||",
      "K|b|-|x",
    ]);
    const r = kinship(i, "x", "b")!;
    expect([r.labelA, r.labelB]).toEqual([
      "Giả Trùng (đời 2)",
      "Giả Trùng (đời 1)",
    ]);
  });
});

describe("phản hồi review vòng 1", () => {
  it("chưa ghi mẹ/bố thì không khẳng định là vợ/chồng 'khác'", () => {
    const i = build([
      P("bo", "M"),
      P("me", "F", "", "SPOUSE"),
      P("x", "M"),
      "K|bo|-|x",
      "U|bo|me",
    ]);
    expect(main("x", "me", i).description).toBe(
      "Giả me là vợ của bố của Giả x (gia phả chưa ghi mẹ của Giả x).",
    );
    expect(main("x", "me", i).call).toBeNull();
    const j = build([
      P("me", "F"),
      P("cha", "M", "", "SPOUSE"),
      P("x", "M", "", "EXTERNAL"),
      "K|-|me|x",
      "U|cha|me",
    ]);
    expect(main("x", "cha", j).description).toBe(
      "Giả cha là chồng của mẹ của Giả x (gia phả chưa ghi bố của Giả x).",
    );
  });
  it.each([
    ["vo", "me"],
    ["me", "vo"],
    ["bo", "vo"],
    ["vo", "bo"],
  ])("cha mẹ chồng và con dâu không có quan hệ thừa: %s-%s", (a, b) => {
    expect(kinship(idx, a, b)!.others).toEqual([]);
  });
  it("chuỗi 36 đời có ghi mẹ vẫn tới được thủy tổ, không báo cắt bớt", () => {
    const lines = [P("a0", "M")];
    for (let n = 1; n <= 35; n++)
      lines.push(
        P(`a${n}`, "M"),
        P(`m${n}`, "F", "", "SPOUSE"),
        `K|a${n - 1}|m${n}|a${n}`,
      );
    const r = main("a35", "a0", build(lines));
    expect(r.call).toBe("Cụ");
    expect(r.notes).toEqual([]);
  });
  it("vượt trần độ sâu thì nói còn quan hệ chưa xét, không nói không có", () => {
    const lines = [P("a0", "M")];
    for (let n = 1; n <= 45; n++)
      lines.push(P(`a${n}`, "M"), `K|a${n - 1}|-|a${n}`);
    const r = main("a45", "a0", build(lines));
    expect(r.call).toBeNull();
    expect(r.notes.join()).toContain("hơn 40 đời");
    expect(r.notes.join()).toContain("chưa xét");
    // Quan hệ gần trong cùng cây sâu thì không kèm cảnh báo.
    expect(main("a45", "a44", build(lines)).notes).toEqual([]);
  });
  it("mô tả cha/mẹ kế nêu đúng bố hoặc mẹ khi đã biết giới tính", () => {
    const text = JSON.stringify(kinship(idx, "vo", "ke"));
    expect(text).not.toContain("cha/mẹ");
    expect(text).toContain("bố của Giả toi");
  });
  it("ghi chú thứ bậc chỉ xuất hiện một lần", () => {
    const i = build([P("b", "M"), P("x", "M"), P("y", "M"), "K|b|-|x,y"]);
    expect(main("x", "y", i).notes).toHaveLength(1);
  });
  it("mô tả dùng tên, nêu số đời, không mặc định giới tính nam", () => {
    expect(main("toi", "cu").description).toBe("cụ (Giả toi là chắt)");
    expect(main("bac", "chau").description).toBe("cháu, dưới 3 đời");
    expect(main("conbac", "chau").description).toBe("cháu họ, dưới 2 đời");
    const i = build([
      P("g", "M"),
      P("s", "?"),
      P("t", "M"),
      P("u", "M"),
      P("c", "M"),
      "K|g|-|t,s",
      "K|t|-|u",
      "K|u|-|c",
    ]);
    expect(main("c", "s", i).description).toContain("ông/bà chú/cô (");
  });
  it("gợi ý: khớp chính xác đứng đầu dù nằm sau 50 người khác", () => {
    const lines = Array.from(
      { length: 60 },
      (_, n) => `P|p${n}|Gia Lan Anh ${n}|F|SPOUSE||||`,
    );
    lines.push("P|an|Gia Lan An|F|SPOUSE||||");
    const { shown, hidden } = searchPeople(build(lines), "gia  lan an");
    expect(shown[0].id).toBe("an");
    expect(shown).toHaveLength(8);
    expect(hidden).toBe(53);
  });
  it("gợi ý: hai người trùng hệt dòng phụ được phân biệt, không lộ mã", () => {
    const i = build([
      P("b", "M"),
      "P|k1|Giả Song|M|CLAN||||",
      "P|k2|Giả Song|M|CLAN||||",
      "K|b|-|k1,k2",
    ]);
    const [x, y] = ["k1", "k2"].map((id) =>
      personDetails(i, i.snapshot.persons.get(id)!),
    );
    expect(x).not.toBe(y);
    expect(x).toContain("con thứ 1");
    expect(x + y).not.toMatch(/k[12]/);
  });
});

describe("căn cứ ngắn gọn theo đời cha", () => {
  // Hai nhánh 6 đời từ thủy tổ: nhánh a (khai trước) và nhánh b.
  const Q = (id: string, name: string, chi = "", born = "") =>
    `P|${id}|${name}|M|CLAN||${chi}|${born && `b=${born}`}|`;
  const tree = (chiA: string, chiB: string, order = "a1,b1") =>
    build([
      Q("to", "Cụ Cao Tổ (chưa rõ tên)"),
      Q("a1", "Giả Đức Dần", chiA),
      Q("a2", "Giả Đức Trung", chiA),
      Q("a3", "Giả Đức Nhàn", chiA),
      Q("a4", "Giả Đức Tài", chiA),
      Q("a5", "Giả Việt Đạt", chiA),
      Q("b1", "Cụ Trưởng Chi III (chưa rõ tên)", chiB),
      Q("b2", "Giả Đức Hòa", chiB),
      Q("b3", "Giả Đức Thi", chiB),
      Q("b4", "Giả Đức Quý", chiB),
      Q("b5", "Giả Đức Quyết", chiB),
      `K|to|-|${order}`,
      ...["a", "b"].flatMap((x) =>
        [1, 2, 3, 4].map((n) => `K|${x}${n}|-|${x}${n + 1}`),
      ),
      ...(chiA ? [`B|${chiA}|Chi ${chiA}|a1||`] : []),
      ...(chiB ? [`B|${chiB}|Chi ${chiB}|b1||`] : []),
    ]);
  const expected =
    "Bố của Giả Việt Đạt là Giả Đức Tài, bố của Giả Đức Quyết là Giả Đức Quý. " +
    "Ông Tài và ông Quý là anh em họ cùng đời, đều là cháu 4 đời của Cụ Cao Tổ. " +
    "Ông Tài thuộc Chi II, ông Quý thuộc Chi III là chi dưới, nên ông Tài là vai anh, ông Quý là vai em. " +
    "Vì vậy Giả Việt Đạt là anh họ của Giả Đức Quyết";

  it("khác chi: nêu hai người cha và thứ bậc chi, không liệt kê các đời giữa", () => {
    const r = main("a5", "b5", tree("II", "III"));
    expect(r.chain).toBe(expected);
    expect(r.call).toBe("Em");
    expect(r.description).toBe("em họ"); // không dùng "họ xa"
    expect(r.notes).toEqual([]);
  });
  it("thứ bậc chi thắng thứ tự khai trong gia phả", () => {
    const i = tree("II", "III", "b1,a1");
    expect(calls("a5", "b5", i)).toEqual(["Em", "Anh"]);
    expect(calls("b5", "a5", i)).toEqual(["Anh", "Em"]);
    expect(main("a5", "b5", i).chain).toBe(expected);
  });
  it("chi không đánh số hoặc thiếu chi thì không tự gán thứ bậc chi", () => {
    for (const i of [tree("HN", "III"), tree("", "III")]) {
      const r = main("a5", "b5", i);
      expect(r.chain).toContain(
        "Giả Đức Dần (nhánh ông Tài) là anh của Cụ Trưởng Chi III (nhánh ông Quý)",
      );
      expect(r.chain).not.toContain("thuộc Chi");
      expect(r.notes.join()).toContain("thứ tự trong gia phả");
    }
  });
  it.each([
    ["toi", "bo", "Bố của Giả toi là Giả bo"],
    ["toi", "onn", "Mẹ của Giả toi là Giả me, bố của bà me là Giả onn"],
    ["toi", "ky", "Bố của Giả toi là Giả bo. Ông bo là cháu 3 đời của Giả ky"],
    [
      "toi",
      "chu",
      "Bố của Giả toi là Giả bo. Ông bo và Giả chu là anh em ruột, đều là con của Giả ong. " +
        "Ông bo sinh năm 1950, Giả chu sinh năm 1955, nên ông bo là vai anh, Giả chu là vai em. " +
        "Vì vậy Giả chu là chú của Giả toi",
    ],
    [
      "toi",
      "em",
      "Giả toi và Giả em là anh chị em ruột, đều là con của Giả bo. " +
        "Giả toi sinh năm 1978, Giả em sinh năm 1982, nên Giả toi là vai anh, Giả em là vai em",
    ],
  ])("%s → %s", (a, b, chain) => {
    expect(main(a, b).chain).toBe(chain);
  });
  it("con của con gái: chi được ghi cho đúng người, không gán cho người ngoại", () => {
    const i = build([
      Q("to", "Cụ Giả Tổ"),
      "P|h|Giả Thị Hương|F|CLAN||I||",
      Q("k", "Giả Văn Khôi", "II"),
      "P|s|Trần Văn Sơn|M|EXTERNAL||||",
      "P|t|Trần Văn Tâm|M|EXTERNAL||||",
      Q("m", "Giả Văn Minh", "II"),
      Q("p", "Giả Văn Phú", "II"),
      "K|to|-|h,k",
      "K|-|h|s",
      "K|s|-|t",
      "K|k|-|m",
      "K|m|-|p",
      "B|I|Chi I|h||",
      "B|II|Chi II|k||",
    ]);
    expect(main("t", "p", i).chain).toContain(
      "Giả Thị Hương (nhánh ông Sơn) thuộc Chi I, ông Minh thuộc Chi II là chi dưới",
    );
  });
  it("chi ghi ở đời dưới không đổi vai của hai anh em đứng trên", () => {
    const i = build([
      Q("to", "Cụ Giả Tổ"),
      Q("x", "Giả Văn Cả", "", "1900"),
      Q("y", "Giả Văn Hai", "", "1910"),
      Q("x1", "Giả Văn Ba", "III"),
      Q("y1", "Giả Văn Tư", "II"),
      "K|to|-|x,y",
      "K|x|-|x1",
      "K|y|-|y1",
      "B|II|Chi II|y1||",
      "B|III|Chi III|x1||",
    ]);
    expect(calls("x", "y", i)).toEqual(["Em", "Anh"]);
    expect(calls("x1", "y1", i)).toEqual(["Em", "Anh"]);
  });
  it("chi con trong một chi: đường qua mẹ không cho thứ bậc ngược", () => {
    const i = build([
      Q("cha", "Giả Văn Cha", "II"),
      "P|me|Lê Thị Mẹ|F|SPOUSE||||",
      Q("x", "Giả Văn Phúc", "II", "1950"),
      Q("y", "Giả Văn Quang", "I", "1955"),
      "K|cha|me|x,y",
      "B|I|Chi I|y||",
      "B|II|Chi II|cha||",
    ]);
    const r = kinship(i, "x", "y")!;
    expect(r.primary.call).toBe("Em");
    expect(r.others).toEqual([]);
  });
  it("hai người cha trùng tên, con nuôi, và chồng cô trùng tên với bố", () => {
    const i = build([
      Q("o", "Giả Văn Ông"),
      Q("b1", "Giả Văn Bình", "", "1950"),
      Q("b2", "Giả Văn Bình", "", "1955"),
      Q("n", "Giả Văn Nuôi", "", "1960"),
      Q("a", "Giả Văn An"),
      Q("e", "Giả Văn Em"),
      "P|hoa|Giả Thị Hoa|F|CLAN|||b=1965|",
      "P|r|Lê Văn Bình|M|SPOUSE||||",
      "K|o|-|b1,b2,n:A,hoa",
      "K|b1|-|a",
      "K|b2|-|e",
      "U|r|hoa",
    ]);
    expect(main("a", "e", i).chain).toContain(
      "Bố của Giả Văn An và bố của Giả Văn Em là anh em cùng cha",
    );
    expect(main("a", "n", i).chain).toContain(
      "Ông Bình và Giả Văn Nuôi là anh em, đều là con của Giả Văn Ông",
    );
    expect(main("r", "a", i).chain).not.toMatch(/ông Bình/i);
  });
  it("mọi cặp: căn cứ luôn có và không có phần thiếu", () => {
    const ids = [...idx.snapshot.persons.keys()];
    for (const a of ids)
      for (const b of ids) {
        const r = kinship(idx, a, b);
        if (!r) continue;
        for (const k of [r.primary, ...r.others]) {
          expect(k.chain, `${a}-${b}`).toBeTruthy();
          expect(k.chain, `${a}-${b}`).not.toMatch(/undefined|null|;|\.\.|\.$/);
        }
      }
  });
});
