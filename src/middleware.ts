import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth.config";

/**
 * Layer 2: Next.js Middleware for protected application route access.
 */
export default NextAuth(authConfig).auth;

export const config = {
  matcher: ["/dashboard/:path*"],
};
