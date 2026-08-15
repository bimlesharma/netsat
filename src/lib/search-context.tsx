'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';

type SearchContextType = {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  searchPlaceholder: string;
  setSearchPlaceholder: (placeholder: string) => void;
  clearSearch: () => void;
};

const SearchContext = createContext<SearchContextType | undefined>(undefined);

export function SearchProvider({ children }: { children: React.ReactNode }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchPlaceholder, setSearchPlaceholder] = useState('Search network (⌘K)...');
  const pathname = usePathname();

  // Reset search query and set default placeholder on route change
  useEffect(() => {
    setSearchQuery('');
    if (pathname === '/devices') {
      setSearchPlaceholder('Filter devices by IP, MAC, Hostname...');
    } else if (pathname === '/traffic') {
      setSearchPlaceholder('Filter DNS domains or client IPs...');
    } else if (pathname === '/topology') {
      setSearchPlaceholder('Filter nodes by IP, MAC, or vendor...');
    } else if (pathname === '/logs') {
      setSearchPlaceholder('Filter outage records (⌘K)...');
    } else {
      setSearchPlaceholder('Search devices, traffic, commands (⌘K)...');
    }
  }, [pathname]);

  const clearSearch = () => setSearchQuery('');

  return (
    <SearchContext.Provider
      value={{
        searchQuery,
        setSearchQuery,
        searchPlaceholder,
        setSearchPlaceholder,
        clearSearch,
      }}
    >
      {children}
    </SearchContext.Provider>
  );
}

export function useSearch() {
  const context = useContext(SearchContext);
  if (!context) {
    throw new Error('useSearch must be used within a SearchProvider');
  }
  return context;
}
