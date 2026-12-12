import {NextFunction, Request, Response} from 'express';
import jwt from 'jsonwebtoken';
import {config} from './config/config';

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return res.status(401).json({auth: false, message: 'Sign in first.'});
  try {
    const data = jwt.verify(token, config.jwt.secret, {algorithms: ['HS256']});
    if (typeof data === 'string' || typeof data.email !== 'string' || !data.exp) {
      throw new Error('Bad token');
    }
    res.locals.email = data.email;
  } catch {
    return res.status(401).json({auth: false, message: 'Invalid or expired session.'});
  }
  next();
}
