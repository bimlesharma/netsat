'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Network,
  Cpu,
  Gauge,
  FileText,
  Wifi,
  Menu,
  X,
  Globe,
  PanelLeftClose,
  PanelLeft,
  Search,
} from 'lucide-react';

const NAV = [
  { href: '/',         label: 'Overview',  icon: Activity, shortcut: '⌘1' },
  { href: '/topology', label: 'Topology',  icon: Network,  shortcut: '⌘2' },
  { href: '/traffic',  label: 'Traffic',   icon: Globe,    shortcut: '⌘3' },
  { href: '/devices',  label: 'Devices',   icon: Cpu,      shortcut: '⌘4' },
  { href: '/speed',    label: 'Speed',     icon: Gauge,    shortcut: '⌘5' },
  { href: '/logs',     label: 'Logs',      icon: FileText, shortcut: '⌘6' },
];

export function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('netsat_sidebar_collapsed');
    if (saved !== null) {
      setCollapsed(saved === 'true');
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('netsat_sidebar_collapsed', String(next));
      return next;
    });
  };

  // Trigger command palette via synthetic keyboard event
  const openCommandPalette = () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, ctrlKey: true }));
  };

  // Close mobile drawer on route change
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobileOpen(false);
  }, [pathname]);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  const renderNavLinks = (isCollapsed: boolean) => (
    <nav className={`flex-1 py-2 ${isCollapsed ? 'px-1.5 space-y-1' : 'px-2.5 space-y-0.5'}`}>
      {/* Quick ⌘K Search Button */}
      <button
        onClick={openCommandPalette}
        title={isCollapsed ? 'Quick Jump (⌘K)' : undefined}
        className={`w-full flex items-center gap-2 rounded-md text-xs font-mono text-zinc-400 hover:text-zinc-200 bg-zinc-900/60 hover:bg-zinc-800/80 border border-white/[0.06] transition-colors mb-2 cursor-pointer ${
          isCollapsed ? 'justify-center p-2' : 'px-2.5 py-1.5 justify-between'
        }`}
      >
        <div className="flex items-center gap-2">
          <Search size={13} className="text-zinc-500 shrink-0" />
          {!isCollapsed && <span className="font-sans text-[11.5px]">Quick Jump</span>}
        </div>
        {!isCollapsed && (
          <span className="text-[10px] text-zinc-500 bg-zinc-800 px-1.5 py-0.5 rounded border border-white/[0.06]">
            ⌘K
          </span>
        )}
      </button>

      {!isCollapsed && (
        <p className="text-[10px] font-semibold text-zinc-500 uppercase tracking-widest px-2.5 mb-1 mt-3">
          Monitoring
        </p>
      )}
      {NAV.map(({ href, label, icon: Icon, shortcut }) => {
        const isActive = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            title={isCollapsed ? `${label} (${shortcut})` : undefined}
            className={`flex items-center gap-2.5 rounded-md text-xs font-medium transition-colors no-underline ${
              isCollapsed
                ? 'justify-center p-2.5'
                : 'px-2.5 py-2'
            } ${
              isActive
                ? 'bg-zinc-800/90 text-white shadow-xs'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
            }`}
          >
            <Icon
              size={15}
              className={`shrink-0 ${isActive ? 'text-white' : 'text-zinc-400'}`}
            />
            {!isCollapsed && <span className="truncate flex-1">{label}</span>}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Mobile Top App Bar */}
      <div className="md:hidden sticky top-0 z-40 flex items-center justify-between px-4 py-2.5 bg-[#0c0c0e] border-b border-white/[0.08]">
        <Link href="/" className="flex items-center gap-2 no-underline">
          <div className="w-7 h-7 rounded-md bg-zinc-800 border border-white/[0.1] flex items-center justify-center text-white">
            <Wifi size={14} />
          </div>
          <span className="text-sm font-semibold tracking-tight text-white">netsat</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            onClick={openCommandPalette}
            className="p-1.5 rounded-md bg-zinc-900 border border-white/[0.08] text-zinc-300 hover:text-white"
            aria-label="Open Command Bar"
          >
            <Search size={15} />
          </button>
          <button
            onClick={() => setMobileOpen(true)}
            className="p-1.5 rounded-md bg-zinc-900 border border-white/[0.08] text-zinc-300 hover:text-white"
            aria-label="Open Navigation Menu"
          >
            <Menu size={16} />
          </button>
        </div>
      </div>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs transition-opacity"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile Slide-in Drawer */}
      <div
        className={`md:hidden fixed top-0 bottom-0 left-0 z-50 w-64 bg-[#0c0c0e] border-r border-white/[0.08] shadow-2xl transition-transform duration-200 ease-out flex flex-col ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="p-4 border-b border-white/[0.08] flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 no-underline">
            <div className="w-7 h-7 rounded-md bg-zinc-800 border border-white/[0.1] flex items-center justify-center text-white">
              <Wifi size={14} />
            </div>
            <div>
              <span className="text-sm font-semibold tracking-tight text-white block leading-none">
                netsat
              </span>
              <span className="text-[10px] text-zinc-500 font-medium tracking-wide uppercase mt-0.5 block">
                Network Telemetry
              </span>
            </div>
          </Link>
          <button
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800/50"
            aria-label="Close Navigation"
          >
            <X size={16} />
          </button>
        </div>

        {renderNavLinks(false)}

        {/* Footer Agent */}
        <div className="p-3 m-2.5 rounded-md bg-zinc-900/60 border border-white/[0.06]">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span className="text-[11px] font-medium text-zinc-300">LAN Agent Active</span>
          </div>
          <p className="text-[10px] text-zinc-500 mt-0.5 font-mono">4 AP nodes · 30s cycle</p>
        </div>
      </div>

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col h-full bg-[#0c0c0e] border-r border-white/[0.08] shrink-0 z-30 transition-[width] duration-200 ease-in-out ${
          collapsed ? 'w-14' : 'w-52'
        }`}
      >
        {/* Brand Header */}
        <div className={`h-12 border-b border-white/[0.08] flex items-center shrink-0 ${
          collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
        }`}>
          <Link href="/" className="flex items-center gap-2.5 no-underline min-w-0">
            <div className="w-7 h-7 rounded-md bg-zinc-800/90 border border-white/[0.1] flex items-center justify-center text-white shrink-0">
              <Wifi size={14} />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span className="text-sm font-semibold tracking-tight text-white block leading-none truncate">
                  netsat
                </span>
                <span className="text-[9.5px] text-zinc-500 font-medium tracking-wider uppercase mt-0.5 block truncate">
                  Telemetry
                </span>
              </div>
            )}
          </Link>
        </div>

        {/* Navigation Items */}
        {renderNavLinks(collapsed)}

        {/* Footer System Status & Collapse Toggle */}
        <div className="p-2 border-t border-white/[0.08] shrink-0 flex flex-col gap-1.5">
          {!collapsed ? (
            <div className="px-2.5 py-2 rounded-md bg-zinc-900/40 border border-white/[0.04] flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span className="text-[11px] font-medium text-zinc-300 truncate">LAN Agent</span>
              </div>
              <span className="text-[10px] text-zinc-500 font-mono">30s</span>
            </div>
          ) : (
            <div className="flex justify-center py-1" title="LAN Agent Active · 4 Nodes">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            </div>
          )}

          {/* Toggle Button */}
          <button
            onClick={toggleCollapsed}
            className="flex items-center justify-center gap-2 w-full p-1.5 rounded-md text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 transition-colors text-xs cursor-pointer"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeft size={15} /> : <PanelLeftClose size={15} />}
            {!collapsed && <span className="text-[11px]">Collapse</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
