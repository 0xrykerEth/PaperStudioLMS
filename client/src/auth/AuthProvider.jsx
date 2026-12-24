import { createContext, useContext } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api/client.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

async function fetchMe() {
  try {
    const { user } = await api('/auth/me');
    return user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null; // not logged in
    throw error;
  }
}

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const { data: user, isPending, error } = useQuery({ queryKey: ['me'], queryFn: fetchMe, staleTime: 5 * 60 * 1000 });

  const login = async (email, password, role) => {
    const { user: loggedIn } = await api('/auth/login', { method: 'POST', body: { email, password, role } });
    queryClient.setQueryData(['me'], loggedIn);
    return loggedIn;
  };

  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    // Mark the user as logged out first (this is what the screens react to),
    // then drop every other cached record so the next person can't see the previous user's data.
    // Don't use queryClient.clear(): it detaches the 'me' query from the screen, so the UI keeps the old user.
    queryClient.setQueryData(['me'], null);
    queryClient.removeQueries({ predicate: (query) => !['me', 'branding'].includes(query.queryKey[0]) });
  };

  return (
    <AuthContext.Provider value={{ user: user ?? null, loading: isPending, error, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
