'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Network,
  Server,
  Zap,
  Search,
  RefreshCw,
  GitFork,
  Radio,
  ExternalLink,
  Copy,
  Check,
  X,
  Wifi,
  Circle,
  Clock,
  Smartphone,
} from 'lucide-react';
import { TopologyGraph, TopologyNode, RouterData, DeviceData } from '@/components/topology-graph';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { Badge } from '@/components/ui/badge';
import { StatCardSkeleton } from '@/components/ui/skeleton';
import { formatDistanceIST, isRecentlyActive } from '@/lib/time';
import { useCurrentDevice } from '@/lib/current-device';

export default function TopologyPage() {
  const [routers, setRouters] = useState<RouterData[]>([]);
  const [devices, setDevices] = useState<DeviceData[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedNode, setSelectedNode] = useState<TopologyNode | null>(null);
  const [layoutMode, setLayoutMode] = useState<'tree' | 'radial'>('tree');
  const [search, setSearch] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const { currentIp, isCurrentDevice } = useCurrentDevice(devices);

  const fetchData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [routersRes, devicesRes] = await Promise.all([
        fetch('/api/routers'),
        fetch('/api/devices'),
      ]);
      const routersData = await routersRes.json();
      const devicesData = await devicesRes.json();

      setRouters(Array.isArray(routersData) ? routersData : []);
      setDevices(Array.isArray(devicesData) ? devicesData : []);
    } catch (e) {
      console.error('Failed to load topology data:', e);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchData();
    const iv = setInterval(fetchData, 15_000);
    return () => clearInterval(iv);
  }, [fetchData]);

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const onlineRouters = routers.filter(r => r.is_online === 1).length;
  const activeDevices = devices.filter(d => isRecentlyActive(d.last_seen)).length;
  const avgLatency =
    routers.filter(r => r.is_online === 1 && r.latency_ms > 0).reduce((s, r, _, a) => s + r.latency_ms / a.length, 0);

  // Clients connected to selected router (if a router is selected)
  const connectedClients = selectedNode && (selectedNode.type === 'main_router' || selectedNode.type === 'ap')
    ? devices.filter(d => d.label === selectedNode.label)
    : [];

  return (
    <div>
      <PageHeader
        title="Network Topology Map"
        subtitle="Live mesh layout & physical device association across all 4 access points"
        icon={Network}
        onRefresh={fetchData}
        isRefreshing={isRefreshing}
      >
        <div className="flex items-center gap-2 flex-wrap">
          {currentIp && (
            <Badge variant="cyan" className="hidden sm:inline-flex font-semibold">
              You: {currentIp}
            </Badge>
          )}

          {/* Layout Mode Toggle */}
          <div className="flex bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] p-1 rounded-xl gap-1">
            <button
              onClick={() => setLayoutMode('tree')}
              className={`btn-interactive flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                layoutMode === 'tree'
                  ? 'bg-[rgba(45,244,255,0.15)] text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <GitFork size={13} />
              <span className="hidden sm:inline">Tree View</span>
            </button>
            <button
              onClick={() => setLayoutMode('radial')}
              className={`btn-interactive flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                layoutMode === 'radial'
                  ? 'bg-[rgba(45,244,255,0.15)] text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Radio size={13} />
              <span className="hidden sm:inline">Radial Orbit</span>
            </button>
          </div>

          {/* Active Only Filter */}
          <button
            onClick={() => setActiveOnly(v => !v)}
            className={`btn-interactive px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer border ${
              activeOnly
                ? 'bg-[rgba(16,185,129,0.12)] border-[rgba(16,185,129,0.3)] text-[#34d399]'
                : 'bg-[rgba(255,255,255,0.04)] border-[rgba(255,255,255,0.08)] text-muted-foreground hover:text-foreground'
            }`}
          >
            {activeOnly ? '● Active Only' : '○ All Devices'}
          </button>
        </div>
      </PageHeader>

      <div className="flex-1 min-h-0 flex flex-col md:rounded-[1.25rem] md:border md:border-[rgba(45,244,255,0.15)] bg-[#09090c]/95 backdrop-blur-3xl shadow-[0_0_50px_rgba(45,244,255,0.05)] p-4 sm:p-5 overflow-hidden">
        <div className="h-full overflow-y-auto custom-scrollbar pr-1">
          {loading ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCardSkeleton />
                <StatCardSkeleton />
                <StatCardSkeleton />
                <StatCardSkeleton />
              </div>
            </div>
          ) : (
            <>
              {/* Summary KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                <StatCard
                  label="Access Points"
                  value={`${onlineRouters} / ${routers.length}`}
                  subtitle="All 4 routers responding"
                  icon={Server}
                  color={onlineRouters === routers.length ? '#10b981' : '#f43f5e'}
                />
                <StatCard
                  label="Connected Clients"
                  value={devices.length}
                  subtitle="Total nodes discovered"
                  icon={Wifi}
                  color="#2df4ff"
                />
                <StatCard
                  label="Active Clients (5m)"
                  value={activeDevices}
                  subtitle="Transmitting packets"
                  icon={Circle}
                  color="#10b981"
                />
                <StatCard
                  label="Mesh Latency"
                  value={avgLatency > 0 ? `${Math.round(avgLatency)} ms` : '—'}
                  subtitle="Average AP ping"
                  icon={Zap}
                  color="#f59e0b"
                />
              </div>

              {/* Search Input Bar */}
              <div className="relative mb-4 max-w-md">
                <Search
                  size={14}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                />
                <input
                  type="text"
                  placeholder="Search nodes by IP, MAC, hostname, vendor..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.06)] focus:bg-[rgba(255,255,255,0.07)] border border-[rgba(255,255,255,0.08)] focus:border-[rgba(45,244,255,0.3)] rounded-xl text-sm text-foreground placeholder-[#71717a] outline-none transition-all"
                />
              </div>

              {/* Main Layout: Responsive Grid (Canvas + Slide-over / Bottom Drawer) */}
              <div className={`grid gap-6 transition-all duration-300 ${selectedNode ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1'}`}>
                {/* Canvas Container */}
                <div className={selectedNode ? 'lg:col-span-2' : 'w-full'}>
                  <TopologyGraph
                    routers={routers}
                    devices={devices}
                    selectedNodeId={selectedNode?.id ?? null}
                    onSelectNode={setSelectedNode}
                    layoutMode={layoutMode}
                    filterQuery={search}
                    activeOnly={activeOnly}
                    currentDeviceIp={currentIp}
                  />
                </div>

                {/* Slide-over Node Inspector Drawer */}
                {selectedNode && (
                  <div className="glass-card p-5 sm:p-6 rounded-2xl flex flex-col max-h-[680px] overflow-y-auto border border-[rgba(45,244,255,0.25)] shadow-2xl animate-in fade-in zoom-in-95 duration-200">
                    {/* Drawer Header */}
                    <div className="flex items-start justify-between gap-3 mb-4 pb-4 border-b border-[rgba(255,255,255,0.06)]">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant={selectedNode.type === 'gateway' ? 'purple' : selectedNode.type === 'main_router' ? 'cyan' : selectedNode.type === 'ap' ? 'cyan' : 'online'}>
                            {selectedNode.type.replace('_', ' ').toUpperCase()}
                          </Badge>
                          {(isCurrentDevice(selectedNode.ip) || (selectedNode.mac && isCurrentDevice(selectedNode.mac))) && (
                            <Badge variant="cyan" className="font-bold">
                              ★ This Device (You)
                            </Badge>
                          )}
                        </div>
                        <h3 className="text-lg font-extrabold text-foreground mt-2 truncate">
                          {selectedNode.label}
                        </h3>
                      </div>
                      <button
                        onClick={() => setSelectedNode(null)}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-[rgba(255,255,255,0.06)] transition-colors cursor-pointer"
                        aria-label="Close details"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    {/* Status Indicator */}
                    <div className="flex items-center gap-2 mb-4">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${selectedNode.isOnline ? 'bg-[#10b981] pulse-green' : 'bg-[#f43f5e] pulse-red'}`}
                      />
                      <span className={`text-xs font-semibold ${selectedNode.isOnline ? 'text-[#34d399]' : 'text-[#fda4af]'}`}>
                        {selectedNode.isOnline ? 'Active on Network' : 'Offline / Unreachable'}
                      </span>
                    </div>

                    {/* Node Metadata Cards */}
                    <div className="space-y-3 mb-5">
                      {/* IP Address */}
                      <div className="p-3 rounded-xl bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)]">
                        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">IP Address</p>
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-sm font-semibold text-foreground">{selectedNode.ip}</span>
                          <button
                            onClick={() => copyToClipboard(selectedNode.ip, 'ip')}
                            className="btn-interactive p-1 text-muted-foreground hover:text-primary cursor-pointer"
                            title="Copy IP"
                          >
                            {copiedField === 'ip' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                          </button>
                        </div>
                      </div>

                      {/* MAC Address */}
                      {selectedNode.mac && (
                        <div className="p-3 rounded-xl bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)]">
                          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">MAC Address</p>
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-xs text-[#a1a1aa]">{selectedNode.mac}</span>
                            <button
                              onClick={() => copyToClipboard(selectedNode.mac!, 'mac')}
                              className="btn-interactive p-1 text-muted-foreground hover:text-primary cursor-pointer"
                              title="Copy MAC"
                            >
                              {copiedField === 'mac' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Vendor / Hostname */}
                      {(selectedNode.vendor || selectedNode.hostname) && (
                        <div className="p-3 rounded-xl bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)]">
                          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Vendor / Hostname</p>
                          <p className="text-xs font-semibold text-foreground">
                            {selectedNode.vendor || selectedNode.hostname}
                          </p>
                        </div>
                      )}

                      {/* Router Telemetry */}
                      {selectedNode.latencyMs !== undefined && (
                        <div className="grid grid-cols-2 gap-2">
                          <div className="p-3 rounded-xl bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)]">
                            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">Latency</p>
                            <p className="text-base font-bold text-emerald-500">{Math.round(selectedNode.latencyMs)} ms</p>
                          </div>
                          <div className="p-3 rounded-xl bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)]">
                            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">24H Uptime</p>
                            <p className="text-base font-bold text-primary">{selectedNode.uptime24h ?? 100}%</p>
                          </div>
                        </div>
                      )}

                      {/* Last Seen */}
                      {selectedNode.lastSeen && (
                        <div className="p-3 rounded-xl bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)]">
                          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">Last Seen (IST)</p>
                          <p className="text-xs text-[#a1a1aa] flex items-center gap-1.5 mt-0.5">
                            <Clock size={11} className="text-primary" />
                            {formatDistanceIST(selectedNode.lastSeen)}
                          </p>
                        </div>
                      )}

                      {/* Assign Access Point Selector (for device nodes) */}
                      {selectedNode.type === 'device' && selectedNode.mac && (
                        <div className="p-3 rounded-xl bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)]">
                          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                            Connected Access Point
                          </p>
                          <select
                            value={
                              routers.find(r => r.label === devices.find(d => d.mac === selectedNode.mac)?.label)?.ip ||
                              selectedNode.parentIp ||
                              ''
                            }
                            onChange={async e => {
                              const selectedIp = e.target.value;
                              const selectedRouter = routers.find(r => r.ip === selectedIp);
                              const newLabel = selectedRouter?.label || selectedIp;
                              try {
                                await fetch('/api/devices/assign', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ mac: selectedNode.mac, routerIp: selectedIp, label: newLabel }),
                                });
                                // Update devices state locally for immediate reactive graph update
                                setDevices(prev =>
                                  prev.map(d => (d.mac === selectedNode.mac ? { ...d, label: newLabel } : d))
                                );
                                setSelectedNode(prev =>
                                  prev ? { ...prev, parentIp: selectedIp, parentLabel: newLabel } : null
                                );
                              } catch (err) {
                                console.error('Failed to assign AP', err);
                              }
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.08)] border border-[rgba(255,255,255,0.1)] text-xs text-foreground font-semibold outline-none cursor-pointer"
                          >
                            {routers.map(r => (
                              <option key={r.id} value={r.ip} className="bg-card text-foreground">
                                {r.label} ({r.ip})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Router Direct Access Button */}
                    {(selectedNode.type === 'main_router' || selectedNode.type === 'ap') && (
                      <a
                        href={`http://${selectedNode.ip}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-interactive flex items-center justify-center gap-2 w-full p-2.5 rounded-xl text-xs font-bold bg-[rgba(45,244,255,0.12)] hover:bg-[rgba(45,244,255,0.2)] border border-[rgba(45,244,255,0.25)] text-primary shadow-[0_0_15px_rgba(45,244,255,0.1)] no-underline mb-4 cursor-pointer"
                      >
                        <ExternalLink size={13} />
                        <span>Open Router Admin Panel</span>
                      </a>
                    )}

                    {/* Connected Clients Sub-list */}
                    {connectedClients.length > 0 && (
                      <div className="pt-3 border-t border-[rgba(255,255,255,0.06)]">
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">
                          Connected Clients ({connectedClients.length})
                        </p>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                          {connectedClients.map(c => (
                            <div
                              key={c.mac}
                              className="flex items-center justify-between p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.04)] text-xs"
                            >
                              <span className="font-mono text-foreground text-[11px]">{c.ip}</span>
                              <span className="text-muted-foreground text-[11px] truncate max-w-[120px]">
                                {c.vendor || c.hostname || 'Device'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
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
