import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { RequestHandler } from 'express';

export function getAdminWebConfig() {
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const apiKey = process.env.FIREBASE_WEB_API_KEY?.trim();
  const authDomain = process.env.FIREBASE_AUTH_DOMAIN?.trim();
  const appId = process.env.FIREBASE_WEB_APP_ID?.trim();
  return projectId && apiKey && authDomain && appId ? { projectId, apiKey, authDomain, appId } : null;
}

export const requireGoogleAdmin: RequestHandler = async (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, private');
  const config = getAdminWebConfig();
  const allowed = new Set((process.env.ADMIN_GOOGLE_EMAILS ?? '')
    .split(',').map((email) => email.trim().toLowerCase()).filter(Boolean));
  if (!config || !allowed.size) {
    res.status(503).json({ error: 'Đăng nhập quản trị chưa được cấu hình.' });
    return;
  }

  const token = /^Bearer (\S+)$/i.exec(req.get('Authorization') ?? '')?.[1];
  if (!token || token.length > 8192) {
    res.status(401).json({ error: 'Vui lòng đăng nhập Google để vào trang quản trị.' });
    return;
  }
  try {
    const name = 'emlee-admin-auth';
    const app = getApps().find((candidate) => candidate.name === name)
      ?? initializeApp({ projectId: config.projectId }, name);
    const identity = await getAuth(app).verifyIdToken(token);
    if (!identity.email_verified || identity.firebase.sign_in_provider !== 'google.com' ||
        !identity.email || !allowed.has(identity.email.toLowerCase())) {
      res.status(403).json({ error: 'Tài khoản Google này chưa có quyền quản trị.' });
      return;
    }
    res.locals.adminEmail = identity.email;
  } catch {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    return;
  }
  next();
};
