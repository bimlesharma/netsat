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
  ShieldCheck,
  ShieldAlert,
  Globe,
} from 'lucide-react';

const NAV = [
  { href: '/',         label: 'Overview',  icon: Activity },
  { href: '/topology', label: 'Topology',  icon: Network  },
  { href: '/traffic',  label: 'Traffic',   icon: Globe    },
  { href: '/devices',  label: 'Devices',   icon: Cpu      },
  { href: '/speed',    label: 'Speed',     icon: Gauge    },
  { href: '/logs',     label: 'Logs',      icon: FileText },
];

export function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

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

  const navContent = (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="p-6 pb-5 border-b border-[rgba(255,255,255,0.06)] flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3 no-underline group">
          <div className="relative">
            <div className="p-2 rounded-xl bg-[rgba(45,244,255,0.1)] border border-[rgba(45,244,255,0.25)] text-primary shadow-[0_0_15px_rgba(45,244,255,0.3)] transition-transform duration-200 group-hover:scale-105">
              <Wifi size={20} />
            </div>
            <span className="pulse-green absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#10b981] block" />
          </div>
          <div>
            <span className="text-xl font-black tracking-tight gradient-text-cyan block">
              netsat
            </span>
            <span className="text-[10.5px] text-muted-foreground font-medium tracking-wider uppercase block">
              Network Monitor
            </span>
          </div>
        </Link>

        {/* Close Button on Mobile */}
        <button
          onClick={() => setMobileOpen(false)}
          className="md:hidden p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-[rgba(255,255,255,0.05)] transition-colors"
          aria-label="Close Navigation"
        >
          <X size={18} />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="p-3 flex-1 space-y-1">
        <p className="text-[10px] font-bold text-[#52525b] uppercase tracking-wider px-3 mb-2">
          Dashboard
        </p>
        {NAV.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 no-underline ${
                isActive
                  ? 'bg-[rgba(45,244,255,0.12)] text-foreground border border-[rgba(45,244,255,0.25)] shadow-[0_0_15px_rgba(45,244,255,0.1)]'
                  : 'text-[#82828e] hover:text-[#f4f4f5] hover:bg-[rgba(255,255,255,0.04)] border border-transparent'
              }`}
            >
              <Icon
                size={17}
                className={isActive ? 'text-primary' : 'text-muted-foreground'}
              />
              <span className="flex-1">{label}</span>
              {isActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#2df4ff] shadow-[0_0_8px_#2df4ff]" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer System Status */}
      <div className="p-4 mx-3 mb-4 rounded-xl bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)]">
        <div className="flex items-center gap-2 mb-1">
          <ShieldCheck size={14} className="text-emerald-500" />
          <span className="text-xs font-semibold text-foreground">LAN Agent Active</span>
        </div>
        <p className="text-[10.5px] text-muted-foreground leading-tight">
          Polling 4 AP nodes · 30s cycle
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Top App Bar */}
      <div className="md:hidden sticky top-0 z-40 flex items-center justify-between px-4 py-3 bg-[#0b0b0e]/90 backdrop-blur-xl border-b border-[rgba(255,255,255,0.06)]">
        <Link href="/" className="flex items-center gap-2.5 no-underline">
          <div className="p-1.5 rounded-lg bg-[rgba(45,244,255,0.1)] border border-[rgba(45,244,255,0.2)] text-primary">
            <Wifi size={18} />
          </div>
          <span className="text-lg font-black gradient-text-cyan">netsat</span>
        </Link>

        <button
          onClick={() => setMobileOpen(true)}
          className="p-2 rounded-xl bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] text-foreground hover:bg-[rgba(255,255,255,0.08)] transition-all"
          aria-label="Open Navigation Menu"
        >
          <Menu size={18} />
        </button>
      </div>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm transition-opacity"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile Slide-in Drawer */}
      <div
        className={`md:hidden fixed top-0 bottom-0 left-0 z-50 w-72 bg-[#0b0b0e] border-r border-[rgba(255,255,255,0.08)] shadow-2xl transition-transform duration-300 ease-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {navContent}
      </div>

      {/* Desktop Sticky Sidebar */}
      <aside className="hidden md:flex flex-col w-60 min-w-60 h-full z-30 bg-[#09090c] border border-[rgba(255,255,255,0.06)] rounded-[1.25rem] shrink-0 overflow-hidden shadow-2xl relative">
        {navContent}
      </aside>
    </>
  );
}
