import { createClient } from '@clickhouse/client';

export const clickhouse = createClient({
  url: process.env.CLICKHOUSE_HOST || process.env.CLICKHOUSE_URL || 'http://clickhouse:8123',
  username: process.env.CLICKHOUSE_USER || 'netsat',
  password: process.env.CLICKHOUSE_PASSWORD || 'netsat123',
  database: process.env.CLICKHOUSE_DB || 'default',
});

