import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, AUTH_EXPIRED_EVENT, USE_MOCK, authApi, tokenStore, type ApiUser } from "../../api";

interface AuthContextValue {
  user: ApiUser | null;
  /** Sahifa ochilganda token tekshirilayotgan payt */
  loading: boolean;
  login: (phone: string, password: string) => Promise<void>;
  logout: () => void;
  setUser: (user: ApiUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<ApiUser | null>(null);
  const [loading, setLoading] = useState<boolean>(() => !!tokenStore.get());

  // Sahifa yangilanganda saqlangan token bo'yicha foydalanuvchini tiklash
  useEffect(() => {
    if (!tokenStore.get()) return;
    let cancelled = false;
    authApi
      .me()
      .then(({ user }) => !cancelled && setUser(user))
      .catch((e) => {
        // Token yaroqsiz bo'lsa (4xx) o'chiramiz. Tarmoq/server xatosida (0, 5xx) token saqlanadi —
        // server qayta ishga tushgach foydalanuvchi qayta kirishga majbur bo'lmaydi.
        if (e instanceof ApiError && e.status >= 400 && e.status < 500) tokenStore.clear();
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  // Token muddati tugasa (401) — chiqib ketamiz
  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, []);

  const login = useCallback(async (phone: string, password: string) => {
    const res = await authApi.login(phone, password);
    tokenStore.set(res.token);
    setUser(res.user);
  }, []);

  const logout = useCallback(() => {
    // Serverda refresh tokenni bekor qilamiz (javobini kutmaymiz); so'rov tokenni avval o'qiydi, shuning uchun clear() dan oldin chaqiramiz
    if (!USE_MOCK) authApi.logout().catch(() => undefined);
    tokenStore.clear();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, login, logout, setUser }), [user, loading, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
};
