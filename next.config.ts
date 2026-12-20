import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["node-nlp", "pg", "bcryptjs", "genkit", "@genkit-ai/google-genai"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "maps.googleapis.com" },
    ],
  },
};

export default nextConfig;
