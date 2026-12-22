import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        // Only this project's storage: a wildcard would let anyone's Supabase
        // files be resized on our hosting quota.
        hostname: new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "https://invalid.supabase.co").hostname,
        pathname: "/storage/v1/object/sign/**",
      },
    ],
  },
};

export default nextConfig;
