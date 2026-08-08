'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { Gauge, ArrowDown, ArrowUp, Activity, Server } from 'lucide-react';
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

function speedColor(mbps: number) {
  if (mbps >= 50) return '#22c55e';
  if (mbps >= 10) return '#f59e0b';
  return '#ef4444';
}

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
          <span style={{ color: '#fafafa', fontWeight: 600 }}>{p.value != null ? `${p.value.toFixed(1)} Mbps` : '—'}</span>
        </div>
      ))}
    </div>
  );
}

type TimeRange = '24h' | '7d' | '30d';

export default function SpeedPage() {
  const [results, setResults] = useState<SpeedResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<TimeRange>('7d');
  const [running, setRunning] = useState(false);
  const [runMsg, setRunMsg] = useState<string | null>(null);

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
    setLoading(true);
    fetchResults();
  }, [fetchResults]);

  async function triggerSpeedTest() {
    setRunning(true);
    setRunMsg(null);
    try {
      const res = await fetch('/api/speed', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setRunMsg(`✓ Done: ↓${data.download_mbps} Mbps  ↑${data.upload_mbps} Mbps  ${data.ping_ms.toFixed(0)}ms`);
        await fetchResults();
      } else {
        setRunMsg(`✗ ${data.error}`);
      }
    } catch (e) {
      setRunMsg('✗ Request failed');
    } finally {
      setRunning(false);
      setTimeout(() => setRunMsg(null), 8000);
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
    <div style={{ padding: '32px', maxWidth: '1100px' }}>
      {/* Header */}
      <div style={{ marginBottom: '28px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, letterSpacing: '-0.04em', color: '#fafafa', marginBottom: '4px' }}>
            Speed Tests
          </h1>
          <p style={{ color: '#52525b', fontSize: '13px' }}>
            ISP performance over time — runs every 2 hours
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
          <button
            onClick={triggerSpeedTest}
            disabled={running}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '9px 16px', borderRadius: '8px', fontSize: '13px', fontWeight: 700,
              cursor: running ? 'not-allowed' : 'pointer', transition: 'all 0.15s ease',
              background: running ? 'rgba(45,244,255,0.05)' : 'rgba(45,244,255,0.12)',
              color: running ? '#52525b' : '#2df4ff',
              border: '1px solid rgba(45,244,255,0.2)',
            } as React.CSSProperties}
          >
            <Gauge size={14} style={{ animation: running ? 'spin 1s linear infinite' : 'none' }} />
            {running ? 'Running…' : 'Run Now'}
          </button>
          {runMsg && (
            <p style={{ fontSize: '12px', color: runMsg.startsWith('✓') ? '#22c55e' : '#ef4444' }}>
              {runMsg}
            </p>
          )}
        </div>
      </div>

      {/* Latest result hero */}
      {latest && (
        <div className="gradient-border" style={{ borderRadius: '12px', padding: '24px', marginBottom: '24px' }}>
          <p style={{ fontSize: '11px', color: '#71717a', fontWeight: 500, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '16px' }}>
            Latest Result — {formatDistanceIST(latest.timestamp)} · via {latest.server_name}
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
            {[
              { icon: ArrowDown, label: 'Download', value: `${latest.download_mbps.toFixed(1)}`, unit: 'Mbps', color: speedColor(latest.download_mbps) },
              { icon: ArrowUp, label: 'Upload', value: `${latest.upload_mbps.toFixed(1)}`, unit: 'Mbps', color: speedColor(latest.upload_mbps) },
              { icon: Activity, label: 'Ping', value: `${latest.ping_ms.toFixed(1)}`, unit: 'ms', color: latest.ping_ms < 20 ? '#22c55e' : latest.ping_ms < 50 ? '#f59e0b' : '#ef4444' },
              { icon: Gauge, label: 'Jitter', value: `${latest.jitter_ms.toFixed(1)}`, unit: 'ms', color: latest.jitter_ms < 5 ? '#22c55e' : '#f59e0b' },
            ].map(({ icon: Icon, label, value, unit, color }) => (
              <div key={label} style={{ textAlign: 'center' }}>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '8px' }}>
                  <Icon size={16} style={{ color }} />
                </div>
                <p style={{ fontSize: '11px', color: '#52525b', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '2px' }}>{label}</p>
                <p style={{ fontSize: '28px', fontWeight: 800, color, letterSpacing: '-0.04em', lineHeight: 1 }}>{value}</p>
                <p style={{ fontSize: '12px', color: '#52525b' }}>{unit}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Averages */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '24px' }}>
        {[
          { label: `Avg Download (${timeRange})`, value: avgDown > 0 ? `${avgDown.toFixed(1)} Mbps` : '—', color: speedColor(avgDown) },
          { label: `Avg Upload (${timeRange})`, value: avgUp > 0 ? `${avgUp.toFixed(1)} Mbps` : '—', color: speedColor(avgUp) },
          { label: `Avg Ping (${timeRange})`, value: avgPing > 0 ? `${avgPing.toFixed(1)}ms` : '—', color: avgPing < 20 ? '#22c55e' : '#f59e0b' },
        ].map(({ label, value, color }) => (
          <div key={label} className="glass-card" style={{ padding: '16px 20px' }}>
            <p style={{ fontSize: '11px', color: '#52525b', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>{label}</p>
            <p style={{ fontSize: '22px', fontWeight: 800, color, letterSpacing: '-0.03em' }}>{value}</p>
          </div>
        ))}
      </div>

      {/* Chart */}
      <div className="glass-card" style={{ padding: '24px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <div>
            <h2 style={{ fontSize: '15px', fontWeight: 700, color: '#e4e4e7' }}>Speed Over Time</h2>
            <p style={{ fontSize: '12px', color: '#52525b' }}>Download & upload history</p>
          </div>
          <div style={{ display: 'flex', gap: '4px' }}>
            {(['24h', '7d', '30d'] as TimeRange[]).map(r => (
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

        {loading ? (
          <div style={{ textAlign: 'center', color: '#52525b', padding: '40px' }}>Loading...</div>
        ) : chartData.length === 0 ? (
          <div style={{ textAlign: 'center', color: '#3f3f46', padding: '60px' }}>
            <Server size={32} style={{ color: '#27272a', margin: '0 auto 12px', display: 'block' }} />
            <p style={{ fontSize: '13px' }}>No speed test results yet — first test runs 30 seconds after worker starts.</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
              <defs>
                <linearGradient id="grad-down" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2df4ff" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#2df4ff" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="grad-up" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#7c3aed" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
              <XAxis dataKey="time" tick={{ fill: '#52525b', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#52525b', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `${v}M`} />
              <Tooltip content={<CustomTooltip />} />
              <Legend formatter={v => <span style={{ color: '#a1a1aa', fontSize: 12 }}>{v}</span>} />
              <Area type="monotone" dataKey="Download" stroke="#2df4ff" strokeWidth={2} fill="url(#grad-down)" dot={false} />
              <Area type="monotone" dataKey="Upload" stroke="#7c3aed" strokeWidth={2} fill="url(#grad-up)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Results table */}
      {results.length > 0 && (
        <div className="glass-card" style={{ overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                {['Time', 'Download', 'Upload', 'Ping', 'Jitter', 'Server'].map(h => (
                  <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: '11px', fontWeight: 600, color: '#52525b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...results].reverse().slice(0, 50).map(r => (
                <tr
                  key={r.id}
                  style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', transition: 'background 0.15s ease' }}
                  onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.025)'}
                  onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}
                >
                  <td style={{ padding: '11px 16px', fontSize: '12px', color: '#71717a' }}>
                    {formatIST(r.timestamp, 'MMM d, HH:mm')}
                  </td>
                  <td style={{ padding: '11px 16px', fontSize: '13px', fontWeight: 700, color: speedColor(r.download_mbps) }}>
                    ↓ {r.download_mbps.toFixed(1)} Mbps
                  </td>
                  <td style={{ padding: '11px 16px', fontSize: '13px', fontWeight: 700, color: speedColor(r.upload_mbps) }}>
                    ↑ {r.upload_mbps.toFixed(1)} Mbps
                  </td>
                  <td style={{ padding: '11px 16px', fontSize: '13px', color: '#a1a1aa' }}>{r.ping_ms.toFixed(1)}ms</td>
                  <td style={{ padding: '11px 16px', fontSize: '13px', color: '#71717a' }}>{r.jitter_ms.toFixed(1)}ms</td>
                  <td style={{ padding: '11px 16px', fontSize: '12px', color: '#52525b' }}>{r.server_name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
