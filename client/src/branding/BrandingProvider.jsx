import { createContext, useContext, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client.js';

// Defaults are used if the server can't be reached. Each institute overrides them in server/.env.
const DEFAULT_BRANDING = {
  name: 'PaperTree.',
  tagline: 'Learning portal',
  primaryColor: '#5947bd',
  accentColor: '#7654dd',
  logoUrl: '',
};

const BrandingContext = createContext(DEFAULT_BRANDING);
export const useBranding = () => useContext(BrandingContext);

export function BrandingProvider({ children }) {
  const { data, isPending } = useQuery({
    queryKey: ['branding'],
    queryFn: () => api('/config'),
    staleTime: Infinity,
    retry: 1,
  });
  const branding = { ...DEFAULT_BRANDING, ...data };

  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--purple', branding.primaryColor);
    root.setProperty('--accent', branding.accentColor);
    document.title = `${branding.name.replace(/\.$/, '')} — ${branding.tagline}`;
    if (branding.logoUrl) {
      const icon = document.querySelector('link[rel="icon"]');
      if (icon) icon.href = branding.logoUrl;
    }
  }, [branding.name, branding.tagline, branding.primaryColor, branding.accentColor, branding.logoUrl]);

  // Wait briefly for the institute's branding so users don't see the default colours flash.
  if (isPending) return null;
  return <BrandingContext.Provider value={branding}>{children}</BrandingContext.Provider>;
}
