import { useEffect, useState, type ReactNode } from 'react';
import { getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type Auth, type User } from 'firebase/auth';

interface AdminAccessProps {
  children: (admin: User) => ReactNode;
}

const buttonClass = 'rounded-lg bg-[#7b3d28] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';

export function AdminAccess({ children }: AdminAccessProps) {
  const [auth, setAuth] = useState<Auth>();
  const [admin, setAdmin] = useState<User>();
  const [signedIn, setSignedIn] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    let currentCheck = 0;
    void (async () => {
      try {
        const res = await fetch('/api/admin/auth-config');
        if (!res.ok) throw new Error('Đăng nhập quản trị chưa được cấu hình.');
        const config = await res.json() as FirebaseOptions;
        if (!active) return;
        const appName = 'emlee-admin';
        const app = getApps().find((candidate) => candidate.name === appName) ?? initializeApp(config, appName);
        const client = getAuth(app);
        setAuth(client);
        unsubscribe = onAuthStateChanged(client, async (user) => {
          const check = ++currentCheck;
          setWaiting(true);
          setSignedIn(Boolean(user));
          setAdmin(undefined);
          setError('');
          try {
            if (!user) return;
            const response = await fetch('/api/admin/session', { headers: { Authorization: `Bearer ${await user.getIdToken()}` } });
            if (!active || currentCheck !== check) return;
            if (!response.ok) throw new Error((await response.json()).error ?? 'Không thể xác minh quyền quản trị.');
            setAdmin(user);
          } catch (err) {
            if (active && currentCheck === check) setError(err instanceof Error ? err.message : 'Không thể xác minh quyền quản trị.');
          } finally {
            if (active && currentCheck === check) setWaiting(false);
          }
        });
      } catch (err) {
        if (!active) return;
        setWaiting(false);
        setError(err instanceof Error ? err.message : 'Không thể kết nối dịch vụ đăng nhập.');
      }
    })();
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  async function login() {
    if (!auth) return;
    setWaiting(true);
    setError('');
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      const message = code === 'auth/unauthorized-domain' ? 'Tên miền này chưa được thêm vào Firebase Authentication.'
        : code === 'auth/operation-not-allowed' ? 'Phương thức Google chưa được bật trong Firebase.'
        : code === 'auth/popup-blocked' ? 'Trình duyệt đã chặn cửa sổ đăng nhập Google.'
        : code === 'auth/popup-closed-by-user' ? 'Cửa sổ đăng nhập đã đóng.'
        : 'Đăng nhập Google thất bại. Vui lòng thử lại.';
      setError(message);
      setWaiting(false);
    }
  }

  if (admin) return (
    <div>
      <div className="flex flex-wrap items-center justify-end gap-3 border-b border-[#e5d7c9] bg-[#fffdf9] px-4 py-2 text-sm text-[#412e24]">
        <span>{admin.email}</span>
        <button type="button" className="font-semibold underline" onClick={() => auth && void signOut(auth)}>Đăng xuất</button>
      </div>
      {children(admin)}
    </div>
  );

  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f1ea] px-4 text-[#412e24]">
      <div className="w-full max-w-md space-y-4 rounded-xl border border-[#e5d7c9] bg-[#fffdf9] p-6">
        <a href="/" className="text-sm font-semibold underline">Trang bán hàng</a>
        <h1 className="text-2xl font-extrabold">Đăng nhập quản trị</h1>
        {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
        <button type="button" className={buttonClass} disabled={!auth || waiting || signedIn} onClick={() => void login()}>
          {waiting ? 'Đang xác minh…' : 'Đăng nhập bằng Google'}
        </button>
        {signedIn && auth && !waiting && <button type="button" className="ml-3 text-sm font-semibold underline"
          onClick={() => void signOut(auth)}>Đổi tài khoản</button>}
      </div>
    </main>
  );
}
