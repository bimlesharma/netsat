'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  Gauge,
  ArrowDown,
  ArrowUp,
  Activity,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { MetricRibbon } from '@/components/ui/metric-ribbon';
import { Badge } from '@/components/ui/badge';
import { ChartSkeleton } from '@/components/ui/skeleton';
import { formatIST } from '@/lib/time';
import { TopBarActions } from '@/lib/topbar-context';

type SpeedResult = {
  id: string;
  timestamp: string;
  download_mbps: number;
  upload_mbps: number;
  ping_ms: number;
  jitter_ms: number;
  server_name: string;
};

type TimeRange = '24h' | '7d' | '30d';

type LiveSpeedState = {
  phase: 'idle' | 'init' | 'ping' | 'download' | 'upload' | 'saving' | 'complete';
  isp: string;
  serverName: string;
  serverLocation: string;
  liveDownloadMbps: number;
  liveUploadMbps: number;
  livePingMs: number;
  liveJitterMs: number;
  progress: number;
};

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="surface-card p-2 rounded border border-white/[0.12] text-xs shadow-xl min-w-[120px]">
      <p className="text-zinc-400 font-mono text-[10px] mb-1 pb-1 border-b border-white/[0.06]">
        {label} IST
      </p>
      <div className="space-y-0.5">
        {payload.map(p => (
          <div key={p.name} className="flex items-center justify-between gap-3 text-[10px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
              <span className="text-zinc-300">{p.name}:</span>
            </div>
            <span className="font-mono font-medium text-white">
              {p.value != null ? `${p.value.toFixed(1)}M` : '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SpeedPageContent() {
  const searchParams = useSearchParams();
  const autorunFired = useRef(false);

  const [results, setResults] = useState<SpeedResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<TimeRange>('7d');
  const [running, setRunning] = useState(false);
  const [runMsg, setRunMsg] = useState<{ success: boolean; text: string } | null>(null);

  const [live, setLive] = useState<LiveSpeedState>({
    phase: 'idle',
    isp: '',
    serverName: '',
    serverLocation: '',
    liveDownloadMbps: 0,
    liveUploadMbps: 0,
    livePingMs: 0,
    liveJitterMs: 0,
    progress: 0,
  });

  const fetchResults = useCallback(async () => {
    const hours = timeRange === '24h' ? 24 : timeRange === '7d' ? 168 : 720;
    try {
      const res = await fetch(`/api/speed?hours=${hours}`);
      const data = await res.json();
      setResults(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [timeRange]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchResults();
  }, [fetchResults]);

  // Auto-trigger from Ctrl+K "Run Speed Test Now" command
  useEffect(() => {
    if (searchParams.get('autorun') === '1' && !autorunFired.current && !running) {
      autorunFired.current = true;
      // Small delay so the page paints first
      setTimeout(() => triggerSpeedTest(), 400);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  async function triggerSpeedTest() {
    setRunning(true);
    setRunMsg(null);
    setLive({
      phase: 'init',
      isp: 'Detecting ISP...',
      serverName: 'Selecting server...',
      serverLocation: '',
      liveDownloadMbps: 0,
      liveUploadMbps: 0,
      livePingMs: 0,
      liveJitterMs: 0,
      progress: 0.05,
    });

    try {
      const res = await fetch('/api/speed', { method: 'POST' });
      if (!res.ok || !res.body) {
        throw new Error('Failed to start speed test');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() ?? '';

        for (const block of lines) {
          const line = block.replace(/^data:\s*/, '').trim();
          if (!line) continue;

          try {
            const ev = JSON.parse(line);

            if (ev.type === 'testStart') {
              setLive(prev => ({
                ...prev,
                phase: 'ping',
                isp: ev.isp || 'UV Fiber',
                serverName: ev.server?.name || 'Nearest Server',
                serverLocation: ev.server?.location || 'New Delhi',
                progress: 0.15,
              }));
            } else if (ev.type === 'ping') {
              const p = ev.ping;
              setLive(prev => ({
                ...prev,
                phase: 'ping',
                livePingMs: p?.latency ?? prev.livePingMs,
                liveJitterMs: p?.jitter ?? prev.liveJitterMs,
                progress: 0.2 + (p?.progress ?? 0) * 0.1,
              }));
            } else if (ev.type === 'download') {
              const d = ev.download;
              const mbps = (d?.bandwidth ?? 0) / 125000;
              setLive(prev => ({
                ...prev,
                phase: 'download',
                liveDownloadMbps: mbps,
                progress: 0.3 + (d?.progress ?? 0) * 0.35,
              }));
            } else if (ev.type === 'upload') {
              const u = ev.upload;
              const mbps = (u?.bandwidth ?? 0) / 125000;
              setLive(prev => ({
                ...prev,
                phase: 'upload',
                liveUploadMbps: mbps,
                progress: 0.65 + (u?.progress ?? 0) * 0.3,
              }));
            } else if (ev.type === 'result') {
              const finalDown = (ev.download?.bandwidth ?? 0) / 125000;
              const finalUp = (ev.upload?.bandwidth ?? 0) / 125000;
              const finalPing = ev.ping?.latency ?? 0;
              const finalJitter = ev.ping?.jitter ?? 0;
              const server = ev.server?.name ?? 'Zeonet';

              setLive(prev => ({
                ...prev,
                phase: 'complete',
                liveDownloadMbps: finalDown,
                liveUploadMbps: finalUp,
                livePingMs: finalPing,
                liveJitterMs: finalJitter,
                progress: 1.0,
              }));

              setRunMsg({
                success: true,
                text: `Test complete: ↓${finalDown.toFixed(1)} Mbps · ↑${finalUp.toFixed(1)} Mbps · ${finalPing.toFixed(0)}ms`,
              });

              const newRecord: SpeedResult = {
                id: crypto.randomUUID(),
                timestamp: new Date().toISOString(),
                download_mbps: finalDown,
                upload_mbps: finalUp,
                ping_ms: finalPing,
                jitter_ms: finalJitter,
                server_name: server,
              };
              setResults(prev => [...prev, newRecord]);
            }
          } catch {
            // ignore non-json line
          }
        }
      }

      await fetchResults();
    } catch (err) {
      setRunMsg({ success: false, text: String(err) });
    } finally {
      setRunning(false);
      setTimeout(() => {
        setLive(prev => ({ ...prev, phase: 'idle' }));
        setRunMsg(null);
      }, 12_000);
    }
  }

  const avgDown = results.length > 0 ? results.reduce((s, r) => s + r.download_mbps, 0) / results.length : 0;
  const avgUp = results.length > 0 ? results.reduce((s, r) => s + r.upload_mbps, 0) / results.length : 0;
  const avgPing = results.length > 0 ? results.reduce((s, r) => s + r.ping_ms, 0) / results.length : 0;

  const chartData = results.map(r => ({
    time: formatIST(r.timestamp, 'MMM d HH:mm'),
    Download: parseFloat(r.download_mbps.toFixed(1)),
    Upload: parseFloat(r.upload_mbps.toFixed(1)),
  }));

  return (
    <>
      {/* Declarative TopBar Portal */}
      <TopBarActions>
        <div className="flex items-center gap-1.5">
          <button
            onClick={triggerSpeedTest}
            disabled={running}
            className="btn-interactive flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-white text-zinc-950 hover:bg-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Gauge size={11} className={running ? 'animate-spin' : ''} />
            <span>{running ? 'Testing…' : 'Run Test'}</span>
          </button>
          <button
            onClick={fetchResults}
            className="p-1 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            title="Refresh Speed Data"
          >
            <RefreshCw size={11} />
          </button>
        </div>
      </TopBarActions>

      <div className="flex-1 min-h-0 flex flex-col space-y-2 overflow-hidden">
        {/* Single-Line Telemetry Metric Ribbon */}
        <MetricRibbon
          metrics={[
            {
              label: `Avg Download (${timeRange})`,
              value: avgDown > 0 ? `${avgDown.toFixed(1)} Mbps` : '—',
              icon: ArrowDown,
            },
            {
              label: `Avg Upload (${timeRange})`,
              value: avgUp > 0 ? `${avgUp.toFixed(1)} Mbps` : '—',
              icon: ArrowUp,
            },
            {
              label: `Gateway Ping (${timeRange})`,
              value: avgPing > 0 ? `${avgPing.toFixed(1)} ms` : '—',
              icon: Activity,
            },
          ]}
        />

        {/* Live Speed Test Active Banner (if testing) */}
        {running && (
          <div className="surface-card p-2.5 animate-fade-in space-y-1.5 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span className="text-xs font-semibold text-white">Live Benchmark</span>
                <span className="text-[10px] font-mono text-zinc-400">· {live.isp || 'UV Fiber'} ({live.serverName})</span>
              </div>
              <Badge variant="neutral">
                {live.phase.toUpperCase()}
              </Badge>
            </div>

            {/* Readouts Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              <div className="p-1 rounded bg-zinc-900/60 border border-white/[0.04]">
                <span className="text-[9px] font-mono text-zinc-500 uppercase block">Download</span>
                <span className="text-sm font-bold font-mono text-white block">
                  {live.liveDownloadMbps > 0 ? live.liveDownloadMbps.toFixed(1) : '—'}{' '}
                  <span className="text-[9px] text-zinc-500 font-normal">Mbps</span>
                </span>
              </div>
              <div className="p-1 rounded bg-zinc-900/60 border border-white/[0.04]">
                <span className="text-[9px] font-mono text-zinc-500 uppercase block">Upload</span>
                <span className="text-sm font-bold font-mono text-white block">
                  {live.liveUploadMbps > 0 ? live.liveUploadMbps.toFixed(1) : '—'}{' '}
                  <span className="text-[9px] text-zinc-500 font-normal">Mbps</span>
                </span>
              </div>
              <div className="p-1 rounded bg-zinc-900/60 border border-white/[0.04]">
                <span className="text-[9px] font-mono text-zinc-500 uppercase block">Ping</span>
                <span className="text-sm font-bold font-mono text-white block">
                  {live.livePingMs > 0 ? live.livePingMs.toFixed(1) : '—'}{' '}
                  <span className="text-[9px] text-zinc-500 font-normal">ms</span>
                </span>
              </div>
              <div className="p-1 rounded bg-zinc-900/60 border border-white/[0.04]">
                <span className="text-[9px] font-mono text-zinc-500 uppercase block">Jitter</span>
                <span className="text-sm font-bold font-mono text-white block">
                  {live.liveJitterMs > 0 ? live.liveJitterMs.toFixed(1) : '—'}{' '}
                  <span className="text-[9px] text-zinc-500 font-normal">ms</span>
                </span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-zinc-900 rounded-full h-1 overflow-hidden">
              <div
                className="bg-white h-full transition-all duration-300 ease-out"
                style={{ width: `${Math.min(100, Math.max(5, live.progress * 100))}%` }}
              />
            </div>
          </div>
        )}

        {/* Success Notification */}
        {runMsg && (
          <div className="p-1.5 rounded bg-zinc-900 border border-white/[0.08] flex items-center gap-1.5 text-xs font-mono text-zinc-200 shrink-0">
            <CheckCircle2 size={11} className="text-emerald-500 shrink-0" />
            <span>{runMsg.text}</span>
          </div>
        )}

        {/* 50% / 50% Vertical Split Between Bandwidth History Chart & Recent Runs Table */}
        <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
          {/* Top 50%: Historical AreaChart */}
          <div className="surface-card p-2.5 sm:p-3 flex-1 min-h-0 flex flex-col overflow-hidden animate-fade-in">
            <div className="flex items-center justify-between gap-2 mb-1 shrink-0">
              <span className="text-xs font-semibold text-zinc-200">Throughput History</span>

              {/* Time Range Selector */}
              <div className="flex items-center gap-0.5 bg-zinc-900/80 border border-white/[0.08] p-0.5 rounded">
                {(['24h', '7d', '30d'] as TimeRange[]).map(r => (
                  <button
                    key={r}
                    onClick={() => {
                      if (timeRange !== r) {
                        setLoading(true);
                        setTimeRange(r);
                      }
                    }}
                    className={`btn-interactive px-2 py-0.2 rounded text-[10.5px] font-mono font-medium cursor-pointer ${
                      timeRange === r
                        ? 'bg-zinc-800 text-white shadow-xs'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {chartData.length === 0 ? (
              <div className="text-center py-12 text-xs text-zinc-500 font-mono my-auto">
                No speed test data recorded in this range.
              </div>
            ) : (
              <div className="w-full flex-1 min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 4, right: 4, left: -26, bottom: 0 }}>
                    <defs>
                      <linearGradient id="grad-down" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="grad-up" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#a855f7" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#a855f7" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
                    <XAxis
                      dataKey="time"
                      tick={{ fill: '#71717a', fontSize: 9.5, fontFamily: 'monospace' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#71717a', fontSize: 9.5, fontFamily: 'monospace' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={v => `${v}M`}
                    />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend
                      formatter={v => (
                        <span className="text-[10px] text-zinc-400 font-medium mr-2">{v}</span>
                      )}
                    />
                    <Area
                      type="monotone"
                      dataKey="Download"
                      stroke="#3b82f6"
                      strokeWidth={1.5}
                      fill="url(#grad-down)"
                      dot={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="Upload"
                      stroke="#a855f7"
                      strokeWidth={1.5}
                      fill="url(#grad-up)"
                      dot={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Bottom 50%: Recent Runs Table */}
          <div className="surface-card flex-1 min-h-0 flex flex-col overflow-hidden animate-fade-in">
            <div className="p-2 border-b border-white/[0.08] flex items-center justify-between bg-zinc-900/60 shrink-0">
              <span className="text-[10.5px] font-semibold text-zinc-300 font-mono uppercase">
                Recent Benchmark Runs ({results.length})
              </span>
              <span className="text-[10px] font-mono text-zinc-500">Auto-recorded</span>
            </div>

            <div className="overflow-x-auto flex-1 overflow-y-auto custom-scrollbar">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead className="sticky top-0 bg-zinc-900/90 backdrop-blur-md z-10 border-b border-white/[0.06]">
                  <tr>
                    {['Time (IST)', 'Download', 'Upload', 'Ping', 'Jitter', 'Server'].map(h => (
                      <th
                        key={h}
                        className="px-3 py-1.5 text-[9.5px] font-semibold text-zinc-400 uppercase tracking-wider font-mono"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {results.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-12 text-xs text-zinc-500 font-mono">
                        No speed runs recorded yet. Click "Run Test" above to start benchmark.
                      </td>
                    </tr>
                  ) : (
                    [...results].reverse().map(r => (
                      <tr key={r.id} className="hover:bg-zinc-900/40 transition-colors">
                        <td className="px-3 py-1.5 text-xs text-zinc-400 font-mono">
                          {formatIST(r.timestamp, 'MMM d, HH:mm')}
                        </td>
                        <td className="px-3 py-1.5 text-xs font-mono font-medium text-blue-400">
                          ↓ {r.download_mbps.toFixed(1)} Mbps
                        </td>
                        <td className="px-3 py-1.5 text-xs font-mono font-medium text-purple-400">
                          ↑ {r.upload_mbps.toFixed(1)} Mbps
                        </td>
                        <td className="px-3 py-1.5 text-xs font-mono text-zinc-300">{r.ping_ms.toFixed(1)} ms</td>
                        <td className="px-3 py-1.5 text-xs font-mono text-zinc-500">{r.jitter_ms.toFixed(1)} ms</td>
                        <td className="px-3 py-1.5 text-xs text-zinc-400">{r.server_name}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export default function SpeedPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-zinc-500 font-mono text-sm animate-pulse">Loading dashboard...</div>}>
      <SpeedPageContent />
    </React.Suspense>
  );
}
