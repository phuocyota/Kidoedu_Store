import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError, TOKEN_KEY, api, setUnauthorizedHandler } from './api';

interface Claims {
  sub: number;
  email: string;
  role?: { id: number; name: string };
  permissions?: string[];
  exp?: number;
}

/** Chỉ role STORE (chủ cửa hàng) hoặc ADMIN, và phải có đủ quyền sản phẩm. */
const ALLOWED_ROLES = ['store', 'admin'];
const REQUIRED_PERMISSIONS = ['product.read', 'product.create', 'product.delete'];

function decode(token: string | null): Claims | null {
  if (!token) return null;
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(part)
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join(''),
    );
    const claims = JSON.parse(json) as Claims;
    if (claims.exp && claims.exp * 1000 < Date.now()) return null;
    return claims;
  } catch {
    return null;
  }
}

function accessError(claims: Claims): string | null {
  const role = String(claims.role?.name ?? '').toLowerCase();
  if (!ALLOWED_ROLES.includes(role)) return 'Tài khoản này không phải tài khoản chủ cửa hàng.';
  const missing = REQUIRED_PERMISSIONS.filter((p) => !claims.permissions?.includes(p));
  if (missing.length) return `Tài khoản thiếu quyền: ${missing.join(', ')}.`;
  return null;
}

interface AuthValue {
  user: Claims | null;
  /** login: email hoặc tên đăng nhập (BE tự nhận biết theo dấu @) */
  login: (login: string, password: string) => Promise<void>;
  logout: () => void;
}
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Claims | null>(() => {
    const c = decode(localStorage.getItem(TOKEN_KEY));
    return c && !accessError(c) ? c : null;
  });
  const navigate = useNavigate();

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    navigate('/login', { replace: true });
  }, [navigate]);

  useEffect(() => setUnauthorizedHandler(logout), [logout]);

  const login = useCallback(async (identifier: string, password: string) => {
    let res: { access_token: string };
    try {
      res = await api<{ access_token: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: identifier, password }),
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) throw new Error('Sai tài khoản hoặc mật khẩu.');
      throw e;
    }
    const claims = decode(res.access_token);
    if (!claims) throw new Error('Phản hồi đăng nhập không hợp lệ.');
    const err = accessError(claims);
    if (err) throw new Error(err);
    localStorage.setItem(TOKEN_KEY, res.access_token);
    setUser(claims);
  }, []);

  const value = useMemo(() => ({ user, login, logout }), [user, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải nằm trong AuthProvider');
  return ctx;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}
