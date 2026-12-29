import { useState } from "react";
import { Lock, LogIn } from "lucide-react";
import BrandLogo from "./BrandLogo";
import { supabase } from "../utils/supabase";

export default function OwnerLogin({ onSignedIn }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    if (!supabase) return;
    setError("");
    setBusy(true);
    try {
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr) {
        setError("Sai email hoặc mật khẩu chủ đơn.");
        return;
      }
      onSignedIn(data.session);
    } catch {
      setError("Không kết nối được máy chủ xác thực. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-brand">
          <BrandLogo className="brand-mark" />
          <div>
            <div className="brand-name">
              I.N.T Đơn <span className="brand-dot" />
            </div>
            <div className="brand-caption">Đăng nhập quản trị · Chỉ dành cho Chủ đơn</div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <label className="field">
            <span className="field-label">Email chủ đơn</span>
            <input
              type="email"
              required
              autoComplete="username"
              className="field-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@email.com"
            />
          </label>

          <label className="field">
            <span className="field-label">Mật khẩu</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              className="field-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </label>

          {error && <div className="login-error">{error}</div>}

          <button type="submit" className="btn primary login-submit" disabled={busy}>
            <LogIn size={15} />
            {busy ? "Đang đăng nhập..." : "Đăng nhập Chủ đơn"}
          </button>
        </form>

        <div className="login-foot">
          <Lock size={13} />
          <span>Bảo mật bằng Supabase Auth &amp; Row Level Security (RLS).</span>
        </div>
      </div>
    </div>
  );
}
