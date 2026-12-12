import {Router} from 'express';
import {FeedRouter} from './feed/routes/feed.router';

export const IndexRouter = Router();
IndexRouter.use('/feed', FeedRouter);
