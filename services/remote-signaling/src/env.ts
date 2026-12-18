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
  /** Separate purchase verification credentials; never reuse notification keys. */
  APPLE_IAP_KEY_ID?: string;
  APPLE_IAP_ISSUER_ID?: string;
  APPLE_IAP_PRIVATE_KEY?: string;
  APPLE_IAP_APP_ID?: string;
  PLAY_BILLING_SERVICE_ACCOUNT_JSON?: string;
  /** Default off. Dedicated internal beta only; disable before public release. */
  ALLOW_TEST_PURCHASES?: string;
  ONLINE_ENABLED?: string;
  ONLINE_ENVIRONMENT?: string;
  ONLINE_CLUB_ORIGINS?: string;
  CLUB_VERIFICATION_SECRET?: string;
  ONLINE_ERASURE_SECRET?: string;
  /** '1' serves the club's pass lookups; anything else, or a missing value, turns them off. */
  PASS_VERIFICATION_ENABLED?: string;
  /** Dedicated club lookup key; never equal to SIGNING_SECRET, CLUB_VERIFICATION_SECRET or
   * ONLINE_ERASURE_SECRET. */
  PASS_VERIFICATION_SECRET?: string;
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
