'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { Search, Cpu, Wifi, Clock, Server, Copy, Edit3, X, Check } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { Badge } from '@/components/ui/badge';
import { TableSkeleton, StatCardSkeleton } from '@/components/ui/skeleton';
import { formatDistanceIST, isRecentlyActive, parseUtcDate, formatIST } from '@/lib/time';
import { useCurrentDevice } from '@/lib/current-device';
import { useToast } from '@/components/ui/toast';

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
  const [activeTab, setActiveTab] = useState<'active' | 'all' | 'idle' | 'history'>('active');
  const [sortBy, setSortBy] = useState<'last_seen' | 'ip' | 'mac'>('last_seen');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [editingDevice, setEditingDevice] = useState<Device | null>(null);
  const [editNickname, setEditNickname] = useState('');

  const { currentIp, isCurrentDevice } = useCurrentDevice(devices);
  const { toast } = useToast();

  const fetchDevices = async (forceScan = false) => {
    setIsRefreshing(true);
    try {
      if (forceScan) {
        await fetch('/api/devices/scan', { method: 'POST' });
        await new Promise(r => setTimeout(r, 1200));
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

  const copyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast(`Copied ${label} to clipboard`, 'success');
  };

  const handleSaveNickname = async () => {
    if (!editingDevice) return;
    try {
      await fetch('/api/devices/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mac: editingDevice.mac, label: editNickname }),
      });
      setDevices(prev =>
        prev.map(d => (d.mac === editingDevice.mac ? { ...d, label: editNickname } : d))
      );
      toast(`Updated label for ${editingDevice.ip}`, 'success');
      setEditingDevice(null);
    } catch {
      toast('Failed to save device label', 'error');
    }
  };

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

  const activeFiltered = useMemo(() => filtered.filter(d => isRecentlyActive(d.last_seen)), [filtered]);
  const idleFiltered = useMemo(() => filtered.filter(d => !isRecentlyActive(d.last_seen)), [filtered]);

  const displayedDevices = useMemo(() => {
    if (activeTab === 'active') return activeFiltered;
    if (activeTab === 'idle') return idleFiltered;
    return filtered;
  }, [activeTab, activeFiltered, idleFiltered, filtered]);

  const activeCount = devices.filter(d => isRecentlyActive(d.last_seen)).length;
  const idleCount = devices.length - activeCount;

  return (
    <div className="flex flex-col md:h-full md:min-h-0">
      <PageHeader
        title="Network Devices"
        subtitle="Discovered LAN hosts with active ARP telemetry & vendor identification"
        icon={Cpu}
        onRefresh={() => fetchDevices(true)}
        isRefreshing={isRefreshing}
      >
        {currentIp && (
          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-zinc-900 border border-white/[0.08] text-xs font-mono text-zinc-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>You: {currentIp}</span>
          </div>
        )}
      </PageHeader>

      <div className="flex-1 min-h-0 flex flex-col space-y-3 overflow-y-auto">
        {loading ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <StatCardSkeleton />
              <StatCardSkeleton />
              <StatCardSkeleton />
            </div>
            <TableSkeleton rows={8} cols={6} />
          </div>
        ) : (
          <>
            {/* KPI Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 shrink-0">
              <StatCard
                label="Total Discovered"
                value={devices.length}
                subtitle="Unique MAC records"
                icon={Server}
              />
              <StatCard
                label="Active Devices"
                value={activeCount}
                subtitle="Packets in last 5 min"
                icon={Wifi}
                badge={<Badge variant="online" dot>{activeCount} Online</Badge>}
              />
              <StatCard
                label="Idle / Sleeping"
                value={idleCount}
                subtitle="Inactive hosts"
                icon={Clock}
              />
            </div>

            {/* Toolbar: Search, Tabs, and Sort */}
            <div className="surface-card p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
              {/* Tabs */}
              <div className="flex items-center gap-1 bg-zinc-900/80 border border-white/[0.08] p-0.5 rounded-md overflow-x-auto">
                <button
                  onClick={() => setActiveTab('active')}
                  className={`btn-interactive px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                    activeTab === 'active'
                      ? 'bg-zinc-800 text-white shadow-xs'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Active ({activeFiltered.length})
                </button>
                <button
                  onClick={() => setActiveTab('all')}
                  className={`btn-interactive px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                    activeTab === 'all'
                      ? 'bg-zinc-800 text-white shadow-xs'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  All ({filtered.length})
                </button>
                <button
                  onClick={() => setActiveTab('idle')}
                  className={`btn-interactive px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                    activeTab === 'idle'
                      ? 'bg-zinc-800 text-white shadow-xs'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Idle ({idleFiltered.length})
                </button>
                <button
                  onClick={() => setActiveTab('history')}
                  className={`btn-interactive px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                    activeTab === 'history'
                      ? 'bg-zinc-800 text-white shadow-xs'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Lease History ({history.length})
                </button>
              </div>

              {/* Search & Sort */}
              <div className="flex items-center gap-2 flex-1 max-w-lg">
                <div className="relative flex-1 min-w-0">
                  <Search
                    size={13}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none"
                  />
                  <input
                    type="text"
                    placeholder="Search IP, MAC, Hostname, Vendor..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 bg-zinc-900/90 border border-white/[0.08] focus:border-white/[0.2] rounded-md text-xs text-zinc-100 placeholder-zinc-500 outline-none transition-colors font-mono"
                  />
                </div>

                {activeTab !== 'history' && (
                  <div className="flex items-center gap-1 shrink-0">
                    {(['last_seen', 'ip', 'mac'] as const).map(s => (
                      <button
                        key={s}
                        onClick={() => setSortBy(s)}
                        className={`btn-interactive px-2 py-1 rounded text-[11px] font-mono font-medium cursor-pointer border ${
                          sortBy === s
                            ? 'bg-zinc-800 border-white/[0.15] text-white'
                            : 'bg-zinc-900/50 border-white/[0.06] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {s === 'last_seen' ? 'Time' : s.toUpperCase()}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Devices Table or History Table */}
            {activeTab !== 'history' ? (
              <div className="surface-card overflow-hidden flex-1 min-h-[300px] flex flex-col">
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-left border-collapse min-w-[700px]">
                    <thead>
                      <tr className="border-b border-white/[0.08] bg-zinc-900/40">
                        {['Status', 'IP Address', 'MAC Address', 'Device / Vendor', 'Connected AP', 'Last Seen', 'Actions'].map(h => (
                          <th
                            key={h}
                            className="px-3.5 py-2.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider font-mono"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04]">
                      {displayedDevices.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-center py-16 px-4">
                            <Cpu size={24} className="text-zinc-600 mx-auto mb-2" />
                            <p className="text-xs text-zinc-500 font-mono">
                              {search ? 'No devices match your search filter' : 'No devices recorded in this view'}
                            </p>
                          </td>
                        </tr>
                      ) : (
                        displayedDevices.map((device, i) => {
                          const isNative = isCurrentDevice(device.ip) || isCurrentDevice(device.mac);
                          const active = isRecentlyActive(device.last_seen);
                          return (
                            <tr
                              key={device.mac + i}
                              className={`transition-colors duration-100 group ${
                                isNative
                                  ? 'bg-zinc-800/40 hover:bg-zinc-800/60'
                                  : 'hover:bg-zinc-900/40'
                              }`}
                            >
                              <td className="px-3.5 py-2.5">
                                <div className="flex items-center gap-1.5">
                                  <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-emerald-500' : 'bg-zinc-600'}`} />
                                  <span className={`text-[11px] font-mono ${active ? 'text-emerald-400' : 'text-zinc-500'}`}>
                                    {active ? 'Active' : 'Idle'}
                                  </span>
                                  {isNative && (
                                    <span className="text-[10px] bg-zinc-800 border border-white/[0.1] text-zinc-300 px-1 py-0.2 rounded font-mono ml-1">
                                      You
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3.5 py-2.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-mono text-zinc-200">
                                    {device.ip}
                                  </span>
                                  <button
                                    onClick={() => copyText(device.ip, device.ip)}
                                    className="opacity-0 group-hover:opacity-100 p-0.5 text-zinc-500 hover:text-zinc-300 transition-opacity cursor-pointer"
                                    title="Copy IP"
                                  >
                                    <Copy size={10} />
                                  </button>
                                </div>
                              </td>
                              <td className="px-3.5 py-2.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-mono text-zinc-400 uppercase">
                                    {device.mac}
                                  </span>
                                  <button
                                    onClick={() => copyText(device.mac, device.mac)}
                                    className="opacity-0 group-hover:opacity-100 p-0.5 text-zinc-500 hover:text-zinc-300 transition-opacity cursor-pointer"
                                    title="Copy MAC"
                                  >
                                    <Copy size={10} />
                                  </button>
                                </div>
                              </td>
                              <td className="px-3.5 py-2.5 max-w-[220px]">
                                <div className="flex flex-col">
                                  <span className="text-xs font-medium text-zinc-200 truncate">
                                    {device.hostname || device.label || 'Unknown Host'}
                                  </span>
                                  {device.vendor && (
                                    <span className="text-[10px] text-zinc-500 truncate font-mono">
                                      {device.vendor}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3.5 py-2.5">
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
                                      toast('AP association updated', 'success');
                                    } catch {
                                      toast('Failed to assign AP', 'error');
                                    }
                                  }}
                                  className="px-2 py-1 rounded bg-zinc-900 border border-white/[0.08] hover:border-white/[0.18] text-xs text-zinc-300 font-mono outline-none cursor-pointer"
                                >
                                  <option value="" className="bg-[#111114] text-zinc-500">
                                    Auto (Unassigned)
                                  </option>
                                  {routers.map(r => (
                                    <option key={r.id} value={r.label} className="bg-[#111114] text-zinc-200">
                                      {r.label} ({r.ip})
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3.5 py-2.5">
                                <span className="text-xs font-mono text-zinc-400">
                                  {formatDistanceIST(device.last_seen)}
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5">
                                <button
                                  onClick={() => {
                                    setEditingDevice(device);
                                    setEditNickname(device.label || device.hostname || '');
                                  }}
                                  className="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
                                  title="Edit device label"
                                >
                                  <Edit3 size={12} />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              /* Lease History Tab */
              <div className="surface-card overflow-hidden flex-1 min-h-[300px] flex flex-col">
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-left border-collapse min-w-[600px]">
                    <thead>
                      <tr className="border-b border-white/[0.08] bg-zinc-900/40">
                        {['Timestamp (IST)', 'Device / Hostname', 'IP Address', 'MAC Address'].map(h => (
                          <th
                            key={h}
                            className="px-3.5 py-2.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider font-mono"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04]">
                      {history.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="text-center py-16 text-xs text-zinc-500 font-mono">
                            No IP lease history recorded yet
                          </td>
                        </tr>
                      ) : (
                        history.map((h, i) => (
                          <tr key={i} className="hover:bg-zinc-900/40">
                            <td className="px-3.5 py-2.5 text-xs font-mono text-zinc-400">
                              {formatIST(h.timestamp, 'yyyy-MM-dd HH:mm:ss')}
                            </td>
                            <td className="px-3.5 py-2.5 max-w-[200px]">
                              <div className="flex flex-col">
                                <span className="text-xs font-medium text-zinc-200 truncate">
                                  {h.hostname || h.ip}
                                </span>
                                {h.vendor && (
                                  <span className="text-[10px] text-zinc-500 truncate font-mono">
                                    {h.vendor}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3.5 py-2.5">
                              <span className="text-xs font-mono text-zinc-200">
                                {h.ip}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5">
                              <span className="text-xs font-mono text-zinc-400 uppercase">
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
            )}
          </>
        )}
      </div>

      {/* Quick Rename Modal */}
      {editingDevice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setEditingDevice(null)}
          />
          <div className="relative w-full max-w-sm bg-[#111114] border border-white/[0.12] rounded-lg shadow-2xl p-4 z-10 animate-fade-in space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
              <span className="text-xs font-semibold text-white">Edit Device Label</span>
              <button
                onClick={() => setEditingDevice(null)}
                className="p-1 text-zinc-400 hover:text-white rounded cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>
            <div className="space-y-1">
              <span className="text-[10px] font-mono text-zinc-500 uppercase block">Host IP / MAC</span>
              <span className="text-xs font-mono text-zinc-300 block">{editingDevice.ip} · {editingDevice.mac}</span>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono text-zinc-400 uppercase block">Custom Nickname / Label</label>
              <input
                type="text"
                autoFocus
                value={editNickname}
                onChange={e => setEditNickname(e.target.value)}
                placeholder="e.g. Living Room TV, Work Laptop..."
                className="w-full px-2.5 py-1.5 bg-zinc-900 border border-white/[0.1] focus:border-white/[0.2] rounded text-xs text-zinc-100 font-sans outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setEditingDevice(null)}
                className="px-2.5 py-1 rounded text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveNickname}
                className="px-3 py-1 rounded bg-white text-zinc-950 font-semibold text-xs hover:bg-zinc-200 cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
