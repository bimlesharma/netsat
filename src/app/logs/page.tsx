'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Filter, Download, FileText } from 'lucide-react';
import { formatDuration, intervalToDuration } from 'date-fns';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { Badge } from '@/components/ui/badge';
import { StatCardSkeleton } from '@/components/ui/skeleton';
import { formatIST } from '@/lib/time';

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
};

function formatDur(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const dur = intervalToDuration({ start: 0, end: seconds * 1000 });
  return formatDuration(dur, { format: ['hours', 'minutes', 'seconds'], zero: false });
}

const ROUTER_COLORS: Record<string, string> = {};
const PALETTE = ['#2df4ff', '#a855f7', '#10b981', '#f59e0b'];

function routerColor(id: string, routers: Router[]): string {
  if (!ROUTER_COLORS[id]) {
    const idx = routers.findIndex(r => r.id === id);
    ROUTER_COLORS[id] = PALETTE[idx % PALETTE.length] ?? '#71717a';
  }
  return ROUTER_COLORS[id];
}

function exportCSV(outages: Outage[]) {
  const header = 'Router,IP,Started At (IST),Ended At (IST),Duration (s),Status\n';
  const rows = outages.map(o =>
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
  a.download = `outages-${formatIST(new Date(), 'yyyy-MM-dd')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function LogsPage() {
  const [outages, setOutages] = useState<Outage[]>([]);
  const [routers, setRouters] = useState<Router[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterRouter, setFilterRouter] = useState<string>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);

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

  const filtered = filterRouter === 'all' ? outages : outages.filter(o => o.router_id === filterRouter);
  const active = outages.filter(o => !o.ended_at);
  const resolved = outages.filter(o => !!o.ended_at);
  const longestOutage = outages.reduce((max, o) => Math.max(max, o.duration_seconds), 0);

  return (
    <div>
      <PageHeader
        title="Downtime & Outage Logs"
        subtitle="Complete chronological history of network outages and connectivity drops"
        icon={FileText}
        onRefresh={fetchData}
        isRefreshing={isRefreshing}
      >
        {outages.length > 0 && (
          <button
            onClick={() => exportCSV(filtered)}
            className="btn-interactive flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[rgba(45,244,255,0.1)] hover:bg-[rgba(45,244,255,0.18)] border border-[rgba(45,244,255,0.25)] text-primary cursor-pointer"
          >
            <Download size={13} /> Export CSV
          </button>
        )}
      </PageHeader>

      <div className="flex-1 min-h-0 flex flex-col md:rounded-[1.25rem] md:border md:border-[rgba(45,244,255,0.15)] bg-[#09090c]/95 backdrop-blur-3xl shadow-[0_0_50px_rgba(45,244,255,0.05)] p-4 sm:p-5 overflow-hidden">
        <div className="h-full overflow-y-auto custom-scrollbar pr-1">
          {loading ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCardSkeleton />
                <StatCardSkeleton />
                <StatCardSkeleton />
              </div>
            </div>
          ) : (
            <>
              {/* Summary KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                <StatCard
                  label="Active Outages"
                  value={active.length}
                  subtitle={active.length === 0 ? 'All 4 routers communicating normally' : 'Immediate attention required'}
                  icon={AlertCircle}
                  color={active.length > 0 ? '#f43f5e' : '#10b981'}
                  badge={
                    <Badge variant={active.length > 0 ? 'offline' : 'online'} dot>
                      {active.length > 0 ? 'Ongoing Outage' : 'Stable'}
                    </Badge>
                  }
                />
                <StatCard
                  label="Resolved Outages"
                  value={resolved.length}
                  subtitle="Recovered downtime events"
                  icon={CheckCircle2}
                  color="#2df4ff"
                />
                <StatCard
                  label="Longest Outage"
                  value={longestOutage > 0 ? formatDur(longestOutage) : '—'}
                  subtitle="Maximum continuous downtime"
                  icon={Clock}
                  color="#f59e0b"
                />
              </div>

              {/* Active Outage Warning Banner */}
              {active.length > 0 && (
                <div className="p-4 rounded-xl mb-6 bg-[rgba(244,63,94,0.1)] border border-[rgba(244,63,94,0.3)] flex items-center gap-3">
                  <AlertCircle size={18} className="text-rose-500 shrink-0" />
                  <p className="text-xs sm:text-sm text-[#fda4af] font-semibold">
                    {active.length} router{active.length > 1 ? 's' : ''} currently unreachable:{' '}
                    <span className="font-bold text-foreground">{active.map(o => o.router_label).join(', ')}</span>
                  </p>
                </div>
              )}

              {/* Router Filter Chips */}
              <div className="flex items-center gap-2 mb-4 overflow-x-auto pb-1">
                <Filter size={13} className="text-muted-foreground shrink-0" />
                <button
                  onClick={() => setFilterRouter('all')}
                  className={`btn-interactive px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer ${
                    filterRouter === 'all'
                      ? 'bg-[rgba(45,244,255,0.15)] text-primary'
                      : 'bg-[rgba(255,255,255,0.03)] text-muted-foreground hover:text-foreground'
                  }`}
                >
                  All Routers
                </button>
                {routers.map(r => (
                  <button
                    key={r.id}
                    onClick={() => setFilterRouter(r.id)}
                    className={`btn-interactive px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer ${
                      filterRouter === r.id
                        ? 'bg-[rgba(45,244,255,0.15)] text-primary'
                        : 'bg-[rgba(255,255,255,0.03)] text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {r.label.split(' ')[0]} ({r.ip.split('.').slice(2).join('.')})
                  </button>
                ))}
              </div>

              {/* Timeline Card */}
              <div className="glass-card overflow-hidden">
                {filtered.length === 0 ? (
                  <div className="text-center py-16 px-4">
                    <CheckCircle2 size={36} className="text-emerald-500 opacity-60 mx-auto mb-3" />
                    <h3 className="text-sm font-bold text-foreground mb-1">Zero Outages Recorded</h3>
                    <p className="text-xs text-muted-foreground">
                      {outages.length === 0
                        ? 'Your network is rock solid! No connectivity drops recorded.'
                        : 'No outages logged for the selected router.'}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[rgba(255,255,255,0.04)]">
                    {filtered.map((outage, i) => {
                      const isActive = !outage.ended_at;
                      const color = routerColor(outage.router_id, routers);
                      return (
                        <div
                          key={`${outage.id || outage.router_id}-${i}`}
                          className="p-4 sm:p-5 hover:bg-[rgba(255,255,255,0.02)] transition-colors flex items-start gap-4"
                        >
                          {/* Pulse Status Bullet */}
                          <div className="shrink-0 mt-1">
                            <span
                              className={`w-3 h-3 rounded-full block ${
                                isActive ? 'bg-[#f43f5e] pulse-red' : 'bg-[#71717a]'
                              }`}
                            />
                          </div>

                          {/* Outage Details */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2.5 flex-wrap mb-2">
                              <span
                                className="px-2.5 py-0.5 rounded-full text-xs font-bold"
                                style={{
                                  backgroundColor: `${color}18`,
                                  border: `1px solid ${color}35`,
                                  color,
                                }}
                              >
                                {outage.router_label}
                              </span>
                              <Badge variant={isActive ? 'offline' : 'neutral'} dot={isActive}>
                                {isActive ? 'Ongoing Outage' : 'Resolved'}
                              </Badge>
                              <span className="text-xs text-muted-foreground font-mono flex items-center gap-1">
                                <Clock size={11} /> {formatDur(outage.duration_seconds)}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                              <div>
                                <p className="text-[10px] font-semibold text-[#52525b] uppercase tracking-wider">
                                  Started (IST)
                                </p>
                                <p className="text-[#d4d4d8] font-mono mt-0.5">
                                  {formatIST(outage.started_at, 'MMM d, yyyy HH:mm:ss')}
                                </p>
                              </div>
                              {outage.ended_at && (
                                <div>
                                  <p className="text-[10px] font-semibold text-[#52525b] uppercase tracking-wider">
                                    Recovered (IST)
                                  </p>
                                  <p className="text-[#d4d4d8] font-mono mt-0.5">
                                    {formatIST(outage.ended_at, 'MMM d, yyyy HH:mm:ss')}
                                  </p>
                                </div>
                              )}
                              <div>
                                <p className="text-[10px] font-semibold text-[#52525b] uppercase tracking-wider">
                                  Router IP
                                </p>
                                <p className="text-muted-foreground font-mono mt-0.5">{outage.router_ip}</p>
                              </div>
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
    </div>
  );
}
