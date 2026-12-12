import {Router} from 'express';
import {createHmac, randomUUID} from 'node:crypto';
import {FeedItem} from '../models/FeedItem';
import {requireAuth} from '../../../../auth';
import {getGetSignedUrl, getPutSignedUrl, uploadedImage} from '../../../../aws';
import {config} from '../../../../config/config';

export const FeedRouter = Router();

function userPrefix(email: string) {
  const owner = createHmac('sha256', config.jwt.secret).update('upload:' + email).digest('hex');
  return `uploads/${owner}/`;
}

// The database stores object keys. A page reload always issues fresh read links.
async function withUrl(item: FeedItem) {
  return {...item.toJSON(), url: await getGetSignedUrl(item.url)};
}

FeedRouter.get('/', async (_req, res) => {
  const items = await FeedItem.findAndCountAll({order: [['id', 'DESC']]});
  res.json({count: items.count, rows: await Promise.all(items.rows.map(withUrl))});
});

FeedRouter.get('/signed-url/:fileName', requireAuth, async (req, res) => {
  const ext = String(req.params.fileName).toLowerCase().match(/\.(jpe?g|png)$/);
  if (!ext) return res.status(400).json({message: 'Choose a JPEG or PNG.'});
  const key = userPrefix(res.locals.email) + randomUUID() + ext[0];
  res.status(201).json({key, url: await getPutSignedUrl(key)});
});

FeedRouter.get('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    return res.status(400).json({message: 'Invalid post number.'});
  }
  const item = await FeedItem.findByPk(id);
  if (!item) return res.status(404).json({message: 'No such post.'});
  res.json(await withUrl(item));
});

FeedRouter.post('/', requireAuth, async (req, res) => {
  const {caption, url} = req.body || {};
  if (typeof caption !== 'string' || !caption.trim() || caption.length > 255) {
    return res.status(400).json({message: 'Enter a caption of 1 to 255 characters.'});
  }
  const prefix = userPrefix(res.locals.email);
  if (typeof url !== 'string' || !url.startsWith(prefix) ||
      !/^[0-9a-f-]{36}\.(png|jpe?g)$/.test(url.slice(prefix.length))) {
    return res.status(400).json({message: 'Supply a valid image key for this account.'});
  }
  if (!await uploadedImage(url)) {
    return res.status(422).json({message: 'Upload a JPEG or PNG of up to 5 MiB first.'});
  }
  const item = await FeedItem.create({caption: caption.trim(), url});
  res.status(201).json(await withUrl(item));
});
