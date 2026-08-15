'use client';

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Search, Clock, X, Terminal } from 'lucide-react';
import { useSearch } from '@/lib/search-context';
import { formatIST } from '@/lib/time';

const ROUTE_LABELS: Record<string, string> = {
  '/': 'Overview',
  '/topology': 'Topology',
  '/traffic': 'Traffic Stream',
  '/devices': 'Devices Inventory',
  '/speed': 'Speed Benchmarks',
  '/logs': 'Outage Logs',
};

export function TopBar() {
  const pathname = usePathname();
  const { searchQuery, setSearchQuery, searchPlaceholder, clearSearch } = useSearch();
  const [currentTime, setCurrentTime] = useState<string>('');

  useEffect(() => {
    const update = () => setCurrentTime(formatIST(new Date(), 'HH:mm:ss'));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  const openCommandPalette = () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, ctrlKey: true }));
  };

  const currentLabel = ROUTE_LABELS[pathname] || 'Dashboard';

  return (
    <header className="h-11 border-b border-white/[0.08] bg-[#0c0c0e]/90 backdrop-blur-md px-3 sm:px-4 flex items-center justify-between gap-3 shrink-0 z-20">
      {/* Left: Breadcrumbs / Active Page Title */}
      <div className="flex items-center gap-1.5 min-w-0 shrink-0 text-xs font-mono">
        <span className="text-zinc-500 hidden sm:inline">netsat</span>
        <span className="text-zinc-700 hidden sm:inline">/</span>
        <span className="text-zinc-200 font-medium truncate">{currentLabel.toLowerCase()}</span>
      </div>

      {/* Center: Unified Common Search Box */}
      <div className="flex-1 max-w-sm sm:max-w-md mx-auto">
        <div className="relative flex items-center w-full">
          <Search
            size={13}
            className="absolute left-2.5 text-zinc-500 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full h-7 pl-8 pr-12 bg-zinc-900/80 hover:bg-zinc-900 border border-white/[0.08] focus:border-white/[0.2] rounded-md text-xs text-zinc-100 placeholder-zinc-500 outline-none transition-colors font-mono"
          />
          <div className="absolute right-1.5 flex items-center gap-1">
            {searchQuery ? (
              <button
                onClick={clearSearch}
                className="p-0.5 text-zinc-500 hover:text-zinc-300 rounded cursor-pointer"
                title="Clear search"
              >
                <X size={12} />
              </button>
            ) : (
              <button
                onClick={openCommandPalette}
                className="flex items-center gap-0.5 px-1 py-0.5 rounded text-[9.5px] font-mono text-zinc-400 bg-zinc-800 border border-white/[0.06] hover:bg-zinc-700 hover:text-white transition-colors cursor-pointer"
                title="Open Command Bar (⌘K)"
              >
                <Terminal size={9} />
                <span>⌘K</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right: Live Clock & LAN Agent Dot */}
      <div className="flex items-center gap-2.5 shrink-0 text-xs font-mono">
        {currentTime && (
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-zinc-400 bg-zinc-900/60 border border-white/[0.06] px-2 py-0.5 rounded">
            <Clock size={11} className="text-zinc-500" />
            <span>{currentTime} IST</span>
          </div>
        )}
        <div className="flex items-center gap-1.5" title="LAN Polling Agent Active">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span className="text-[11px] text-zinc-400 hidden md:inline">Active</span>
        </div>
      </div>
    </header>
  );
}
