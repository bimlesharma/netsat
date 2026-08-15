'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { format } from 'date-fns';
import { Activity, Search, ShieldCheck, ShieldAlert, Monitor, Globe, Filter, X, Copy, Check } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { formatIST } from '@/lib/time';

type DnsLog = {
  timestamp: string;
  device_mac: string;
  device_ip: string;
  domain: string;
  type: string;
  action: string;
  hostname: string;
  vendor: string;
  ap_label: string;
};

type Device = {
  mac: string;
  label: string;
  hostname: string;
};

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);
    return () => clearTimeout(handler);
  }, [value, delay]);
  return debouncedValue;
}

export default function TrafficPage() {
  const [logs, setLogs] = useState<DnsLog[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearchTerm = useDebounce(searchTerm, 400);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [deviceFilter, setDeviceFilter] = useState<string>('all');
  
  const [isLive, setIsLive] = useState(true);
  const [limit, setLimit] = useState('200');
  const [copiedDomain, setCopiedDomain] = useState(false);
  
  const [selectedLog, setSelectedLog] = useState<DnsLog | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const filtersRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (filtersRef.current && !filtersRef.current.contains(event.target as Node)) {
        setShowFilters(false);
      }
    }
    if (showFilters) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showFilters]);

  useEffect(() => {
    fetch('/api/devices')
      .then(r => r.json())
      .then(d => {
        if (Array.isArray(d)) setDevices(d);
      })
      .catch(console.error);
  }, []);

  const fetchLogs = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      params.append('limit', limit);
      if (debouncedSearchTerm) params.append('domain', debouncedSearchTerm);
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (typeFilter !== 'all') params.append('type', typeFilter);
      if (deviceFilter !== 'all') params.append('mac', deviceFilter);

      const res = await fetch(`/api/traffic?${params.toString()}`);
      const data = await res.json();
      if (Array.isArray(data)) {
        setLogs(data);
      } else {
        console.error('API Error:', data);
        setLogs([]);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearchTerm, statusFilter, typeFilter, deviceFilter, limit]);

  useEffect(() => {
    fetchLogs();
    let interval: NodeJS.Timeout;
    if (isLive) {
      interval = setInterval(fetchLogs, 3000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [fetchLogs, isLive]);

  const uniqueTypes = useMemo(() => {
    const defaultTypes = ['A', 'AAAA', 'HTTPS', 'CNAME', 'PTR', 'SRV', 'TXT', 'MX'];
    const logTypes = logs.map(l => l.type).filter(Boolean);
    return Array.from(new Set([...defaultTypes, ...logTypes])).sort();
  }, [logs]);

  const clearFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setTypeFilter('all');
    setDeviceFilter('all');
    setShowFilters(false);
  };

  const activeFilterCount = (statusFilter !== 'all' ? 1 : 0) + (typeFilter !== 'all' ? 1 : 0) + (deviceFilter !== 'all' ? 1 : 0);

  const copyDomain = (domain: string) => {
    navigator.clipboard.writeText(domain);
    setCopiedDomain(true);
    setTimeout(() => setCopiedDomain(false), 1500);
  };

  return (
    <div className="flex flex-col md:h-full md:min-h-0">
      <PageHeader
        title="DNS Traffic Stream"
        subtitle="Real-time DNS queries and domain resolution inspection"
        icon={Globe}
        onRefresh={fetchLogs}
      >
        <div className="flex items-center gap-2 flex-wrap">
          {/* Live / Paused Button */}
          <button
            onClick={() => setIsLive(!isLive)}
            className={`btn-interactive flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-mono font-medium cursor-pointer border ${
              isLive
                ? 'bg-zinc-900 border-emerald-500/30 text-emerald-400'
                : 'bg-zinc-900 border-white/[0.08] text-zinc-400'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${isLive ? 'bg-emerald-500' : 'bg-zinc-500'}`} />
            <span>{isLive ? 'Live' : 'Paused'}</span>
          </button>
        </div>
      </PageHeader>

      <div className="flex-1 min-h-0 flex flex-col space-y-2.5 overflow-hidden">
        {/* Toolbar: Search, Filters, Limit */}
        <div className="surface-card p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div className="relative flex-1 max-w-md">
            <Search
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none"
            />
            <input
              type="text"
              placeholder="Search domains or IP addresses..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-zinc-900/90 border border-white/[0.08] focus:border-white/[0.2] rounded-md text-xs text-zinc-100 placeholder-zinc-500 outline-none transition-colors font-mono"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0 relative" ref={filtersRef}>
            {/* Filter Toggle Button */}
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`btn-interactive flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border cursor-pointer ${
                showFilters || activeFilterCount > 0
                  ? 'bg-zinc-800 border-white/[0.2] text-white'
                  : 'bg-zinc-900 border-white/[0.08] text-zinc-300 hover:text-white'
              }`}
            >
              <Filter size={12} className={activeFilterCount > 0 ? 'text-white' : 'text-zinc-400'} />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="px-1.5 py-0.2 rounded text-[10px] bg-white/[0.1] text-white font-mono">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {/* Filter Dropdown Popover */}
            {showFilters && (
              <div className="absolute right-0 top-[calc(100%+6px)] w-64 bg-[#111114] border border-white/[0.12] shadow-2xl p-3.5 rounded-md z-50 animate-fade-in space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
                  <span className="text-xs font-semibold text-white">Filter Queries</span>
                  {activeFilterCount > 0 && (
                    <button
                      onClick={clearFilters}
                      className="text-[10px] text-zinc-400 hover:text-white font-mono cursor-pointer"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-zinc-400 uppercase">Status</label>
                  <select
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                    className="w-full px-2 py-1 bg-zinc-900 border border-white/[0.08] rounded text-xs text-zinc-200 font-mono outline-none"
                  >
                    <option value="all">All Queries</option>
                    <option value="allowed">Allowed Only</option>
                    <option value="blocked">Blocked Only</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-zinc-400 uppercase">Record Type</label>
                  <select
                    value={typeFilter}
                    onChange={e => setTypeFilter(e.target.value)}
                    className="w-full px-2 py-1 bg-zinc-900 border border-white/[0.08] rounded text-xs text-zinc-200 font-mono outline-none"
                  >
                    <option value="all">All Types</option>
                    {uniqueTypes.map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-zinc-400 uppercase">Device</label>
                  <select
                    value={deviceFilter}
                    onChange={e => setDeviceFilter(e.target.value)}
                    className="w-full px-2 py-1 bg-zinc-900 border border-white/[0.08] rounded text-xs text-zinc-200 font-mono outline-none"
                  >
                    <option value="all">All Devices</option>
                    {devices.map(d => (
                      <option key={d.mac} value={d.mac}>
                        {d.label || d.hostname || d.mac}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Limit Selector */}
            <div className="flex items-center gap-1.5 text-xs text-zinc-400 font-mono">
              <span>Limit:</span>
              <select
                value={limit}
                onChange={e => setLimit(e.target.value)}
                className="px-2 py-1 bg-zinc-900 border border-white/[0.08] rounded text-xs text-zinc-200 font-mono outline-none cursor-pointer"
              >
                <option value="100">100</option>
                <option value="200">200</option>
                <option value="500">500</option>
              </select>
            </div>
          </div>
        </div>

        {/* DNS Table */}
        <div className="surface-card overflow-hidden flex-1 min-h-0 flex flex-col">
          <div className="overflow-x-auto flex-1 overflow-y-auto custom-scrollbar">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead className="sticky top-0 bg-zinc-900/90 backdrop-blur-md z-10 border-b border-white/[0.08]">
                <tr>
                  <th className="px-3.5 py-2.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider font-mono">Time</th>
                  <th className="px-3.5 py-2.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider font-mono">Status</th>
                  <th className="px-3.5 py-2.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider font-mono">Domain</th>
                  <th className="px-3.5 py-2.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider font-mono">Type</th>
                  <th className="px-3.5 py-2.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider font-mono">Client</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {loading && logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-16 text-center text-xs text-zinc-500 font-mono">
                      Connecting to DNS stream...
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-16 text-center text-xs text-zinc-500 font-mono">
                      No DNS queries recorded matching the current filter
                    </td>
                  </tr>
                ) : (
                  logs.map((log, idx) => {
                    const isBlocked = log.action === 'blocked' || log.action.startsWith('Filtered');
                    const keyStr = `${log.timestamp}-${log.device_mac}-${log.domain}-${idx}`;

                    return (
                      <tr
                        key={keyStr}
                        onClick={() => setSelectedLog(log)}
                        className="hover:bg-zinc-800/40 transition-colors duration-100 cursor-pointer"
                      >
                        <td className="px-3.5 py-2 whitespace-nowrap text-[11px] text-zinc-400 font-mono">
                          {format(new Date(log.timestamp.replace(' ', 'T') + 'Z'), 'HH:mm:ss')}
                        </td>
                        <td className="px-3.5 py-2 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className={`w-1.5 h-1.5 rounded-full ${isBlocked ? 'bg-red-500' : 'bg-emerald-500'}`} />
                            <span className={`text-[11px] font-mono font-medium ${isBlocked ? 'text-red-400' : 'text-emerald-400'}`}>
                              {isBlocked ? 'Blocked' : 'Allowed'}
                            </span>
                          </div>
                        </td>
                        <td className="px-3.5 py-2 max-w-sm truncate">
                          <span className="text-xs font-mono text-zinc-200 font-medium truncate block" title={log.domain}>
                            {log.domain}
                          </span>
                        </td>
                        <td className="px-3.5 py-2 whitespace-nowrap">
                          <span className="px-1.5 py-0.5 rounded bg-zinc-800 border border-white/[0.06] text-[10px] font-mono text-zinc-300">
                            {log.type}
                          </span>
                        </td>
                        <td className="px-3.5 py-2 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className="text-xs font-medium text-zinc-200 truncate">
                              {log.hostname || log.device_ip}
                            </span>
                            <span className="text-[10px] text-zinc-500 font-mono uppercase">
                              {log.device_mac}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer Entry Count */}
        <div className="flex items-center justify-between text-xs font-mono text-zinc-500 px-1 shrink-0">
          <span>{logs.length} entries displayed</span>
          <span>Auto-refreshing every 3s</span>
        </div>
      </div>

      {/* Slide-out Log Inspector Panel */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setSelectedLog(null)}
          />
          <div className="relative w-full sm:max-w-md h-full bg-[#111114] border-l border-white/[0.08] shadow-2xl p-5 overflow-y-auto z-10 animate-fade-in flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2 pb-3 mb-4 border-b border-white/[0.08]">
                <div>
                  <h2 className="text-sm font-semibold text-white">DNS Query Inspector</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">Telemetry and packet details</p>
                </div>
                <button
                  onClick={() => setSelectedLog(null)}
                  className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>

              {/* Status Indicator */}
              <div className="mb-4">
                <div className="flex items-center gap-2 p-2.5 rounded bg-zinc-900/60 border border-white/[0.04]">
                  <span className={`w-2 h-2 rounded-full ${selectedLog.action === 'blocked' ? 'bg-red-500' : 'bg-emerald-500'}`} />
                  <span className="text-xs font-mono font-semibold text-zinc-200">
                    Resolution: {selectedLog.action}
                  </span>
                </div>
              </div>

              {/* Fields */}
              <div className="space-y-2.5">
                {/* Domain */}
                <div className="p-2.5 rounded bg-zinc-900/60 border border-white/[0.04]">
                  <span className="text-[10px] font-mono text-zinc-500 uppercase block">Domain</span>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-xs font-mono text-zinc-100 break-all">{selectedLog.domain}</span>
                    <button
                      onClick={() => copyDomain(selectedLog.domain)}
                      className="btn-interactive p-1 text-zinc-400 hover:text-white cursor-pointer shrink-0 ml-2"
                      title="Copy Domain"
                    >
                      {copiedDomain ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                    </button>
                  </div>
                </div>

                {/* Type & Timestamp */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded bg-zinc-900/60 border border-white/[0.04]">
                    <span className="text-[10px] font-mono text-zinc-500 uppercase block">Record Type</span>
                    <span className="text-xs font-mono text-zinc-100 font-semibold mt-0.5 block">{selectedLog.type}</span>
                  </div>
                  <div className="p-2.5 rounded bg-zinc-900/60 border border-white/[0.04]">
                    <span className="text-[10px] font-mono text-zinc-500 uppercase block">Timestamp</span>
                    <span className="text-xs font-mono text-zinc-400 mt-0.5 block">
                      {format(new Date(selectedLog.timestamp.replace(' ', 'T') + 'Z'), 'HH:mm:ss')}
                    </span>
                  </div>
                </div>

                {/* Client Device */}
                <div className="p-2.5 rounded bg-zinc-900/60 border border-white/[0.04] space-y-1.5">
                  <span className="text-[10px] font-mono text-zinc-500 uppercase block">Client Device</span>
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-zinc-500">Hostname:</span>
                    <span className="text-zinc-200">{selectedLog.hostname || 'Unknown'}</span>
                  </div>
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-zinc-500">IP:</span>
                    <span className="text-zinc-200">{selectedLog.device_ip}</span>
                  </div>
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-zinc-500">MAC:</span>
                    <span className="text-zinc-400 uppercase">{selectedLog.device_mac}</span>
                  </div>
                </div>
              </div>
            </div>

            <button
              onClick={() => setSelectedLog(null)}
              className="btn-interactive w-full py-2 rounded bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white transition-colors cursor-pointer mt-4"
            >
              Close Inspector
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
