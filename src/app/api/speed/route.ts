import { NextResponse } from 'next/server';
import { spawn } from 'child_process';
import { clickhouse } from '@/db/client';
import { ensureDbInit } from '@/db/init';

export const dynamic = 'force-dynamic';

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

/**
 * POST /api/speed — Streams live Ookla Speedtest telemetry over Server-Sent Events (SSE)
 * and records the final result into ClickHouse.
 */
export async function POST() {
  await ensureDbInit();

  const encoder = new TextEncoder();
  let finalResult: any = null;

  const child = spawn('speedtest', [
    '--accept-license',
    '--accept-gdpr',
    '-f',
    'jsonl',
    '--progress=yes',
    '--progress-update-interval=250',
  ]);

  const stream = new ReadableStream({
    start(controller) {
      let buffer = '';

      child.stdout.on('data', (chunk: Buffer) => {
        buffer += chunk.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          try {
            const parsed = JSON.parse(trimmed);
            // Capture final result object for ClickHouse insert
            if (parsed.type === 'result' || (parsed.download && parsed.upload)) {
              finalResult = parsed;
            }
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(parsed)}\n\n`));
          } catch {
            // non-json line (e.g. license notice) — forward as log
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'log', message: trimmed })}\n\n`));
          }
        }
      });

      child.stderr.on('data', (chunk: Buffer) => {
        const msg = chunk.toString().trim();
        if (msg) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'log', message: msg })}\n\n`));
        }
      });

      child.on('close', async (code) => {
        // If remaining buffer has JSON
        if (buffer.trim()) {
          try {
            const parsed = JSON.parse(buffer.trim());
            if (parsed.type === 'result') finalResult = parsed;
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(parsed)}\n\n`));
          } catch {
            // ignore
          }
        }

        // Persist final result to ClickHouse
        if (finalResult && finalResult.download && finalResult.upload) {
          try {
            const download = (finalResult.download?.bandwidth ?? 0) / 125000;
            const upload = (finalResult.upload?.bandwidth ?? 0) / 125000;
            const pingMs = finalResult.ping?.latency ?? 0;
            const jitterMs = finalResult.ping?.jitter ?? 0;
            const serverName = esc(finalResult.server?.name ?? 'Unknown');

            await clickhouse.command({
              query: `INSERT INTO speed_tests (timestamp, download_mbps, upload_mbps, ping_ms, jitter_ms, server_name)
                      VALUES (now(), ${download}, ${upload}, ${pingMs}, ${jitterMs}, '${serverName}')`,
            });
            console.log(`[speed] Persisted speed test: ↓${download.toFixed(1)} Mbps  ↑${upload.toFixed(1)} Mbps`);
          } catch (err) {
            console.error('[speed] Failed to save to ClickHouse:', err);
          }
        }

        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'done', code })}\n\n`));
        controller.close();
      });

      child.on('error', (err) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'error', error: err.message })}\n\n`));
        controller.close();
      });
    },
    cancel() {
      child.kill();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
