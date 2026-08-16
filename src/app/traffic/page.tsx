'use client';

import { useState, useEffect, useCallback } from 'react';
import { format } from 'date-fns';
import { X, Copy, RefreshCw, ExternalLink, ShieldCheck } from 'lucide-react';
import { useToast } from '@/components/ui/toast';
import { useTopBar, TopBarActions } from '@/lib/topbar-context';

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
  const [adguardStatus, setAdguardStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  const { searchQuery } = useTopBar();
  const debouncedSearchTerm = useDebounce(searchQuery, 350);
  const [statusFilter, setStatusFilter] = useState<'all' | 'allowed' | 'blocked'>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [deviceFilter, setDeviceFilter] = useState<string>('all');
  
  const [isLive, setIsLive] = useState(true);
  const [limit, setLimit] = useState('200');
  const [selectedLog, setSelectedLog] = useState<DnsLog | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    fetch('/api/devices')
      .then(r => r.json())
      .then(d => {
        if (Array.isArray(d)) setDevices(d);
      })
      .catch(console.error);

    fetch('/api/adguard/status')
      .then(r => r.json())
      .then(d => setAdguardStatus(d))
      .catch(() => {});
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

  const copyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast(`Copied ${label} to clipboard`, 'success');
  };

  const QUICK_TYPES = ['all', 'A', 'AAAA', 'HTTPS', 'CNAME', 'TXT'];

  return (
    <>
      {/* Declarative TopBar Portal */}
      <TopBarActions>
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Live / Paused Button */}
          <button
            onClick={() => setIsLive(!isLive)}
            className={`btn-interactive flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-mono cursor-pointer border ${
              isLive
                ? 'bg-zinc-900 border-emerald-500/30 text-emerald-400'
                : 'bg-zinc-900 border-white/[0.08] text-zinc-400'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${isLive ? 'bg-emerald-500' : 'bg-zinc-500'}`} />
            <span>{isLive ? 'Live' : 'Paused'}</span>
          </button>

          {/* Limit Select */}
          <select
            value={limit}
            onChange={e => setLimit(e.target.value)}
            className="px-1.5 py-0.5 bg-zinc-900 border border-white/[0.08] rounded text-[11px] text-zinc-300 font-mono outline-none cursor-pointer"
          >
            <option value="100">100</option>
            <option value="200">200</option>
            <option value="500">500</option>
          </select>

          {adguardStatus && (
            <a
              href={adguardStatus.adguardUrl || 'http://localhost:31421'}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-interactive hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono bg-zinc-900 border border-white/[0.08] hover:border-white/20 text-zinc-300 hover:text-white transition-colors"
              title="Open AdGuard Home Dashboard"
            >
              <ShieldCheck size={11} className="text-emerald-400" />
              <span>AdGuard</span>
              <ExternalLink size={9} className="text-zinc-500" />
            </a>
          )}

          <button
            onClick={fetchLogs}
            className="p-1 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            title="Refresh Traffic"
          >
            <RefreshCw size={11} />
          </button>
        </div>
      </TopBarActions>


      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Continuous Single-Frame DNS Stream Table */}
        <div className="surface-card overflow-hidden flex-1 min-h-0 flex flex-col">
          {/* Integrated Filter Header Bar */}
          <div className="p-2 border-b border-white/[0.08] flex items-center justify-between gap-2 overflow-x-auto shrink-0 bg-zinc-900/60">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono text-zinc-500 uppercase shrink-0">Status:</span>
              {(['all', 'allowed', 'blocked'] as const).map(s => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={`btn-interactive px-2 py-0.5 rounded text-[11px] font-mono capitalize cursor-pointer border ${
                    statusFilter === s
                      ? 'bg-zinc-800 border-white/[0.15] text-white'
                      : 'bg-zinc-900/60 border-white/[0.04] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {s}
                </button>
              ))}

              <span className="text-zinc-700 mx-0.5">|</span>
              <span className="text-[10px] font-mono text-zinc-500 uppercase shrink-0">Type:</span>
              {QUICK_TYPES.map(t => (
                <button
                  key={t}
                  onClick={() => setTypeFilter(t)}
                  className={`btn-interactive px-2 py-0.5 rounded text-[11px] font-mono uppercase cursor-pointer border ${
                    typeFilter === t
                      ? 'bg-zinc-800 border-white/[0.15] text-white'
                      : 'bg-zinc-900/60 border-white/[0.04] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {/* Device Select */}
            <select
              value={deviceFilter}
              onChange={e => setDeviceFilter(e.target.value)}
              className="px-2 py-0.5 bg-zinc-900 border border-white/[0.08] rounded text-xs text-zinc-300 font-mono outline-none cursor-pointer max-w-[150px] truncate shrink-0"
            >
              <option value="all">All Devices</option>
              {devices.map(d => (
                <option key={d.mac} value={d.mac}>
                  {d.label || d.hostname || d.mac}
                </option>
              ))}
            </select>
          </div>

          {/* Table */}
          <div className="overflow-x-auto flex-1 overflow-y-auto custom-scrollbar">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead className="sticky top-0 bg-zinc-900/90 backdrop-blur-md z-10 border-b border-white/[0.08]">
                <tr>
                  <th className="px-3 py-1.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider font-mono">Time</th>
                  <th className="px-3 py-1.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider font-mono">Status</th>
                  <th className="px-3 py-1.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider font-mono">Domain</th>
                  <th className="px-3 py-1.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider font-mono">Type</th>
                  <th className="px-3 py-1.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider font-mono">Client</th>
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
                        className="hover:bg-zinc-800/40 transition-colors duration-100 cursor-pointer group"
                      >
                        <td className="px-3 py-1.5 whitespace-nowrap text-[10.5px] text-zinc-400 font-mono">
                          {format(new Date(log.timestamp.replace(' ', 'T') + 'Z'), 'HH:mm:ss')}
                        </td>
                        <td className="px-3 py-1.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className={`w-1.5 h-1.5 rounded-full ${isBlocked ? 'bg-red-500' : 'bg-emerald-500'}`} />
                            <span className={`text-[10.5px] font-mono font-medium ${isBlocked ? 'text-red-400' : 'text-emerald-400'}`}>
                              {isBlocked ? 'Blocked' : 'Allowed'}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-1.5 max-w-sm truncate">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono text-zinc-200 font-medium truncate" title={log.domain}>
                              {log.domain}
                            </span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                copyText(log.domain, log.domain);
                              }}
                              className="opacity-0 group-hover:opacity-100 p-0.5 text-zinc-500 hover:text-zinc-200 transition-opacity cursor-pointer"
                              title="Copy domain"
                            >
                              <Copy size={10} />
                            </button>
                          </div>
                        </td>
                        <td className="px-3 py-1.5 whitespace-nowrap">
                          <span className="px-1.5 py-0.2 rounded bg-zinc-800 border border-white/[0.06] text-[9.5px] font-mono text-zinc-300">
                            {log.type}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className="text-xs font-medium text-zinc-200 truncate">
                              {log.hostname || log.device_ip}
                            </span>
                            <span className="text-[9.5px] text-zinc-500 font-mono uppercase">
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

          {/* Footer Entry Count */}
          <div className="flex items-center justify-between text-[10.5px] font-mono text-zinc-500 px-3 py-1.5 border-t border-white/[0.06] bg-zinc-900/40 shrink-0">
            <span>{logs.length} queries displayed</span>
            <span>Auto-refreshing (3s)</span>
          </div>
        </div>
      </div>

      {/* Slide-out Log Inspector Panel */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setSelectedLog(null)}
          />
          <div className="relative w-full sm:max-w-md h-full bg-[#111114] border-l border-white/[0.08] shadow-2xl p-4 overflow-y-auto z-10 animate-fade-in flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2 pb-2 mb-3 border-b border-white/[0.08]">
                <div>
                  <h2 className="text-xs font-semibold text-white">DNS Query Inspector</h2>
                  <p className="text-[11px] text-zinc-400 font-mono mt-0.5">Telemetry and packet details</p>
                </div>
                <button
                  onClick={() => setSelectedLog(null)}
                  className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>

              {/* Status Indicator */}
              <div className="mb-3">
                <div className="flex items-center gap-2 p-2 rounded bg-zinc-900/60 border border-white/[0.04]">
                  <span className={`w-1.5 h-1.5 rounded-full ${selectedLog.action === 'blocked' ? 'bg-red-500' : 'bg-emerald-500'}`} />
                  <span className="text-xs font-mono font-semibold text-zinc-200">
                    Resolution: {selectedLog.action}
                  </span>
                </div>
              </div>

              {/* Fields */}
              <div className="space-y-2">
                {/* Domain */}
                <div className="p-2 rounded bg-zinc-900/60 border border-white/[0.04]">
                  <span className="text-[9.5px] font-mono text-zinc-500 uppercase block">Domain</span>
                  <div className="flex items-center justify-between mt-0.5">
                    <span className="text-xs font-mono text-zinc-100 break-all">{selectedLog.domain}</span>
                    <button
                      onClick={() => copyText(selectedLog.domain, selectedLog.domain)}
                      className="btn-interactive p-1 text-zinc-400 hover:text-white cursor-pointer shrink-0 ml-2"
                      title="Copy Domain"
                    >
                      <Copy size={11} />
                    </button>
                  </div>
                </div>

                {/* Type & Timestamp */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 rounded bg-zinc-900/60 border border-white/[0.04]">
                    <span className="text-[9.5px] font-mono text-zinc-500 uppercase block">Record Type</span>
                    <span className="text-xs font-mono text-zinc-100 font-semibold mt-0.5 block">{selectedLog.type}</span>
                  </div>
                  <div className="p-2 rounded bg-zinc-900/60 border border-white/[0.04]">
                    <span className="text-[9.5px] font-mono text-zinc-500 uppercase block">Timestamp</span>
                    <span className="text-xs font-mono text-zinc-400 mt-0.5 block">
                      {format(new Date(selectedLog.timestamp.replace(' ', 'T') + 'Z'), 'HH:mm:ss')}
                    </span>
                  </div>
                </div>

                {/* Client Device */}
                <div className="p-2 rounded bg-zinc-900/60 border border-white/[0.04] space-y-1">
                  <span className="text-[9.5px] font-mono text-zinc-500 uppercase block">Client Device</span>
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
              className="btn-interactive w-full py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white transition-colors cursor-pointer mt-3"
            >
              Close Inspector
            </button>
          </div>
        </div>
      )}
    </>
  );
}
