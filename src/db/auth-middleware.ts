import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { adminAuth } from './firebase-admin.ts';

export const JWT_SECRET = process.env.JWT_SECRET || 'levelup_jwt_secret_key_2026';

export interface AuthRequest extends Request {
  user?: {
    uid: string;
    email?: string;
    [key: string]: any;
  };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  const token = authHeader.split('Bearer ')[1];

  // Try custom JWT first
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { uid: string; email?: string };
    req.user = decoded;
    return next();
  } catch (jwtErr) {
    // Fallback to Firebase ID token verification if provided
    try {
      const decodedToken = await adminAuth.verifyIdToken(token);
      req.user = { uid: decodedToken.uid, email: decodedToken.email };
      return next();
    } catch (fbErr) {
      console.error('Error verifying auth token:', jwtErr);
      return res.status(401).json({ error: 'Unauthorized: Invalid token' });
    }
  }
};

