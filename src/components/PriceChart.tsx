import { useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type MouseEventParams,
  type SeriesMarker,
  type Time,
} from "lightweight-charts";
import type { Bar, Point } from "../lib/data";

type Mark = { date: string; kind: "entry" | "exit" | "source"; text: string };
type Level = { price: number; label: string };

const UP = "#26a69a";
const DOWN = "#ef5350";
const VOL_UP = "rgba(41, 151, 255, 0.75)";
const VOL_DOWN = "rgba(173, 20, 87, 0.8)";
const MA50 = "#c9a253";
const MA200 = "#8f7fd1";

const fmtPrice = (n: number) => (n >= 1000 ? n.toLocaleString("en-US", { maximumFractionDigits: 1 }) : n.toFixed(n < 10 ? 3 : 2));
const fmtVol = (n: number) =>
  n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n);

export default function PriceChart({
  bars,
  ma50,
  ma200,
  marks,
  levels,
  side,
}: {
  bars: Bar[];
  ma50: Point[];
  ma200: Point[];
  marks: Mark[];
  levels: Level[];
  side: "long" | "short";
}) {
  const el = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<Bar | null>(null);

  useEffect(() => {
    if (!el.current || !bars.length) return;
    const css = getComputedStyle(document.documentElement);
    const v = (n: string) => css.getPropertyValue(n).trim();
    const chart = createChart(el.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: v("--panel") }, textColor: v("--muted"), fontFamily: v("--mono"), fontSize: 11, attributionLogo: false },
      grid: { vertLines: { color: v("--line") }, horzLines: { color: v("--line") } },
      rightPriceScale: { borderColor: v("--line-strong"), scaleMargins: { top: 0.1, bottom: 0.24 } },
      timeScale: { borderColor: v("--line-strong"), rightOffset: 3, fixLeftEdge: true },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: v("--faint"), labelBackgroundColor: v("--raise") },
        horzLine: { color: v("--faint"), labelBackgroundColor: v("--raise") },
      },
    });

    const volume = chart.addSeries(HistogramSeries, { priceScaleId: "volume", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    volume.setData(bars.map((b) => ({ time: b.time as Time, value: b.volume ?? 0, color: b.close >= b.open ? VOL_UP : VOL_DOWN })));

    const series = chart.addSeries(CandlestickSeries, {
      upColor: UP, downColor: DOWN, borderUpColor: UP, borderDownColor: DOWN, wickUpColor: UP, wickDownColor: DOWN,
    });
    series.setData(bars.map(({ time, open, high, low, close }) => ({ time: time as Time, open, high, low, close })));

    const line = (data: Point[], color: string) => {
      if (!data.length) return;
      const s = chart.addSeries(LineSeries, { color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
      s.setData(data.map((p) => ({ time: p.time as Time, value: p.value })));
    };
    line(ma50, MA50);
    line(ma200, MA200);

    const snap = (d: string) => (bars.find((b) => b.time >= d) ?? bars[bars.length - 1]).time;
    const markers: SeriesMarker<Time>[] = marks
      .filter((m) => m.date >= bars[0].time && m.date <= bars[bars.length - 1].time)
      .map((m) => {
        const t = snap(m.date) as Time;
        if (m.kind === "entry") return { time: t, position: side === "long" ? "belowBar" : "aboveBar", shape: side === "long" ? "arrowUp" : "arrowDown", color: v("--brass"), text: m.text };
        if (m.kind === "exit") return { time: t, position: side === "long" ? "aboveBar" : "belowBar", shape: "circle", color: v("--text"), text: m.text };
        return { time: t, position: "inBar", shape: "square", color: v("--faint"), text: "" };
      })
      .sort((a, b) => String(a.time).localeCompare(String(b.time)));
    createSeriesMarkers(series, markers);
    for (const l of levels) series.createPriceLine({ price: l.price, color: v("--brass-dim"), lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: true, title: l.label });

    const byTime = new Map(bars.map((b) => [b.time, b]));
    chart.subscribeCrosshairMove((p: MouseEventParams) => setHover(typeof p.time === "string" ? byTime.get(p.time) ?? null : null));
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [bars, ma50, ma200, marks, levels, side]);

  const shown = hover ?? bars[bars.length - 1];
  const i = shown ? bars.indexOf(shown) : -1;
  const prev = i > 0 ? bars[i - 1].close : null;
  const chg = shown && prev ? ((shown.close - prev) / prev) * 100 : null;

  return (
    <div className="chart">
      <div ref={el} className="chart-canvas" />
      {shown && (
        <div className="legend mono">
          <span className="faint">{shown.time}</span>
          <span>O <b>{fmtPrice(shown.open)}</b></span>
          <span>H <b>{fmtPrice(shown.high)}</b></span>
          <span>L <b>{fmtPrice(shown.low)}</b></span>
          <span>C <b>{fmtPrice(shown.close)}</b></span>
          {chg !== null && <span style={{ color: chg >= 0 ? UP : DOWN }}>{chg >= 0 ? "+" : ""}{chg.toFixed(2)}%</span>}
          {shown.volume != null && <span>Vol <b>{fmtVol(shown.volume)}</b></span>}
          {ma50.length > 0 && <span style={{ color: MA50 }}>MA50</span>}
          {ma200.length > 0 && <span style={{ color: MA200 }}>MA200</span>}
        </div>
      )}
    </div>
  );
}
