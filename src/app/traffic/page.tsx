'use client';

import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { Activity, Search, ShieldCheck, ShieldAlert, Monitor, Globe } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';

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

export default function TrafficPage() {
  const [logs, setLogs] = useState<DnsLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'allowed' | 'blocked'>('all');
  const [isLive, setIsLive] = useState(true);
  const [limit, setLimit] = useState(200);

  const fetchLogs = async () => {
    try {
      const res = await fetch(`/api/traffic?limit=${limit}`);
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
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchLogs();
    let interval: NodeJS.Timeout;
    if (isLive) {
      interval = setInterval(fetchLogs, 3000);
    }
    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLive, limit]);

  const filteredLogs = logs.filter((log) => {
    const matchesSearch = 
      log.domain.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.hostname || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.device_ip.includes(searchTerm);
      
    if (!matchesSearch) return false;

    const isBlocked = log.action === 'blocked' || log.action.startsWith('Filtered');
    if (statusFilter === 'allowed' && isBlocked) return false;
    if (statusFilter === 'blocked' && !isBlocked) return false;

    return true;
  });

  return (
    <div>
      <PageHeader
        title="Network Traffic"
        subtitle="Live DNS requests intercepted by the worker"
        icon={Globe}
        onRefresh={fetchLogs}
      >
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search
              size={14}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
            />
            <input
              type="text"
              placeholder="Search domains or IPs..."
              className="w-full pl-9 pr-4 py-2 bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.06)] focus:bg-[rgba(255,255,255,0.07)] border border-border focus:border-[rgba(45,244,255,0.3)] rounded-xl text-sm text-foreground placeholder-muted-foreground outline-none transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'allowed' | 'blocked')}
            className="px-3 py-2 rounded-xl bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.06)] border border-border text-sm text-foreground outline-none cursor-pointer"
          >
            <option value="all" className="bg-background">All Status</option>
            <option value="allowed" className="bg-background">Allowed Only</option>
            <option value="blocked" className="bg-background">Blocked Only</option>
          </select>

          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="px-3 py-2 rounded-xl bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.06)] border border-border text-sm text-foreground outline-none cursor-pointer"
          >
            <option value={100} className="bg-background">100 logs</option>
            <option value={200} className="bg-background">200 logs</option>
            <option value={500} className="bg-background">500 logs</option>
            <option value={1000} className="bg-background">1000 logs</option>
          </select>

          <button
            onClick={() => setIsLive(!isLive)}
            className={`btn-interactive flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              isLive 
                ? 'bg-[rgba(16,185,129,0.12)] hover:bg-[rgba(16,185,129,0.2)] border border-[rgba(16,185,129,0.3)] text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.15)]'
                : 'bg-[rgba(255,255,255,0.04)] text-muted-foreground border border-border'
            }`}
          >
            <Activity size={14} className={isLive ? 'animate-pulse' : ''} />
            <span>{isLive ? 'Live' : 'Paused'}</span>
          </button>
        </div>
      </PageHeader>

      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead className="sticky top-0 bg-[#09090b] z-10">
              <tr className="border-b border-border bg-white/5">
                <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Time</th>
                <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Client</th>
                <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Request</th>
                <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Type</th>
                <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {loading && logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">
                    <Activity size={24} className="animate-spin mx-auto mb-3 opacity-50" />
                    <p className="text-sm">Listening for DNS traffic...</p>
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground text-sm">
                    No traffic matching your search.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log, idx) => (
                  <tr key={`${log.timestamp}-${idx}`} className="hover:bg-white/5 transition-colors group">
                    <td className="px-4 py-3.5 whitespace-nowrap text-[11px] text-muted-foreground">
                      {format(new Date(log.timestamp.replace(' ', 'T') + 'Z'), 'HH:mm:ss')}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="p-1.5 bg-white/5 rounded-md group-hover:bg-white/10 transition-colors">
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
                        <span className="text-sm font-medium text-foreground truncate max-w-md">
                          {log.domain}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="px-1.5 py-0.5 rounded bg-white/5 border border-border text-[10px] font-mono text-muted-foreground">
                        {log.type}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5">
                          {log.action === 'blocked' || log.action.startsWith('Filtered') ? (
                            <>
                              <ShieldAlert size={14} className="text-rose-500" />
                              <span className="text-xs text-rose-500 font-medium">Blocked</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck size={14} className="text-emerald-500" />
                              <span className="text-xs text-emerald-500 font-medium">Allowed</span>
                            </>
                          )}
                        </div>
                        {log.action !== 'allowed' && log.action !== 'blocked' && (
                          <span className="text-[9px] text-muted-foreground ml-[22px] opacity-70">
                            {log.action.replace('Filtered', '')}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
