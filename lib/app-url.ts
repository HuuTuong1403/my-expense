type Env = Record<string, string | undefined>;

/**
 * Public origin for links sent outside the app (password reset emails).
 * Never taken from the request: a forged Host header would put an attacker's
 * domain, and the reset token with it, into the victim's email.
 */
export function appOrigin(env: Env = process.env): string {
  if (env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  // canParse accepts "localhost:3000" as scheme "localhost:", whose origin is "null".
  if (env.AUTH_URL && /^https?:\/\//.test(env.AUTH_URL) && URL.canParse(env.AUTH_URL)) {
    return new URL(env.AUTH_URL).origin;
  }
  return "http://localhost:3000";
}
