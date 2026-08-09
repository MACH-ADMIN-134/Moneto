import { Pool } from 'pg';
import { PrismaClient } from '@prisma/client';
import { env } from './env.config.js';

let dbHost = env.DB_HOST;
let dbUrl = env.DATABASE_URL;

// Handle local test/dev execution outside Docker container
if (env.NODE_ENV === 'test' || env.NODE_ENV === 'testing') {
  dbUrl = dbUrl.replace('@postgres:5432', '@localhost:5432');
  if (dbHost === 'postgres') dbHost = 'localhost';
}

// Legacy PG Pool connection for direct SQL execution
export const dbPool = new Pool({
  host: dbHost,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

dbPool.on('error', (err) => {
  console.error('Unexpected database pool error:', err);
});

// Singleton Prisma Client instance
export const prisma = new PrismaClient({
  datasources: {
    db: {
      url: dbUrl,
    },
  },
  log: env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
});
