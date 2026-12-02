export interface Env {
  SIGNING_SECRET: string;
  SERVICE_ENABLED: string;
  ROOMS: DurableObjectNamespace;
  ADMISSION: DurableObjectNamespace;
  EDGE_RATE: RateLimit;
  DIRECTORY: DurableObjectNamespace;
}
export function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
export const failure = (code: string, status: number) => json({ error: code }, status);
