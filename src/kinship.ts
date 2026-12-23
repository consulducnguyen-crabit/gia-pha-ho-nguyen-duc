// Tính cách xưng hô giữa hai người (nếp miền Bắc, xem docs/KINSHIP.md). Hàm thuần: không React, không Firebase.
// Quy ước: "A gọi B là <call>, xưng <self>". Đời được đo bằng số bước cha/mẹ–con, KHÔNG dùng trường generation.
import { normalizeName } from "./domain";
import {
  categoryLabel,
  dupNameKey,
  yearsLabel,
  type SnapPerson,
  type TreeIndex,
} from "./treeModel";

export const MAX_DEPTH = 40;
/** Số đường tối đa giữ lại cho MỖI tổ tiên (không giới hạn tổng, để chuỗi nhiều đời không bị cụt). */
export const MAX_PATHS = 8;
export const SUGGESTION_LIMIT = 8;

export interface Kin {
  /** Từ A dùng để gọi B; null = chỉ mô tả quan hệ, không đưa từ gọi. */
  call: string | null;
  /** Vế xưng của A (chính là từ B gọi A); null khi call = null. */
  self: string | null;
  /** B là gì đối với A. Khi call = null đây là cả câu trả lời. */
  description: string;
  notes: string[];
  /** Căn cứ: đoạn giải thích ngắn, lấy quan hệ của đời cha/mẹ làm trọng tâm (không có dấu chấm cuối). */
  chain: string;
}
export interface KinResult {
  labelA: string;
  labelB: string;
  primary: Kin;
  others: Kin[];
}

type Sex = "M" | "F" | null;
type Role = "FATHER" | "MOTHER";
/** Đường đi lên tổ tiên: ids[0] là người xét, ids cuối là tổ tiên; roles[i] là vai của ids[i+1]. */
interface Path {
  ids: string[];
  roles: Role[];
  adoptive: boolean;
}
interface Blood {
  term: string;
  /** Từ B gọi A. */
  back: string;
  desc: string;
  notes: string[];
  /** Số bước từ A, từ B lên tổ tiên chung. */
  up: number;
  down: number;
  /** 0 = bên nội (cạnh đầu của A là bố), 1 = bên ngoại. */
  side: number;
  adoptive: boolean;
  /** Vai của cạnh đầu từ A (bố hay mẹ). */
  first: Role | null;
  chain: string;
}
interface Candidate extends Kin {
  rank: number[];
}

const NOTE_ADOPT = "Tính theo quan hệ con nuôi (như con đẻ).";
const NOTE_SEX = "Chưa rõ giới tính nên nêu cả hai cách gọi.";
const NOTE_CUT =
  "Gia phả có quá nhiều đường nối: có thể còn quan hệ xa chưa xét.";
const NOTE_DEPTH = `Chỉ xét tới ${MAX_DEPTH} đời: nếu gia phả có hơn ${MAX_DEPTH} đời nối nhau thì có thể còn quan hệ xa chưa xét.`;

const lower = (s: string) => s.toLocaleLowerCase("vi");
const unique = <T>(list: T[]) => [...new Set(list)];

function context(index: TreeIndex) {
  const persons = index.snapshot.persons;
  const roleSex = new Map<string, Sex>();
  for (const r of index.snapshot.relations)
    if (!roleSex.has(r.parentId))
      roleSex.set(r.parentId, r.role === "FATHER" ? "M" : "F");
  // Ảnh chụp chưa có giới tính (hoặc chưa rõ) thì suy từ vai cha/mẹ người đó đang giữ.
  const sexOf = (id: string): Sex =>
    persons.get(id)!.sex ?? roleSex.get(id) ?? null;
  const isParent = (parent: string, child: string) =>
    index.parents(child).some((p) => p.id === parent);

  const memo = new Map<string, Map<string, Path[]>>();
  // Đã phải bỏ bớt đường (trần MAX_PATHS hoặc MAX_DEPTH) thì phải báo người dùng.
  const cut = { depth: false, paths: false };
  // BFS nên đường ngắn được giữ trước; trần tính theo từng tổ tiên (cưới trong họ làm số đường tăng rất nhanh).
  function ancestors(id: string): Map<string, Path[]> {
    const known = memo.get(id);
    if (known) return known;
    const queue: Path[] = [{ ids: [id], roles: [], adoptive: false }];
    const count = new Map<string, number>();
    for (let i = 0; i < queue.length; i++) {
      const path = queue[i];
      for (const p of index.parents(path.ids[path.ids.length - 1])) {
        if (path.ids.includes(p.id)) continue;
        const used = count.get(p.id) ?? 0;
        if (path.roles.length >= MAX_DEPTH) {
          cut.depth = true;
          continue;
        }
        if (used >= MAX_PATHS) {
          cut.paths = true;
          continue;
        }
        count.set(p.id, used + 1);
        queue.push({
          ids: [...path.ids, p.id],
          roles: [...path.roles, p.role],
          adoptive: path.adoptive || p.adoptive,
        });
      }
    }
    const out = new Map<string, Path[]>();
    for (const path of queue) {
      const top = path.ids[path.ids.length - 1];
      out.set(top, [...(out.get(top) ?? []), path]);
    }
    memo.set(id, out);
    return out;
  }
  // Hai người được hỏi và vợ/chồng của họ: được nêu trong căn cứ nên phải tránh gọi tắt trùng tên.
  const named: string[] = [];
  return { index, persons, sexOf, isParent, ancestors, cut, named };
}
type Ctx = ReturnType<typeof context>;

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
/** Thứ bậc của chi đánh số ("Chi I", "Chi 2"...); chi có tên khác (nhánh hợp nhất...) không có thứ bậc. */
function chiRank(name: string): number | null {
  const code = /^Chi\s+([IVX]+|\d+)(?=\s|$)/i.exec(name.trim())?.[1];
  if (!code) return null;
  if (/^\d+$/.test(code)) return Number(code);
  const at = ROMAN.indexOf(code.toUpperCase());
  return at < 0 ? null : at + 1;
}
/**
 * Chi của nhánh: chi ghi ở người con của tổ tiên chung (đứng đầu nhánh). null khi người đó chưa ghi chi,
 * chi không đánh số, hoặc tổ tiên chung đã thuộc một chi / không phải người trong dòng (hai nhánh cùng chi).
 */
function chiOf(ctx: Ctx, path: Path): { name: string; rank: number } | null {
  const top = path.ids.length - 1;
  const common = ctx.persons.get(path.ids[top])!;
  if (common.branch !== null || common.category !== "CLAN") return null;
  const code = ctx.persons.get(path.ids[top - 1])!.branch;
  const name = ctx.index.snapshot.branches.find((b) => b.code === code)?.name;
  const rank = name ? chiRank(name) : null;
  return name && rank !== null ? { name, rank } : null;
}

interface Rank {
  first: boolean | null;
  note: string | null;
  basis: "chi" | "year" | "order" | null;
}
/**
 * So vai hai nhánh px, py từ cùng một tổ tiên chung: nhánh px có ở vai trên không. null = không xác định được.
 * Khác chi thì theo thứ bậc chi (Chi I > Chi II > Chi III); còn lại so hai người con của tổ tiên chung.
 */
function seniorBranch(
  ctx: Ctx,
  px: Path,
  py: Path,
  label: (id: string) => string,
): Rank {
  const cx = chiOf(ctx, px);
  const cy = chiOf(ctx, py);
  if (cx && cy && cx.rank !== cy.rank)
    return { first: cx.rank < cy.rank, note: null, basis: "chi" };
  return senior(
    ctx,
    px.ids[px.ids.length - 2],
    py.ids[py.ids.length - 2],
    label,
  );
}

/**
 * Trong hai con x, y của cùng cha/mẹ: x có ở vai trên y không. null = không xác định được.
 * Ưu tiên năm sinh; thiếu, bằng nhau hoặc mâu thuẫn thì theo thứ tự trong gia phả.
 */
function senior(
  ctx: Ctx,
  x: string,
  y: string,
  label: (id: string) => string,
): Rank {
  const px = ctx.persons.get(x)!;
  const py = ctx.persons.get(y)!;
  if (
    px.birthYear !== null &&
    py.birthYear !== null &&
    px.birthYear !== py.birthYear &&
    !px.flags.includes("BIRTH_CONFLICT") &&
    !py.flags.includes("BIRTH_CONFLICT")
  )
    return {
      first: px.birthYear < py.birthYear,
      note: null,
      basis: "year",
    };
  // Xét thứ tự ở mọi cha/mẹ chung; hai danh sách trái nhau thì không đoán.
  const votes = unique(
    ctx.index.parents(x).flatMap((p) => {
      const kids = ctx.index.children(p.id);
      return kids.includes(y) ? [kids.indexOf(x) < kids.indexOf(y)] : [];
    }),
  );
  // Thứ tự tên cố định để ghi chú tính từ hai chiều trùng nhau và được gộp.
  const pair = [x, y].sort().map(label).join(" và ");
  if (votes.length !== 1)
    return {
      first: null,
      note: `Chưa xác định được ai vai trên giữa ${pair}; hãy bổ sung năm sinh.`,
      basis: null,
    };
  return {
    first: votes[0],
    basis: "order",
    note: `Thứ bậc giữa ${pair} lấy theo thứ tự trong gia phả; có thể chưa đúng nếu người này được bổ sung sau, hãy bổ sung năm sinh.`,
  };
}

function siblingKind(ctx: Ctx, a: string, b: string): string {
  const of = (id: string, role: Role) =>
    ctx.index
      .parents(id)
      .filter((p) => p.role === role)
      .map((p) => p.id);
  const compare = (role: Role) => {
    const x = of(a, role);
    const y = of(b, role);
    if (!x.length || !y.length) return "unknown";
    return x.some((id) => y.includes(id)) ? "same" : "diff";
  };
  const father = compare("FATHER");
  const mother = compare("MOTHER");
  if (father === "same")
    return mother === "same"
      ? "ruột"
      : mother === "diff"
        ? "cùng cha khác mẹ"
        : "cùng cha, chưa rõ mẹ";
  return father === "diff" ? "cùng mẹ khác cha" : "cùng mẹ, chưa rõ cha";
}

/** Từ A gọi B theo một cặp đường lên cùng một tổ tiên C (pa của A, pb của B). */
function classify(
  ctx: Ctx,
  pa: Path,
  pb: Path,
  label: (id: string) => string,
): { term: string; desc: string; notes: string[] } {
  const a = pa.ids[0];
  const b = pb.ids[0];
  const dA = pa.roles.length;
  const dB = pb.roles.length;
  const k = dA - dB; // B trên A k đời
  const sex = ctx.sexOf(b);
  const notes: string[] = [];
  const bySex = (male: string, female: string) => {
    if (sex) return sex === "M" ? male : female;
    notes.push(NOTE_SEX);
    return `${male}/${female}`;
  };
  const done = (term: string, desc: string) => ({ term, desc, notes });

  if (dB === 0) {
    // B là tổ tiên trực hệ: vai lấy đúng theo cạnh tới B, nội/ngoại theo cạnh đầu từ A.
    const father = pa.roles[dA - 1] === "FATHER";
    const side = pa.roles[0] === "FATHER" ? "nội" : "ngoại";
    if (k === 1) return done(father ? "Bố" : "Mẹ", father ? "bố" : "mẹ");
    if (k === 2) {
      const term = father ? "Ông" : "Bà";
      return done(term, `${lower(term)} ${side}`);
    }
    return done(
      "Cụ",
      k === 3 ? `cụ (${label(a)} là chắt)` : `kỵ, cách ${k} đời`,
    );
  }
  if (dA === 0) {
    if (dB === 1) return done("Con", "con");
    if (dB === 2)
      return done("Cháu", `cháu ${pb.roles[0] === "FATHER" ? "nội" : "ngoại"}`);
    return done("Cháu", dB === 3 ? "chắt" : `chút/chít, cách ${dB} đời`);
  }
  if (k <= -1)
    return done(
      "Cháu",
      k === -1 ? "cháu" : `cháu${dA >= 2 ? " họ" : ""}, dưới ${-k} đời`,
    );

  // Cùng tổ tiên C: so vai của hai người con của C ở hai nhánh, không so tuổi của A và B.
  const rank = seniorBranch(ctx, pb, pa, label);
  if (rank.note) notes.push(rank.note);
  const bUp = rank.first;

  if (k === 0) {
    const older = bySex("Anh", "Chị");
    const term = bUp === null ? `${older} hoặc Em` : bUp ? older : "Em";
    const kind = dA === 1 ? siblingKind(ctx, a, b) : dA >= 3 ? "họ xa" : "họ";
    return done(term, `${lower(term)} ${kind}`);
  }
  const noi = pa.roles[0] === "FATHER";
  if (k === 1) {
    let term: string;
    if (bUp) term = "Bác";
    else {
      const junior = noi ? bySex("Chú", "Cô") : bySex("Cậu", "Dì");
      term = bUp === null ? `Bác hoặc ${junior}` : junior;
    }
    const kind =
      dB >= 2
        ? "họ"
        : bUp === null
          ? `(anh chị em của ${noi ? "bố" : "mẹ"})`
          : `(${bUp ? "anh/chị" : "em"} của ${noi ? "bố" : "mẹ"})`;
    return done(term, `${lower(term)} ${kind}`);
  }
  if (k === 2) {
    const term = bySex("Ông", "Bà");
    // Chú/cô hay cậu/dì là theo vai của ông/bà nối (cạnh thứ hai): em của bà nội vẫn là ông cậu.
    const [male, female] =
      pa.roles[1] === "FATHER" ? ["chú", "cô"] : ["cậu", "dì"];
    const junior =
      sex === "M" ? male : sex === "F" ? female : `${male}/${female}`;
    const branch = bUp === null ? `bác hoặc ${junior}` : bUp ? "bác" : junior;
    return done(
      term,
      `${lower(term)} ${branch} (anh chị em trong hàng ông bà bên ${noi ? "nội" : "ngoại"})`,
    );
  }
  return done("Cụ", `cụ trong họ, cách ${k} đời`);
}

const sentence = (s: string) =>
  s.charAt(0).toLocaleUpperCase("vi") + s.slice(1);
const cap = (parts: string[]) => parts.map(sentence).join(". ");

/**
 * Căn cứ của một cặp đường lên cùng tổ tiên C: nêu cha/mẹ của hai người, quan hệ giữa hai người cha/mẹ đó,
 * ai vai trên và vì sao. Không liệt kê từng đời ở giữa.
 */
function explain(
  ctx: Ctx,
  pa: Path,
  pb: Path,
  fullLabel: (id: string) => string,
): string {
  // Viết từ phía người ở đời dưới (hoặc cùng đời): low cách C nhiều bước hơn hoặc bằng high.
  const swap = pa.roles.length < pb.roles.length;
  const [low, high] = swap ? [pb, pa] : [pa, pb];
  const n = low.roles.length;
  const m = high.roles.length;
  const gap = n - m;
  const shown = unique([
    ...low.ids.slice(0, 3),
    ...high.ids.slice(0, 2),
    low.ids[n],
    ...(n ? [low.ids[n - 1]] : []),
    ...(m ? [high.ids[m - 1]] : []),
  ]);
  const plainName = (id: string) =>
    fullLabel(id).replace(/\s*\(chưa rõ tên\)/i, "") || fullLabel(id);
  // Trùng họ tên với người khác trong đoạn thì kèm đời.
  const label = (id: string) => {
    const name = plainName(id);
    const generation = ctx.persons.get(id)!.generation;
    const twin = shown.some((x) => x !== id && plainName(x) === name);
    return twin && generation !== null && !/\(đời \d+\)$/.test(name)
      ? `${name} (đời ${generation})`
      : name;
  };
  const common = label(low.ids[n]);

  // Cha/mẹ đã nêu đủ họ tên thì câu sau gọi gọn "ông Toàn"; trùng tên với người khác trong đoạn thì giữ đủ.
  const given = (id: string) => plainName(id).split(" ").pop()!;
  const named = unique([...shown, ...ctx.named]);
  const short = (id: string) => {
    const sex = ctx.sexOf(id);
    const plain = /^\p{L}+(\s\p{L}+)+$/u.test(label(id));
    const clash = named.some((x) => x !== id && given(x) === given(id));
    return sex && plain && !clash && !/^cụ\s/i.test(label(id))
      ? `${sex === "M" ? "ông" : "bà"} ${given(id)}`
      : label(id);
  };
  const parentOf = (path: Path, i: number, child: string) =>
    `${path.roles[i] === "FATHER" ? "bố" : "mẹ"} của ${child} là ${label(path.ids[i + 1])}`;
  /** ids[i] là gì của C. */
  const descent = (path: Path, i: number) => {
    const steps = path.roles.length - i;
    if (steps === 1) return "con";
    if (steps === 2)
      return `cháu ${path.roles[i] === "FATHER" ? "nội" : "ngoại"}`;
    return `cháu ${steps} đời`;
  };

  if (m === 0) {
    // Trực hệ.
    const first = parentOf(low, 0, label(low.ids[0]));
    if (n === 1) return sentence(first);
    if (n === 2)
      return sentence(`${first}, ${parentOf(low, 1, short(low.ids[1]))}`);
    return cap([
      first,
      `${short(low.ids[1])} là ${descent(low, 1)} của ${common}`,
    ]);
  }
  if (gap >= 3)
    return cap([
      parentOf(low, 0, label(low.ids[0])),
      `${short(low.ids[1])} là ${descent(low, 1)} của ${common}, ${label(high.ids[0])} là ${descent(high, 0)} của ${common}, nên ${label(high.ids[0])} trên ${label(low.ids[0])} ${gap} đời`,
    ]);

  // Hai người cùng đời để so: cha/mẹ của cả hai, hoặc cha/mẹ (ông/bà) của người đời dưới với chính người đời trên.
  const i = gap || (n > 1 ? 1 : 0);
  const j = gap ? 0 : i;
  const x = low.ids[i];
  const y = high.ids[j];
  // Hai người để so trùng cả tên lẫn đời: gọi theo con ("bố của An") để phân biệt.
  const sameLabel = label(x) === label(y);
  const refer = (path: Path, at: number) =>
    !at
      ? label(path.ids[0])
      : sameLabel
        ? `${path.roles[at - 1] === "FATHER" ? "bố" : "mẹ"} của ${label(path.ids[at - 1])}`
        : short(path.ids[at]);
  const nameX = refer(low, i);
  const nameY = refer(high, j);
  const parts: string[] = [];
  if (gap === 2)
    parts.push(
      `${parentOf(low, 0, label(low.ids[0]))}, ${parentOf(low, 1, short(low.ids[1]))}`,
    );
  else if (i)
    parts.push(
      [
        parentOf(low, 0, label(low.ids[0])),
        ...(j ? [parentOf(high, 0, label(high.ids[0]))] : []),
      ].join(", "),
    );

  const sx = ctx.sexOf(x);
  const sy = ctx.sexOf(y);
  const peers =
    sx && sx === sy ? (sx === "M" ? "anh em" : "chị em") : "anh chị em";
  const depth = n - i;
  const dx = descent(low, i);
  const same = dx === descent(high, j) ? dx : "cháu";
  const adopted = [x, y].some((id) =>
    ctx.index.parents(id).some((p) => p.id === low.ids[n] && p.adoptive),
  );
  const kind =
    depth > 1
      ? " họ cùng đời"
      : adopted
        ? "" // con nuôi: không nói "ruột", ghi chú đã nêu
        : ` ${siblingKind(ctx, x, y).split(",")[0]}`;
  parts.push(
    `${nameX} và ${nameY} là ${peers}${kind}, đều là ${same} của ${common}`,
  );

  const rank = seniorBranch(ctx, low, high, fullLabel);
  if (rank.first === null) return cap(parts);
  const elder = (id: string) => {
    const sex = ctx.sexOf(id);
    return sex === "M" ? "anh" : sex === "F" ? "chị" : "trên";
  };
  // up/down: nhánh vai trên và nhánh vai dưới.
  const X = { path: low, id: x, name: nameX };
  const Y = { path: high, id: y, name: nameY };
  const [up, down] = rank.first ? [X, Y] : [Y, X];
  const topOf = (path: Path) => path.ids[path.ids.length - 2];
  let why: string;
  if (rank.basis === "chi") {
    // Chi ghi ở người đứng đầu nhánh; cha/mẹ đang xét có thể thuộc chi khác (con của con gái) thì nêu đúng người.
    const inChi = (side: typeof X) => {
      const head = topOf(side.path);
      const chi = chiOf(ctx, side.path)!.name;
      return ctx.persons.get(side.id)!.branch === ctx.persons.get(head)!.branch
        ? `${side.name} thuộc ${chi}`
        : `${label(head)} (nhánh ${side.name}) thuộc ${chi}`;
    };
    why = `${inChi(up)}, ${inChi(down)} là chi dưới`;
  } else if (depth > 1) {
    const u = topOf(up.path);
    const role = elder(u) === "trên" ? "vai trên" : elder(u);
    why = `${label(u)} (nhánh ${up.name}) là ${role} của ${label(topOf(down.path))} (nhánh ${down.name})`;
  } else if (rank.basis === "year")
    why = `${up.name} sinh năm ${ctx.persons.get(up.id)!.birthYear}, ${down.name} sinh năm ${ctx.persons.get(down.id)!.birthYear}`;
  else why = `${up.name} đứng trước ${down.name} theo thứ tự trong gia phả`;
  parts.push(
    `${why}, nên ${up.name} là vai ${elder(up.id)}, ${down.name} là vai em`,
  );

  // Kết luận nói từ người vai trên; anh chị em ruột thì câu trên đã là kết luận.
  if (n > 1) {
    const [top, bottom] = gap || !rank.first ? [high, low] : [low, high];
    const desc = classify(ctx, bottom, top, fullLabel).desc.replace(
      /\s*\(.*\)$/,
      "",
    );
    parts.push(
      `vì vậy ${label(top.ids[0])} là ${desc} của ${label(bottom.ids[0])}`,
    );
  }
  return cap(parts);
}

function bloodRelations(
  ctx: Ctx,
  a: string,
  b: string,
  label: (id: string) => string,
): Blood[] {
  const out = new Map<string, Blood>();
  const upB = ctx.ancestors(b);
  for (const [common, pathsA] of ctx.ancestors(a)) {
    for (const pa of pathsA)
      for (const pb of upB.get(common) ?? []) {
        // Chỉ nhận cặp đường gặp nhau lần đầu ở C (nếu giao thấp hơn thì tổ tiên chung là người đó).
        if (pb.ids.slice(0, -1).some((id) => pa.ids.includes(id))) continue;
        const forward = classify(ctx, pa, pb, label);
        const back = classify(ctx, pb, pa, label);
        const adoptive = pa.adoptive || pb.adoptive;
        const item: Blood = {
          term: forward.term,
          back: back.term,
          desc: forward.desc,
          notes: unique([
            ...forward.notes,
            ...back.notes,
            ...(adoptive ? [NOTE_ADOPT] : []),
          ]),
          up: pa.roles.length,
          down: pb.roles.length,
          side: (pa.roles[0] ?? "FATHER") === "FATHER" ? 0 : 1,
          adoptive,
          first: pa.roles[0] ?? null,
          chain: explain(ctx, pa, pb, label),
        };
        const key = `${item.term}|${item.back}|${item.desc}`;
        const old = out.get(key);
        if (!old || compareRank(bloodRank(item), bloodRank(old)) < 0)
          out.set(key, item);
      }
  }
  return [...out.values()].sort((x, y) =>
    compareRank(bloodRank(x), bloodRank(y)),
  );
}

// [loại, độ xa, nội/ngoại, đẻ/nuôi]: trực hệ → huyết thống gần → nội → đẻ.
function bloodRank(r: Blood): number[] {
  return [
    r.up === 0 || r.down === 0 ? 0 : 1,
    r.up + r.down,
    r.side,
    r.adoptive ? 1 : 0,
  ];
}
function compareRank(x: number[], y: number[]): number {
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

const SPOUSE_TERM: Record<string, string> = {
  Bác: "Bác",
  Chú: "Thím",
  Cô: "Chú", // quyết định: chồng của cô/dì chỉ gọi là Chú
  Dì: "Chú",
  Cậu: "Mợ",
  Ông: "Bà",
  Bà: "Ông",
  Cụ: "Cụ",
  Anh: "Chị",
  Chị: "Anh",
  Em: "Em",
  Con: "Con",
  Cháu: "Cháu",
};
/** Từ gọi vợ/chồng của người mà mình gọi là `term` (hỗ trợ "Chú/Cô", "Bác hoặc Chú"). */
function spouseTerm(term: string): string {
  return unique(
    term
      .split(" hoặc ")
      .map((part) =>
        unique(part.split("/").map((t) => SPOUSE_TERM[t] ?? t)).join("/"),
      ),
  ).join(" hoặc ");
}

const spouseWord = (sex: Sex) =>
  sex === "M" ? "chồng" : sex === "F" ? "vợ" : "vợ/chồng";

const parentWord = (sex: Sex) =>
  sex === "M" ? "bố" : sex === "F" ? "mẹ" : "cha/mẹ";

export function kinship(
  index: TreeIndex,
  a: string,
  b: string,
): KinResult | null {
  const ctx = context(index);
  const A = ctx.persons.get(a);
  const B = ctx.persons.get(b);
  if (!A || !B || a === b) return null;
  // Hai người trùng tên: kèm đời để câu trả lời không lẫn.
  const sameName = dupNameKey(A.name) === dupNameKey(B.name);
  const label = (id: string) => {
    const p = ctx.persons.get(id)!;
    return sameName &&
      dupNameKey(p.name) === dupNameKey(A.name) &&
      p.generation !== null
      ? `${p.name} (đời ${p.generation})`
      : p.name;
  };
  const married = (x: string, y: string) =>
    `${label(x)} là ${spouseWord(ctx.sexOf(x))} của ${label(y)}`;
  const sa = unique(index.spouses(a)).filter((s) => s !== a);
  const sb = unique(index.spouses(b)).filter((s) => s !== b);
  ctx.named.push(a, b, ...sa, ...sb);
  const found: Candidate[] = [];
  const describe = (
    rank: number[],
    description: string,
    chain: string,
    notes: string[] = [],
  ) => found.push({ rank, call: null, self: null, description, chain, notes });

  if (sa.includes(b))
    describe([-1, 0, 0, 0], `${married(b, a)}.`, married(b, a));

  for (const r of bloodRelations(ctx, a, b, label))
    found.push({
      rank: bloodRank(r),
      call: r.term,
      self: r.back,
      description: r.desc,
      notes: r.notes,
      chain: r.chain,
    });
  const oneStep = (r: Blood) => [2, r.up + r.down, r.side, r.adoptive ? 1 : 0];
  const directParent = (r: Blood) => r.up + r.down === 1;

  // B là vợ/chồng của T, A là huyết thống của T.
  for (const t of sb) {
    if (t === a) continue;
    for (const r of bloodRelations(ctx, a, t, label)) {
      const chain = `${r.chain}. ${married(b, t)}`;
      if (r.up === 1 && r.down === 0) {
        if (ctx.isParent(b, a)) continue;
        // Vợ/chồng của bố/mẹ: chỉ mô tả. Chỉ nói "khác" khi A đã ghi người mẹ (hoặc bố) còn lại.
        const father = r.first === "FATHER";
        const known = index
          .parents(a)
          .some((p) => p.role === (father ? "MOTHER" : "FATHER"));
        const spouse = father ? "vợ" : "chồng";
        const parent = father ? "bố" : "mẹ";
        describe(
          oneStep(r),
          known
            ? `${label(b)} là ${spouse} khác của ${parent} của ${label(a)}.`
            : `${label(b)} là ${spouse} của ${parent} của ${label(a)} (gia phả chưa ghi ${father ? "mẹ" : "bố"} của ${label(a)}).`,
          chain,
          r.notes,
        );
        continue;
      }
      if (r.up === 0 && r.down === 1 && ctx.isParent(a, b)) continue;
      const tSex = ctx.sexOf(t);
      const inLaw = tSex === "M" ? "dâu" : tSex === "F" ? "rể" : "dâu/rể";
      const call = spouseTerm(r.term);
      const description = ["Em", "Con", "Cháu"].includes(r.term)
        ? `${lower(r.term)} ${inLaw}`
        : r.term === "Anh"
          ? "chị dâu"
          : r.term === "Chị"
            ? "anh rể"
            : `${lower(call)} (${spouseWord(ctx.sexOf(b))} của ${lower(r.term)} ${label(t)})`;
      found.push({
        rank: oneStep(r),
        call,
        self: r.back,
        description,
        notes: r.notes,
        chain,
      });
    }
  }

  // A là vợ/chồng của S, S là huyết thống của B: A gọi theo S.
  for (const s of sa) {
    if (s === b) continue;
    for (const r of bloodRelations(ctx, s, b, label)) {
      const chain = `${married(a, s)}. ${r.chain}`;
      if (r.up === 0 && r.down === 1) {
        if (ctx.isParent(a, b)) continue;
        describe(
          oneStep(r),
          `${label(b)} là con của ${label(s)}, ${spouseWord(ctx.sexOf(s))} của ${label(a)} (gia phả không ghi ${label(a)} là ${parentWord(ctx.sexOf(a))}).`,
          chain,
          r.notes,
        );
        continue;
      }
      if (r.up === 1 && r.down === 0 && ctx.isParent(b, a)) continue;
      found.push({
        rank: oneStep(r),
        call: r.term,
        self: spouseTerm(r.back),
        description: `${r.desc} của ${spouseWord(ctx.sexOf(s))} (${label(s)})`,
        notes: r.notes,
        chain,
      });
    }
  }

  // Cả hai đầu qua hôn nhân (chị em dâu, cọc chèo...).
  for (const s of sa)
    for (const t of sb) {
      if (s === b || t === a) continue;
      if (s === t) {
        describe(
          [3, 0, 0, 0],
          `${label(a)} và ${label(b)} cùng là vợ/chồng của ${label(s)}.`,
          `${married(a, s)}. ${married(b, s)}`,
        );
        continue;
      }
      for (const r of bloodRelations(ctx, s, t, label)) {
        const rank = [3, r.up + r.down, r.side, r.adoptive ? 1 : 0];
        const chain = `${married(a, s)}. ${r.chain}. ${married(b, t)}`;
        if (directParent(r)) {
          // T là con ruột/nuôi của A, hoặc B là cha/mẹ của S: đã tính ở vòng một bước.
          if (ctx.isParent(a, t) || ctx.isParent(b, s)) continue;
          // Cha/mẹ–con riêng của một bên: không suy ra từ gọi.
          describe(
            rank,
            `${label(b)} là ${spouseWord(ctx.sexOf(b))} của ${label(t)}, ${r.up ? parentWord(ctx.sexOf(t)) : "con"} của ${label(s)} (${spouseWord(ctx.sexOf(s))} của ${label(a)}).`,
            chain,
            r.notes,
          );
          continue;
        }
        const call = spouseTerm(r.term);
        found.push({
          rank,
          call,
          self: spouseTerm(r.back),
          description: `${lower(call)} (${spouseWord(ctx.sexOf(b))} của ${label(t)})`,
          notes: r.notes,
          chain,
        });
      }
    }

  // Thông gia: con (kể cả con của vợ/chồng) của A lấy con của B.
  const kids = (id: string) =>
    unique([id, ...index.spouses(id)].flatMap((x) => index.children(x)));
  const kidsA = kids(a);
  const kidsB = kids(b);
  const link = kidsA.flatMap((c) =>
    kidsB
      .filter(
        (d) => d !== c && !kidsA.includes(d) && index.spouses(c).includes(d),
      )
      .map((d) => [c, d] as const),
  )[0];
  if (link && !sa.includes(b))
    describe(
      [4, 0, 0, 0],
      `${label(a)} và ${label(b)} là ông/bà thông gia; gọi Ông/Bà hoặc anh/chị tùy tuổi và nếp nhà; thường xưng tôi.`,
      married(link[0], link[1]),
    );

  found.sort((x, y) => compareRank(x.rank, y.rank));
  // Bỏ trùng: huyết thống giữ mọi quan hệ khác mô tả; đường qua hôn nhân trùng từ gọi thì không thêm tin.
  const seen = new Set<string>();
  const calls = new Set<string>();
  const list = found.filter((k) => {
    const key = `${k.call}|${k.description}`;
    if (seen.has(key) || (k.rank[0] > 1 && k.call && calls.has(k.call)))
      return false;
    seen.add(key);
    if (k.call) calls.add(k.call);
    return true;
  });
  const cut = ctx.cut.depth || ctx.cut.paths;
  if (!list.length && !cut) return null;
  if (!list.length)
    list.push({
      rank: [],
      call: null,
      self: null,
      description: `Chưa xác định được cách xưng hô giữa ${label(a)} và ${label(b)} từ quan hệ đang ghi trong gia phả.`,
      notes: [],
      chain: "",
    });
  // BFS giữ đường ngắn trước nên quan hệ chính đã tìm được là huyết thống (rank <= 1) không bị ảnh hưởng.
  if (cut && !(list[0].rank.length && list[0].rank[0] <= 1)) {
    const why = [
      ...(ctx.cut.depth ? [NOTE_DEPTH] : []),
      ...(ctx.cut.paths ? [NOTE_CUT] : []),
    ];
    list[0] = { ...list[0], notes: [...list[0].notes, ...why] };
  }
  const strip = (k: Candidate): Kin => ({
    call: k.call,
    self: k.self,
    description: k.description,
    notes: k.notes,
    chain: k.chain,
  });
  return {
    labelA: label(a),
    labelB: label(b),
    primary: strip(list[0]),
    others: list.slice(1, 5).map(strip),
  };
}

const searchKey = (text: string) => normalizeName(text).replace(/\s+/g, " ");

/**
 * Gợi ý chọn người: khớp chính xác, rồi trọn từ, đầu từ, giữa chữ; cùng hạng giữ thứ tự gia phả.
 * Xếp trên TOÀN BỘ danh sách rồi mới cắt, nên tên khớp chính xác không bị mất.
 */
export function searchPeople(
  index: TreeIndex,
  text: string,
): { shown: SnapPerson[]; hidden: number } {
  const q = searchKey(text);
  if (!q) return { shown: [], hidden: 0 };
  const score = (name: string) =>
    name === q
      ? 0
      : ` ${name} `.includes(` ${q} `)
        ? 1
        : ` ${name}`.includes(` ${q}`)
          ? 2
          : 3;
  const matches = [...index.snapshot.persons.values()]
    .map((p) => ({ p, name: searchKey(p.name) }))
    .filter((m) => m.name.includes(q))
    .sort((x, y) => score(x.name) - score(y.name));
  return {
    shown: matches.slice(0, SUGGESTION_LIMIT).map((m) => m.p),
    hidden: Math.max(0, matches.length - SUGGESTION_LIMIT),
  };
}

/** Dòng phụ dưới tên; người trùng tên mà dòng phụ vẫn giống nhau thì thêm vợ/chồng, con, thứ tự con. */
export function personDetails(index: TreeIndex, p: SnapPerson): string {
  const names = (ids: string[]) =>
    ids.map((id) => index.snapshot.persons.get(id)!.name).join(", ");
  const base = (x: SnapPerson) => {
    const parents = index.parents(x.id).map((r) => r.id);
    const spouses = index.spouses(x.id);
    return [
      yearsLabel(x),
      x.generation !== null ? `Đời ${x.generation}` : categoryLabel(x.category),
      index.snapshot.branches.find((b) => b.code === x.branch)?.name,
      parents.length
        ? `con của ${names(parents)}`
        : spouses.length
          ? `vợ/chồng của ${names(spouses)}`
          : "",
    ]
      .filter(Boolean)
      .join(" · ");
  };
  const own = base(p);
  const twin = [...index.snapshot.persons.values()].some(
    (x) =>
      x.id !== p.id &&
      dupNameKey(x.name) === dupNameKey(p.name) &&
      base(x) === own,
  );
  if (!twin) return own;
  const spouses = index.spouses(p.id);
  const children = index.children(p.id);
  const parent = index.parents(p.id)[0]?.id;
  return [
    own,
    parent && spouses.length ? `vợ/chồng: ${names(spouses)}` : "",
    children.length ? `có con ${names(children)}` : "",
    parent
      ? `con thứ ${index.children(parent).indexOf(p.id) + 1} theo gia phả`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
