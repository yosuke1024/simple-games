# Native purchase logging patch

`@capgo__native-purchases@8.6.4.patch` removes purchase credentials and identifiers from
the SDK's own native logs. Android previously logged the complete `Purchase`, purchase
tokens, order IDs and offer tokens during purchase, acknowledgment, restore/query and
consumption. iOS logged the complete StoreKit purchase result and a transaction ID.
Operation names, purchase states, response codes and acknowledgment status remain useful.
The patch does not change transaction data returned to the app or purchase behavior.

The exact version and patch hash are recorded in `pnpm-workspace.yaml` and
`pnpm-lock.yaml`. Normal CI/local `pnpm install --frozen-lockfile` applies it before
Capacitor synchronization. Do not edit `node_modules` directly or enable unused-patch
tolerance. On an SDK upgrade, review native logging again and regenerate with
`pnpm patch` / `pnpm patch-commit`; a failed or unused patch must stop installation.

Capacitor's bridge logging is a separate mechanism and defaults to debug-only. Do not
enable production payload logging or capture unfiltered debug device logs while testing
real purchases. Release tests should record only status, floor/balance and timing, never
the purchase token, receipt, JWS or complete provider response.
