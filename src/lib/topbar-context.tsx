'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';

type TopBarContextType = {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  searchPlaceholder: string;
  setSearchPlaceholder: (placeholder: string) => void;
  clearSearch: () => void;
};

const TopBarContext = createContext<TopBarContextType | undefined>(undefined);

export function TopBarProvider({ children }: { children: React.ReactNode }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchPlaceholder, setSearchPlaceholder] = useState('Search (⌘K)...');
  const pathname = usePathname();

  // Reset search query on route change
  useEffect(() => {
    setSearchQuery('');

    if (pathname === '/devices') {
      setSearchPlaceholder('Filter devices by IP, MAC, hostname...');
    } else if (pathname === '/traffic') {
      setSearchPlaceholder('Filter DNS domain or client IP...');
    } else if (pathname === '/topology') {
      setSearchPlaceholder('Filter topology nodes...');
    } else if (pathname === '/logs') {
      setSearchPlaceholder('Filter outage records (⌘K)...');
    } else if (pathname === '/speed') {
      setSearchPlaceholder('Search speed history (⌘K)...');
    } else {
      setSearchPlaceholder('Search devices, routes, traffic (⌘K)...');
    }
  }, [pathname]);

  const clearSearch = useCallback(() => setSearchQuery(''), []);

  return (
    <TopBarContext.Provider
      value={{
        searchQuery,
        setSearchQuery,
        searchPlaceholder,
        setSearchPlaceholder,
        clearSearch,
      }}
    >
      {children}
    </TopBarContext.Provider>
  );
}

export function useTopBar() {
  const context = useContext(TopBarContext);
  if (!context) {
    throw new Error('useTopBar must be used within a TopBarProvider');
  }
  return context;
}

// React Portal component to safely project page actions into the TopBar without setState re-render loops
export function TopBarActions({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || typeof document === 'undefined') return null;

  const target = document.getElementById('topbar-actions-slot');
  if (!target) return null;

  return createPortal(children, target);
}
