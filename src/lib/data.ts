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
  setup: string; outcome: string; stated: boolean; conf: string; src: string; srcDate: string; example: boolean;
};

export function toRow(t: Trade): Row {
  const s = t.sources[0];
  return {
    id: t.id, ticker: t.ticker, side: t.direction, status: t.status, date: sortDate(t), dated: !!t.entryDate,
    setup: t.setup || t.thesis || "", outcome: t.outcome, stated: t.outcomeStated, conf: t.confidence,
    src: s?.url || "", srcDate: s?.date || "", example: t.trader === "example",
  };
}

export function fmtTs(sec: number): string {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
