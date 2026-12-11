import http from 'http';
import type { AddressInfo } from 'net';

export interface RecordedRequest {
  method: string;
  url: string;
  pathname: string;
  query: Record<string, string>;
  headers: http.IncomingHttpHeaders;
  body: unknown;
  rawBody: string;
}

export interface MockResponse {
  status: number;
  headers?: Record<string, string>;
  body: unknown;
}

export interface MockApiServer {
  baseUrl: string;
  requests: RecordedRequest[];
  enqueue: (...responses: MockResponse[]) => void;
  close: () => Promise<void>;
}

/**
 * Start a lightweight local HTTP server mimicking InboxFound's `/api/v1/*`
 * routes so `zapier.createAppTester(App)` exercises the real Zapier runtime,
 * `beforeRequest`, `afterResponse`, and HTTP headers without network I/O.
 */
export async function startMockApiServer(): Promise<MockApiServer> {
  const queue: MockResponse[] = [];
  const requests: RecordedRequest[] = [];

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const rawBody = Buffer.concat(chunks).toString('utf8');
      let parsedBody: unknown = undefined;
      if (rawBody) {
        try {
          parsedBody = JSON.parse(rawBody);
        } catch {
          parsedBody = rawBody;
        }
      }

      const fullUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      const query: Record<string, string> = {};
      fullUrl.searchParams.forEach((v, k) => {
        query[k] = v;
      });

      requests.push({
        method: req.method ?? 'GET',
        url: req.url ?? '/',
        pathname: fullUrl.pathname,
        query,
        headers: { ...req.headers },
        body: parsedBody,
        rawBody,
      });

      const next = queue.shift();
      if (!next) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'unexpected_mock_request' }));
        return;
      }

      res.writeHead(next.status, {
        'Content-Type': 'application/json',
        ...(next.headers ?? {}),
      });
      res.end(
        typeof next.body === 'string' ? next.body : JSON.stringify(next.body),
      );
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    requests,
    enqueue: (...responses: MockResponse[]) => {
      queue.push(...responses);
    },
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}
