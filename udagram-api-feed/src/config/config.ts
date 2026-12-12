function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

export const config = {
  username: required('POSTGRES_USERNAME'),
  password: required('POSTGRES_PASSWORD'),
  database: required('POSTGRES_DB'),
  host: required('POSTGRES_HOST'),
  port: Number(process.env.POSTGRES_PORT || 5432),
  ssl: process.env.POSTGRES_SSL !== 'false',
  url: process.env.URL || 'http://localhost:8100',
  jwt: {secret: required('JWT_SECRET')},
  aws_region: required('AWS_REGION'),
  aws_media_bucket: required('AWS_BUCKET'),
};
if (config.jwt.secret.length < 32) throw new Error('JWT_SECRET requires 32 or more characters');
