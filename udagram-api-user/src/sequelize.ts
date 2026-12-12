import {Sequelize} from 'sequelize-typescript';
import {config} from './config/config';

export const sequelize = new Sequelize({
  host: config.host,
  port: config.port,
  username: config.username,
  password: config.password,
  database: config.database,
  dialect: 'postgres',
  dialectOptions: {
    ssl: config.ssl ? {require: true, rejectUnauthorized: true} : false
  },
  logging: false,
  pool: {max: 4, min: 0, idle: 10000}
});
