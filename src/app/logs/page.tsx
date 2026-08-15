'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Filter, Download, FileText, Copy } from 'lucide-react';
import { formatDuration, intervalToDuration } from 'date-fns';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { Badge } from '@/components/ui/badge';
import { UptimeStrip } from '@/components/ui/uptime-strip';
import { StatCardSkeleton } from '@/components/ui/skeleton';
import { formatIST } from '@/lib/time';
import { useToast } from '@/components/ui/toast';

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
    <div className="flex flex-col md:h-full md:min-h-0">
      <PageHeader
        title="Downtime & Outage Logs"
        subtitle="Chronological audit history of AP connectivity drops"
        icon={FileText}
        onRefresh={fetchData}
        isRefreshing={isRefreshing}
      >
        {outages.length > 0 && (
          <button
            onClick={() => exportCSV(filtered)}
            className="btn-interactive flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-mono font-medium bg-zinc-900 hover:bg-zinc-800 border border-white/[0.08] text-zinc-300 hover:text-white cursor-pointer"
          >
            <Download size={12} />
            <span>Export CSV</span>
          </button>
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
          </div>
        ) : (
          <>
            {/* Top KPI Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 shrink-0">
              <StatCard
                label="Active Outages"
                value={active.length}
                subtitle={active.length === 0 ? 'All 4 AP nodes reachable' : 'Immediate attention required'}
                icon={AlertCircle}
                badge={
                  <Badge variant={active.length > 0 ? 'offline' : 'online'} dot>
                    {active.length > 0 ? `${active.length} Active` : 'Healthy'}
                  </Badge>
                }
              />
              <StatCard
                label="Resolved Events"
                value={resolved.length}
                subtitle="Historical recovery logs"
                icon={CheckCircle2}
              />
              <StatCard
                label="Longest Incident"
                value={longestOutage > 0 ? formatDur(longestOutage) : '—'}
                subtitle="Max continuous downtime"
                icon={Clock}
              />
            </div>

            {/* Router Uptime Strips Grid */}
            <div className="surface-card p-3.5 space-y-3 shrink-0">
              <span className="text-xs font-semibold text-zinc-200 block">Fleet Uptime Health</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {routers.map(r => (
                  <div key={r.id} className="p-2.5 rounded bg-zinc-900/60 border border-white/[0.04]">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-medium text-white truncate">{r.label}</span>
                      <span className="text-[10px] font-mono text-zinc-500">{r.ip}</span>
                    </div>
                    <UptimeStrip
                      label="30-day History"
                      uptimePercent={r.uptime_24h ?? 99.8}
                      count={20}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Active Outage Alert */}
            {active.length > 0 && (
              <div className="p-3 rounded bg-red-950/30 border border-red-500/20 flex items-center gap-2.5 text-xs font-mono text-red-400 shrink-0">
                <AlertCircle size={14} className="shrink-0 text-red-500" />
                <span>
                  {active.length} router{active.length > 1 ? 's' : ''} currently offline:{' '}
                  <span className="font-semibold text-white">{active.map(o => o.router_label).join(', ')}</span>
                </span>
              </div>
            )}

            {/* Filter Toolbar */}
            <div className="surface-card p-2 flex items-center gap-1.5 overflow-x-auto shrink-0">
              <span className="text-[10px] font-mono text-zinc-500 uppercase px-1.5 hidden sm:inline">Filter:</span>
              <button
                onClick={() => setFilterRouter('all')}
                className={`btn-interactive px-2.5 py-1 rounded text-xs font-mono font-medium cursor-pointer ${
                  filterRouter === 'all'
                    ? 'bg-zinc-800 text-white shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                All Routers ({outages.length})
              </button>
              {routers.map(r => {
                const count = outages.filter(o => o.router_id === r.id).length;
                return (
                  <button
                    key={r.id}
                    onClick={() => setFilterRouter(r.id)}
                    className={`btn-interactive px-2.5 py-1 rounded text-xs font-mono font-medium cursor-pointer ${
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

            {/* Logs List Table */}
            <div className="surface-card overflow-hidden flex-1 min-h-[300px] flex flex-col">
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
                <div className="divide-y divide-white/[0.04] overflow-y-auto">
                  {filtered.map((outage, i) => {
                    const isActive = !outage.ended_at;
                    return (
                      <div
                        key={`${outage.id || outage.router_id}-${i}`}
                        className="p-3 sm:p-3.5 hover:bg-zinc-900/40 transition-colors flex items-start gap-3 group"
                      >
                        <div className="mt-1">
                          <span
                            className={`w-2 h-2 rounded-full block ${
                              isActive ? 'bg-red-500' : 'bg-zinc-600'
                            }`}
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1.5">
                            <span className="text-xs font-semibold text-white">
                              {outage.router_label}
                            </span>
                            <button
                              onClick={() => copyIp(outage.router_ip)}
                              className="text-xs font-mono text-zinc-500 hover:text-zinc-300 flex items-center gap-1 cursor-pointer"
                              title="Copy IP"
                            >
                              <span>({outage.router_ip})</span>
                              <Copy size={10} className="opacity-0 group-hover:opacity-100" />
                            </button>
                            <Badge variant={isActive ? 'offline' : 'neutral'} dot={isActive}>
                              {isActive ? 'Ongoing' : 'Resolved'}
                            </Badge>
                            <span className="text-xs font-mono text-zinc-400 flex items-center gap-1 ml-auto">
                              <Clock size={11} className="text-zinc-500" />
                              {formatDur(outage.duration_seconds)}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono text-zinc-400">
                            <div>
                              <span className="text-[10px] text-zinc-500 uppercase block">Started</span>
                              <span className="text-zinc-300">
                                {formatIST(outage.started_at, 'yyyy-MM-dd HH:mm:ss')}
                              </span>
                            </div>
                            {outage.ended_at && (
                              <div>
                                <span className="text-[10px] text-zinc-500 uppercase block">Recovered</span>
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
          </>
        )}
      </div>
    </div>
  );
}
