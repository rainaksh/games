import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Mic, MicOff } from 'lucide-react';
import { micAudioMonitor, MicAudioState } from '../utils/micAudioMonitor';

const SVG_WIDTH = 92;
const SVG_HEIGHT = 24;
const BAR_GAP = 2;

export const HeaderAudioVisualizer: React.FC = () => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [micState, setMicState] = useState<MicAudioState>(() => micAudioMonitor.getState());

  useEffect(() => {
    return micAudioMonitor.subscribe((next) => {
      setMicState(next);
    });
  }, []);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const bands = micState.isLive
      ? micState.bands.map((v, idx) => {
          const base = micState.hasHardwareStream ? v : 0.12;
          return Math.max(0.12, Math.min(1, base + (idx % 2 === 0 ? 0.04 : 0)));
        })
      : new Array(12).fill(0.08);

    const svg = d3.select(svgEl);
    const barWidth = (SVG_WIDTH - BAR_GAP * (bands.length - 1)) / bands.length;
    const heightScale = d3.scaleLinear().domain([0, 1]).range([2, SVG_HEIGHT - 2]);
    const colorScale = d3
      .scaleLinear<string>()
      .domain([0, 0.5, 1])
      .range(['#10b981', '#06b6d4', '#f59e0b']);

    svg
      .selectAll<SVGRectElement, number>('rect.audio-bar')
      .data(bands)
      .join('rect')
      .attr('class', 'audio-bar')
      .attr('x', (_d, i) => i * (barWidth + BAR_GAP))
      .attr('width', barWidth)
      .attr('rx', 1.5)
      .attr('y', (d) => SVG_HEIGHT - heightScale(d))
      .attr('height', (d) => heightScale(d))
      .attr('fill', (d) => (micState.isLive ? colorScale(d) : '#64748b'))
      .attr('opacity', micState.isLive ? 0.95 : 0.35);
  }, [micState]);

  const pct = Math.round(micState.volume * 100);

  return (
    <div
      className={`hidden min-[420px]:inline-flex items-center gap-2 px-2.5 py-1 rounded-xl border text-[11px] font-semibold transition-colors ${
        micState.isLive
          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
          : 'border-slate-200 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800/70 text-slate-400'
      }`}
      title={
        micState.isLive
          ? `Microphone Live · Volume ${pct}%`
          : 'Microphone Idle (Join a voice room & turn Mic On)'
      }
      aria-label="Live microphone audio visualizer"
    >
      {micState.isLive ? (
        <Mic className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
      ) : (
        <MicOff className="w-3.5 h-3.5 shrink-0" />
      )}
      <svg
        ref={svgRef}
        width={SVG_WIDTH}
        height={SVG_HEIGHT}
        viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
        className="overflow-visible"
        aria-hidden="true"
      />
      <span className="hidden md:inline font-mono-num tabular-nums">
        {micState.isLive ? (micState.isSpeaking ? `LIVE ${pct}%` : 'MIC ON') : 'IDLE'}
      </span>
    </div>
  );
};
