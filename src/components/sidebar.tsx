'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, Cpu, Gauge, FileText, Wifi } from 'lucide-react';
import { clsx } from 'clsx';

const NAV = [
  { href: '/',        label: 'Overview',  icon: Activity },
  { href: '/devices', label: 'Devices',   icon: Cpu      },
  { href: '/speed',   label: 'Speed',     icon: Gauge    },
  { href: '/logs',    label: 'Logs',      icon: FileText },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside
      style={{
        width: '220px',
        minWidth: '220px',
        background: '#0d0d10',
        borderRight: '1px solid rgba(255,255,255,0.06)',
        display: 'flex',
        flexDirection: 'column',
        position: 'sticky',
        top: 0,
        height: '100vh',
        zIndex: 40,
      }}
    >
      {/* Brand */}
      <div style={{ padding: '28px 20px 24px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ position: 'relative' }}>
            <Wifi
              size={22}
              style={{ color: '#2df4ff', filter: 'drop-shadow(0 0 8px rgba(45,244,255,0.6))' }}
            />
            {/* Live pulse dot */}
            <span
              className="pulse-green"
              style={{
                position: 'absolute',
                top: '-2px',
                right: '-2px',
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: '#22c55e',
                display: 'block',
              }}
            />
          </div>
          <span
            style={{
              fontSize: '18px',
              fontWeight: 700,
              letterSpacing: '-0.04em',
              background: 'linear-gradient(135deg, #2df4ff 0%, #7c3aed 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
            }}
          >
            netsat
          </span>
        </div>
        <p style={{ color: '#52525b', fontSize: '11px', marginTop: '4px', fontWeight: 500 }}>
          Network Monitor
        </p>
      </div>

      {/* Navigation */}
      <nav style={{ padding: '12px 10px', flex: 1 }}>
        <p style={{ color: '#3f3f46', fontSize: '10px', fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', padding: '0 10px', marginBottom: '6px' }}>
          Dashboard
        </p>
        {NAV.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '9px 12px',
                borderRadius: '8px',
                marginBottom: '2px',
                textDecoration: 'none',
                fontSize: '13.5px',
                fontWeight: isActive ? 600 : 400,
                color: isActive ? '#fafafa' : '#71717a',
                background: isActive ? 'rgba(45,244,255,0.08)' : 'transparent',
                border: isActive ? '1px solid rgba(45,244,255,0.15)' : '1px solid transparent',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={e => {
                if (!isActive) {
                  (e.currentTarget as HTMLElement).style.color = '#a1a1aa';
                  (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.04)';
                }
              }}
              onMouseLeave={e => {
                if (!isActive) {
                  (e.currentTarget as HTMLElement).style.color = '#71717a';
                  (e.currentTarget as HTMLElement).style.background = 'transparent';
                }
              }}
            >
              <Icon
                size={15}
                style={{ color: isActive ? '#2df4ff' : '#52525b', flexShrink: 0 }}
              />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div style={{ padding: '16px 20px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <p style={{ color: '#3f3f46', fontSize: '11px' }}>
          Polling every <span style={{ color: '#52525b' }}>30s</span>
        </p>
      </div>
    </aside>
  );
}
