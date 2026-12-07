import rawTrades from "../../data/trades.json";
import rawVideos from "../../data/videos.json";

export type Source = { videoId: string; timestampSeconds: number; videoTitle?: string; date?: string; url: string };
export type Exit = { date: string | null; price: number | null; sizeFraction: number | null; reason: string };
export type Trade = {
  id: string; ticker: string; direction: "long" | "short"; status: "taken" | "planned" | "reviewed";
  trader: string; entryDate: string | null; entryPrice: number | null; stopPrice: number | null;
  triggerLevel: number | null; exits: Exit[]; positionSize: string | number | null; riskPercent: number | null;
  setup: string | null; thesis: string; outcome: string; outcomeStated: boolean; rMultiple: number | null;
  pnlStated: string | number | null; sources: Source[]; confidence: string; notes: string;
};

export const trades = rawTrades as unknown as Trade[];
export const videos = rawVideos as unknown as { id?: string; videoId?: string }[];

export function sortDate(t: Trade): string {
  return t.entryDate || t.exits.find((e) => e.date)?.date || t.sources[0]?.date || "";
}

export const ordered = [...trades].sort((a, b) => sortDate(b).localeCompare(sortDate(a)) || a.id.localeCompare(b.id));

export type Row = {
  id: string; ticker: string; side: string; status: string; date: string; dated: boolean;
  setup: string; outcome: string; stated: boolean; conf: string; src: string; srcDate: string; example: boolean; vids: string[];
};

export function toRow(t: Trade): Row {
  const s = t.sources[0];
  return {
    id: t.id, ticker: t.ticker || "UNKNOWN", side: t.direction, status: t.status, date: sortDate(t), dated: !!t.entryDate,
    setup: t.setup || t.thesis || "", outcome: t.outcome, stated: t.outcomeStated, conf: t.confidence,
    src: s?.url || "", srcDate: s?.date || "", example: t.trader === "example", vids: [...new Set(t.sources.map((x) => x.videoId))],
  };
}

export function fmtTs(sec: number): string {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export type Bar = { time: string; open: number; high: number; low: number; close: number; volume: number };
export type Point = { time: string; value: number };
export function sma(bars: Bar[], n: number): Point[] {
  const out: Point[] = [];
  let sum = 0;
  bars.forEach((b, i) => {
    sum += b.close;
    if (i >= n) sum -= bars[i - n].close;
    if (i >= n - 1) out.push({ time: b.time, value: +(sum / n).toFixed(4) });
  });
  return out;
}
const priceFiles = import.meta.glob<Bar[]>("../../data/prices/*.json", { eager: true, import: "default" });
export const prices: Record<string, Bar[]> = Object.fromEntries(
  Object.entries(priceFiles).map(([p, v]) => [p.split("/").pop()!.replace(".json", ""), v]),
);

export function tradeDates(t: Trade): string[] {
  return [t.entryDate, ...t.exits.map((e) => e.date), ...t.sources.map((s) => s.date)].filter(Boolean) as string[];
}

export function linkify(text: string): { url?: string; text: string }[] {
  const out: { url?: string; text: string }[] = [];
  let last = 0;
  for (const m of text.matchAll(/https:\/\/www\.youtube\.com\/watch\?v=[\w-]+&t=\d+s/g)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index) });
    const ts = Number(m[0].match(/t=(\d+)s/)![1]);
    out.push({ url: m[0], text: `video ${fmtTs(ts)}` });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

import rawStats from "../../data/stats.json";
import rawPeriods from "../../data/period_stats.json";
export type Summary = { trades: number; wins: number; losses: number; scratches: number; winRate: number | null };
export const stats = rawStats as unknown as {
  allTrades: number; byStatus: Record<string, number>; takenByOutcome: Record<string, number>; caveat: string;
  overall: Summary; byDirection: Record<string, Summary>; byMonth: Record<string, Summary>; byTicker: Record<string, Summary>;
};
export type Period = { period: string; trades: number | null; winners: number | null; losers: number | null; maxDrawdownPercent: number | null; returnPercent: number | null; statement: string; sources: { videoId: string; timestampSeconds: number }[] };
export const periods = rawPeriods as unknown as Period[];
export const ytUrl = (id: string, s?: number) => `https://www.youtube.com/watch?v=${id}${s != null ? `&t=${s}s` : ""}`;
