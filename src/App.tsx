import React, { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicWebsite } from './components/PublicWebsite';
import { AdminDashboard } from './components/admin/AdminDashboard';
import {
  DEFAULT_GALLERY,
  DEFAULT_HIGHLIGHTS,
  DEFAULT_POSTS,
  DEFAULT_SITE_CONTENT,
} from './data/defaultContent';
import { testFirestoreConnection } from './lib/firebase';
import { PublicSiteBundle, loadPublicSiteBundle } from './lib/siteDataService';

const THEME_STORAGE_KEY = 'torias-delight-theme';

function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage access issues
  }
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function getIsAdminRoute(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/');
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(getIsAdminRoute);
  const [siteBundle, setSiteBundle] = useState<PublicSiteBundle>({
    content: DEFAULT_SITE_CONTENT,
    highlights: DEFAULT_HIGHLIGHTS,
    posts: DEFAULT_POSTS,
    gallery: DEFAULT_GALLERY,
    isFromDatabase: false,
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage issues
    }
  }, [theme]);

  const refreshPublicSite = async () => {
    const bundle = await loadPublicSiteBundle();
    setSiteBundle(bundle);
  };

  useEffect(() => {
    testFirestoreConnection();
    refreshPublicSite();
    const handlePop = () => setIsAdminRoute(getIsAdminRoute());
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const navigateTo = (path: '/' | '/admin') => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setIsAdminRoute(path === '/admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return (
    <ErrorBoundary>
      {isAdminRoute ? (
        <AdminDashboard
          theme={theme}
          onToggleTheme={toggleTheme}
          onBackToSite={() => {
            refreshPublicSite();
            navigateTo('/');
          }}
          onPublished={() => {
            refreshPublicSite();
          }}
        />
      ) : (
        <PublicWebsite
          content={siteBundle.content}
          highlights={siteBundle.highlights}
          posts={siteBundle.posts}
          gallery={siteBundle.gallery}
          theme={theme}
          onToggleTheme={toggleTheme}
          onNavigateAdmin={() => navigateTo('/admin')}
        />
      )}
    </ErrorBoundary>
  );
}
