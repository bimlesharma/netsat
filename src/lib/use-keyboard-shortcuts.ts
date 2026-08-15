'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

const SHORTCUT_ROUTES: Record<string, string> = {
  '1': '/',
  '2': '/topology',
  '3': '/traffic',
  '4': '/devices',
  '5': '/speed',
  '6': '/logs',
  '7': '/settings',
};

export function useGlobalShortcuts(onToggleSidebar?: () => void) {
  const router = useRouter();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept if user is typing in an input, textarea, or contentEditable
      const target = e.target as HTMLElement;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const isModifier = e.metaKey || e.ctrlKey;
      if (!isModifier) return;

      if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('toggle-sidebar'));
        return;
      }

      const route = SHORTCUT_ROUTES[e.key];
      if (route) {
        e.preventDefault();
        router.push(route);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [router]);
}
