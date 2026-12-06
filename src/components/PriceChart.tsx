import { useEffect, useRef } from "react";
import { CandlestickSeries, ColorType, createChart, createSeriesMarkers, LineStyle, type SeriesMarker, type Time } from "lightweight-charts";
import type { Bar } from "../lib/data";

type Mark = { date: string; kind: "entry" | "exit" | "source"; text: string };
type Level = { price: number; label: string };

export default function PriceChart({ bars, marks, levels, side }: { bars: Bar[]; marks: Mark[]; levels: Level[]; side: "long" | "short" }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current || !bars.length) return;
    const css = getComputedStyle(document.documentElement);
    const v = (n: string) => css.getPropertyValue(n).trim();
    const chart = createChart(el.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: v("--panel") }, textColor: v("--muted"), fontFamily: v("--mono"), fontSize: 11, attributionLogo: false },
      grid: { vertLines: { color: v("--line") }, horzLines: { color: v("--line") } },
      rightPriceScale: { borderColor: v("--line-strong") },
      timeScale: { borderColor: v("--line-strong") },
      crosshair: { vertLine: { color: v("--faint"), labelBackgroundColor: v("--raise") }, horzLine: { color: v("--faint"), labelBackgroundColor: v("--raise") } },
    });
    const series = chart.addSeries(CandlestickSeries, {
      upColor: v("--text"), downColor: v("--faint"), borderUpColor: v("--text"), borderDownColor: v("--faint"),
      wickUpColor: v("--muted"), wickDownColor: v("--faint"),
    });
    series.setData(bars.map((b) => ({ ...b, time: b.time as Time })));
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
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [bars, marks, levels, side]);
  return <div ref={el} className="chart" />;
}
