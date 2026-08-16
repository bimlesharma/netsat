'use client';

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Search, Clock, X, Terminal, Globe, Wifi } from 'lucide-react';
import { useTopBar } from '@/lib/topbar-context';
import { formatIST } from '@/lib/time';

const ROUTE_LABELS: Record<string, string> = {
  '/': 'overview',
  '/topology': 'topology',
  '/traffic': 'traffic',
  '/devices': 'devices',
  '/speed': 'speed',
  '/logs': 'logs',
};

export function TopBar() {
  const pathname = usePathname();
  const { searchQuery, setSearchQuery, searchPlaceholder, clearSearch } = useTopBar();
  const [currentTime, setCurrentTime] = useState<string>('');
  const [lanIp, setLanIp] = useState<string>('');
  const [wanIp, setWanIp] = useState<string>('');

  useEffect(() => {
    const update = () => setCurrentTime(formatIST(new Date(), 'HH:mm:ss'));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch LAN + WAN IPs from /api/me once on mount
  useEffect(() => {
    fetch('/api/me')
      .then(r => r.json())
      .then(data => {
        if (data.clientIp) setLanIp(data.clientIp);
        if (data.wanIp) setWanIp(data.wanIp);
      })
      .catch(() => {});
  }, []);

  const openCommandPalette = () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, ctrlKey: true }));
  };

  const currentLabel = ROUTE_LABELS[pathname] || 'dashboard';

  return (
    <header className="h-10 border-b border-white/[0.08] bg-[#0c0c0e]/95 backdrop-blur-md px-3 sm:px-4 flex items-center justify-between gap-3 shrink-0 z-20">
      {/* Left: Breadcrumbs / Active Page Title */}
      <div className="flex items-center gap-1.5 min-w-0 shrink-0 text-xs font-mono">
        <span className="text-zinc-500 hidden sm:inline">netsat</span>
        <span className="text-zinc-700 hidden sm:inline">/</span>
        <span className="text-zinc-200 font-semibold truncate">{currentLabel}</span>
      </div>

      {/* Center: Unified Common Search Box */}
      <div className="flex-1 max-w-xs sm:max-w-sm md:max-w-md mx-auto">
        <div className="relative flex items-center w-full">
          <Search
            size={12}
            className="absolute left-2.5 text-zinc-500 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full h-6.5 pl-7 pr-11 bg-zinc-900/80 hover:bg-zinc-900 border border-white/[0.08] focus:border-white/[0.2] rounded text-xs text-zinc-100 placeholder-zinc-500 outline-none transition-colors font-mono"
          />
          <div className="absolute right-1 flex items-center gap-1">
            {searchQuery ? (
              <button
                onClick={clearSearch}
                className="p-0.5 text-zinc-500 hover:text-zinc-300 rounded cursor-pointer"
                title="Clear search"
              >
                <X size={11} />
              </button>
            ) : (
              <button
                onClick={openCommandPalette}
                className="flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-mono text-zinc-400 bg-zinc-800 border border-white/[0.06] hover:bg-zinc-700 hover:text-white transition-colors cursor-pointer"
                title="Open Command Bar (⌘K)"
              >
                <Terminal size={8.5} />
                <span>⌘K</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right: Dynamic Page Actions Slot + IP Badges + IST Clock */}
      <div className="flex items-center gap-2 shrink-0 text-xs font-mono">
        {/* Dynamic Page Actions Portal Slot */}
        <div id="topbar-actions-slot" className="flex items-center gap-1.5 empty:hidden border-r border-white/[0.08] pr-2 mr-0.5" />

        {/* LAN IP badge */}
        {lanIp && (
          <div
            className="hidden md:flex items-center gap-1 text-[10px] font-mono text-zinc-400 bg-zinc-900/60 border border-white/[0.06] px-1.5 py-0.5 rounded"
            title={`Your device LAN IP: ${lanIp}`}
          >
            <Wifi size={9} className="text-emerald-500 shrink-0" />
            <span className="text-zinc-300">{lanIp}</span>
          </div>
        )}

        {/* WAN IP badge */}
        {wanIp && (
          <div
            className="hidden lg:flex items-center gap-1 text-[10px] font-mono text-zinc-400 bg-zinc-900/60 border border-white/[0.06] px-1.5 py-0.5 rounded"
            title={`Public WAN IP: ${wanIp}`}
          >
            <Globe size={9} className="text-blue-400 shrink-0" />
            <span className="text-zinc-400">{wanIp}</span>
          </div>
        )}

        {/* Live IST Clock */}
        {currentTime && (
          <div className="hidden xl:flex items-center gap-1 text-[10.5px] text-zinc-400 bg-zinc-900/60 border border-white/[0.06] px-1.5 py-0.5 rounded">
            <Clock size={10} className="text-zinc-500" />
            <span>{currentTime}</span>
          </div>
        )}

        {/* Status Dot */}
        <div className="flex items-center gap-1" title="LAN Polling Agent Active">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        </div>
      </div>
    </header>
  );
}
