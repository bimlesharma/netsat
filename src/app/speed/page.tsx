'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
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
  Server,
  Zap,
  CheckCircle2,
  Radio,
  Wifi,
  Globe,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { Badge } from '@/components/ui/badge';
import { ChartSkeleton, StatCardSkeleton } from '@/components/ui/skeleton';
import { formatIST, formatDistanceIST } from '@/lib/time';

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

function speedColor(mbps: number) {
  if (mbps >= 50) return '#10b981';
  if (mbps >= 20) return '#f59e0b';
  return '#f43f5e';
}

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
    <div className="glass-card p-3 rounded-xl border border-[rgba(255,255,255,0.12)] text-xs shadow-2xl">
      <p className="text-[#a1a1aa] font-semibold mb-2 font-mono">{label} IST</p>
      <div className="space-y-1">
        {payload.map(p => (
          <div key={p.name} className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
              <span className="text-[#d4d4d8]">{p.name}:</span>
            </div>
            <span className="font-bold text-foreground font-mono">
              {p.value != null ? `${p.value.toFixed(1)} Mbps` : '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SpeedPage() {
  const [results, setResults] = useState<SpeedResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<TimeRange>('7d');
  const [running, setRunning] = useState(false);
  const [runMsg, setRunMsg] = useState<{ success: boolean; text: string } | null>(null);

  // Live streaming telemetry state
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

  // Real-time SSE Stream Consumer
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
                serverName: ev.server?.name || 'Nearest Ookla Host',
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
                text: `✓ Test complete: ↓${finalDown.toFixed(1)} Mbps · ↑${finalUp.toFixed(1)} Mbps · ${finalPing.toFixed(0)}ms (${server})`,
              });

              // Optimistically append new result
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
            // non-json line
          }
        }
      }

      // Sync with ClickHouse
      await fetchResults();
    } catch (err) {
      setRunMsg({ success: false, text: String(err) });
    } finally {
      setRunning(false);
      setTimeout(() => {
        setLive(prev => ({ ...prev, phase: 'idle' }));
        setRunMsg(null);
      }, 15_000);
    }
  }

  const latest = results[results.length - 1];
  const avgDown = results.length > 0 ? results.reduce((s, r) => s + r.download_mbps, 0) / results.length : 0;
  const avgUp = results.length > 0 ? results.reduce((s, r) => s + r.upload_mbps, 0) / results.length : 0;
  const avgPing = results.length > 0 ? results.reduce((s, r) => s + r.ping_ms, 0) / results.length : 0;

  const chartData = results.map(r => ({
    time: formatIST(r.timestamp, 'MMM d HH:mm'),
    Download: parseFloat(r.download_mbps.toFixed(1)),
    Upload: parseFloat(r.upload_mbps.toFixed(1)),
  }));

  return (
    <div>
      <PageHeader
        title="Speed Tests"
        subtitle="Ookla Speedtest ISP throughput & real-time telemetry"
        icon={Gauge}
        onRefresh={fetchResults}
      >
        <button
          onClick={triggerSpeedTest}
          disabled={running}
          className="btn-interactive flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[rgba(45,244,255,0.12)] hover:bg-[rgba(45,244,255,0.2)] border border-[rgba(45,244,255,0.3)] text-primary shadow-[0_0_15px_rgba(45,244,255,0.15)] cursor-pointer disabled:opacity-50"
        >
          <Gauge size={14} className={running ? 'animate-spin' : ''} />
          <span>{running ? 'Running Live Test…' : 'Run Test Now'}</span>
        </button>
      </PageHeader>

      <div className="flex-1 min-h-0 flex flex-col md:rounded-[1.25rem] md:border md:border-[rgba(45,244,255,0.15)] bg-[#09090c]/95 backdrop-blur-3xl shadow-[0_0_50px_rgba(45,244,255,0.05)] p-4 sm:p-5 overflow-hidden">
        <div className="h-full overflow-y-auto custom-scrollbar pr-1">
          {/* LIVE SPEEDOMETER GAUGE CARD (Active during Run Now) */}
          {running && (
            <div className="gradient-border-box p-5 sm:p-7 mb-6 animate-in fade-in zoom-in-95 duration-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-[rgba(255,255,255,0.08)]">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-[rgba(45,244,255,0.15)] border border-[rgba(45,244,255,0.3)] text-primary shadow-[0_0_20px_rgba(45,244,255,0.3)]">
                    <Radio size={20} className="animate-pulse" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-extrabold text-foreground">
                        Live Speedtest in Progress
                      </h3>
                      <span className="w-2.5 h-2.5 rounded-full bg-[#10b981] pulse-green" />
                    </div>
                    <p className="text-xs text-[#a1a1aa] mt-0.5">
                      ISP: <span className="text-primary font-semibold">{live.isp || 'UV Fiber'}</span> · Server: <span className="text-foreground font-semibold">{live.serverName}</span> {live.serverLocation && `(${live.serverLocation})`}
                    </p>
                  </div>
                </div>
                <Badge variant={live.phase === 'download' ? 'cyan' : live.phase === 'upload' ? 'purple' : 'online'} dot>
                  {live.phase === 'init'
                    ? 'Connecting...'
                    : live.phase === 'ping'
                    ? 'Testing Latency'
                    : live.phase === 'download'
                    ? 'Measuring Download'
                    : live.phase === 'upload'
                    ? 'Measuring Upload'
                    : 'Finalizing'}
                </Badge>
              </div>

              {/* Live Speed Numbers Display */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
                {/* Live Download */}
                <div
                  className={`p-4 rounded-xl transition-all duration-200 ${
                    live.phase === 'download'
                      ? 'bg-[rgba(45,244,255,0.1)] border border-[rgba(45,244,255,0.4)] shadow-[0_0_25px_rgba(45,244,255,0.15)]'
                      : 'bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.05)]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider">Download</span>
                    <ArrowDown size={15} className={live.phase === 'download' ? 'text-primary animate-bounce' : 'text-muted-foreground'} />
                  </div>
                  <p className="text-3xl sm:text-4xl font-black tracking-tight text-primary">
                    {live.liveDownloadMbps > 0 ? live.liveDownloadMbps.toFixed(1) : '—'}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1 font-mono">Mbps</p>
                </div>

                {/* Live Upload */}
                <div
                  className={`p-4 rounded-xl transition-all duration-200 ${
                    live.phase === 'upload'
                      ? 'bg-[rgba(168,85,247,0.1)] border border-[rgba(168,85,247,0.4)] shadow-[0_0_25px_rgba(168,85,247,0.15)]'
                      : 'bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.05)]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider">Upload</span>
                    <ArrowUp size={15} className={live.phase === 'upload' ? 'text-[#c084fc] animate-bounce' : 'text-muted-foreground'} />
                  </div>
                  <p className="text-3xl sm:text-4xl font-black tracking-tight text-[#c084fc]">
                    {live.liveUploadMbps > 0 ? live.liveUploadMbps.toFixed(1) : '—'}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1 font-mono">Mbps</p>
                </div>

                {/* Live Ping */}
                <div className="p-4 rounded-xl bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.05)]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider">Ping</span>
                    <Activity size={15} className="text-emerald-500" />
                  </div>
                  <p className="text-3xl sm:text-4xl font-black tracking-tight text-emerald-500">
                    {live.livePingMs > 0 ? live.livePingMs.toFixed(1) : '—'}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1 font-mono">ms</p>
                </div>

                {/* Live Jitter */}
                <div className="p-4 rounded-xl bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.05)]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider">Jitter</span>
                    <Zap size={15} className="text-amber-500" />
                  </div>
                  <p className="text-3xl sm:text-4xl font-black tracking-tight text-amber-500">
                    {live.liveJitterMs > 0 ? live.liveJitterMs.toFixed(1) : '—'}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1 font-mono">ms</p>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-[rgba(255,255,255,0.06)] rounded-full h-2 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-[#2df4ff] via-[#8b5cf6] to-[#10b981] h-full transition-all duration-300 ease-out"
                  style={{ width: `${Math.min(100, Math.max(5, live.progress * 100))}%` }}
                />
              </div>
            </div>
          )}

          {/* Success Notification Banner */}
          {runMsg && (
            <div
              className={`p-3.5 rounded-xl border mb-6 flex items-center gap-3 text-xs font-semibold ${
                runMsg.success
                  ? 'bg-[rgba(16,185,129,0.12)] border-[rgba(16,185,129,0.3)] text-[#34d399]'
                  : 'bg-[rgba(244,63,94,0.12)] border-[rgba(244,63,94,0.3)] text-[#fda4af]'
              }`}
            >
              <CheckCircle2 size={16} className="shrink-0" />
              <span>{runMsg.text}</span>
            </div>
          )}

          {loading ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCardSkeleton />
                <StatCardSkeleton />
                <StatCardSkeleton />
              </div>
              <ChartSkeleton />
            </div>
          ) : (
            <>
              {/* Latest Result Hero Banner (When not actively running) */}
              {latest && !running && (
                <div className="gradient-border-box p-5 sm:p-6 mb-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                      Latest Test — {formatDistanceIST(latest.timestamp)} · via {latest.server_name}
                    </p>
                    <Badge variant="cyan">Ookla CLI Verified</Badge>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                    {[
                      { icon: ArrowDown, label: 'Download', value: latest.download_mbps.toFixed(1), unit: 'Mbps', color: speedColor(latest.download_mbps) },
                      { icon: ArrowUp, label: 'Upload', value: latest.upload_mbps.toFixed(1), unit: 'Mbps', color: speedColor(latest.upload_mbps) },
                      { icon: Activity, label: 'Ping', value: latest.ping_ms.toFixed(1), unit: 'ms', color: latest.ping_ms < 20 ? '#10b981' : '#f59e0b' },
                      { icon: Zap, label: 'Jitter', value: latest.jitter_ms.toFixed(1), unit: 'ms', color: latest.jitter_ms < 5 ? '#10b981' : '#f59e0b' },
                    ].map(({ icon: Icon, label, value, unit, color }) => (
                      <div key={label} className="p-3.5 rounded-xl bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.05)]">
                        <div className="flex justify-center mb-2">
                          <Icon size={16} style={{ color }} />
                        </div>
                        <p className="text-[10.5px] font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">{label}</p>
                        <p className="text-2xl sm:text-3xl font-black tracking-tight" style={{ color }}>{value}</p>
                        <p className="text-[11px] text-muted-foreground">{unit}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Average KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                <StatCard
                  label={`Avg Download (${timeRange})`}
                  value={avgDown > 0 ? `${avgDown.toFixed(1)} Mbps` : '—'}
                  subtitle="ISP downstream throughput"
                  icon={ArrowDown}
                  color={speedColor(avgDown)}
                />
                <StatCard
                  label={`Avg Upload (${timeRange})`}
                  value={avgUp > 0 ? `${avgUp.toFixed(1)} Mbps` : '—'}
                  subtitle="ISP upstream throughput"
                  icon={ArrowUp}
                  color={speedColor(avgUp)}
                />
                <StatCard
                  label={`Avg Ping (${timeRange})`}
                  value={avgPing > 0 ? `${avgPing.toFixed(1)} ms` : '—'}
                  subtitle="Gateway round-trip latency"
                  icon={Activity}
                  color={avgPing < 20 ? '#10b981' : '#f59e0b'}
                />
              </div>

              {/* Speed History Chart */}
              <div className="glass-card p-4 sm:p-6 mb-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                  <div>
                    <h2 className="text-base font-bold text-foreground">Speed Telemetry Over Time</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">Download & upload bandwidth trends in IST</p>
                  </div>

                  {/* Time Range Selector */}
                  <div className="flex items-center gap-1 bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] p-1 rounded-xl self-start sm:self-auto">
                    {(['24h', '7d', '30d'] as TimeRange[]).map(r => (
                      <button
                        key={r}
                        onClick={() => {
                          if (timeRange !== r) {
                            setLoading(true);
                            setTimeRange(r);
                          }
                        }}
                        className={`btn-interactive px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          timeRange === r
                            ? 'bg-[rgba(45,244,255,0.15)] text-primary'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                {chartData.length === 0 ? (
                  <div className="text-center py-16 text-xs text-muted-foreground">
                    <Server size={28} className="text-[#3f3f46] mx-auto mb-2" />
                    No speed test data in this range. Click &quot;Run Test Now&quot; to perform an on-demand test.
                  </div>
                ) : (
                  <div className="w-full h-72 sm:h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="grad-down" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2df4ff" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#2df4ff" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="grad-up" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#a855f7" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#a855f7" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
                        <XAxis dataKey="time" tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `${v}M`} />
                        <Tooltip content={<CustomTooltip />} />
                        <Legend formatter={v => <span className="text-xs text-[#a1a1aa] font-medium mr-3">{v}</span>} />
                        <Area type="monotone" dataKey="Download" stroke="#2df4ff" strokeWidth={2} fill="url(#grad-down)" dot={false} />
                        <Area type="monotone" dataKey="Upload" stroke="#a855f7" strokeWidth={2} fill="url(#grad-up)" dot={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Results Table */}
              {results.length > 0 && (
                <div className="glass-card overflow-hidden">
                  <div className="p-4 border-b border-[rgba(255,255,255,0.06)]">
                    <h3 className="text-sm font-bold text-foreground">Speed Test Logs ({results.length})</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[650px]">
                      <thead>
                        <tr className="border-b border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.01)]">
                          {['Time (IST)', 'Download', 'Upload', 'Ping', 'Jitter', 'Server'].map(h => (
                            <th key={h} className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[rgba(255,255,255,0.04)]">
                        {[...results].reverse().slice(0, 50).map(r => (
                          <tr key={r.id} className="hover:bg-[rgba(255,255,255,0.02)] transition-colors">
                            <td className="px-4 py-3.5 text-xs text-[#a1a1aa] font-mono">
                              {formatIST(r.timestamp, 'MMM d, HH:mm')}
                            </td>
                            <td className="px-4 py-3.5 font-bold text-sm font-mono" style={{ color: speedColor(r.download_mbps) }}>
                              ↓ {r.download_mbps.toFixed(1)} Mbps
                            </td>
                            <td className="px-4 py-3.5 font-bold text-sm font-mono" style={{ color: speedColor(r.upload_mbps) }}>
                              ↑ {r.upload_mbps.toFixed(1)} Mbps
                            </td>
                            <td className="px-4 py-3.5 text-xs text-foreground font-mono">{r.ping_ms.toFixed(1)}ms</td>
                            <td className="px-4 py-3.5 text-xs text-muted-foreground font-mono">{r.jitter_ms.toFixed(1)}ms</td>
                            <td className="px-4 py-3.5 text-xs text-muted-foreground">{r.server_name}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
