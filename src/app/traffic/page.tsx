'use client';

import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { Activity, Search, ShieldCheck, ShieldAlert, Monitor, Globe, Filter } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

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
  const [isLive, setIsLive] = useState(true);

  const fetchLogs = async () => {
    try {
      const res = await fetch('/api/traffic?limit=200');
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
    fetchLogs();
    let interval: NodeJS.Timeout;
    if (isLive) {
      interval = setInterval(fetchLogs, 3000);
    }
    return () => clearInterval(interval);
  }, [isLive]);

  const filteredLogs = logs.filter(
    (log) =>
      log.domain.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.hostname || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.device_ip.includes(searchTerm)
  );

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-6 border-b border-zinc-800 bg-black/40 backdrop-blur-md">
        <div>
          <h1 className="text-3xl font-light text-white tracking-tight flex items-center gap-3">
            <Globe className="w-8 h-8 text-blue-500" />
            Network Traffic
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Live DNS requests intercepted by the worker
          </p>
        </div>
        
        <div className="flex items-center gap-4 mt-4 sm:mt-0">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              placeholder="Search domains or IPs..."
              className="pl-9 pr-4 py-2 bg-zinc-900 border border-zinc-800 rounded-full text-sm text-zinc-300 focus:outline-none focus:border-zinc-700 w-64"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <button
            onClick={() => setIsLive(!isLive)}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-colors ${
              isLive 
                ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' 
                : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
            }`}
          >
            <Activity className={`w-4 h-4 ${isLive ? 'animate-pulse' : ''}`} />
            {isLive ? 'Live' : 'Paused'}
          </button>
        </div>
      </div>

      {/* Logs Table */}
      <div className="flex-1 overflow-auto p-6">
        <div className="border border-zinc-800 rounded-2xl bg-zinc-950 overflow-hidden shadow-2xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-zinc-900/50 text-zinc-400 text-xs uppercase tracking-wider">
                <th className="px-6 py-4 font-medium">Time</th>
                <th className="px-6 py-4 font-medium">Client</th>
                <th className="px-6 py-4 font-medium">Request</th>
                <th className="px-6 py-4 font-medium">Type</th>
                <th className="px-6 py-4 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {loading && logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-zinc-500">
                    <Activity className="w-6 h-6 animate-spin mx-auto mb-3 opacity-50" />
                    Listening for DNS traffic...
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-zinc-500">
                    No traffic matching your search.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log, idx) => (
                  <tr key={`${log.timestamp}-${idx}`} className="hover:bg-zinc-900/30 transition-colors group">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-zinc-500">
                      {format(new Date(log.timestamp.replace(' ', 'T') + 'Z'), 'HH:mm:ss')}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-zinc-900 rounded-lg group-hover:bg-zinc-800 transition-colors">
                          <Monitor className="w-4 h-4 text-zinc-400" />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-sm text-zinc-200">{log.hostname || log.device_ip}</span>
                          <span className="text-xs text-zinc-500">{log.device_mac}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <Globe className="w-3.5 h-3.5 text-zinc-500" />
                        <span className="text-sm font-medium text-zinc-300 truncate max-w-md">
                          {log.domain}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <Badge className="text-xs font-mono text-zinc-400 bg-zinc-900 border border-zinc-800">
                        {log.type}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {log.action === 'blocked' ? (
                          <>
                            <ShieldAlert className="w-4 h-4 text-red-400" />
                            <span className="text-sm text-red-400 font-medium">Blocked</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-4 h-4 text-emerald-400/70" />
                            <span className="text-sm text-emerald-400/70 font-medium">Allowed</span>
                          </>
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
