'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  Activity,
  Network,
  Globe,
  Cpu,
  Gauge,
  FileText,
  RefreshCw,
  Download,
  Zap,
  PanelLeft,
  X,
  ArrowRight,
  Server,
} from 'lucide-react';
import { useToast } from '@/components/ui/toast';

type CommandItem = {
  id: string;
  title: string;
  subtitle?: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  group: 'Navigation' | 'Actions' | 'Devices';
  onSelect: () => void;
  shortcut?: string;
  badge?: string;
};

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [devices, setDevices] = useState<Array<{ ip: string; mac: string; hostname: string; vendor: string; label: string }>>([]);
  const router = useRouter();
  const { toast } = useToast();

  // Keyboard shortcut listener for ⌘K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(prev => !prev);
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  // Fetch devices when palette opens
  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      fetch('/api/devices')
        .then(r => r.json())
        .then(data => {
          if (Array.isArray(data)) setDevices(data);
        })
        .catch(() => {});
    }
  }, [open]);

  const runAction = (action: () => void) => {
    setOpen(false);
    action();
  };

  const navItems: CommandItem[] = useMemo(() => [
    {
      id: 'nav-overview',
      title: 'Overview Dashboard',
      subtitle: 'Live health, latency history and node status',
      icon: Activity,
      group: 'Navigation',
      shortcut: '⌘1',
      onSelect: () => router.push('/'),
    },
    {
      id: 'nav-topology',
      title: 'Network Topology Map',
      subtitle: 'Visual mesh layout and client device associations',
      icon: Network,
      group: 'Navigation',
      shortcut: '⌘2',
      onSelect: () => router.push('/topology'),
    },
    {
      id: 'nav-traffic',
      title: 'DNS Traffic Stream',
      subtitle: 'Real-time domain query interception and logs',
      icon: Globe,
      group: 'Navigation',
      shortcut: '⌘3',
      onSelect: () => router.push('/traffic'),
    },
    {
      id: 'nav-devices',
      title: 'Connected Devices',
      subtitle: 'Host inventory, IP leases, and AP assignments',
      icon: Cpu,
      group: 'Navigation',
      shortcut: '⌘4',
      onSelect: () => router.push('/devices'),
    },
    {
      id: 'nav-speed',
      title: 'Speed & Bandwidth',
      subtitle: 'Throughput benchmarks and live speed tests',
      icon: Gauge,
      group: 'Navigation',
      shortcut: '⌘5',
      onSelect: () => router.push('/speed'),
    },
    {
      id: 'nav-logs',
      title: 'Outage & Incident Logs',
      subtitle: 'Downtime history and audit logs',
      icon: FileText,
      group: 'Navigation',
      shortcut: '⌘6',
      onSelect: () => router.push('/logs'),
    },
  ], [router]);

  const actionItems: CommandItem[] = useMemo(() => [
    {
      id: 'action-scan',
      title: 'Trigger ARP Network Scan',
      subtitle: 'Scan LAN subnet for newly attached hosts',
      icon: RefreshCw,
      group: 'Actions',
      onSelect: async () => {
        toast('ARP scan initiated...', 'info');
        try {
          await fetch('/api/devices/scan', { method: 'POST' });
          toast('Network scan completed', 'success');
        } catch {
          toast('Scan failed', 'error');
        }
      },
    },
    {
      id: 'action-speedtest',
      title: 'Run On-demand Speed Test',
      subtitle: 'Start live Ookla throughput benchmark',
      icon: Zap,
      group: 'Actions',
      onSelect: () => {
        router.push('/speed');
      },
    },
    {
      id: 'action-export',
      title: 'Export Outages as CSV',
      subtitle: 'Download downtime log report',
      icon: Download,
      group: 'Actions',
      onSelect: async () => {
        try {
          const res = await fetch('/api/outages');
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            const header = 'Router,IP,Started At,Ended At,Duration (s)\n';
            const rows = data.map(o => `"${o.router_label}",${o.router_ip},${o.started_at},${o.ended_at || 'Ongoing'},${o.duration_seconds}`).join('\n');
            const blob = new Blob([header + rows], { type: 'text/csv' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `netsat-outages.csv`;
            a.click();
            toast('Outages CSV exported', 'success');
          } else {
            toast('No outage records to export', 'info');
          }
        } catch {
          toast('Export failed', 'error');
        }
      },
    },
  ], [router, toast]);

  const deviceItems: CommandItem[] = useMemo(() => {
    return devices.map(d => ({
      id: `dev-${d.mac}`,
      title: d.hostname || d.label || d.ip,
      subtitle: `${d.ip} · ${d.mac} ${d.vendor ? `· ${d.vendor}` : ''}`,
      icon: Server,
      group: 'Devices',
      badge: d.label || undefined,
      onSelect: () => {
        router.push(`/devices`);
      },
    }));
  }, [devices, router]);

  const allItems = useMemo(() => {
    const combined = [...navItems, ...actionItems, ...deviceItems];
    if (!query.trim()) return combined;

    const q = query.toLowerCase().trim();
    return combined.filter(item =>
      item.title.toLowerCase().includes(q) ||
      (item.subtitle && item.subtitle.toLowerCase().includes(q))
    );
  }, [navItems, actionItems, deviceItems, query]);

  // Handle arrow key navigation
  useEffect(() => {
    const handleNavigation = (e: KeyboardEvent) => {
      if (!open || allItems.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => (prev + 1) % allItems.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => (prev - 1 + allItems.length) % allItems.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const selected = allItems[selectedIndex];
        if (selected) {
          runAction(selected.onSelect);
        }
      }
    };

    window.addEventListener('keydown', handleNavigation);
    return () => window.removeEventListener('keydown', handleNavigation);
  }, [open, allItems, selectedIndex]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity"
        onClick={() => setOpen(false)}
      />

      {/* Palette Modal */}
      <div className="relative w-full max-w-lg bg-[#111114] border border-white/[0.12] rounded-lg shadow-2xl overflow-hidden z-10 animate-fade-in flex flex-col max-h-[460px]">
        {/* Search Header */}
        <div className="flex items-center gap-2.5 px-3.5 py-3 border-b border-white/[0.08] bg-zinc-900/60">
          <Search size={15} className="text-zinc-500 shrink-0" />
          <input
            type="text"
            autoFocus
            placeholder="Type a command, page, or search host..."
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            className="w-full bg-transparent text-sm text-zinc-100 placeholder-zinc-500 outline-none font-sans"
          />
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono text-zinc-500 bg-zinc-800 border border-white/[0.06] shrink-0">
            ESC
          </span>
        </div>

        {/* Results List */}
        <div className="overflow-y-auto p-1.5 custom-scrollbar divide-y divide-white/[0.02]">
          {allItems.length === 0 ? (
            <div className="py-12 text-center text-xs font-mono text-zinc-500">
              No matching commands or devices found
            </div>
          ) : (
            allItems.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const Icon = item.icon;

              return (
                <div
                  key={item.id}
                  onClick={() => runAction(item.onSelect)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex items-center justify-between gap-3 px-3 py-2 rounded cursor-pointer transition-colors ${
                    isSelected ? 'bg-zinc-800 text-white' : 'text-zinc-300 hover:bg-zinc-900/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon size={14} className={isSelected ? 'text-white' : 'text-zinc-400'} />
                    <div className="min-w-0">
                      <span className="text-xs font-medium truncate block leading-tight">
                        {item.title}
                      </span>
                      {item.subtitle && (
                        <span className="text-[10px] text-zinc-500 font-mono truncate block mt-0.5">
                          {item.subtitle}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.badge && (
                      <span className="px-1.5 py-0.5 rounded text-[9.5px] font-mono bg-zinc-900 text-zinc-400 border border-white/[0.06]">
                        {item.badge}
                      </span>
                    )}
                    {item.shortcut && (
                      <span className="text-[10px] font-mono text-zinc-500">
                        {item.shortcut}
                      </span>
                    )}
                    {isSelected && <ArrowRight size={11} className="text-zinc-400" />}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer info bar */}
        <div className="px-3.5 py-2 border-t border-white/[0.06] bg-zinc-900/40 flex items-center justify-between text-[10.5px] font-mono text-zinc-500">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
          </div>
          <span>NetSat Pro</span>
        </div>
      </div>
    </div>
  );
}
