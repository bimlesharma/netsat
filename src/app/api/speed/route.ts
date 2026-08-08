import { NextResponse } from 'next/server';
import { exec } from 'child_process';
import { promisify } from 'util';
import { clickhouse } from '@/db/client';
import { ensureDbInit } from '@/db/init';

export const dynamic = 'force-dynamic';

const execAsync = promisify(exec);

function esc(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const hours = parseInt(searchParams.get('hours') ?? '168', 10);

  try {
    await ensureDbInit();
    const result = await clickhouse.query({
      query: `
        SELECT id, timestamp, download_mbps, upload_mbps, ping_ms, jitter_ms, server_name
        FROM speed_tests
        WHERE timestamp >= now() - INTERVAL ${hours} HOUR
        ORDER BY timestamp ASC
      `,
      format: 'JSONEachRow',
    });
    const data = await result.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching speed tests:', error);
    return NextResponse.json({ error: 'Failed to fetch speed tests' }, { status: 500 });
  }
}

/** POST /api/speed — trigger a speed test immediately */
export async function POST() {
  try {
    // Check binary exists
    await execAsync('which speedtest', { timeout: 3000 }).catch(() => {
      throw new Error('speedtest binary not installed');
    });

    const { stdout } = await execAsync(
      'speedtest --accept-license --accept-gdpr --format=json',
      { timeout: 120_000 }
    );

    let result: any = null;
    for (const line of stdout.trim().split('\n')) {
      try {
        const parsed = JSON.parse(line.trim());
        if (parsed.type === 'result' || parsed.download) {
          result = parsed;
          break;
        }
      } catch {
        // ignore non-json line
      }
    }
    if (!result) {
      result = JSON.parse(stdout.trim());
    }

    const download = (result.download?.bandwidth ?? 0) / 125000;
    const upload = (result.upload?.bandwidth ?? 0) / 125000;
    const pingMs = result.ping?.latency ?? 0;
    const jitterMs = result.ping?.jitter ?? 0;
    const serverName = esc(result.server?.name ?? 'Unknown');

    await ensureDbInit();
    await clickhouse.command({
      query: `INSERT INTO speed_tests (timestamp, download_mbps, upload_mbps, ping_ms, jitter_ms, server_name)
              VALUES (now(), ${download}, ${upload}, ${pingMs}, ${jitterMs}, '${serverName}')`,
    });

    return NextResponse.json({
      download_mbps: parseFloat(download.toFixed(2)),
      upload_mbps: parseFloat(upload.toFixed(2)),
      ping_ms: pingMs,
      jitter_ms: jitterMs,
      server_name: result.server?.name ?? 'Unknown',
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Manual speed test failed:', msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
