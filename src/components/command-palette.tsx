'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
  Settings,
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
  onSelect: () => void | Promise<void>;
  shortcut?: string;
  badge?: string;
};

type GroupedRow =
  | { kind: 'header'; group: string; key: string }
  | { kind: 'item'; item: CommandItem; flatIdx: number };

export function CommandPalette() {
  const [open, setOpen]           = useState(false);
  const [query, setQuery]         = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [devices, setDevices]     = useState<Array<{ ip: string; mac: string; hostname: string; vendor: string; label: string }>>([]);

  const listRef   = useRef<HTMLDivElement>(null);
  const inputRef  = useRef<HTMLInputElement>(null);
  const router    = useRouter();
  const { toast } = useToast();

  // ── Close helper ──────────────────────────────────────────────────────────
  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
    setSelectedIndex(0);
  }, []);

  // ── Fetch devices when palette opens ─────────────────────────────────────
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    fetch('/api/devices')
      .then(r => r.json())
      .then(data => { if (Array.isArray(data)) setDevices(data); })
      .catch(() => {});
  }, [open]);

  // ── Nav items ─────────────────────────────────────────────────────────────
  const navItems: CommandItem[] = useMemo(() => [
    { id: 'nav-overview',  title: 'Overview Dashboard',       subtitle: 'Live health, latency and node connectivity',    icon: Activity, group: 'Navigation', shortcut: '⌘1', onSelect: () => router.push('/') },
    { id: 'nav-topology',  title: 'Network Topology Map',     subtitle: 'Visual mesh layout and device associations',    icon: Network,  group: 'Navigation', shortcut: '⌘2', onSelect: () => router.push('/topology') },
    { id: 'nav-traffic',   title: 'DNS Traffic Stream',       subtitle: 'Real-time domain query interception',           icon: Globe,    group: 'Navigation', shortcut: '⌘3', onSelect: () => router.push('/traffic') },
    { id: 'nav-devices',   title: 'Connected Devices',        subtitle: 'Host inventory, IP leases, live QoS data',      icon: Cpu,      group: 'Navigation', shortcut: '⌘4', onSelect: () => router.push('/devices') },
    { id: 'nav-speed',     title: 'Speed & Bandwidth',        subtitle: 'Throughput benchmarks and speed test history',  icon: Gauge,    group: 'Navigation', shortcut: '⌘5', onSelect: () => router.push('/speed') },
    { id: 'nav-logs',      title: 'Outage & Incident Logs',   subtitle: 'Downtime history and audit trail',              icon: FileText, group: 'Navigation', shortcut: '⌘6', onSelect: () => router.push('/logs') },
    { id: 'nav-settings',  title: 'Settings',                 subtitle: 'Credentials, ping monitors, alert config',     icon: Settings, group: 'Navigation', shortcut: '⌘7', onSelect: () => router.push('/settings') },
  ], [router]);

  // ── Action items ──────────────────────────────────────────────────────────
  const actionItems: CommandItem[] = useMemo(() => [
    {
      id: 'action-scan',
      title: 'Trigger ARP Network Scan',
      subtitle: 'Scan LAN subnet for newly attached hosts',
      icon: RefreshCw,
      group: 'Actions',
      onSelect: async () => {
        toast('ARP scan initiated…', 'info');
        try {
          const res = await fetch('/api/devices/scan', { method: 'POST' });
          if (res.ok) toast('Network scan completed', 'success');
          else toast('Scan request failed', 'error');
        } catch {
          toast('Scan failed — worker unreachable', 'error');
        }
      },
    },
    {
      id: 'action-speedtest',
      title: 'Run Speed Test Now',
      subtitle: 'Navigate to Speed page and auto-start Ookla benchmark',
      icon: Zap,
      group: 'Actions',
      onSelect: () => router.push('/speed?autorun=1'),
    },
    {
      id: 'action-export',
      title: 'Export Outage Log as CSV',
      subtitle: 'Download downtime report to your device',
      icon: Download,
      group: 'Actions',
      onSelect: async () => {
        try {
          const res = await fetch('/api/outages');
          if (!res.ok) throw new Error();
          const data = await res.json();
          if (!Array.isArray(data) || data.length === 0) {
            toast('No outage records to export', 'info');
            return;
          }
          const header = 'Router,IP,Started At,Ended At,Duration (s)\n';
          const rows = data
            .map((o: any) => `"${o.router_label}",${o.router_ip},${o.started_at},${o.ended_at || 'Ongoing'},${o.duration_seconds}`)
            .join('\n');
          const blob = new Blob([header + rows], { type: 'text/csv' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'netsat-outages.csv';
          a.click();
          URL.revokeObjectURL(url);
          toast('Outages CSV exported', 'success');
        } catch {
          toast('Export failed', 'error');
        }
      },
    },
  ], [router, toast]);

  // ── Device items ──────────────────────────────────────────────────────────
  const deviceItems: CommandItem[] = useMemo(() => devices.map(d => ({
    id: `dev-${d.mac}`,
    title: d.label || d.hostname || d.ip,
    subtitle: `${d.ip} · ${d.mac}${d.vendor ? ` · ${d.vendor}` : ''}`,
    icon: Server,
    group: 'Devices' as const,
    badge: d.label && d.hostname ? d.hostname : undefined,
    onSelect: () => router.push(`/devices?highlight=${encodeURIComponent(d.mac)}`),
  })), [devices, router]);

  // ── Filtered + grouped list ───────────────────────────────────────────────
  const { rows, flatItems } = useMemo(() => {
    const all = [...navItems, ...actionItems, ...deviceItems];
    const filtered = query.trim()
      ? all.filter(it =>
          it.title.toLowerCase().includes(query.toLowerCase()) ||
          (it.subtitle?.toLowerCase().includes(query.toLowerCase()))
        )
      : all;

    const result: GroupedRow[] = [];
    let lastGroup = '';
    let flatIdx = 0;
    for (const item of filtered) {
      if (item.group !== lastGroup) {
        result.push({ kind: 'header', group: item.group, key: `hdr-${item.group}` });
        lastGroup = item.group;
      }
      result.push({ kind: 'item', item, flatIdx });
      flatIdx++;
    }
    return { rows: result, flatItems: filtered };
  }, [navItems, actionItems, deviceItems, query]);

  // ── Clamp selectedIndex when list shrinks ─────────────────────────────────
  useEffect(() => {
    if (flatItems.length === 0) {
      setSelectedIndex(0);
    } else {
      setSelectedIndex(prev => Math.min(prev, flatItems.length - 1));
    }
  }, [flatItems.length]);

  // ── Scroll selected row into view ─────────────────────────────────────────
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('[data-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  // ── SINGLE unified keydown handler ───────────────────────────────────────
  // Using a ref for selectedIndex and flatItems so we always have the current
  // value without needing to re-register the listener on every change.
  const selectedIndexRef = useRef(selectedIndex);
  const flatItemsRef     = useRef(flatItems);
  const openRef          = useRef(open);

  useEffect(() => { selectedIndexRef.current = selectedIndex; }, [selectedIndex]);
  useEffect(() => { flatItemsRef.current = flatItems; }, [flatItems]);
  useEffect(() => { openRef.current = open; }, [open]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;

      // Toggle open with ⌘K / Ctrl+K (always registered)
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(prev => !prev);
        return;
      }

      // Everything below only when palette is open
      if (!openRef.current) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }

      const items = flatItemsRef.current;
      if (items.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => (prev + 1) % items.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => (prev - 1 + items.length) % items.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const selected = items[selectedIndexRef.current];
        if (selected) {
          close();
          selected.onSelect();
        }
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  // Intentionally empty deps — we use refs to avoid stale closures
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [close]);

  // ── Focus input when opened ───────────────────────────────────────────────
  useEffect(() => {
    if (open) {
      // Defer to next frame so the element is visible
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[18vh] px-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm"
        onClick={close}
      />

      {/* Modal */}
      <div className="relative w-full max-w-[520px] bg-[#111114] border border-white/[0.11] rounded-xl shadow-2xl overflow-hidden z-10 animate-fade-in flex flex-col max-h-[500px]">

        {/* Search */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-white/[0.07]">
          <Search size={14} className="text-zinc-500 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search pages, actions or devices…"
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            className="flex-1 bg-transparent text-sm text-zinc-100 placeholder-zinc-600 outline-none font-sans"
          />
          {query && (
            <button
              onClick={() => { setQuery(''); setSelectedIndex(0); inputRef.current?.focus(); }}
              className="text-zinc-600 hover:text-zinc-400 cursor-pointer transition-colors"
            >
              <X size={13} />
            </button>
          )}
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono text-zinc-600 bg-zinc-900 border border-white/[0.06] shrink-0">
            ESC
          </span>
        </div>

        {/* List */}
        <div ref={listRef} className="overflow-y-auto flex-1 p-1.5 custom-scrollbar">
          {flatItems.length === 0 ? (
            <div className="py-14 text-center text-xs font-mono text-zinc-600">
              No results for &ldquo;{query}&rdquo;
            </div>
          ) : (
            rows.map(row => {
              if (row.kind === 'header') {
                return (
                  <div key={row.key} className="px-3 pt-3 pb-1.5 first:pt-1.5">
                    <span className="text-[9.5px] font-bold text-zinc-600 uppercase tracking-widest">
                      {row.group}
                    </span>
                  </div>
                );
              }

              const { item, flatIdx } = row;
              const isSelected = flatIdx === selectedIndex;
              const Icon = item.icon;

              return (
                <div
                  key={item.id}
                  data-selected={isSelected}
                  onClick={() => { close(); item.onSelect(); }}
                  onMouseEnter={() => setSelectedIndex(flatIdx)}
                  className={`flex items-center justify-between gap-3 px-3 py-2 rounded-lg cursor-pointer transition-colors ${
                    isSelected ? 'bg-zinc-800 text-white' : 'text-zinc-300 hover:bg-zinc-900/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`p-1 rounded-md shrink-0 ${isSelected ? 'bg-zinc-700' : 'bg-zinc-900'}`}>
                      <Icon size={13} className={isSelected ? 'text-zinc-100' : 'text-zinc-400'} />
                    </div>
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
                      <span className="px-1.5 py-0.5 rounded text-[9.5px] font-mono bg-zinc-900 text-zinc-500 border border-white/[0.06]">
                        {item.badge}
                      </span>
                    )}
                    {item.shortcut && (
                      <span className="text-[10px] font-mono text-zinc-600">{item.shortcut}</span>
                    )}
                    {isSelected && <ArrowRight size={11} className="text-zinc-500" />}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-white/[0.05] bg-zinc-900/30 flex items-center justify-between text-[10px] font-mono text-zinc-600">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>Esc Dismiss</span>
          </div>
          <span className="text-zinc-700">{flatItems.length} result{flatItems.length !== 1 ? 's' : ''}</span>
        </div>
      </div>
    </div>
  );
}
