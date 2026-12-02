export interface Env {
  SIGNING_SECRET: string;
  SERVICE_ENABLED: string;
  ROOMS: DurableObjectNamespace;
  ADMISSION: DurableObjectNamespace;
  EDGE_RATE: RateLimit;
  DIRECTORY: DurableObjectNamespace;
  ONLINE?: DurableObjectNamespace;
  PUSH?: DurableObjectNamespace;
  PUSH_ENABLED?: string;
  APNS_KEY_ID?: string;
  APNS_TEAM_ID?: string;
  APNS_PRIVATE_KEY?: string;
  APNS_TOPIC?: string;
  FCM_SERVICE_ACCOUNT_JSON?: string;
  ONLINE_ENABLED?: string;
  ONLINE_ENVIRONMENT?: string;
  ONLINE_CLUB_ORIGINS?: string;
  CLUB_VERIFICATION_SECRET?: string;
  ONLINE_ERASURE_SECRET?: string;
  ADMOB_ANDROID_REWARDED_UNIT?: string;
  ADMOB_IOS_REWARDED_UNIT?: string;
  ADMOB_TEST_ANDROID_REWARDED_UNIT?: string;
  ADMOB_TEST_IOS_REWARDED_UNIT?: string;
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
