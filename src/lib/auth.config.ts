import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";

/**
 * Layer 2: Edge-compatible NextAuth.js v5 configuration for Next.js Middleware.
 */
export const authConfig: NextAuthConfig = {
  secret: process.env.AUTH_SECRET || "sanjeevani-dev-fallback-secret-change-in-production",
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    ...(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET
      ? [
          Google({
            clientId: process.env.AUTH_GOOGLE_ID,
            clientSecret: process.env.AUTH_GOOGLE_SECRET,
          }),
        ]
      : []),
  ],
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;
      const isProtectedRoute = nextUrl.pathname.startsWith("/dashboard");
      if (isProtectedRoute && !isLoggedIn) {
        return false; // Redirects to /login automatically
      }
      return true;
    },
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && token.id) {
        session.user.id = String(token.id);
      }
      return session;
    },
  },
};
