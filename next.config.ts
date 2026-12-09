import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Expose the internal login domain to the browser so normal username logins can
  // sign in directly instead of paying an extra /api/auth/resolve round trip.
  // The admin account is excluded because its email can be changed separately.
  env: {
    NEXT_PUBLIC_LOGIN_EMAIL_DOMAIN: process.env.LOGIN_EMAIL_DOMAIN ?? "",
  },
};

export default nextConfig;
