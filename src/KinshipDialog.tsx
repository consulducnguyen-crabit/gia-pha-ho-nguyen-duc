// Hộp "Xưng hô giữa hai người" của trang cây. Tính hoàn toàn trên trình duyệt từ ảnh chụp cây;
// không ghi log, URL hay bộ nhớ trình duyệt (dữ liệu cá nhân).
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  kinship,
  personDetails,
  searchPeople,
  type Kin,
  type KinResult,
} from "./kinship";
import type { SnapPerson, TreeIndex } from "./treeModel";

const PICK_ERROR = "Hãy chọn một người trong danh sách gợi ý.";
const SAME_ERROR = "Hãy chọn hai người khác nhau.";

function PersonPicker({
  index,
  label,
  selected,
  onSelect,
  error,
}: {
  index: TreeIndex;
  label: string;
  selected: SnapPerson | null;
  onSelect: (p: SnapPerson | null) => void;
  error: string;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const errorId = `${id}-error`;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const change = useRef<HTMLButtonElement>(null);
  // Giữ focus bàn phím khi ô nhập và khối "đã chọn" thay chỗ nhau (không chạy ở lần dựng đầu).
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    (selected ? change.current : input.current)?.focus();
  }, [selected]);
  const { shown: options, hidden } = useMemo(
    () => searchPeople(index, query),
    [index, query],
  );
  const expanded = open && options.length > 0;
  // Có danh sách hoặc thông báo "không tìm thấy" đang hiện.
  const showing = open && query.trim() !== "";
  useEffect(() => {
    if (expanded && active >= 0)
      document
        .getElementById(`${listId}-${active}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [expanded, active, listId]);
  const choose = (p: SnapPerson) => {
    moved.current = true;
    setQuery("");
    setOpen(false);
    setActive(-1);
    onSelect(p);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      // Đang hiện danh sách hoặc thông báo: Esc đầu chỉ đóng phần đó, không đóng hộp thoại.
      if (showing) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        setActive(-1);
      }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!options.length) return;
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) =>
        !expanded || current < 0
          ? step > 0
            ? 0
            : options.length - 1
          : (current + step + options.length) % options.length,
      );
    } else if (event.key === "Enter" && expanded) {
      event.preventDefault();
      choose(options[Math.max(active, 0)]);
    }
  };
  return (
    <div className="kinship-picker">
      {selected ? (
        <div role="group" aria-label={label} className="kinship-selected">
          <span className="kinship-label">{label}</span>
          <div>
            <strong>{selected.name}</strong>
            <span className="tree-meta">{personDetails(index, selected)}</span>
          </div>
          <button
            type="button"
            ref={change}
            aria-describedby={error ? errorId : undefined}
            onClick={() => {
              moved.current = true;
              onSelect(null);
            }}
          >
            Đổi
          </button>
        </div>
      ) : (
        <>
          <label className="kinship-label" htmlFor={id}>
            {label}
          </label>
          <input
            id={id}
            ref={input}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={listId}
            aria-activedescendant={
              expanded && active >= 0 ? `${listId}-${active}` : undefined
            }
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            autoComplete="off"
            className="form-field kinship-input"
            placeholder="Gõ họ tên (không cần dấu)"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
          />
          <ul
            id={listId}
            role="listbox"
            aria-label={`Gợi ý cho ${label.toLocaleLowerCase("vi")}`}
            className="kinship-options"
            hidden={!expanded}
            // Vùng cuộn không nhận Tab (nếu không focus rơi về body khi danh sách đóng).
            tabIndex={-1}
            // Giữ focus ở ô nhập khi bấm mục hoặc kéo thanh cuộn, để onBlur không đóng danh sách.
            onMouseDown={(event) => event.preventDefault()}
          >
            {expanded &&
              options.map((p, i) => (
                <li
                  key={p.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onClick={() => choose(p)}
                >
                  <strong>{p.name}</strong>
                  <span className="tree-meta">{personDetails(index, p)}</span>
                </li>
              ))}
          </ul>
          {expanded && hidden > 0 && (
            <p className="tree-meta" role="status">
              Còn {hidden} kết quả, gõ thêm để thu hẹp.
            </p>
          )}
          {showing && !options.length && (
            <p className="tree-meta" role="status">
              Không tìm thấy thành viên phù hợp.
            </p>
          )}
        </>
      )}
      {error && (
        <p id={errorId} role="alert" className="kinship-error">
          {error}
        </p>
      )}
    </div>
  );
}

function sentence(r: KinResult, k: Kin): ReactNode {
  if (k.call === null) return k.description;
  return (
    <>
      {r.labelA} gọi {r.labelB} là <strong>{k.call}</strong>, xưng {k.self}.
    </>
  );
}

function Result({
  result,
}: {
  result: KinResult | { none: [string, string] };
}) {
  if ("none" in result)
    return (
      <p>
        Chưa tìm thấy quan hệ họ hàng giữa {result.none[0]} và {result.none[1]}{" "}
        trong gia phả (có thể gia phả chưa ghi đủ cha mẹ hoặc vợ chồng).
      </p>
    );
  const { primary, others } = result;
  return (
    <>
      <p className="kinship-answer">{sentence(result, primary)}</p>
      {primary.call !== null && (
        <p>
          Quan hệ: {result.labelB} là {primary.description} của {result.labelA}.
        </p>
      )}
      {primary.chain && <p className="tree-meta">Căn cứ: {primary.chain}.</p>}
      {primary.notes.length > 0 && (
        <ul className="kinship-notes">
          {primary.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <>
          <p>Ngoài ra còn quan hệ:</p>
          <ul className="kinship-notes">
            {others.map((k) => (
              <li key={`${k.call}|${k.description}`}>
                {sentence(result, k)}
                {k.call !== null && ` (${k.description})`}
                <span className="tree-meta"> Căn cứ: {k.chain}.</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="tree-meta">
        Kết quả tự tính từ gia phả; nếu gia đình có nếp riêng, ưu tiên nếp nhà.
      </p>
    </>
  );
}

export function KinshipDialog({
  index,
  onClose,
}: {
  index: TreeIndex;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const answer = useRef<HTMLDivElement>(null);
  const [modal] = useState(
    () =>
      typeof HTMLDialogElement !== "undefined" &&
      typeof HTMLDialogElement.prototype.showModal === "function",
  );
  const [first, setFirst] = useState<SnapPerson | null>(null);
  const [second, setSecond] = useState<SnapPerson | null>(null);
  const [errors, setErrors] = useState<[string, string]>(["", ""]);
  const [result, setResult] = useState<
    KinResult | { none: [string, string] } | null
  >(null);
  useEffect(() => {
    if (!modal || !dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    // showModal tự focus nút "Đóng"; chuyển vào ô đầu (autoFocus chạy lúc hộp còn ẩn nên vô hiệu).
    dialog.current.querySelector("input")?.focus();
  }, [modal]);
  // Màn thấp: câu trả lời nằm dưới mép hộp thoại, cuộn vừa đủ để thấy kết quả.
  useEffect(() => {
    if (result) answer.current?.scrollIntoView({ block: "nearest" });
  }, [result]);
  const pick =
    (set: (p: SnapPerson | null) => void) => (p: SnapPerson | null) => {
      set(p);
      setErrors(["", ""]);
      setResult(null);
    };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next: [string, string] = [
      first ? "" : PICK_ERROR,
      !second ? PICK_ERROR : first?.id === second.id ? SAME_ERROR : "",
    ];
    setErrors(next);
    setResult(null);
    if (next[0] || next[1] || !first || !second) {
      const bad =
        event.currentTarget.querySelectorAll<HTMLElement>(".kinship-picker")[
          next[0] ? 0 : 1
        ];
      bad?.querySelector<HTMLElement>("input, button")?.focus();
      return;
    }
    setResult(
      kinship(index, first.id, second.id) ?? {
        none: [first.name, second.name],
      },
    );
  };
  // Đóng qua dialog.close() để trình duyệt phát sự kiện close (cùng đường với phím Esc).
  const close = () => (modal ? dialog.current?.close() : onClose());
  const body = (
    <>
      <div className="kinship-head">
        <h2 id={titleId}>Xưng hô giữa hai người</h2>
        <button type="button" onClick={close}>
          Đóng
        </button>
      </div>
      <form noValidate onSubmit={submit}>
        <PersonPicker
          index={index}
          label="Người gọi"
          selected={first}
          onSelect={pick(setFirst)}
          error={errors[0]}
        />
        <PersonPicker
          index={index}
          label="Người được gọi"
          selected={second}
          onSelect={pick(setSecond)}
          error={errors[1]}
        />
        <button type="submit" className="primary">
          Xem cách xưng hô
        </button>
      </form>
      <div ref={answer} role="status" className="kinship-result">
        {result && <Result result={result} />}
      </div>
    </>
  );
  // Trình duyệt không có showModal: hiện thành khối ngay trong trang.
  if (!modal)
    return (
      <section aria-labelledby={titleId} className="kinship-dialog">
        {body}
      </section>
    );
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="kinship-dialog"
      onClose={onClose}
    >
      {body}
    </dialog>
  );
}
