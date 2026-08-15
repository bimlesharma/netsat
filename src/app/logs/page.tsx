'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Download, RefreshCw, Copy, ShieldAlert } from 'lucide-react';
import { formatDuration, intervalToDuration } from 'date-fns';
import { MetricRibbon } from '@/components/ui/metric-ribbon';
import { Badge } from '@/components/ui/badge';
import { UptimeStrip } from '@/components/ui/uptime-strip';
import { formatIST } from '@/lib/time';
import { useToast } from '@/components/ui/toast';
import { TopBarActions } from '@/lib/topbar-context';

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
  ip: string;
  uptime_24h?: number | null;
};

function formatDur(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const dur = intervalToDuration({ start: 0, end: seconds * 1000 });
  return formatDuration(dur, { format: ['hours', 'minutes', 'seconds'], zero: false });
}

export default function LogsPage() {
  const [outages, setOutages] = useState<Outage[]>([]);
  const [routers, setRouters] = useState<Router[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterRouter, setFilterRouter] = useState<string>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const { toast } = useToast();

  const fetchData = async () => {
    setIsRefreshing(true);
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
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchData();
    const iv = setInterval(fetchData, 30_000);
    return () => clearInterval(iv);
  }, []);

  const exportCSV = (records: Outage[]) => {
    if (records.length === 0) {
      toast('No records to export', 'info');
      return;
    }
    const header = 'Router,IP,Started At (IST),Ended At (IST),Duration (s),Status\n';
    const rows = records.map(o =>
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
    a.download = `netsat-outages-${formatIST(new Date(), 'yyyy-MM-dd')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Exported outages to CSV', 'success');
  };

  const copyIp = (ip: string) => {
    navigator.clipboard.writeText(ip);
    toast(`Copied ${ip} to clipboard`, 'success');
  };

  const filtered = filterRouter === 'all' ? outages : outages.filter(o => o.router_id === filterRouter);
  const active = outages.filter(o => !o.ended_at);
  const resolved = outages.filter(o => !!o.ended_at);
  const longestOutage = outages.reduce((max, o) => Math.max(max, o.duration_seconds), 0);

  return (
    <>
      {/* Declarative TopBar Portal */}
      <TopBarActions>
        <div className="flex items-center gap-1.5">
          {outages.length > 0 && (
            <button
              onClick={() => exportCSV(filtered)}
              className="btn-interactive flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-zinc-900 hover:bg-zinc-800 border border-white/[0.08] text-zinc-300 hover:text-white cursor-pointer"
            >
              <Download size={11} />
              <span>Export CSV</span>
            </button>
          )}
          <button
            onClick={fetchData}
            className="p-1 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            title="Refresh Logs"
          >
            <RefreshCw size={11} className={isRefreshing ? 'animate-spin' : ''} />
          </button>
        </div>
      </TopBarActions>

      <div className="flex-1 min-h-0 flex flex-col space-y-2 overflow-hidden">
        {/* Single-Line Telemetry Metric Ribbon */}
        <MetricRibbon
          metrics={[
            {
              label: 'Active Outages',
              value: active.length === 0 ? '0 (Healthy)' : `${active.length} Offline`,
              icon: AlertCircle,
              dotColor: active.length === 0 ? '#10b981' : '#ef4444',
            },
            {
              label: 'Resolved Incidents',
              value: resolved.length,
              icon: CheckCircle2,
            },
            {
              label: 'Max Downtime Event',
              value: longestOutage > 0 ? formatDur(longestOutage) : '0s',
              icon: Clock,
            },
          ]}
        />

        {/* Compact Fleet Uptime Strip */}
        <div className="surface-card p-2 shrink-0">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {routers.map(r => (
              <div key={r.id} className="p-1.5 rounded bg-zinc-900/60 border border-white/[0.04]">
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-xs font-medium text-white truncate">{r.label}</span>
                  <span className="text-[9.5px] font-mono text-zinc-500">{r.ip}</span>
                </div>
                <UptimeStrip
                  label="30d History"
                  uptimePercent={r.uptime_24h ?? 99.8}
                  count={16}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Active Outage Alert */}
        {active.length > 0 && (
          <div className="p-2 rounded bg-red-950/30 border border-red-500/20 flex items-center gap-2 text-xs font-mono text-red-400 shrink-0">
            <ShieldAlert size={13} className="shrink-0 text-red-500" />
            <span>
              {active.length} node{active.length > 1 ? 's' : ''} offline:{' '}
              <span className="font-semibold text-white">{active.map(o => o.router_label).join(', ')}</span>
            </span>
          </div>
        )}

        {/* Filter Toolbar + Continuous Logs Frame */}
        <div className="surface-card overflow-hidden flex-1 min-h-0 flex flex-col animate-fade-in">
          <div className="p-1.5 border-b border-white/[0.08] flex items-center gap-1.5 overflow-x-auto shrink-0 bg-zinc-900/60">
            <span className="text-[10px] font-mono text-zinc-500 uppercase px-1 hidden sm:inline">Filter:</span>
            <button
              onClick={() => setFilterRouter('all')}
              className={`btn-interactive px-2 py-0.5 rounded text-[10.5px] font-mono cursor-pointer ${
                filterRouter === 'all'
                  ? 'bg-zinc-800 text-white shadow-xs'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              All ({outages.length})
            </button>
            {routers.map(r => {
              const count = outages.filter(o => o.router_id === r.id).length;
              return (
                <button
                  key={r.id}
                  onClick={() => setFilterRouter(r.id)}
                  className={`btn-interactive px-2 py-0.5 rounded text-[10.5px] font-mono cursor-pointer ${
                    filterRouter === r.id
                      ? 'bg-zinc-800 text-white shadow-xs'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {r.label} ({count})
                </button>
              );
            })}
          </div>

          {/* Logs List */}
          <div className="overflow-y-auto flex-1 custom-scrollbar">
            {filtered.length === 0 ? (
              <div className="text-center py-16 px-4 my-auto">
                <CheckCircle2 size={24} className="text-emerald-500 mx-auto mb-2 opacity-80" />
                <h3 className="text-xs font-semibold text-white mb-0.5">Zero Outages Recorded</h3>
                <p className="text-xs font-mono text-zinc-500">
                  {outages.length === 0
                    ? 'No connectivity drops recorded across all access points.'
                    : 'No downtime events recorded for this specific node.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.04]">
                {filtered.map((outage, i) => {
                  const isActive = !outage.ended_at;
                  return (
                    <div
                      key={`${outage.id || outage.router_id}-${i}`}
                      className="p-2 sm:p-2.5 hover:bg-zinc-900/40 transition-colors flex items-start gap-2.5 group"
                    >
                      <div className="mt-1">
                        <span
                          className={`w-2 h-2 rounded-full block ${
                            isActive ? 'bg-red-500' : 'bg-zinc-600'
                          }`}
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-0.5">
                          <span className="text-xs font-semibold text-white">
                            {outage.router_label}
                          </span>
                          <button
                            onClick={() => copyIp(outage.router_ip)}
                            className="text-xs font-mono text-zinc-500 hover:text-zinc-300 flex items-center gap-1 cursor-pointer"
                            title="Copy IP"
                          >
                            <span>({outage.router_ip})</span>
                            <Copy size={9} className="opacity-0 group-hover:opacity-100" />
                          </button>
                          <Badge variant={isActive ? 'offline' : 'neutral'} dot={isActive}>
                            {isActive ? 'Ongoing' : 'Resolved'}
                          </Badge>
                          <span className="text-xs font-mono text-zinc-400 flex items-center gap-1 ml-auto">
                            <Clock size={10} className="text-zinc-500" />
                            {formatDur(outage.duration_seconds)}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] font-mono text-zinc-400">
                          <div>
                            <span className="text-[9px] text-zinc-500 uppercase block">Started</span>
                            <span className="text-zinc-300">
                              {formatIST(outage.started_at, 'yyyy-MM-dd HH:mm:ss')}
                            </span>
                          </div>
                          {outage.ended_at && (
                            <div>
                              <span className="text-[9px] text-zinc-500 uppercase block">Recovered</span>
                              <span className="text-zinc-300">
                                {formatIST(outage.ended_at, 'yyyy-MM-dd HH:mm:ss')}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
