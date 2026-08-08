'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { Search, Cpu, Circle, Wifi, Clock, Server, ArrowUpDown } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { Badge } from '@/components/ui/badge';
import { TableSkeleton, StatCardSkeleton } from '@/components/ui/skeleton';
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
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchDevices = async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch('/api/devices');
      const data = await res.json();
      setDevices(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('Failed to fetch devices:', e);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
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

  const activeCount = devices.filter(d => isRecentlyActive(d.last_seen)).length;
  const idleCount = devices.length - activeCount;

  return (
    <div>
      <PageHeader
        title="Network Devices"
        subtitle="Discovered LAN hosts with active ARP telemetry & vendor identification"
        icon={Cpu}
        onRefresh={fetchDevices}
        isRefreshing={isRefreshing}
      />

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
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#71717a] pointer-events-none"
              />
              <input
                type="text"
                placeholder="Search by IP, MAC, Vendor, Hostname..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.06)] focus:bg-[rgba(255,255,255,0.07)] border border-[rgba(255,255,255,0.08)] focus:border-[rgba(45,244,255,0.3)] rounded-xl text-sm text-[#fafafa] placeholder-[#71717a] outline-none transition-all"
              />
            </div>

            <div className="flex items-center gap-1.5 self-start sm:self-auto bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.07)] p-1 rounded-xl">
              <span className="text-[11px] font-semibold text-[#71717a] px-2 uppercase tracking-wider hidden sm:inline">
                Sort:
              </span>
              {(['last_seen', 'ip', 'mac'] as const).map(s => (
                <button
                  key={s}
                  onClick={() => setSortBy(s)}
                  className={`btn-interactive px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    sortBy === s
                      ? 'bg-[rgba(45,244,255,0.15)] text-[#2df4ff]'
                      : 'text-[#71717a] hover:text-[#fafafa]'
                  }`}
                >
                  {s === 'last_seen' ? 'Last Seen' : s.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* Responsive Data Table */}
          <div className="glass-card overflow-hidden">
            {filtered.length === 0 ? (
              <div className="text-center py-16 px-4">
                <Cpu size={32} className="text-[#3f3f46] mx-auto mb-3" />
                <p className="text-sm text-[#71717a]">
                  {search ? 'No devices match your search query' : 'No devices discovered yet via ARP scan.'}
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
                          className="px-4 py-3.5 text-[11px] font-bold text-[#71717a] uppercase tracking-wider"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(255,255,255,0.04)]">
                    {filtered.map((device, i) => {
                      const active = isRecentlyActive(device.last_seen);
                      return (
                        <tr
                          key={device.mac + i}
                          className="hover:bg-[rgba(255,255,255,0.02)] transition-colors duration-150"
                        >
                          <td className="px-4 py-3.5">
                            <Badge variant={active ? 'online' : 'idle'} dot>
                              {active ? 'Active' : 'Idle'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-sm font-semibold text-[#fafafa]">
                            {device.ip}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs text-[#71717a]">
                            {device.mac}
                          </td>
                          <td className="px-4 py-3.5 text-xs">
                            <div className="min-w-0">
                              <p className="font-semibold text-[#fafafa] truncate">
                                {device.vendor || device.hostname || 'Unknown Vendor'}
                              </p>
                              {device.hostname && device.vendor && (
                                <p className="text-[11px] text-[#71717a] font-mono truncate mt-0.5">
                                  {device.hostname}
                                </p>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs">
                            {device.label ? (
                              <Badge variant="cyan">{device.label}</Badge>
                            ) : (
                              <span className="text-[#3f3f46]">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#71717a]">
                            {formatDistanceIST(device.last_seen)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
