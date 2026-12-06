'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import HalftoneWordmarkFooter from '@/components/ui/halftone-wordmark-footer';

export function Footer() {
  const pathname = usePathname();
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const checkTheme = () => {
      const isDark = document.documentElement.classList.contains('dark');
      setTheme(isDark ? 'dark' : 'light');
    };
    checkTheme();

    const observer = new MutationObserver(checkTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });

    return () => observer.disconnect();
  }, []);

  // Hide footer completely on assessor mobile screen
  if (pathname === '/assessor') {
    return null;
  }

  return (
    <HalftoneWordmarkFooter
      wordmark="NOSENET"
      label="NoseNet Model"
      meta="©2026 · APSCE Bangalore • ESP32 & BME688"
      preset={theme === 'dark' ? 'night' : 'paper'}
      palette={
        theme === 'light'
          ? { background: '#07518A', ink: '#FFF0D5', warm: '#F5E500' }
          : { background: '#042E52', ink: '#FFF0D5', warm: '#F5E500' }
      }
      height="clamp(320px, 42vh, 460px)"
    />
  );
}

export default Footer;
