import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth';

export default function Layout() {
  const { user, logout } = useAuth();
  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">K</span>
          <span>Kido Edu · Cửa hàng</span>
        </div>
        <nav className="nav">
          <NavLink to="/products" end>
            Sản phẩm
          </NavLink>
          <NavLink to="/products/new">Thêm sản phẩm</NavLink>
          <NavLink to="/suppliers">Nhà cung cấp</NavLink>
        </nav>
        <div className="account">
          <span className="muted">{user?.email}</span>
          <button className="btn btn-ghost" onClick={logout}>
            Đăng xuất
          </button>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
