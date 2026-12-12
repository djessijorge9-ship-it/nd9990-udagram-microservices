import {S3Client, GetObjectCommand, PutObjectCommand, HeadObjectCommand} from '@aws-sdk/client-s3';
import {getSignedUrl} from '@aws-sdk/s3-request-presigner';
import {config} from './config/config';

// The default provider uses temporary credentials from the container or the pod role.
const s3 = new S3Client({
  region: config.aws_region,
  requestChecksumCalculation: 'WHEN_REQUIRED'
});
const Bucket = config.aws_media_bucket;
const lifetime = {expiresIn: 300};

export function getGetSignedUrl(Key: string) {
  return getSignedUrl(s3, new GetObjectCommand({Bucket, Key}), lifetime);
}

export function getPutSignedUrl(Key: string) {
  return getSignedUrl(s3, new PutObjectCommand({Bucket, Key}), lifetime);
}

export async function uploadedImage(Key: string) {
  try {
    const metadata = await s3.send(new HeadObjectCommand({Bucket, Key}));
    const type = Key.endsWith('.png') ? 'image/png' : 'image/jpeg';
    return metadata.ContentType === type && Boolean(metadata.ContentLength)
      && metadata.ContentLength! <= 5 * 1024 * 1024;
  } catch (error) {
    if (error instanceof Error && ['NotFound', 'NoSuchKey'].includes(error.name)) return false;
    throw error;
  }
}
