'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Filter, Download } from 'lucide-react';
import { formatDuration, intervalToDuration } from 'date-fns';
import { formatIST } from '@/lib/time';

type Outage = {
  id: string;
  router_id: string;
  router_label: string;
  router_ip: string;
  started_at: string;
  ended_at: string | null;
  note: string;
  duration_seconds: number;
};

type Router = {
  id: string;
  label: string;
};

function formatDur(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const dur = intervalToDuration({ start: 0, end: seconds * 1000 });
  return formatDuration(dur, { format: ['hours', 'minutes', 'seconds'], zero: false });
}

const ROUTER_COLORS: Record<string, string> = {};
const PALETTE = ['#2df4ff', '#7c3aed', '#22c55e', '#f59e0b'];

function routerColor(id: string, routers: Router[]): string {
  if (!ROUTER_COLORS[id]) {
    const idx = routers.findIndex(r => r.id === id);
    ROUTER_COLORS[id] = PALETTE[idx % PALETTE.length] ?? '#71717a';
  }
  return ROUTER_COLORS[id];
}

function exportCSV(outages: Outage[]) {
  const header = 'Router,IP,Started At (IST),Ended At (IST),Duration (s),Status\n';
  const rows = outages.map(o =>
    [
      `"${o.router_label}"`,
      o.router_ip,
      formatIST(o.started_at, 'yyyy-MM-dd HH:mm:ss'),
      o.ended_at ? formatIST(o.ended_at, 'yyyy-MM-dd HH:mm:ss') : 'Ongoing',
      o.duration_seconds,
      o.ended_at ? 'Resolved' : 'Active',
    ].join(',')
  );
  const blob = new Blob([header + rows.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `outages-${formatIST(new Date(), 'yyyy-MM-dd')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function LogsPage() {
  const [outages, setOutages] = useState<Outage[]>([]);
  const [routers, setRouters] = useState<Router[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterRouter, setFilterRouter] = useState<string>('all');

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [outagesRes, routersRes] = await Promise.all([
          fetch('/api/outages'),
          fetch('/api/routers'),
        ]);
        const outagesData = await outagesRes.json();
        const routersData = await routersRes.json();
        setOutages(Array.isArray(outagesData) ? outagesData : []);
        setRouters(Array.isArray(routersData) ? routersData : []);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
    const iv = setInterval(fetchData, 30_000);
    return () => clearInterval(iv);
  }, []);

  const filtered = filterRouter === 'all'
    ? outages
    : outages.filter(o => o.router_id === filterRouter);

  const active = outages.filter(o => !o.ended_at);
  const resolved = outages.filter(o => !!o.ended_at);
  const longestOutage = outages.reduce((max, o) => Math.max(max, o.duration_seconds), 0);

  return (
    <div style={{ padding: '32px', maxWidth: '1100px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '28px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, letterSpacing: '-0.04em', color: '#fafafa', marginBottom: '4px' }}>
            Outage Log
          </h1>
          <p style={{ color: '#52525b', fontSize: '13px' }}>
            Complete history of router downtime events
          </p>
        </div>
        {outages.length > 0 && (
          <button
            onClick={() => exportCSV(filtered)}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '8px 14px', background: 'rgba(45,244,255,0.08)',
              border: '1px solid rgba(45,244,255,0.2)', borderRadius: '8px',
              color: '#2df4ff', fontSize: '12px', cursor: 'pointer', fontWeight: 600,
            }}
          >
            <Download size={12} /> Export CSV
          </button>
        )}
      </div>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '24px' }}>
        {[
          { label: 'Active Outages', value: active.length, color: active.length > 0 ? '#ef4444' : '#22c55e' },
          { label: 'Resolved Total', value: resolved.length, color: '#2df4ff' },
          { label: 'Longest Outage', value: longestOutage > 0 ? formatDur(longestOutage) : '—', color: '#f59e0b' },
        ].map(({ label, value, color }) => (
          <div key={label} className="glass-card" style={{ padding: '16px 20px' }}>
            <p style={{ fontSize: '11px', color: '#52525b', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>{label}</p>
            <p style={{ fontSize: '24px', fontWeight: 800, color, letterSpacing: '-0.03em' }}>{value}</p>
          </div>
        ))}
      </div>

      {/* Active outage alert banner */}
      {active.length > 0 && (
        <div style={{
          background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)',
          borderRadius: '10px', padding: '14px 18px', marginBottom: '20px',
          display: 'flex', alignItems: 'center', gap: '10px',
        }}>
          <AlertCircle size={16} style={{ color: '#ef4444', flexShrink: 0 }} />
          <p style={{ fontSize: '13px', color: '#fca5a5', fontWeight: 500 }}>
            {active.length} router{active.length > 1 ? 's' : ''} currently offline:{' '}
            {active.map(o => o.router_label).join(', ')}
          </p>
        </div>
      )}

      {/* Filter */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
        <Filter size={13} style={{ color: '#52525b' }} />
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
          <button
            onClick={() => setFilterRouter('all')}
            style={{
              padding: '5px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 600,
              cursor: 'pointer', border: 'none', transition: 'all 0.15s ease',
              background: filterRouter === 'all' ? 'rgba(45,244,255,0.12)' : 'rgba(255,255,255,0.05)',
              color: filterRouter === 'all' ? '#2df4ff' : '#71717a',
            }}
          >
            All Routers
          </button>
          {routers.map(r => (
            <button
              key={r.id}
              onClick={() => setFilterRouter(r.id)}
              style={{
                padding: '5px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 600,
                cursor: 'pointer', border: 'none', transition: 'all 0.15s ease',
                background: filterRouter === r.id ? 'rgba(45,244,255,0.12)' : 'rgba(255,255,255,0.05)',
                color: filterRouter === r.id ? '#2df4ff' : '#71717a',
              }}
            >
              {r.label.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* Timeline */}
      <div className="glass-card" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '60px', textAlign: 'center', color: '#52525b' }}>Loading logs...</div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: '60px', textAlign: 'center' }}>
            <CheckCircle2 size={36} style={{ color: '#22c55e', margin: '0 auto 12px', display: 'block', opacity: 0.5 }} />
            <p style={{ color: '#52525b', fontSize: '13px' }}>
              {outages.length === 0
                ? 'No outages recorded — your network is rock solid! 🎉'
                : 'No outages for this router.'}
            </p>
          </div>
        ) : (
          <div style={{ position: 'relative' }}>
            {/* Timeline line */}
            <div style={{
              position: 'absolute', left: '37px', top: 0, bottom: 0,
              width: '1px', background: 'rgba(255,255,255,0.06)',
            }} />
            {filtered.map((outage, i) => {
              const isActive = !outage.ended_at;
              const color = routerColor(outage.router_id, routers);
              return (
                <div
                  key={`${outage.id || outage.router_id}-${i}`}
                  style={{
                    display: 'flex', gap: '20px', padding: '18px 20px',
                    borderBottom: i < filtered.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none',
                    transition: 'background 0.15s ease', position: 'relative',
                  }}
                  onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.02)'}
                  onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}
                >
                  {/* Status icon */}
                  <div style={{ flexShrink: 0, zIndex: 1, marginTop: '2px' }}>
                    {isActive ? (
                      <span
                        className="pulse-red"
                        style={{
                          width: '14px', height: '14px', borderRadius: '50%',
                          background: '#ef4444', display: 'block',
                          border: '2px solid #09090b',
                        }}
                      />
                    ) : (
                      <div style={{
                        width: '14px', height: '14px', borderRadius: '50%',
                        background: '#27272a', border: '2px solid #3f3f46',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}>
                        <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#52525b' }} />
                      </div>
                    )}
                  </div>

                  {/* Content */}
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px', flexWrap: 'wrap' }}>
                      {/* Router badge */}
                      <span style={{
                        padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 700,
                        background: `${color}18`, border: `1px solid ${color}30`, color,
                      }}>
                        {outage.router_label}
                      </span>
                      {/* Status badge */}
                      <span style={{
                        padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 600,
                        background: isActive ? 'rgba(239,68,68,0.1)' : 'rgba(63,63,70,0.5)',
                        border: isActive ? '1px solid rgba(239,68,68,0.3)' : '1px solid rgba(63,63,70,0.5)',
                        color: isActive ? '#fca5a5' : '#71717a',
                      }}>
                        {isActive ? '⚠ ONGOING' : '✓ Resolved'}
                      </span>
                      {/* Duration */}
                      <span style={{ fontSize: '12px', color: '#52525b', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={11} /> {formatDur(outage.duration_seconds)}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                      <div>
                        <p style={{ fontSize: '10px', color: '#3f3f46', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '1px' }}>Started (IST)</p>
                        <p style={{ fontSize: '12px', color: '#a1a1aa', fontFamily: 'monospace' }}>
                          {formatIST(outage.started_at, 'MMM d, yyyy HH:mm:ss')}
                        </p>
                      </div>
                      {outage.ended_at && (
                        <div>
                          <p style={{ fontSize: '10px', color: '#3f3f46', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '1px' }}>Recovered (IST)</p>
                          <p style={{ fontSize: '12px', color: '#a1a1aa', fontFamily: 'monospace' }}>
                            {formatIST(outage.ended_at, 'MMM d, yyyy HH:mm:ss')}
                          </p>
                        </div>
                      )}
                      <div>
                        <p style={{ fontSize: '10px', color: '#3f3f46', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '1px' }}>IP</p>
                        <p style={{ fontSize: '12px', color: '#71717a', fontFamily: 'monospace' }}>{outage.router_ip}</p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
