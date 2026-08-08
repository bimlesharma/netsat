'use client';

import { useEffect, useState, useMemo } from 'react';
import { Search, Cpu, Circle } from 'lucide-react';
import { formatDistanceIST, isRecentlyActive, parseUtcDate } from '@/lib/time';

type Device = {
  mac: string;
  ip: string;
  hostname: string;
  vendor: string;
  label: string;
  first_seen: string;
  last_seen: string;
};

export default function DevicesPage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'last_seen' | 'ip' | 'mac'>('last_seen');

  useEffect(() => {
    const fetchDevices = async () => {
      try {
        const res = await fetch('/api/devices');
        const data = await res.json();
        setDevices(Array.isArray(data) ? data : []);
      } catch (e) {
        console.error('Failed to fetch devices:', e);
      } finally {
        setLoading(false);
      }
    };
    fetchDevices();
    const iv = setInterval(fetchDevices, 30_000);
    return () => clearInterval(iv);
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return devices
      .filter(d =>
        !q ||
        d.ip.includes(q) ||
        d.mac.toLowerCase().includes(q) ||
        d.hostname.toLowerCase().includes(q) ||
        d.label.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (sortBy === 'last_seen') return parseUtcDate(b.last_seen).getTime() - parseUtcDate(a.last_seen).getTime();
        if (sortBy === 'ip') {
          const toNum = (ip: string) => ip.split('.').map(n => parseInt(n).toString().padStart(3, '0')).join('');
          return toNum(a.ip).localeCompare(toNum(b.ip));
        }
        return a.mac.localeCompare(b.mac);
      });
  }, [devices, search, sortBy]);

  const activeCount = devices.filter(d => isRecentlyActive(d.last_seen)).length;

  return (
    <div style={{ padding: '32px', maxWidth: '1100px' }}>
      {/* Header */}
      <div style={{ marginBottom: '28px' }}>
        <h1 style={{ fontSize: '26px', fontWeight: 800, letterSpacing: '-0.04em', color: '#fafafa', marginBottom: '4px' }}>
          Devices
        </h1>
        <p style={{ color: '#52525b', fontSize: '13px' }}>
          All devices seen on your network via ARP scan
        </p>
      </div>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '24px' }}>
        {[
          { label: 'Total Seen', value: devices.length, color: '#2df4ff' },
          { label: 'Active (5m)', value: activeCount, color: '#22c55e' },
          { label: 'Idle', value: devices.length - activeCount, color: '#71717a' },
        ].map(({ label, value, color }) => (
          <div key={label} className="glass-card" style={{ padding: '16px 20px' }}>
            <p style={{ fontSize: '11px', color: '#52525b', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>{label}</p>
            <p style={{ fontSize: '28px', fontWeight: 800, color, letterSpacing: '-0.04em' }}>{value}</p>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, maxWidth: '320px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#52525b', pointerEvents: 'none' }} />
          <input
            type="text"
            placeholder="Search IP, MAC, hostname..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              width: '100%', paddingLeft: '32px', paddingRight: '12px', paddingTop: '8px', paddingBottom: '8px',
              background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: '8px', color: '#fafafa', fontSize: '13px', outline: 'none',
            }}
          />
        </div>
        <div style={{ display: 'flex', gap: '4px' }}>
          {(['last_seen', 'ip', 'mac'] as const).map(s => (
            <button
              key={s}
              onClick={() => setSortBy(s)}
              style={{
                padding: '7px 12px', borderRadius: '7px', fontSize: '12px', fontWeight: 600,
                cursor: 'pointer', border: 'none', transition: 'all 0.15s ease',
                background: sortBy === s ? 'rgba(45,244,255,0.12)' : 'rgba(255,255,255,0.05)',
                color: sortBy === s ? '#2df4ff' : '#71717a',
              }}
            >
              {s === 'last_seen' ? 'Last Seen' : s.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="glass-card" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '60px', textAlign: 'center', color: '#52525b' }}>Loading devices...</div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: '60px', textAlign: 'center' }}>
            <Cpu size={32} style={{ color: '#27272a', margin: '0 auto 12px' }} />
            <p style={{ color: '#52525b', fontSize: '13px' }}>
              {search ? 'No devices match your search' : 'No devices discovered yet — ARP scan runs every 5 minutes'}
            </p>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                {['Status', 'IP Address', 'MAC Address', 'Vendor / Hostname', 'Connected AP', 'Last Seen'].map(h => (
                  <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: '11px', fontWeight: 600, color: '#52525b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((device, i) => {
                const active = isRecentlyActive(device.last_seen);
                return (
                  <tr
                    key={device.mac + i}
                    style={{
                      borderBottom: '1px solid rgba(255,255,255,0.04)',
                      transition: 'background 0.15s ease',
                    }}
                    onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.025)'}
                    onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}
                  >
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Circle
                          size={8}
                          className={active ? 'pulse-green' : ''}
                          style={{ color: active ? '#22c55e' : '#3f3f46', fill: active ? '#22c55e' : '#3f3f46' }}
                        />
                        <span style={{ fontSize: '11px', color: active ? '#22c55e' : '#52525b', fontWeight: 500 }}>
                          {active ? 'Active' : 'Idle'}
                        </span>
                      </div>
                    </td>
                    <td style={{ padding: '12px 16px', fontFamily: 'monospace', fontSize: '13px', color: '#e4e4e7', fontWeight: 600 }}>{device.ip}</td>
                    <td style={{ padding: '12px 16px', fontFamily: 'monospace', fontSize: '12px', color: '#71717a' }}>{device.mac}</td>
                    <td style={{ padding: '12px 16px', fontSize: '13px' }}>
                      <div>
                        <p style={{ color: device.vendor ? '#a1a1aa' : '#3f3f46', fontSize: '13px' }}>
                          {device.vendor || device.hostname || '—'}
                        </p>
                        {device.hostname && device.vendor && (
                          <p style={{ color: '#52525b', fontSize: '11px', marginTop: '1px' }}>{device.hostname}</p>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: '12px' }}>
                      {device.label ? (
                        <span style={{
                          padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 600,
                          background: 'rgba(45,244,255,0.08)', border: '1px solid rgba(45,244,255,0.15)',
                          color: '#2df4ff',
                        }}>
                          {device.label}
                        </span>
                      ) : (
                        <span style={{ color: '#3f3f46' }}>—</span>
                      )}
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: '12px', color: '#52525b' }}>
                      {formatDistanceIST(device.last_seen)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
