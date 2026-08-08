'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { format } from 'date-fns';
import { Activity, Search, ShieldCheck, ShieldAlert, Monitor, Globe, Filter, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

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
  const debouncedSearchTerm = useDebounce(searchTerm, 500);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [deviceFilter, setDeviceFilter] = useState<string>('all');
  
  const [isLive, setIsLive] = useState(true);
  const [limit, setLimit] = useState('200');
  
  const [selectedLog, setSelectedLog] = useState<DnsLog | null>(null);
  
  // Custom popover state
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

  return (
    <div className="flex flex-col h-full relative">
      <PageHeader
        title="Network Traffic"
        subtitle="Live DNS requests intercepted by the worker"
        icon={Globe}
        onRefresh={fetchLogs}
      >
        <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-[280px]">
            <Search
              size={14}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
            />
            <Input
              type="text"
              placeholder="Search domains or IPs..."
              className="w-full pl-9 bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.06)] focus:bg-[rgba(255,255,255,0.07)] transition-all rounded-xl border-[rgba(255,255,255,0.08)] h-9 text-foreground placeholder-muted-foreground"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Search traffic"
            />
          </div>
          
          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 relative" ref={filtersRef}>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border h-9 transition-colors flex-1 sm:flex-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2df4ff]/50 ${
                showFilters || activeFilterCount > 0
                  ? 'bg-[rgba(45,244,255,0.1)] border-[#2df4ff]/30 text-foreground' 
                  : 'bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.08)] border-[rgba(255,255,255,0.08)] text-foreground'
              }`}
            >
              <Filter size={14} className={activeFilterCount > 0 || showFilters ? "text-[#2df4ff]" : "text-muted-foreground"} />
              Filters
              {activeFilterCount > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-[#2df4ff]/20 text-[#2df4ff] border-none font-bold">
                  {activeFilterCount}
                </span>
              )}
            </button>
            
            {/* Custom Dropdown Popover */}
            {showFilters && (
              <div className="absolute right-0 top-[calc(100%+8px)] w-[280px] sm:w-[320px] bg-[#09090c]/95 backdrop-blur-xl border border-[rgba(255,255,255,0.1)] shadow-[0_10px_40px_rgba(0,0,0,0.5)] shadow-[#2df4ff]/5 p-4 rounded-2xl z-50 animate-in fade-in zoom-in-95 slide-in-from-top-2">
                <div className="space-y-4">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-semibold text-sm leading-none text-foreground">Refine Traffic</h4>
                    {activeFilterCount > 0 && (
                      <button onClick={clearFilters} className="text-[10px] text-muted-foreground hover:text-[#2df4ff] font-medium transition-colors">
                        Clear all
                      </button>
                    )}
                  </div>
                  
                  <div className="space-y-1.5">
                    <label className="text-xs text-muted-foreground font-medium block">Status</label>
                    <div className="relative">
                      <select 
                        value={statusFilter} 
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="w-full h-9 pl-3 pr-8 bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.06)] rounded-xl border border-[rgba(255,255,255,0.08)] text-foreground text-sm focus:outline-none focus:border-[#2df4ff]/50 appearance-none cursor-pointer transition-colors"
                      >
                        <option value="all" className="bg-[#09090c] text-foreground">All Status</option>
                        <option value="allowed" className="bg-[#09090c] text-foreground">Allowed Only</option>
                        <option value="blocked" className="bg-[#09090c] text-foreground">Blocked Only</option>
                      </select>
                      <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-muted-foreground">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                      </div>
                    </div>
                  </div>
                  
                  <div className="space-y-1.5">
                    <label className="text-xs text-muted-foreground font-medium block">Record Type</label>
                    <div className="relative">
                      <select 
                        value={typeFilter} 
                        onChange={(e) => setTypeFilter(e.target.value)}
                        className="w-full h-9 pl-3 pr-8 bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.06)] rounded-xl border border-[rgba(255,255,255,0.08)] text-foreground text-sm focus:outline-none focus:border-[#2df4ff]/50 appearance-none cursor-pointer transition-colors"
                      >
                        <option value="all" className="bg-[#09090c] text-foreground">All Types</option>
                        {uniqueTypes.map(t => (
                          <option key={t} value={t} className="bg-[#09090c] text-foreground">{t}</option>
                        ))}
                      </select>
                      <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-muted-foreground">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-muted-foreground font-medium block">Client Device</label>
                    <div className="relative">
                      <select 
                        value={deviceFilter} 
                        onChange={(e) => setDeviceFilter(e.target.value)}
                        className="w-full h-9 pl-3 pr-8 bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.06)] rounded-xl border border-[rgba(255,255,255,0.08)] text-foreground text-sm focus:outline-none focus:border-[#2df4ff]/50 appearance-none cursor-pointer transition-colors"
                      >
                        <option value="all" className="bg-[#09090c] text-foreground">All Devices</option>
                        {devices.map(d => (
                          <option key={d.mac} value={d.mac} className="bg-[#09090c] text-foreground">{d.label || d.hostname || d.mac}</option>
                        ))}
                      </select>
                      <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-muted-foreground">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <button
              onClick={() => setIsLive(!isLive)}
              className={`flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all h-9 flex-1 sm:flex-none ${
                isLive 
                  ? 'bg-[rgba(16,185,129,0.12)] hover:bg-[rgba(16,185,129,0.2)] border border-[rgba(16,185,129,0.3)] text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.15)]'
                  : 'bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.08)] text-muted-foreground border border-[rgba(255,255,255,0.08)]'
              }`}
              aria-label={isLive ? "Pause live updates" : "Resume live updates"}
            >
              <Activity size={14} className={isLive ? 'animate-pulse' : ''} />
              <span>{isLive ? 'Live' : 'Paused'}</span>
            </button>
          </div>
        </div>
      </PageHeader>

      <div className="flex-1 min-h-0 flex flex-col md:rounded-[1.25rem] md:border md:border-[rgba(45,244,255,0.15)] bg-[#09090c]/95 backdrop-blur-3xl shadow-[0_0_50px_rgba(45,244,255,0.05)] overflow-hidden mt-4 md:mt-0 relative">
        <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-[#2df4ff]/30 to-transparent pointer-events-none" />
        
        <div className="overflow-x-auto h-full overflow-y-auto custom-scrollbar">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead className="sticky top-0 bg-[#09090c]/95 backdrop-blur-xl z-10 shadow-sm border-b border-[rgba(255,255,255,0.08)]">
              <tr>
                <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Time</th>
                <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Client</th>
                <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Request</th>
                <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Type</th>
                <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(255,255,255,0.05)]">
              {loading && logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-16 text-center text-muted-foreground">
                    <Activity size={24} className="animate-spin mx-auto mb-3 opacity-50" />
                    <p className="text-sm">Listening for DNS traffic...</p>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-20 text-center text-muted-foreground">
                    <Search size={32} className="mx-auto mb-4 opacity-20" />
                    <h3 className="text-sm font-semibold text-foreground mb-1">No traffic found</h3>
                    <p className="text-xs text-muted-foreground mb-4">
                      Try adjusting your filters or search terms to find what you're looking for.
                    </p>
                    <Button variant="outline" size="sm" onClick={clearFilters} className="rounded-full bg-[rgba(255,255,255,0.04)] border-[rgba(255,255,255,0.08)] hover:bg-[rgba(255,255,255,0.08)] text-foreground">
                      Clear all filters
                    </Button>
                  </td>
                </tr>
              ) : (
                logs.map((log, idx) => {
                  const isBlocked = log.action === 'blocked' || log.action.startsWith('Filtered');
                  const keyStr = `${log.timestamp}-${log.device_mac}-${log.domain}-${idx}`;
                  
                  return (
                    <tr 
                      key={keyStr} 
                      className="hover:bg-[rgba(255,255,255,0.04)] transition-all duration-200 group cursor-pointer animate-fade-in hover:translate-x-1"
                      onClick={() => setSelectedLog(log)}
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap text-[11px] text-muted-foreground font-mono">
                        {format(new Date(log.timestamp.replace(' ', 'T') + 'Z'), 'MMM dd, HH:mm:ss')}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="p-1.5 bg-[rgba(255,255,255,0.04)] rounded-md group-hover:bg-[rgba(255,255,255,0.08)] transition-colors border border-[rgba(255,255,255,0.04)]">
                            <Monitor size={14} className="text-muted-foreground" />
                          </div>
                          <div className="flex flex-col">
                            <span className="text-xs font-semibold text-foreground">{log.hostname || log.device_ip}</span>
                            <span className="text-[10px] text-muted-foreground uppercase">{log.device_mac}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <Globe size={12} className="text-muted-foreground shrink-0" />
                          <span className="text-sm font-medium text-foreground truncate max-w-md" title={log.domain}>
                            {log.domain}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="px-1.5 py-0.5 rounded bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] text-[10px] font-mono text-muted-foreground">
                          {log.type}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            {isBlocked ? (
                              <>
                                <ShieldAlert size={14} className="text-rose-500 drop-shadow-[0_0_5px_rgba(244,63,94,0.4)]" />
                                <span className="text-xs text-rose-500 font-medium drop-shadow-[0_0_5px_rgba(244,63,94,0.2)]">Blocked</span>
                              </>
                            ) : (
                              <>
                                <ShieldCheck size={14} className="text-emerald-500 drop-shadow-[0_0_5px_rgba(16,185,129,0.4)]" />
                                <span className="text-xs text-emerald-500 font-medium drop-shadow-[0_0_5px_rgba(16,185,129,0.2)]">Allowed</span>
                              </>
                            )}
                          </div>
                          {log.action !== 'allowed' && log.action !== 'blocked' && (
                            <span className="text-[9px] text-muted-foreground ml-[22px] opacity-70">
                              {log.action.replace('Filtered', '').replace('NotFiltered', '') || log.action}
                            </span>
                          )}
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
      
      {/* Footer controls */}
      <div className="flex items-center justify-between mt-3 px-1">
        <span className="text-xs text-muted-foreground font-medium">
          Showing <span className="text-foreground">{logs.length}</span> entries
        </span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Rows per fetch</span>
          <div className="relative">
            <select 
              value={limit} 
              onChange={(e) => setLimit(e.target.value)}
              className="h-7 pl-2 pr-6 text-xs bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.06)] rounded-lg border border-[rgba(255,255,255,0.08)] text-foreground focus:outline-none focus:border-[#2df4ff]/50 appearance-none cursor-pointer transition-colors"
            >
              <option value="100" className="bg-[#09090c]">100</option>
              <option value="200" className="bg-[#09090c]">200</option>
              <option value="500" className="bg-[#09090c]">500</option>
              <option value="1000" className="bg-[#09090c]">1000</option>
            </select>
            <div className="absolute inset-y-0 right-1.5 flex items-center pointer-events-none text-muted-foreground">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
            </div>
          </div>
        </div>
      </div>
      
      {/* Slide-out Log Details (Native Implementation) */}
      <div 
        className={`fixed inset-0 z-50 pointer-events-none ${selectedLog ? 'visible' : 'invisible'}`}
      >
        {/* Backdrop */}
        <div 
          className={`absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300 pointer-events-auto ${selectedLog ? 'opacity-100' : 'opacity-0'}`}
          onClick={() => setSelectedLog(null)}
          aria-hidden="true"
        />
        
        {/* Panel */}
        <div 
          className={`absolute right-0 top-0 bottom-0 w-full sm:max-w-md bg-[#09090c]/95 backdrop-blur-2xl border-l border-[rgba(45,244,255,0.15)] shadow-[-20px_0_50px_rgba(0,0,0,0.5)] p-6 overflow-y-auto custom-scrollbar transition-transform duration-300 ease-out pointer-events-auto flex flex-col ${
            selectedLog ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="flex items-start justify-between mb-8 shrink-0">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground mb-1">
                <Globe className="text-[#2df4ff]" size={18} />
                DNS Request Details
              </h2>
              <p className="text-sm text-muted-foreground">
                Detailed telemetry for the selected query.
              </p>
            </div>
            <button 
              onClick={() => setSelectedLog(null)}
              className="p-2 -mr-2 -mt-2 rounded-lg bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.1)] transition-colors text-muted-foreground hover:text-foreground"
              aria-label="Close panel"
            >
              <X size={16} />
            </button>
          </div>
          
          {selectedLog && (
            <div className="space-y-6 flex-1">
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Query</h3>
                <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)] rounded-xl p-4 flex flex-col gap-2 hover:bg-[rgba(255,255,255,0.03)] transition-colors">
                  <div className="flex justify-between items-start border-b border-[rgba(255,255,255,0.05)] pb-3">
                    <span className="text-xs font-semibold text-muted-foreground">Domain</span>
                    <span className="text-sm font-medium text-foreground text-right break-all ml-4 selection:bg-[#2df4ff]/30">
                      {selectedLog.domain}
                    </span>
                  </div>
                  <div className="flex justify-between items-center border-b border-[rgba(255,255,255,0.05)] py-2">
                    <span className="text-xs font-semibold text-muted-foreground">Type</span>
                    <span className="text-xs font-mono px-2 py-0.5 bg-[rgba(255,255,255,0.05)] rounded-md text-foreground border border-[rgba(255,255,255,0.05)]">
                      {selectedLog.type}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-1">
                    <span className="text-xs font-semibold text-muted-foreground">Timestamp</span>
                    <span className="text-xs text-foreground font-mono">
                      {format(new Date(selectedLog.timestamp.replace(' ', 'T') + 'Z'), 'PPpp')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Client Device</h3>
                <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)] rounded-xl p-4 flex flex-col gap-2 hover:bg-[rgba(255,255,255,0.03)] transition-colors">
                  <div className="flex justify-between items-center border-b border-[rgba(255,255,255,0.05)] pb-3">
                    <span className="text-xs font-semibold text-muted-foreground">Hostname</span>
                    <span className="text-sm font-medium text-foreground">
                      {selectedLog.hostname || 'Unknown'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center border-b border-[rgba(255,255,255,0.05)] py-2">
                    <span className="text-xs font-semibold text-muted-foreground">IP Address</span>
                    <span className="text-xs font-mono text-foreground selection:bg-[#2df4ff]/30">
                      {selectedLog.device_ip}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-1">
                    <span className="text-xs font-semibold text-muted-foreground">MAC Address</span>
                    <span className="text-xs font-mono text-muted-foreground uppercase selection:bg-[#2df4ff]/30">
                      {selectedLog.device_mac}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Resolution</h3>
                <div className={`border rounded-xl p-4 flex flex-col gap-2 transition-colors ${
                  selectedLog.action === 'blocked' || selectedLog.action.startsWith('Filtered')
                    ? 'bg-[rgba(244,63,94,0.05)] border-[rgba(244,63,94,0.15)] hover:bg-[rgba(244,63,94,0.08)]'
                    : 'bg-[rgba(16,185,129,0.05)] border-[rgba(16,185,129,0.15)] hover:bg-[rgba(16,185,129,0.08)]'
                }`}>
                  <div className="flex items-center gap-2 mb-2">
                    {selectedLog.action === 'blocked' || selectedLog.action.startsWith('Filtered') ? (
                      <ShieldAlert className="text-rose-500 drop-shadow-[0_0_8px_rgba(244,63,94,0.5)]" size={16} />
                    ) : (
                      <ShieldCheck className="text-emerald-500 drop-shadow-[0_0_8px_rgba(16,185,129,0.5)]" size={16} />
                    )}
                    <span className={`text-sm font-bold ${
                      selectedLog.action === 'blocked' || selectedLog.action.startsWith('Filtered')
                        ? 'text-rose-500 drop-shadow-[0_0_8px_rgba(244,63,94,0.3)]'
                        : 'text-emerald-500 drop-shadow-[0_0_8px_rgba(16,185,129,0.3)]'
                    }`}>
                      {selectedLog.action === 'blocked' || selectedLog.action.startsWith('Filtered') ? 'Query Blocked' : 'Query Allowed'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-semibold text-muted-foreground">Raw Action</span>
                    <span className="text-xs text-foreground font-mono bg-[rgba(255,255,255,0.05)] px-2 py-1 rounded-md border border-[rgba(255,255,255,0.05)]">
                      {selectedLog.action}
                    </span>
                  </div>
                  {selectedLog.ap_label && (
                    <div className="flex justify-between items-center mt-2 pt-2 border-t border-[rgba(255,255,255,0.05)]">
                      <span className="text-xs font-semibold text-muted-foreground">Handled By</span>
                      <span className="text-xs text-foreground">
                        {selectedLog.ap_label}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
