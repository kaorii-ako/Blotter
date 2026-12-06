import { useEffect, useMemo, useRef, useState } from "react";
import {
  createColumnHelper, flexRender, getCoreRowModel, getFilteredRowModel, getSortedRowModel,
  useReactTable, type SortingState,
} from "@tanstack/react-table";
import type { Row } from "../lib/data";

const col = createColumnHelper<Row>();

const groups = {
  status: ["taken", "planned", "reviewed"],
  side: ["long", "short"],
  outcome: ["win", "loss", "scratch", "open", "unknown", "not-taken"],
  conf: ["stated", "partial", "inferred"],
} as const;
type Key = keyof typeof groups;
type Filters = Record<Key, string[]>;

const empty: Filters = { status: [], side: [], outcome: [], conf: [] };

function readUrl(): { q: string; v: string; f: Filters; sort: SortingState } {
  const p = new URLSearchParams(window.location.search);
  const f = { ...empty };
  (Object.keys(groups) as Key[]).forEach((k) => { f[k] = p.get(k)?.split(",").filter(Boolean) ?? []; });
  const s = p.get("sort");
  return { q: p.get("q") ?? "", v: p.get("v") ?? "", f, sort: s ? [{ id: s.replace(/^-/, ""), desc: s.startsWith("-") }] : [{ id: "date", desc: true }] };
}

function outcomeClass(r: Row) {
  if (!r.stated) return "o-muted";
  return r.outcome === "win" ? "win" : r.outcome === "loss" ? "loss" : "";
}

export default function TradeLog({ rows, base, videoTitles }: { rows: Row[]; base: string; videoTitles: Record<string, string> }) {
  const [q, setQ] = useState("");
  const [vid, setVid] = useState("");
  const [f, setF] = useState<Filters>(empty);
  const [sorting, setSorting] = useState<SortingState>([{ id: "date", desc: true }]);
  const [active, setActive] = useState(-1);
  const [ready, setReady] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTableSectionElement>(null);

  useEffect(() => {
    const u = readUrl();
    setQ(u.q); setVid(u.v); setF(u.f); setSorting(u.sort);
    const last = sessionStorage.getItem("blotter:last");
    if (last) setActive(-2);
    setReady(true);
  }, []);

  const data = useMemo(() => rows.filter((r) => (!vid || r.vids.includes(vid)) && (Object.keys(groups) as Key[]).every((k) => {
    const sel = f[k]; if (!sel.length) return true;
    return sel.includes(String(r[k as keyof Row]));
  })), [rows, f, vid]);

  const columns = useMemo(() => [
    col.accessor("date", {
      header: "Date",
      cell: (c) => <span className={c.row.original.dated ? "" : "faint"} title={c.row.original.dated ? "" : "No entry date given; date of first exit or source"}>{c.getValue() || "n.d."}</span>,
    }),
    col.accessor("ticker", { header: "Ticker", cell: (c) => <span className={c.getValue() === "UNKNOWN" ? "faint" : "tk"}>{c.getValue() === "UNKNOWN" ? "unclear" : c.getValue()}</span> }),
    col.accessor("side", { header: "Side" }),
    col.accessor("status", { header: "Status", cell: (c) => <>{c.getValue()}{c.row.original.example && <span className="faint"> ex</span>}</> }),
    col.accessor("setup", { header: "Setup", enableSorting: false, cell: (c) => <span className="setup">{c.getValue()}</span> }),
    col.accessor("outcome", { header: "Outcome", cell: (c) => <span className={outcomeClass(c.row.original)} title={c.row.original.stated ? "Result stated by him" : "Result not stated"}>{c.getValue()}</span> }),
    col.accessor("conf", { header: "Conf" }),
    col.accessor("srcDate", {
      header: "Source", cell: (c) => <a className="src" href={c.row.original.src} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{c.getValue()}</a>,
    }),
  ], []);

  const table = useReactTable({
    data, columns, state: { sorting, globalFilter: q },
    onSortingChange: setSorting, onGlobalFilterChange: setQ,
    globalFilterFn: (row, _id, value: string) => {
      const v = value.trim().toLowerCase(); if (!v) return true;
      const r = row.original;
      return v.split(/\s+/).every((w) => [r.ticker, r.setup, r.id, r.side, r.status, r.outcome].some((x) => x.toLowerCase().includes(w)));
    },
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getFilteredRowModel: getFilteredRowModel(),
  });
  const visible = table.getRowModel().rows;

  useEffect(() => {
    if (!ready) return;
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (vid) p.set("v", vid);
    (Object.keys(groups) as Key[]).forEach((k) => { if (f[k].length) p.set(k, f[k].join(",")); });
    const s = sorting[0];
    if (s && !(s.id === "date" && s.desc)) p.set("sort", (s.desc ? "-" : "") + s.id);
    const qs = p.toString();
    history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [q, vid, f, sorting, ready]);

  useEffect(() => {
    if (active !== -2) return;
    const last = sessionStorage.getItem("blotter:last");
    const i = visible.findIndex((r) => r.original.id === last);
    setActive(i);
  }, [active, visible]);

  useEffect(() => {
    if (active < 0) return;
    body.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const open = (id: string) => {
    sessionStorage.setItem("blotter:last", id);
    sessionStorage.setItem("blotter:log", window.location.pathname + window.location.search);
    window.location.href = `${base}trade/${id}/`;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = document.activeElement === search.current;
      if (e.key === "/" && !typing) { e.preventDefault(); search.current?.focus(); search.current?.select(); return; }
      if (e.key === "Escape") {
        if (typing) { search.current?.blur(); if (!q) setActive(-1); }
        else if (active >= 0) setActive(-1);
        else { setQ(""); setVid(""); setF(empty); }
        return;
      }
      if (typing && e.key !== "Enter" && e.key !== "ArrowDown") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "j" || e.key === "ArrowDown") { e.preventDefault(); if (typing) search.current?.blur(); setActive((a) => Math.min(visible.length - 1, a + 1)); }
      else if (e.key === "k" || e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
      else if (e.key === "Enter") {
        const r = visible[typing ? 0 : active]; if (r) { e.preventDefault(); open(r.original.id); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, active, q]);

  const toggle = (k: Key, v: string) => {
    setActive(-1);
    setF((cur) => ({ ...cur, [k]: cur[k].includes(v) ? cur[k].filter((x) => x !== v) : [...cur[k], v] }));
  };
  const count = (k: Key, v: string) => rows.filter((r) => String(r[k as keyof Row]) === v).length;
  const dirty = q || vid || (Object.keys(groups) as Key[]).some((k) => f[k].length);

  return (
    <div className="log">
      <div className="controls">
        <label className="search">
          <span className="faint">/</span>
          <input ref={search} value={q} onChange={(e) => { setQ(e.target.value); setActive(-1); }} placeholder="ticker, setup, outcome" spellCheck={false} aria-label="Search trades" />
        </label>
        {(Object.keys(groups) as Key[]).map((k) => (
          <div className="group" key={k} role="group" aria-label={k}>
            <span className="glabel">{k === "conf" ? "confidence" : k}</span>
            {groups[k].map((v) => (
              <button key={v} className={f[k].includes(v) ? "chip on" : "chip"} onClick={() => toggle(k, v)} aria-pressed={f[k].includes(v)}>
                {v}<span className="n">{count(k, v)}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="meta">
        <span><span className="brass">{visible.length}</span> of {rows.length} rows</span>
        {vid && <span>video: <span className="tk">{videoTitles[vid] ?? vid}</span> <button className="clear" onClick={() => setVid("")}>remove</button></span>}
        {dirty && <button className="clear" onClick={() => { setQ(""); setVid(""); setF(empty); setActive(-1); }}>clear filters</button>}
        <span className="faint">Muted outcome: he didn't state the result. Grey date: no entry date given.</span>
      </div>
      <div className="tablewrap">
        <table>
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => {
                  const s = h.column.getIsSorted();
                  return (
                    <th key={h.id} className={`c-${h.column.id}`} aria-sort={s ? (s === "asc" ? "ascending" : "descending") : undefined}>
                      {h.column.getCanSort()
                        ? <button onClick={h.column.getToggleSortingHandler()}>{flexRender(h.column.columnDef.header, h.getContext())}<span className="arrow">{s === "asc" ? "↑" : s === "desc" ? "↓" : ""}</span></button>
                        : flexRender(h.column.columnDef.header, h.getContext())}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody ref={body}>
            {visible.map((r, i) => (
              <tr key={r.id} className={i === active ? "active" : ""} onClick={() => open(r.original.id)} onMouseMove={() => active !== i && active >= 0 && setActive(i)}>
                {r.getVisibleCells().map((c) => <td key={c.id} className={`c-${c.column.id}`}>{flexRender(c.column.columnDef.cell, c.getContext())}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && <p className="none muted">No trades match. <kbd>Esc</kbd> clears the filters.</p>}
      </div>
    </div>
  );
}
