'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Network,
  Server,
  Activity,
  Search,
  GitFork,
  Radio,
  ExternalLink,
  Copy,
  Check,
  X,
  Wifi,
  Clock,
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
    setTimeout(() => setCopiedField(null), 1500);
  };

  const onlineRouters = routers.filter(r => r.is_online === 1).length;
  const activeDevices = devices.filter(d => isRecentlyActive(d.last_seen)).length;
  const avgLatency =
    routers.filter(r => r.is_online === 1 && r.latency_ms > 0).reduce((s, r, _, a) => s + r.latency_ms / a.length, 0);

  const connectedClients = selectedNode && (selectedNode.type === 'main_router' || selectedNode.type === 'ap')
    ? devices.filter(d => d.label === selectedNode.label)
    : [];

  return (
    <div className="flex flex-col md:h-full md:min-h-0">
      <PageHeader
        title="Network Topology"
        subtitle="Physical mesh layout & host associations across 4 access points"
        icon={Network}
        onRefresh={fetchData}
        isRefreshing={isRefreshing}
      >
        <div className="flex items-center gap-1.5 flex-wrap">
          {currentIp && (
            <div className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded bg-zinc-900 border border-white/[0.08] text-xs font-mono text-zinc-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>You: {currentIp}</span>
            </div>
          )}

          {/* Layout Mode Segmented Control */}
          <div className="flex bg-zinc-900/80 border border-white/[0.08] p-0.5 rounded-md gap-0.5">
            <button
              onClick={() => setLayoutMode('tree')}
              className={`btn-interactive flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium cursor-pointer ${
                layoutMode === 'tree'
                  ? 'bg-zinc-800 text-white shadow-xs'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <GitFork size={12} />
              <span className="hidden sm:inline">Tree</span>
            </button>
            <button
              onClick={() => setLayoutMode('radial')}
              className={`btn-interactive flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium cursor-pointer ${
                layoutMode === 'radial'
                  ? 'bg-zinc-800 text-white shadow-xs'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Radio size={12} />
              <span className="hidden sm:inline">Radial</span>
            </button>
          </div>

          {/* Active Filter */}
          <button
            onClick={() => setActiveOnly(v => !v)}
            className={`btn-interactive px-2 py-1 rounded text-xs font-mono font-medium cursor-pointer border ${
              activeOnly
                ? 'bg-zinc-800 border-white/[0.15] text-white'
                : 'bg-zinc-900/50 border-white/[0.06] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {activeOnly ? '● Active' : '○ All'}
          </button>
        </div>
      </PageHeader>

      <div className="flex-1 min-h-0 flex flex-col space-y-3 overflow-y-auto">
        {loading ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCardSkeleton />
              <StatCardSkeleton />
              <StatCardSkeleton />
              <StatCardSkeleton />
            </div>
          </div>
        ) : (
          <>
            {/* Top KPI Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
              <StatCard
                label="Access Points"
                value={`${onlineRouters} / ${routers.length}`}
                subtitle="Online AP Nodes"
                icon={Server}
                badge={<Badge variant="online" dot>{onlineRouters} Active</Badge>}
              />
              <StatCard
                label="Total Hosts"
                value={devices.length}
                subtitle="Discovered on LAN"
                icon={Wifi}
              />
              <StatCard
                label="Active (5m)"
                value={activeDevices}
                subtitle="Transmitting packets"
                icon={Activity}
              />
              <StatCard
                label="Mesh Latency"
                value={avgLatency > 0 ? `${avgLatency.toFixed(1)} ms` : '—'}
                subtitle="Average ping response"
                icon={Clock}
              />
            </div>

            {/* Search Toolbar */}
            <div className="relative max-w-md shrink-0">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none"
              />
              <input
                type="text"
                placeholder="Search nodes by IP, MAC, hostname..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-zinc-900/90 border border-white/[0.08] focus:border-white/[0.2] rounded-md text-xs text-zinc-100 placeholder-zinc-500 outline-none transition-colors font-mono"
              />
            </div>

            {/* Graph + Inspector Drawer */}
            <div className={`grid gap-3 flex-1 min-h-0 ${selectedNode ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1'}`}>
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

              {/* Node Inspector Drawer */}
              {selectedNode && (
                <div className="surface-card p-4 rounded-md flex flex-col max-h-[620px] overflow-y-auto animate-fade-in">
                  <div className="flex items-start justify-between gap-2 pb-3 mb-3 border-b border-white/[0.08]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge variant="neutral">
                          {selectedNode.type.replace('_', ' ').toUpperCase()}
                        </Badge>
                        {(isCurrentDevice(selectedNode.ip) || (selectedNode.mac && isCurrentDevice(selectedNode.mac))) && (
                          <span className="text-[10px] font-mono bg-zinc-800 border border-white/[0.1] text-blue-400 px-1.5 py-0.5 rounded">
                            This Device
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-white mt-1.5 truncate">
                        {selectedNode.label}
                      </h3>
                    </div>
                    <button
                      onClick={() => setSelectedNode(null)}
                      className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                      aria-label="Close inspector"
                    >
                      <X size={14} />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 mb-3 text-xs">
                    <span className={`w-1.5 h-1.5 rounded-full ${selectedNode.isOnline ? 'bg-emerald-500' : 'bg-red-500'}`} />
                    <span className={`font-mono text-[11px] ${selectedNode.isOnline ? 'text-emerald-400' : 'text-red-400'}`}>
                      {selectedNode.isOnline ? 'Active on Network' : 'Offline / Unreachable'}
                    </span>
                  </div>

                  {/* Metadata Fields */}
                  <div className="space-y-2 mb-4">
                    {/* IP */}
                    <div className="p-2 rounded bg-zinc-900/60 border border-white/[0.04]">
                      <span className="text-[10px] font-mono text-zinc-500 uppercase block">IP Address</span>
                      <div className="flex items-center justify-between mt-0.5">
                        <span className="font-mono text-xs text-zinc-200">{selectedNode.ip}</span>
                        <button
                          onClick={() => copyToClipboard(selectedNode.ip, 'ip')}
                          className="btn-interactive p-1 text-zinc-400 hover:text-white cursor-pointer"
                          title="Copy IP"
                        >
                          {copiedField === 'ip' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                        </button>
                      </div>
                    </div>

                    {/* MAC */}
                    {selectedNode.mac && (
                      <div className="p-2 rounded bg-zinc-900/60 border border-white/[0.04]">
                        <span className="text-[10px] font-mono text-zinc-500 uppercase block">MAC Address</span>
                        <div className="flex items-center justify-between mt-0.5">
                          <span className="font-mono text-xs text-zinc-400 uppercase">{selectedNode.mac}</span>
                          <button
                            onClick={() => copyToClipboard(selectedNode.mac!, 'mac')}
                            className="btn-interactive p-1 text-zinc-400 hover:text-white cursor-pointer"
                            title="Copy MAC"
                          >
                            {copiedField === 'mac' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Vendor / Hostname */}
                    {(selectedNode.vendor || selectedNode.hostname) && (
                      <div className="p-2 rounded bg-zinc-900/60 border border-white/[0.04]">
                        <span className="text-[10px] font-mono text-zinc-500 uppercase block">Vendor / Hostname</span>
                        <span className="text-xs text-zinc-200 block mt-0.5 truncate">
                          {selectedNode.vendor || selectedNode.hostname}
                        </span>
                      </div>
                    )}

                    {/* Router Telemetry */}
                    {selectedNode.latencyMs !== undefined && (
                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-2 rounded bg-zinc-900/60 border border-white/[0.04]">
                          <span className="text-[10px] font-mono text-zinc-500 uppercase block">Latency</span>
                          <span className="text-xs font-mono font-semibold text-zinc-100">{Math.round(selectedNode.latencyMs)} ms</span>
                        </div>
                        <div className="p-2 rounded bg-zinc-900/60 border border-white/[0.04]">
                          <span className="text-[10px] font-mono text-zinc-500 uppercase block">24H Uptime</span>
                          <span className="text-xs font-mono font-semibold text-zinc-100">{selectedNode.uptime24h ?? 100}%</span>
                        </div>
                      </div>
                    )}

                    {/* Last Seen */}
                    {selectedNode.lastSeen && (
                      <div className="p-2 rounded bg-zinc-900/60 border border-white/[0.04]">
                        <span className="text-[10px] font-mono text-zinc-500 uppercase block">Last Seen</span>
                        <span className="text-xs font-mono text-zinc-400 block mt-0.5">
                          {formatDistanceIST(selectedNode.lastSeen)}
                        </span>
                      </div>
                    )}

                    {/* Assign AP */}
                    {selectedNode.type === 'device' && selectedNode.mac && (
                      <div className="p-2 rounded bg-zinc-900/60 border border-white/[0.04]">
                        <span className="text-[10px] font-mono text-zinc-500 uppercase block mb-1">
                          Assigned Access Point
                        </span>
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
                          className="w-full px-2 py-1 rounded bg-zinc-900 border border-white/[0.08] text-xs text-zinc-200 font-mono outline-none cursor-pointer"
                        >
                          {routers.map(r => (
                            <option key={r.id} value={r.ip} className="bg-[#111114] text-zinc-200">
                              {r.label} ({r.ip})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Router Admin link */}
                  {(selectedNode.type === 'main_router' || selectedNode.type === 'ap') && (
                    <a
                      href={`http://${selectedNode.ip}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-interactive flex items-center justify-center gap-1.5 w-full py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-white/[0.08] text-xs font-medium text-white transition-colors no-underline mb-3"
                    >
                      <ExternalLink size={12} />
                      <span>Open Admin Panel</span>
                    </a>
                  )}

                  {/* Connected Clients */}
                  {connectedClients.length > 0 && (
                    <div className="pt-2 border-t border-white/[0.06]">
                      <span className="text-[10px] font-mono text-zinc-500 uppercase block mb-1.5">
                        Connected Clients ({connectedClients.length})
                      </span>
                      <div className="space-y-1 max-h-40 overflow-y-auto">
                        {connectedClients.map(c => (
                          <div
                            key={c.mac}
                            className="flex items-center justify-between p-1.5 rounded bg-zinc-900/40 text-xs font-mono"
                          >
                            <span className="text-zinc-300 text-[11px]">{c.ip}</span>
                            <span className="text-zinc-500 text-[10px] truncate max-w-[110px]">
                              {c.vendor || c.hostname || 'Host'}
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
  );
}
