# Vision Glass operator authentication
The production dashboard requires an authenticated operator session. Guest access is disabled. The Vercel site is a research simulation; hardware telemetry remains on the private Raspberry Pi station.

Production-only server environment variables:
- SHORE_GUIDE_OPERATOR_USERNAME: exact case-sensitive account name.
- SHORE_GUIDE_OPERATOR_HASH: salted scrypt digest in saltHex:hashHex format (24-byte salt, 32-byte digest, N=32768, r=8, p=1).
- SHORE_GUIDE_SESSION_SECRET: independent random 32-byte signing secret, hexadecimal.

Configure the hash and signing secret as sensitive variables in Vercel; never commit or disclose these values. To rotate the password, generate a new digest locally using Node.js crypto.scryptSync (N=32768,r=8,p=1,maxmem=67108864,keylen=32) with a new 24-byte random salt. Change the hash in Vercel, then redeploy production. Choose a strong unique password; do not reuse a password shared in chat. Changing the configured username or digest invalidates existing sessions. Sign-out clears the browser cookie, which otherwise expires in one hour. Existing API bearer authentication (if configured) is independent. No default credentials or public sign-up. Rate limiting is best-effort per instance; use managed identity or distributed rate limiting before deploying real safety-critical operations.
