'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { Search, Cpu, Circle, Wifi, Clock, Server, UserCheck } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { Badge } from '@/components/ui/badge';
import { TableSkeleton, StatCardSkeleton } from '@/components/ui/skeleton';
import { formatDistanceIST, isRecentlyActive, parseUtcDate } from '@/lib/time';
import { useCurrentDevice } from '@/lib/current-device';

type Device = {
  mac: string;
  ip: string;
  hostname: string;
  vendor: string;
  label: string;
  first_seen: string;
  last_seen: string;
};

type DeviceHistory = {
  timestamp: string;
  mac: string;
  ip: string;
  hostname?: string;
  vendor?: string;
};

export default function DevicesPage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [history, setHistory] = useState<DeviceHistory[]>([]);
  const [routers, setRouters] = useState<Array<{ id: string; label: string; ip: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'last_seen' | 'ip' | 'mac'>('last_seen');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { currentIp, isCurrentDevice } = useCurrentDevice(devices);

  const fetchDevices = async (forceScan = false) => {
    setIsRefreshing(true);
    try {
      if (forceScan) {
        await fetch('/api/devices/scan', { method: 'POST' });
        // Let the worker complete DB inserts
        await new Promise(r => setTimeout(r, 1500));
      }
      const [devRes, routRes, histRes] = await Promise.all([
        fetch('/api/devices'),
        fetch('/api/routers'),
        fetch('/api/devices/history'),
      ]);
      const data = await devRes.json();
      const routData = await routRes.json();
      const histData = await histRes.json();
      setDevices(Array.isArray(data) ? data : []);
      setRouters(Array.isArray(routData) ? routData : []);
      setHistory(Array.isArray(histData) ? histData : []);
    } catch (e) {
      console.error('Failed to fetch devices:', e);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchDevices();
    const iv = setInterval(fetchDevices, 30_000);
    return () => clearInterval(iv);
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return devices
      .filter(
        d =>
          !q ||
          d.ip.includes(q) ||
          d.mac.toLowerCase().includes(q) ||
          d.hostname.toLowerCase().includes(q) ||
          d.vendor.toLowerCase().includes(q) ||
          d.label.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (sortBy === 'last_seen')
          return parseUtcDate(b.last_seen).getTime() - parseUtcDate(a.last_seen).getTime();
        if (sortBy === 'ip') {
          const toNum = (ip: string) =>
            ip.split('.').map(n => parseInt(n).toString().padStart(3, '0')).join('');
          return toNum(a.ip).localeCompare(toNum(b.ip));
        }
        return a.mac.localeCompare(b.mac);
      });
  }, [devices, search, sortBy]);

  const activeFiltered = filtered.filter(d => isRecentlyActive(d.last_seen));
  const idleFiltered = filtered.filter(d => !isRecentlyActive(d.last_seen));

  const activeCount = devices.filter(d => isRecentlyActive(d.last_seen)).length;
  const idleCount = devices.length - activeCount;

  return (
    <div>
      <PageHeader
        title="Network Devices"
        subtitle="Discovered LAN hosts with active ARP telemetry & vendor identification"
        icon={Cpu}
        onRefresh={() => fetchDevices(true)}
        isRefreshing={isRefreshing}
      />

      <div className="flex-1 min-h-0 flex flex-col md:rounded-[1.25rem] md:border md:border-[rgba(45,244,255,0.15)] bg-[#09090c]/95 backdrop-blur-3xl shadow-[0_0_50px_rgba(45,244,255,0.05)] p-4 sm:p-5 overflow-hidden">
        <div className="h-full overflow-y-auto custom-scrollbar pr-1">
          {loading ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCardSkeleton />
                <StatCardSkeleton />
                <StatCardSkeleton />
              </div>
              <TableSkeleton rows={8} cols={6} />
            </div>
          ) : (
            <>
              {/* Summary KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                <StatCard
                  label="Total Discovered"
                  value={devices.length}
                  subtitle="Unique MAC addresses recorded"
                  icon={Server}
                  color="#2df4ff"
                />
                <StatCard
                  label="Active (Last 5m)"
                  value={activeCount}
                  subtitle="Transmitting packets on LAN"
                  icon={Wifi}
                  color="#10b981"
                  badge={
                    <Badge variant="online" dot>
                      {activeCount} Active
                    </Badge>
                  }
                />
                <StatCard
                  label="Idle / Sleeping"
                  value={idleCount}
                  subtitle="Not seen in last 5 minutes"
                  icon={Clock}
                  color="#71717a"
                />
              </div>

              {/* Search & Sort Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div className="relative flex-1 max-w-md">
                  <Search
                    size={14}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                  />
                  <input
                    type="text"
                    placeholder="Search by IP, MAC, Vendor, Hostname..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.06)] focus:bg-[rgba(255,255,255,0.07)] border border-[rgba(255,255,255,0.08)] focus:border-[rgba(45,244,255,0.3)] rounded-xl text-sm text-foreground placeholder-[#71717a] outline-none transition-all"
                  />
                </div>

                <div className="flex items-center gap-1.5 self-start sm:self-auto bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.07)] p-1 rounded-xl">
                  <span className="text-[11px] font-semibold text-muted-foreground px-2 uppercase tracking-wider hidden sm:inline">
                    Sort:
                  </span>
                  {(['last_seen', 'ip', 'mac'] as const).map(s => (
                    <button
                      key={s}
                      onClick={() => setSortBy(s)}
                      className={`btn-interactive px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        sortBy === s
                          ? 'bg-[rgba(45,244,255,0.15)] text-primary'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {s === 'last_seen' ? 'Last Seen' : s.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>



              {/* Active Devices Table */}
              <div className="glass-card overflow-hidden mb-8">
                <div className="px-5 py-4 border-b border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.01)] flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Wifi size={16} className="text-emerald-500" />
                    Active Devices ({activeFiltered.length})
                  </h2>
                </div>
                {activeFiltered.length === 0 ? (
                  <div className="text-center py-16 px-4">
                    <Cpu size={32} className="text-[#3f3f46] mx-auto mb-3" />
                    <p className="text-sm text-muted-foreground">
                      {search ? 'No active devices match your search query' : 'No active devices discovered.'}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[700px]">
                      <thead>
                        <tr className="border-b border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.01)]">
                          {['Status', 'IP Address', 'MAC Address', 'Vendor / Hostname', 'Connected AP', 'Last Seen'].map(h => (
                            <th
                              key={h}
                              className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider"
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[rgba(255,255,255,0.04)]">
                        {activeFiltered.map((device, i) => {
                          const isNative = isCurrentDevice(device.ip) || isCurrentDevice(device.mac);
                          return (
                            <tr
                              key={device.mac + i}
                              className={`transition-colors duration-150 ${
                                isNative
                                  ? 'bg-[rgba(45,244,255,0.06)] hover:bg-[rgba(45,244,255,0.09)]'
                                  : 'hover:bg-[rgba(255,255,255,0.02)]'
                              }`}
                            >
                              <td className="px-4 py-3.5">
                                <div className="flex items-center gap-2">
                                  <Badge variant="online" dot>Active</Badge>
                                </div>
                              </td>
                              <td className="px-4 py-3.5">
                                <span className="text-sm font-mono text-foreground bg-[rgba(255,255,255,0.06)] px-2 py-1 rounded-md">
                                  {device.ip}
                                </span>
                              </td>
                              <td className="px-4 py-3.5">
                                <span className="text-xs font-mono text-muted-foreground tracking-wider uppercase">
                                  {device.mac}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 max-w-[200px]">
                                <div className="flex flex-col">
                                  {device.vendor && (
                                    <span className="text-[11px] text-muted-foreground truncate mb-0.5">
                                      {device.vendor}
                                    </span>
                                  )}
                                  <span className="text-sm font-medium text-foreground truncate">
                                    {device.hostname || device.label || 'Unknown Device'}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-3.5">
                                <select
                                  value={device.label || ''}
                                  onChange={async e => {
                                    const newLabel = e.target.value;
                                    try {
                                      await fetch('/api/devices/assign', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ mac: device.mac, label: newLabel }),
                                      });
                                      setDevices(prev =>
                                        prev.map(d => (d.mac === device.mac ? { ...d, label: newLabel } : d))
                                      );
                                    } catch (err) {
                                      console.error('Failed to assign AP', err);
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-[rgba(45,244,255,0.08)] hover:bg-[rgba(45,244,255,0.15)] border border-[rgba(45,244,255,0.2)] text-xs text-primary font-semibold outline-none cursor-pointer"
                                >
                                  <option value="" className="bg-card text-muted-foreground">
                                    Auto (Unassigned)
                                  </option>
                                  {routers.map(r => (
                                    <option key={r.id} value={r.label} className="bg-card text-foreground">
                                      {r.label} ({r.ip})
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-4 py-3.5">
                                <span className="text-sm text-foreground">
                                  {formatDistanceIST(device.last_seen)}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* History & Idle Section */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Idle Devices */}
                <div className="glass-card overflow-hidden">
                  <div className="px-5 py-4 border-b border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.01)] flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <Clock size={16} className="text-muted-foreground" />
                      Idle Devices ({idleFiltered.length})
                    </h2>
                  </div>
                  <div className="overflow-x-auto max-h-[400px] custom-scrollbar">
                    <table className="w-full text-left border-collapse">
                      <tbody className="divide-y divide-[rgba(255,255,255,0.04)]">
                        {idleFiltered.length === 0 ? (
                          <tr>
                            <td className="text-center py-8 text-muted-foreground text-sm">No idle devices</td>
                          </tr>
                        ) : (
                          idleFiltered.map((device, i) => (
                            <tr key={device.mac + i} className="hover:bg-[rgba(255,255,255,0.02)]">
                              <td className="px-4 py-3 max-w-[150px]">
                                <div className="flex flex-col">
                                  <span className="text-[11px] text-muted-foreground truncate mb-0.5">
                                    {device.vendor || 'Unknown Vendor'}
                                  </span>
                                  <span className="text-sm font-medium text-foreground truncate">
                                    {device.hostname || device.label || device.ip}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <span className="text-[11px] font-mono text-muted-foreground tracking-wider uppercase block">
                                  {device.mac}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <span className="text-xs text-muted-foreground">
                                  {formatDistanceIST(device.last_seen)}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* IP Connection History */}
                <div className="glass-card overflow-hidden">
                  <div className="px-5 py-4 border-b border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.01)] flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <Server size={16} className="text-primary" />
                      MAC-IP Lease History
                    </h2>
                  </div>
                  <div className="overflow-x-auto max-h-[400px] custom-scrollbar">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 bg-background z-10">
                        <tr className="border-b border-[rgba(255,255,255,0.06)]">
                          <th className="px-4 py-2 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Time</th>
                          <th className="px-4 py-2 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Device</th>
                          <th className="px-4 py-2 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">IP Address</th>
                          <th className="px-4 py-2 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">MAC</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[rgba(255,255,255,0.04)]">
                        {history.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="text-center py-8 text-muted-foreground text-sm">No IP history recorded</td>
                          </tr>
                        ) : (
                          history.map((h, i) => (
                            <tr key={i} className="hover:bg-[rgba(255,255,255,0.02)]">
                              <td className="px-4 py-2.5 text-[11px] text-muted-foreground">
                                {new Date(parseUtcDate(h.timestamp).getTime() - 5.5 * 60 * 60 * 1000).toLocaleString('en-US', {
                                  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                                })}
                              </td>
                              <td className="px-4 py-2.5 max-w-[120px]">
                                <div className="flex flex-col">
                                  {h.vendor && (
                                    <span className="text-[10px] text-muted-foreground truncate mb-0.5">
                                      {h.vendor}
                                    </span>
                                  )}
                                  <span className="text-[11px] font-medium text-foreground truncate">
                                    {h.hostname || h.ip}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-2.5">
                                <span className="text-xs font-mono text-primary bg-[rgba(45,244,255,0.05)] px-1.5 py-0.5 rounded">
                                  {h.ip}
                                </span>
                              </td>
                              <td className="px-4 py-2.5">
                                <span className="text-[10px] font-mono text-muted-foreground uppercase">
                                  {h.mac}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
