import {Router, Response} from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {validate} from 'email-validator';
import {UniqueConstraintError} from 'sequelize';
import {User} from '../models/User';
import {config} from '../../../../config/config';
import {requireAuth} from '../../../../auth';

export const AuthRouter = Router();

AuthRouter.get('/verification', requireAuth, (_req, res) => {
  res.json({auth: true, message: 'Authenticated.'});
});

AuthRouter.use((req, res, next) => {
  const {email, password} = req.body || {};
  if (typeof email !== 'string' || !validate(email.trim())) {
    return res.status(400).json({auth: false, message: 'Enter a valid email address.'});
  }
  if (typeof password !== 'string' || !password || Buffer.byteLength(password) > 72) {
    return res.status(400).json({auth: false, message: 'Password required, up to 72 bytes.'});
  }
  req.body.email = email.trim().toLowerCase();
  next();
});

function session(res: Response, user: User, status: number) {
  const token = jwt.sign(user.short(), config.jwt.secret, {algorithm: 'HS256', expiresIn: '1h'});
  res.locals.email = user.email;
  res.status(status).json({auth: true, token, user: user.short()});
}

AuthRouter.post('/login', async (req, res) => {
  const {email, password} = req.body;
  const user = await User.findByPk(email);
  if (!user || !await bcrypt.compare(password, user.passwordHash)) {
    return res.status(401).json({auth: false, message: 'Invalid email or password.'});
  }
  session(res, user, 200);
});

AuthRouter.post('/', async (req, res) => {
  const {email, password} = req.body;
  if (password.length < 8) {
    return res.status(400).json({auth: false, message: 'Use at least eight characters.'});
  }
  const passwordHash = await bcrypt.hash(password, 10);
  try {
    const user = await User.create({email, passwordHash});
    session(res, user, 201);
  } catch (error) {
    if (!(error instanceof UniqueConstraintError)) throw error;
    res.status(422).json({auth: false, message: 'User already exists.'});
  }
});
