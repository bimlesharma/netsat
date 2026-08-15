'use client';

import React, { useEffect, useState, useCallback } from 'react';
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
import { Clock, ArrowUpRight, Activity, Server, CheckCircle2, Copy, RefreshCw } from 'lucide-react';
import { StatCard } from '@/components/ui/stat-card';
import { Badge } from '@/components/ui/badge';
import { UptimeStrip } from '@/components/ui/uptime-strip';
import { StatCardSkeleton, ChartSkeleton } from '@/components/ui/skeleton';
import { formatIST, formatDistanceIST, parseUtcDate } from '@/lib/time';
import { useToast } from '@/components/ui/toast';
import { TopBarActions } from '@/lib/topbar-context';

// ─── Types ─────────────────────────────────────────────────────────────────

type Router = {
  id: string;
  ip: string;
  label: string;
  is_online: number;
  latency_ms: number;
  last_seen: string;
  uptime_24h: number | null;
};

type PingLog = {
  router_id: string;
  timestamp: string;
  success: number;
  latency_ms: number;
};

type ChartPoint = {
  time: string;
  [routerId: string]: string | number | null;
};

type TimeRange = '1h' | '6h' | '24h';

const ROUTER_COLORS = ['#3b82f6', '#10b981', '#a855f7', '#f59e0b'];

// ─── Router Card Component ─────────────────────────────────────────────────

function RouterCard({
  router,
  color,
  onCopyIp,
}: {
  router: Router;
  color: string;
  onCopyIp: (ip: string) => void;
}) {
  const online = router.is_online === 1;
  const uptime = router.uptime_24h != null ? router.uptime_24h : 100;

  return (
    <div className="surface-card surface-card-hover p-3 flex flex-col justify-between gap-2.5 animate-fade-in">
      <div>
        {/* Card Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 mb-0.5">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: color }}
              />
              <h3 className="text-xs font-semibold text-zinc-100 truncate" title={router.label}>
                {router.label}
              </h3>
            </div>
            <button
              onClick={() => onCopyIp(router.ip)}
              className="font-mono text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors flex items-center gap-1 cursor-pointer"
              title="Click to copy IP"
            >
              <span>{router.ip}</span>
              <Copy size={10} className="opacity-60" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${online ? 'bg-emerald-500' : 'bg-red-500'}`} />
            <span className={`text-[10.5px] font-medium font-mono ${online ? 'text-emerald-400' : 'text-red-400'}`}>
              {online ? 'Online' : 'Offline'}
            </span>
          </div>
        </div>

        {/* Hero Latency / Status */}
        <div className="mt-2.5 mb-1.5 flex items-baseline gap-1.5">
          <span className="text-2xl font-bold font-mono tracking-tight text-white">
            {online ? Math.round(router.latency_ms) : '—'}
          </span>
          <span className="text-[11px] font-mono text-zinc-500">ms ping</span>
        </div>

        {/* Uptime Segmented Strip */}
        <div className="p-1.5 rounded bg-zinc-900/60 border border-white/[0.04]">
          <UptimeStrip
            label="24h Timeline"
            uptimePercent={uptime}
            count={18}
          />
        </div>
      </div>

      {/* Footer Last Seen & Admin Link */}
      <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[10.5px] text-zinc-500 font-mono">
        <span className="flex items-center gap-1 truncate text-zinc-400">
          <Clock size={10} className="shrink-0 text-zinc-500" />
          {router.last_seen ? formatDistanceIST(router.last_seen) : 'Never'}
        </span>
        <a
          href={`http://${router.ip}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-0.5 text-zinc-400 hover:text-white transition-colors"
        >
          Admin
          <ArrowUpRight size={10} />
        </a>
      </div>
    </div>
  );
}

// ─── Custom Chart Tooltip ──────────────────────────────────────────────────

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
    <div className="surface-card p-2 rounded border border-white/[0.12] text-xs shadow-xl min-w-[130px]">
      <p className="text-zinc-400 font-mono text-[10.5px] mb-1 pb-1 border-b border-white/[0.06]">
        {label} IST
      </p>
      <div className="space-y-0.5">
        {payload.map(p => (
          <div key={p.name} className="flex items-center justify-between gap-3 text-[10.5px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: p.color }}
              />
              <span className="text-zinc-300 truncate">{p.name}</span>
            </div>
            <span className="font-mono font-medium text-white shrink-0">
              {p.value != null ? `${p.value}ms` : '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main Overview Page ────────────────────────────────────────────────────

export default function OverviewPage() {
  const [routers, setRouters] = useState<Router[]>([]);
  const [chartData, setChartData] = useState<ChartPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [timeRange, setTimeRange] = useState<TimeRange>('6h');
  const { toast } = useToast();

  const fetchAll = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [routersRes, historyRes] = await Promise.all([
        fetch('/api/routers'),
        fetch('/api/ping_history'),
      ]);
      const routersData: Router[] = await routersRes.json();
      const history: (PingLog & { router_id: string })[] = await historyRes.json();

      setRouters(Array.isArray(routersData) ? routersData : []);

      const now = Date.now();
      const rangeMs = timeRange === '1h' ? 3600_000 : timeRange === '6h' ? 21600_000 : 86400_000;
      const cutoff = now - rangeMs;
      const bucketMs = rangeMs <= 3600_000 ? 60_000 : rangeMs <= 21600_000 ? 5 * 60_000 : 30 * 60_000;

      const routerIds = routersData.map(r => r.id);
      const buckets = new Map<number, Record<string, number[]>>();

      for (const log of history) {
        const t = parseUtcDate(log.timestamp).getTime();
        if (t < cutoff) continue;
        const bucket = Math.floor(t / bucketMs) * bucketMs;
        if (!buckets.has(bucket)) {
          buckets.set(bucket, Object.fromEntries(routerIds.map(id => [id, []])));
        }
        const b = buckets.get(bucket)!;
        const rid = log.router_id;
        if (rid && !b[rid]) {
          b[rid] = [];
        }
        if (log.success === 1 && rid) {
          b[rid].push(log.latency_ms);
        }
      }

      const points: ChartPoint[] = Array.from(buckets.entries())
        .sort(([a], [b]) => a - b)
        .map(([ts, data]) => {
          const point: ChartPoint = { time: formatIST(ts, 'HH:mm') };
          for (const id of routerIds) {
            const vals = data[id] ?? [];
            point[id] = vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
          }
          return point;
        });

      setChartData(points);
    } catch (err) {
      console.error('Failed to fetch overview data', err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [timeRange]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchAll();
    const iv = setInterval(fetchAll, 30_000);
    return () => clearInterval(iv);
  }, [fetchAll]);

  const handleCopyIp = (ip: string) => {
    navigator.clipboard.writeText(ip);
    toast(`Copied ${ip} to clipboard`, 'success');
  };

  const onlineCount = routers.filter(r => r.is_online === 1).length;
  const avgLatency =
    routers.filter(r => r.is_online === 1 && r.latency_ms > 0).reduce((s, r, _, a) => s + r.latency_ms / a.length, 0);
  const avgUptime =
    routers.filter(r => r.uptime_24h != null).reduce((s, r, _, a) => s + r.uptime_24h! / a.length, 0);

  return (
    <>
      {/* Declarative TopBar Portal */}
      <TopBarActions>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-mono text-zinc-400 hidden md:inline">
            {onlineCount}/{routers.length} APs Online
          </span>
          <button
            onClick={fetchAll}
            disabled={isRefreshing}
            className="p-1 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer disabled:opacity-50"
            title="Refresh Overview"
          >
            <RefreshCw size={11} className={isRefreshing ? 'animate-spin' : ''} />
          </button>
        </div>
      </TopBarActions>

      <div className="flex-1 min-h-0 flex flex-col space-y-2.5 overflow-y-auto">
        {loading ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <StatCardSkeleton />
              <StatCardSkeleton />
              <StatCardSkeleton />
              <StatCardSkeleton />
            </div>
            <ChartSkeleton />
          </div>
        ) : (
          <>
            {/* Top KPI Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
              <StatCard
                label="Monitored APs"
                value={`${onlineCount} / ${routers.length}`}
                subtitle="Active Access Points"
                icon={Server}
                badge={<Badge variant="online" dot>{onlineCount} Active</Badge>}
              />
              <StatCard
                label="Avg Latency"
                value={avgLatency > 0 ? `${avgLatency.toFixed(1)} ms` : '—'}
                subtitle="Across Online Nodes"
                icon={Activity}
              />
              <StatCard
                label="Avg 24H Uptime"
                value={avgUptime > 0 ? `${avgUptime.toFixed(1)}%` : '—'}
                subtitle="Fleet Reliability"
                icon={CheckCircle2}
              />
              <StatCard
                label="Polling Cycle"
                value="30s"
                subtitle="Real-time ICMP Pings"
                icon={Clock}
              />
            </div>

            {/* Router Node Cards Grid with Uptime Timeline Strips */}
            <div className="shrink-0">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider font-mono">Access Point Fleet</span>
                <span className="text-[10.5px] font-mono text-zinc-500">{routers.length} Nodes</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                {routers.map((router, i) => (
                  <RouterCard
                    key={router.id}
                    router={router}
                    color={ROUTER_COLORS[i % ROUTER_COLORS.length]}
                    onCopyIp={handleCopyIp}
                  />
                ))}
              </div>
            </div>

            {/* Latency History Chart */}
            <div className="surface-card p-3 sm:p-3.5 flex flex-col min-h-[300px] md:min-h-0 md:flex-1 animate-fade-in">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2 shrink-0">
                <div>
                  <h2 className="text-xs font-semibold text-zinc-200">Latency History</h2>
                  <p className="text-[10.5px] text-zinc-500 font-mono mt-0.5">
                    ICMP ping response times in milliseconds
                  </p>
                </div>

                {/* Time Range Selector */}
                <div className="flex items-center gap-1 bg-zinc-900/80 border border-white/[0.08] p-0.5 rounded self-start sm:self-auto">
                  {(['1h', '6h', '24h'] as TimeRange[]).map(r => (
                    <button
                      key={r}
                      onClick={() => setTimeRange(r)}
                      className={`btn-interactive px-2 py-0.5 rounded text-[11px] font-mono font-medium cursor-pointer ${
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
                <div className="text-center py-16 text-xs text-zinc-500 font-mono">
                  Accumulating latency telemetry...
                </div>
              ) : (
                <div className="w-full flex-1 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                      <defs>
                        {routers.map((r, i) => (
                          <linearGradient key={r.id} id={`grad-${i}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={ROUTER_COLORS[i % ROUTER_COLORS.length]} stopOpacity={0.15} />
                            <stop offset="95%" stopColor={ROUTER_COLORS[i % ROUTER_COLORS.length]} stopOpacity={0} />
                          </linearGradient>
                        ))}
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
                        tickFormatter={v => `${v}ms`}
                      />
                      <Tooltip content={<CustomTooltip />} />
                      <Legend
                        formatter={value => {
                          const r = routers.find(r => r.id === value);
                          return (
                            <span className="text-[10.5px] text-zinc-400 font-medium mr-2.5">
                              {r?.label ?? value}
                            </span>
                          );
                        }}
                      />
                      {routers.map((r, i) => (
                        <Area
                          key={r.id}
                          type="monotone"
                          dataKey={r.id}
                          name={r.label}
                          stroke={ROUTER_COLORS[i % ROUTER_COLORS.length]}
                          strokeWidth={1.5}
                          fill={`url(#grad-${i})`}
                          dot={false}
                          connectNulls={false}
                        />
                      ))}
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
