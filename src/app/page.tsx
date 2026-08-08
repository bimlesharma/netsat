'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { Wifi, WifiOff, Clock, TrendingUp, Server, Zap, RefreshCw } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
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

// ─── Helpers ───────────────────────────────────────────────────────────────

const ROUTER_COLORS = ['#2df4ff', '#7c3aed', '#22c55e', '#f59e0b'];

function latencyColor(ms: number) {
  if (ms < 10) return '#22c55e';
  if (ms < 50) return '#f59e0b';
  return '#ef4444';
}

// ─── Sub-components ────────────────────────────────────────────────────────

function RouterCard({ router, color }: { router: Router; color: string }) {
  const online = router.is_online === 1;
  const uptime = router.uptime_24h != null ? router.uptime_24h : null;

  return (
    <div
      className="glass-card"
      style={{
        padding: '20px',
        position: 'relative',
        overflow: 'hidden',
        transition: 'transform 0.2s ease, box-shadow 0.2s ease',
      }}
      onMouseEnter={e => {
        (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)';
        (e.currentTarget as HTMLElement).style.boxShadow = `0 8px 30px rgba(0,0,0,0.4)`;
      }}
      onMouseLeave={e => {
        (e.currentTarget as HTMLElement).style.transform = 'translateY(0)';
        (e.currentTarget as HTMLElement).style.boxShadow = 'none';
      }}
    >
      {/* Colored top accent bar */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '2px', background: color, opacity: 0.8 }} />

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '12px' }}>
        <div>
          <p style={{ fontSize: '12px', color: '#71717a', fontWeight: 500, marginBottom: '2px' }}>{router.ip}</p>
          <p style={{ fontSize: '14px', fontWeight: 600, color: '#e4e4e7', lineHeight: 1.2 }}>{router.label}</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span
            className={online ? 'pulse-green' : 'pulse-red'}
            style={{
              width: '8px', height: '8px', borderRadius: '50%',
              background: online ? '#22c55e' : '#ef4444',
              display: 'inline-block', flexShrink: 0,
            }}
          />
          {online
            ? <Wifi size={14} style={{ color: '#22c55e' }} />
            : <WifiOff size={14} style={{ color: '#ef4444' }} />}
        </div>
      </div>

      {/* Status */}
      <div style={{ marginBottom: '16px' }}>
        <span style={{
          fontSize: '22px', fontWeight: 800, letterSpacing: '-0.03em',
          color: online ? '#22c55e' : '#ef4444',
          filter: `drop-shadow(0 0 8px ${online ? 'rgba(34,197,94,0.5)' : 'rgba(239,68,68,0.5)'})`,
        }}>
          {online ? 'Online' : 'Offline'}
        </span>
      </div>

      {/* Stats row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
        <div style={{ padding: '8px 10px', background: 'rgba(255,255,255,0.03)', borderRadius: '6px' }}>
          <p style={{ fontSize: '10px', color: '#52525b', marginBottom: '2px', fontWeight: 500 }}>LATENCY</p>
          <p style={{ fontSize: '14px', fontWeight: 700, color: online ? latencyColor(router.latency_ms) : '#52525b' }}>
            {online ? `${Math.round(router.latency_ms)}ms` : '—'}
          </p>
        </div>
        <div style={{ padding: '8px 10px', background: 'rgba(255,255,255,0.03)', borderRadius: '6px' }}>
          <p style={{ fontSize: '10px', color: '#52525b', marginBottom: '2px', fontWeight: 500 }}>UPTIME 24H</p>
          <p style={{ fontSize: '14px', fontWeight: 700, color: uptime != null ? (uptime >= 99 ? '#22c55e' : uptime >= 90 ? '#f59e0b' : '#ef4444') : '#52525b' }}>
            {uptime != null ? `${uptime}%` : '—'}
          </p>
        </div>
      </div>

      {/* Last seen */}
      <p style={{ fontSize: '11px', color: '#3f3f46', marginTop: '10px', display: 'flex', alignItems: 'center', gap: '4px' }}>
        <Clock size={10} />
        {router.last_seen
          ? formatDistanceIST(router.last_seen)
          : 'Never'}
      </p>
    </div>
  );
}

// ─── Custom Tooltip ────────────────────────────────────────────────────────

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: '#18181b', border: '1px solid rgba(255,255,255,0.1)',
      borderRadius: '8px', padding: '10px 14px', fontSize: '12px',
    }}>
      <p style={{ color: '#71717a', marginBottom: '6px' }}>{label}</p>
      {payload.map(p => (
        <div key={p.name} style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '2px' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '2px', background: p.color, display: 'inline-block' }} />
          <span style={{ color: '#a1a1aa' }}>{p.name}:</span>
          <span style={{ color: '#fafafa', fontWeight: 600 }}>{p.value != null ? `${p.value}ms` : '—'}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────

type TimeRange = '1h' | '6h' | '24h';

export default function Overview() {
  const [routers, setRouters] = useState<Router[]>([]);
  const [chartData, setChartData] = useState<ChartPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<TimeRange>('6h');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      const [routersRes, historyRes] = await Promise.all([
        fetch('/api/routers'),
        fetch('/api/ping_history'),
      ]);
      const routersData: Router[] = await routersRes.json();
      const history: (PingLog & { router_id: string })[] = await historyRes.json();

      setRouters(Array.isArray(routersData) ? routersData : []);

      // Build chart — bucket by 5-minute intervals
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
    }
  }, [timeRange]);

  useEffect(() => {
    setLoading(true);
    fetchAll();
    const iv = setInterval(fetchAll, 30_000);
    return () => clearInterval(iv);
  }, [fetchAll]);

  const onlineCount = routers.filter(r => r.is_online === 1).length;
  const avgLatency = routers.filter(r => r.is_online === 1 && r.latency_ms > 0)
    .reduce((s, r, _, a) => s + r.latency_ms / a.length, 0);
  const avgUptime = routers.filter(r => r.uptime_24h != null)
    .reduce((s, r, _, a) => s + (r.uptime_24h! / a.length), 0);

  return (
    <div style={{ padding: '32px', maxWidth: '1200px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '32px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, letterSpacing: '-0.04em', color: '#fafafa', marginBottom: '4px' }}>
            Network Overview
          </h1>
          <p style={{ color: '#52525b', fontSize: '13px' }}>
            {lastUpdated ? `Last updated ${formatDistanceToNow(lastUpdated)} ago (IST)` : 'Loading...'}
          </p>
        </div>
        <button
          onClick={fetchAll}
          style={{
            display: 'flex', alignItems: 'center', gap: '6px',
            padding: '8px 14px', background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.08)', borderRadius: '8px',
            color: '#71717a', fontSize: '12px', cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = '#fafafa'; (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.08)'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = '#71717a'; (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.05)'; }}
        >
          <RefreshCw size={12} /> Refresh
        </button>
      </div>

      {loading ? (
        <div style={{ color: '#52525b', fontSize: '14px', padding: '60px 0', textAlign: 'center' }}>
          <div style={{ width: '24px', height: '24px', border: '2px solid rgba(45,244,255,0.3)', borderTopColor: '#2df4ff', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 12px' }} />
          Loading network data...
        </div>
      ) : (
        <>
          {/* Summary stats */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '24px' }}>
            {[
              { icon: Server, label: 'Routers Online', value: `${onlineCount} / ${routers.length}`, color: onlineCount === routers.length ? '#22c55e' : '#ef4444' },
              { icon: Zap, label: 'Avg Latency', value: avgLatency > 0 ? `${Math.round(avgLatency)}ms` : '—', color: latencyColor(avgLatency) },
              { icon: TrendingUp, label: 'Avg Uptime 24h', value: avgUptime > 0 ? `${avgUptime.toFixed(1)}%` : '—', color: avgUptime >= 99 ? '#22c55e' : '#f59e0b' },
            ].map(({ icon: Icon, label, value, color }) => (
              <div key={label} className="glass-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ padding: '10px', background: `${color}18`, borderRadius: '10px' }}>
                  <Icon size={18} style={{ color }} />
                </div>
                <div>
                  <p style={{ fontSize: '11px', color: '#52525b', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</p>
                  <p style={{ fontSize: '20px', fontWeight: 800, color, letterSpacing: '-0.03em' }}>{value}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Router cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '28px' }}>
            {routers.map((router, i) => (
              <RouterCard key={router.id} router={router} color={ROUTER_COLORS[i % ROUTER_COLORS.length]} />
            ))}
          </div>

          {/* Latency chart */}
          <div className="glass-card" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
              <div>
                <h2 style={{ fontSize: '15px', fontWeight: 700, color: '#e4e4e7' }}>Latency History</h2>
                <p style={{ fontSize: '12px', color: '#52525b' }}>Average response time per router</p>
              </div>
              <div style={{ display: 'flex', gap: '4px' }}>
                {(['1h', '6h', '24h'] as TimeRange[]).map(r => (
                  <button
                    key={r}
                    onClick={() => setTimeRange(r)}
                    style={{
                      padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: 600,
                      cursor: 'pointer', border: 'none', transition: 'all 0.15s ease',
                      background: timeRange === r ? 'rgba(45,244,255,0.15)' : 'rgba(255,255,255,0.05)',
                      color: timeRange === r ? '#2df4ff' : '#52525b',
                    }}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {chartData.length === 0 ? (
              <div style={{ textAlign: 'center', color: '#3f3f46', padding: '40px', fontSize: '13px' }}>
                No data yet — ping history will appear here as data accumulates.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
                  <defs>
                    {routers.map((r, i) => (
                      <linearGradient key={r.id} id={`grad-${i}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={ROUTER_COLORS[i % ROUTER_COLORS.length]} stopOpacity={0.25} />
                        <stop offset="95%" stopColor={ROUTER_COLORS[i % ROUTER_COLORS.length]} stopOpacity={0} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
                  <XAxis dataKey="time" tick={{ fill: '#52525b', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#52525b', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `${v}ms`} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend
                    formatter={value => {
                      const r = routers.find(r => r.id === value);
                      return <span style={{ color: '#a1a1aa', fontSize: 12 }}>{r?.label ?? value}</span>;
                    }}
                  />
                  {routers.map((r, i) => (
                    <Area
                      key={r.id}
                      type="monotone"
                      dataKey={r.id}
                      name={r.id}
                      stroke={ROUTER_COLORS[i % ROUTER_COLORS.length]}
                      strokeWidth={2}
                      fill={`url(#grad-${i})`}
                      dot={false}
                      connectNulls={false}
                    />
                  ))}
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </>
      )}

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
