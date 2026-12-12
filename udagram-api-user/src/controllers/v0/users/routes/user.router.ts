import {Router} from 'express';
import {User} from '../models/User';
import {AuthRouter} from './auth.router';
import {requireAuth} from '../../../../auth';

export const UserRouter = Router();
UserRouter.use('/auth', AuthRouter);
UserRouter.get('/:id', requireAuth, async (req, res) => {
  if (req.params.id !== res.locals.email) {
    return res.status(403).json({message: 'This profile is private.'});
  }
  const user = await User.findByPk(res.locals.email);
  if (!user) return res.status(404).json({message: 'Unknown user.'});
  res.json(user.short());
});
