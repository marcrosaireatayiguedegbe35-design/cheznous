'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';

export interface Me {
  id: string;
  phone: string;
  name: string;
  phoneVerified: boolean;
  staffRole?: string;
  profile?: { kind: 'individual' | 'intermediary' | 'agency'; displayName: string; slug: string };
  identityVerifiedAt?: string;
  identityPending?: boolean;
}
const Ctx = createContext<{ me: Me | null | undefined; refresh: () => Promise<void> }>({
  me: undefined,
  refresh: async () => {},
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const refresh = useCallback(async () => {
    try {
      const r = await api<{ user: Me | null }>('/auth/me');
      setMe(r.user);
    } catch {
      setMe(null);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return <Ctx.Provider value={{ me, refresh }}>{children}</Ctx.Provider>;
}
export const useSession = () => useContext(Ctx);
