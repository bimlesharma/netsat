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
import { Wifi, WifiOff, Clock, TrendingUp, Server, Zap, Globe } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { Badge } from '@/components/ui/badge';
import { StatCardSkeleton, ChartSkeleton } from '@/components/ui/skeleton';
import { formatIST, formatDistanceIST, parseUtcDate } from '@/lib/time';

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

const ROUTER_COLORS = ['#2df4ff', '#a855f7', '#10b981', '#f59e0b'];

function latencyColor(ms: number) {
  if (ms < 10) return '#10b981';
  if (ms < 50) return '#f59e0b';
  return '#f43f5e';
}

// ─── Router Card Component ─────────────────────────────────────────────────

function RouterCard({ router, color }: { router: Router; color: string }) {
  const online = router.is_online === 1;
  const uptime = router.uptime_24h != null ? router.uptime_24h : null;

  return (
    <div className="glass-card glass-card-hover p-5 relative overflow-hidden flex flex-col justify-between">
      {/* Top accent glow line */}
      <div
        className="absolute top-0 left-0 right-0 h-[2px]"
        style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }}
      />

      <div>
        {/* Card Header */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="min-w-0">
            <span className="font-mono text-xs text-muted-foreground font-medium block">
              {router.ip}
            </span>
            <h3 className="text-sm font-bold text-foreground truncate mt-0.5" title={router.label}>
              {router.label}
            </h3>
          </div>
          <Badge variant={online ? 'online' : 'offline'} dot>
            {online ? 'Online' : 'Offline'}
          </Badge>
        </div>

        {/* Hero Latency / Status */}
        <div className="my-4">
          <div className="flex items-baseline gap-1.5">
            <span
              className="text-3xl font-black tracking-tight"
              style={{ color: online ? latencyColor(router.latency_ms) : '#71717a' }}
            >
              {online ? `${Math.round(router.latency_ms)}` : '—'}
            </span>
            {online && <span className="text-xs font-semibold text-muted-foreground">ms latency</span>}
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)]">
          <div>
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              24H Uptime
            </p>
            <p
              className="text-sm font-bold mt-0.5"
              style={{
                color: uptime != null ? (uptime >= 99 ? '#10b981' : uptime >= 90 ? '#f59e0b' : '#f43f5e') : '#71717a',
              }}
            >
              {uptime != null ? `${uptime}%` : '—'}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              Health
            </p>
            <p className="text-sm font-bold text-foreground mt-0.5">
              {online ? 'Optimal' : 'Unreachable'}
            </p>
          </div>
        </div>
      </div>

      {/* Footer Last Seen */}
      <div className="mt-4 pt-3 border-t border-[rgba(255,255,255,0.05)] flex items-center justify-between text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5 truncate">
          <Clock size={11} className="shrink-0" />
          {router.last_seen ? formatDistanceIST(router.last_seen) : 'Never'}
        </span>
        <a
          href={`http://${router.ip}`}
          target="_blank"
          rel="noreferrer"
          className="text-primary hover:underline font-medium text-[11px] shrink-0"
        >
          Admin &rarr;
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
    <div className="glass-card p-3 rounded-xl border border-[rgba(255,255,255,0.12)] text-xs shadow-2xl">
      <p className="text-[#a1a1aa] font-semibold mb-2 font-mono">{label} IST</p>
      <div className="space-y-1">
        {payload.map(p => (
          <div key={p.name} className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: p.color }}
              />
              <span className="text-[#d4d4d8]">{p.name}:</span>
            </div>
            <span className="font-bold text-foreground font-mono">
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
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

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

      // Build chart points in IST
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
      setLastUpdated(new Date());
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

  const onlineCount = routers.filter(r => r.is_online === 1).length;
  const avgLatency =
    routers.filter(r => r.is_online === 1 && r.latency_ms > 0).reduce((s, r, _, a) => s + r.latency_ms / a.length, 0);
  const avgUptime =
    routers.filter(r => r.uptime_24h != null).reduce((s, r, _, a) => s + r.uptime_24h! / a.length, 0);

  return (
    <div>
      <PageHeader
        title="Network Overview"
        subtitle="Live telemetry and health status across all 4 routers"
        icon={Globe}
        lastUpdated={lastUpdated}
        onRefresh={fetchAll}
        isRefreshing={isRefreshing}
      />

      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
          <ChartSkeleton />
        </div>
      ) : (
        <>
          {/* Top KPI Metrics Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <StatCard
              label="Routers Online"
              value={`${onlineCount} / ${routers.length}`}
              subtitle={onlineCount === routers.length ? 'All systems operational' : 'Network degraded'}
              icon={Server}
              color={onlineCount === routers.length ? '#10b981' : '#f43f5e'}
              badge={
                <Badge variant={onlineCount === routers.length ? 'online' : 'offline'} dot>
                  {onlineCount === routers.length ? 'Healthy' : 'Degraded'}
                </Badge>
              }
            />
            <StatCard
              label="Average Latency"
              value={avgLatency > 0 ? `${Math.round(avgLatency)} ms` : '—'}
              subtitle="Response time to local gateway"
              icon={Zap}
              color={latencyColor(avgLatency)}
            />
            <StatCard
              label="Mesh Uptime (24H)"
              value={avgUptime > 0 ? `${avgUptime.toFixed(1)}%` : '—'}
              subtitle="Rolling 24-hour availability"
              icon={TrendingUp}
              color={avgUptime >= 99 ? '#10b981' : '#f59e0b'}
            />
          </div>

          {/* Router Grid */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-foreground">Access Points & Routers</h2>
              <span className="text-xs text-muted-foreground">4 Monitored Nodes</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {routers.map((router, i) => (
                <RouterCard
                  key={router.id}
                  router={router}
                  color={ROUTER_COLORS[i % ROUTER_COLORS.length]}
                />
              ))}
            </div>
          </div>

          {/* Latency History Chart */}
          <div className="glass-card p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-base font-bold text-foreground">Latency History</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  ICMP ping response time per router (in IST)
                </p>
              </div>

              {/* Time Range Selector */}
              <div className="flex items-center gap-1 bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] p-1 rounded-xl self-start sm:self-auto">
                {(['1h', '6h', '24h'] as TimeRange[]).map(r => (
                  <button
                    key={r}
                    onClick={() => setTimeRange(r)}
                    className={`btn-interactive px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      timeRange === r
                        ? 'bg-[rgba(45,244,255,0.15)] text-primary shadow-sm'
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
                Accumulating latency telemetry... Data will appear shortly.
              </div>
            ) : (
              <div className="w-full h-72 sm:h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      {routers.map((r, i) => (
                        <linearGradient key={r.id} id={`grad-${i}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={ROUTER_COLORS[i % ROUTER_COLORS.length]} stopOpacity={0.25} />
                          <stop offset="95%" stopColor={ROUTER_COLORS[i % ROUTER_COLORS.length]} stopOpacity={0} />
                        </linearGradient>
                      ))}
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
                    <XAxis
                      dataKey="time"
                      tick={{ fill: '#71717a', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#71717a', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={v => `${v}ms`}
                    />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend
                      formatter={value => {
                        const r = routers.find(r => r.id === value);
                        return (
                          <span className="text-xs text-[#a1a1aa] font-medium mr-3">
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
                        strokeWidth={2}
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
  );
}
