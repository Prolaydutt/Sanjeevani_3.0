'use client';

import * as React from 'react';
import { createContext, useContext, useEffect, useState, useMemo } from 'react';

const themes = [
  {
    name: 'theme-bluish',
    label: 'Bluish',
    colors: {
      light: {
        primary: '221 83% 53%',
        accent: '210 40% 94%',
        background: '210 40% 98%',
      },
      dark: {
        primary: '217 91% 60%',
        accent: '217 33% 22%',
        background: '222 84% 4%',
      },
    },
  },
  {
    name: 'theme-beige',
    label: 'Beige',
    colors: {
      light: {
        primary: '40 85% 60%',
        accent: '15 70% 70%',
        background: '45 50% 98%',
      },
      dark: {
        primary: '40 75% 70%',
        accent: '15 60% 60%',
        background: '30 10% 12%',
      },
    },
  },
];

type Theme = 'light' | 'dark';
type ThemeContextType = {
  theme: string;
  setTheme: (theme: string) => void;
  resolvedTheme?: Theme;
  useSystemTheme: boolean;
  setUseSystemTheme: (useSystem: boolean) => void;
  themes: typeof themes;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

type ThemeProviderProps = {
  children: React.ReactNode;
  defaultTheme?: string;
  storageKey?: string;
  attribute?: string;
  enableSystem?: boolean;
  disableTransitionOnChange?: boolean;
};

export function ThemeProvider({
  children,
  defaultTheme = 'theme-bluish',
  storageKey = 'sanjeevani-ui-theme',
  enableSystem = true,
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState(defaultTheme);
  const [useSystemTheme, setUseSystemThemeState] = useState(enableSystem);
  const [resolvedTheme, setResolvedTheme] = useState<Theme | undefined>('light');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const storedTheme = localStorage.getItem(storageKey);
      if (storedTheme && themes.some((t) => t.name === storedTheme)) {
        setThemeState(storedTheme);
      }
      const storedPref = localStorage.getItem(`${storageKey}-system`);
      if (storedPref !== null) {
        setUseSystemThemeState(JSON.parse(storedPref));
      }
    } catch {
      // ignore localStorage errors
    }
  }, [storageKey]);

  useEffect(() => {
    if (!mounted) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const root = window.document.documentElement;
      root.classList.remove(...themes.map((t) => t.name));
      root.classList.remove('light', 'dark');

      const systemTheme: Theme = mediaQuery.matches ? 'dark' : 'light';
      const mode: Theme = useSystemTheme ? systemTheme : 'light';
      root.classList.add(mode);
      setResolvedTheme(mode);

      const selectedTheme = themes.find((t) => t.name === theme) || themes[0];
      root.classList.add(selectedTheme.name);
    };

    applyTheme();
    mediaQuery.addEventListener('change', applyTheme);
    return () => mediaQuery.removeEventListener('change', applyTheme);
  }, [theme, useSystemTheme, mounted]);

  const setTheme = (newTheme: string) => {
    try {
      localStorage.setItem(storageKey, newTheme);
      localStorage.setItem(`${storageKey}-system`, JSON.stringify(false));
    } catch {
      // ignore
    }
    setThemeState(newTheme);
    setUseSystemThemeState(false);
  };

  const setUseSystemTheme = (useSystem: boolean) => {
    try {
      localStorage.setItem(`${storageKey}-system`, JSON.stringify(useSystem));
    } catch {
      // ignore
    }
    setUseSystemThemeState(useSystem);
  };

  const value = useMemo(
    () => ({
      theme,
      setTheme,
      resolvedTheme,
      useSystemTheme,
      setUseSystemTheme,
      themes,
    }),
    [theme, resolvedTheme, useSystemTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
