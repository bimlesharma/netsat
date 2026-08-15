'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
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
  Maximize,
  Minimize,
  Settings,
  LogOut,
} from 'lucide-react';
import { useGlobalShortcuts } from '@/lib/use-keyboard-shortcuts';

const NAV = [
  { href: '/',         label: 'Overview',  icon: Activity, shortcut: '⌘1' },
  { href: '/topology', label: 'Topology',  icon: Network,  shortcut: '⌘2' },
  { href: '/traffic',  label: 'Traffic',   icon: Globe,    shortcut: '⌘3' },
  { href: '/devices',  label: 'Devices',   icon: Cpu,      shortcut: '⌘4' },
  { href: '/speed',    label: 'Speed',     icon: Gauge,    shortcut: '⌘5' },
  { href: '/logs',     label: 'Logs',      icon: FileText, shortcut: '⌘6' },
  { href: '/settings', label: 'Settings',  icon: Settings, shortcut: '⌘7' },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  };

  // Enable global ⌘1-⌘6 and ⌘B keyboard shortcuts
  useGlobalShortcuts();

  useEffect(() => {
    const saved = localStorage.getItem('netsat_sidebar_collapsed');
    if (saved !== null) {
      setCollapsed(saved === 'true');
    }

    const handleToggle = () => {
      setCollapsed(prev => {
        const next = !prev;
        localStorage.setItem('netsat_sidebar_collapsed', String(next));
        return next;
      });
    };

    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    window.addEventListener('toggle-sidebar', handleToggle);
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      window.removeEventListener('toggle-sidebar', handleToggle);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleCollapsed = () => {
    setCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('netsat_sidebar_collapsed', String(next));
      return next;
    });
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }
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
    <nav className={`flex-1 py-2 overflow-visible ${isCollapsed ? 'px-1.5 space-y-1' : 'px-2 space-y-0.5'}`}>
      {!isCollapsed && (
        <p className="text-[9.5px] font-semibold text-zinc-500 uppercase tracking-widest px-2.5 mb-1.5">
          Monitoring
        </p>
      )}
      {NAV.map(({ href, label, icon: Icon, shortcut }) => {
        const isActive = pathname === href;
        return (
          <div key={href} className="relative group overflow-visible">
            <Link
              href={href}
              className={`flex items-center rounded-md text-xs font-medium transition-all no-underline ${
                isCollapsed
                  ? 'justify-center p-2.5'
                  : 'px-2.5 py-1.5 justify-between'
              } ${
                isActive
                  ? 'bg-zinc-800 text-white shadow-xs'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon
                  size={15}
                  className={`shrink-0 ${isActive ? 'text-white' : 'text-zinc-400 group-hover:text-zinc-200'}`}
                />
                {!isCollapsed && <span className="truncate">{label}</span>}
              </div>

              {/* Right-aligned shortcut keybadge (Expanded Mode) */}
              {!isCollapsed && (
                <span
                  className={`text-[10px] font-mono transition-opacity ${
                    isActive ? 'text-zinc-400' : 'text-zinc-600 group-hover:text-zinc-400'
                  }`}
                >
                  {shortcut}
                </span>
              )}
            </Link>

            {/* Floating Tooltip (Collapsed Rail Mode) */}
            {isCollapsed && (
              <div className="absolute left-full top-1/2 -translate-y-1/2 ml-2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-50 flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#18181b] border border-white/[0.14] text-xs font-mono text-zinc-100 shadow-2xl whitespace-nowrap">
                <span className="font-sans font-medium">{label}</span>
                <span className="text-[10px] text-zinc-400 bg-zinc-800 px-1 py-0.2 rounded border border-white/[0.08]">
                  {shortcut}
                </span>
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Mobile Top App Bar */}
      <div className="md:hidden sticky top-0 z-40 flex items-center justify-between px-3.5 h-10 bg-[#0c0c0e] border-b border-white/[0.08]">
        <Link href="/" className="flex items-center gap-2 no-underline">
          <div className="w-6 h-6 rounded bg-zinc-800 border border-white/[0.1] flex items-center justify-center text-white">
            <Wifi size={13} />
          </div>
          <span className="text-xs font-semibold tracking-tight text-white">netsat</span>
        </Link>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-1 rounded bg-zinc-900 border border-white/[0.08] text-zinc-300 hover:text-white"
            aria-label="Open Navigation Menu"
          >
            <Menu size={15} />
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
        className={`md:hidden fixed top-0 bottom-0 left-0 z-50 w-60 bg-[#0c0c0e] border-r border-white/[0.08] shadow-2xl transition-transform duration-200 ease-out flex flex-col ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-10 px-3.5 border-b border-white/[0.08] flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 no-underline">
            <div className="w-6 h-6 rounded bg-zinc-800 border border-white/[0.1] flex items-center justify-center text-white">
              <Wifi size={13} />
            </div>
            <span className="text-xs font-semibold tracking-tight text-white">
              netsat
            </span>
          </Link>
          <button
            onClick={() => setMobileOpen(false)}
            className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800/50 cursor-pointer"
            aria-label="Close Navigation"
          >
            <X size={15} />
          </button>
        </div>

        {renderNavLinks(false)}

        {/* Mobile Footer Status */}
        <div className="p-2.5 m-2 rounded bg-zinc-900/60 border border-white/[0.06] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span className="text-[11px] font-medium text-zinc-300">LAN Agent Active</span>
          </div>
          <span className="text-[10px] text-zinc-500 font-mono">4 APs</span>
        </div>
      </div>

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col h-full bg-[#0c0c0e] border-r border-white/[0.08] shrink-0 z-30 overflow-visible transition-[width] duration-200 ease-in-out ${
          collapsed ? 'w-13' : 'w-48'
        }`}
      >
        {/* Brand Header: 1:1 Horizontal Alignment with TopBar (h-10) */}
        <div className={`h-10 border-b border-white/[0.08] flex items-center shrink-0 ${
          collapsed ? 'justify-center px-1.5' : 'justify-start px-3'
        }`}>
          <Link href="/" className="flex items-center gap-2 no-underline min-w-0" title="NetSat Overview">
            <div className="w-6 h-6 rounded bg-zinc-800/90 border border-white/[0.1] flex items-center justify-center text-white shrink-0">
              <Wifi size={13} />
            </div>
            {!collapsed && (
              <span className="text-xs font-semibold tracking-tight text-white truncate">
                netsat
              </span>
            )}
          </Link>
        </div>

        {/* Navigation Items */}
        {renderNavLinks(collapsed)}

        {/* Footer Unified Status, Fullscreen Toggle & Rail Toggle */}
        <div className="p-1.5 border-t border-white/[0.08] shrink-0">
          {!collapsed ? (
            <div className="flex items-center justify-between gap-1 pl-2 pr-1 py-0.5 rounded bg-zinc-900/40 border border-white/[0.04] text-[10.5px] font-mono">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span className="text-zinc-400 truncate">Agent 30s</span>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="p-1 rounded text-zinc-500 hover:text-red-400 hover:bg-red-400/10 transition-colors cursor-pointer disabled:opacity-50"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut size={13} />
                </button>
                <button
                  onClick={toggleFullscreen}
                  className="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
                  title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                  aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                >
                  {isFullscreen ? <Minimize size={13} /> : <Maximize size={13} />}
                </button>
                <button
                  onClick={toggleCollapsed}
                  className="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
                  title="Collapse sidebar (⌘B)"
                  aria-label="Collapse sidebar (⌘B)"
                >
                  <PanelLeftClose size={13} />
                </button>
              </div>

            </div>
          ) : (
            <div className="flex flex-col items-center gap-1">
              <div className="relative group w-full flex justify-center">
                <button
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="w-full flex items-center justify-center p-1.5 rounded text-zinc-500 hover:text-red-400 hover:bg-red-400/10 transition-colors cursor-pointer disabled:opacity-50"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut size={13} />
                </button>
                {/* Floating Tooltip */}
                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-50 flex items-center px-2 py-1 rounded-md bg-[#18181b] border border-white/[0.14] text-xs font-mono text-zinc-100 shadow-2xl whitespace-nowrap">
                  <span>Sign out</span>
                </div>
              </div>

              <div className="relative group w-full flex justify-center">
                <button
                  onClick={toggleFullscreen}
                  className="w-full flex items-center justify-center p-1.5 rounded text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
                  title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                  aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                >
                  {isFullscreen ? <Minimize size={13} /> : <Maximize size={13} />}
                </button>
                {/* Floating Tooltip */}
                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-50 flex items-center px-2 py-1 rounded-md bg-[#18181b] border border-white/[0.14] text-xs font-mono text-zinc-100 shadow-2xl whitespace-nowrap">
                  <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
                </div>
              </div>

              <div className="relative group w-full flex justify-center">
                <button
                  onClick={toggleCollapsed}
                  className="w-full flex items-center justify-center p-1.5 rounded text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
                  title="Expand sidebar (⌘B)"
                  aria-label="Expand sidebar (⌘B)"
                >
                  <PanelLeft size={14} />
                </button>
                {/* Floating Tooltip */}
                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-50 flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#18181b] border border-white/[0.14] text-xs font-mono text-zinc-100 shadow-2xl whitespace-nowrap">
                  <span>Expand</span>
                  <span className="text-[10px] text-zinc-400 bg-zinc-800 px-1 py-0.2 rounded border border-white/[0.08]">⌘B</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
