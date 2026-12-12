import {Router} from 'express';
import {UserRouter} from './users/routes/user.router';

export const IndexRouter = Router();
IndexRouter.use('/users', UserRouter);
