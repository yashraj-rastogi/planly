export default {
  env: { NEXT_PUBLIC_BUILD: process.env.VERCEL_GIT_COMMIT_SHA || "local-v2" },
  poweredByHeader: false,
  async headers() {
    return [
      ...(process.env.NEXT_PUBLIC_PLANLY_V2==="on"?[{source:"/:path*",headers:[{key:"X-Robots-Tag",value:"noindex, nofollow"}]}]:[]),
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
          },
          { key: "Permissions-Policy", value: "geolocation=(), microphone=()" },
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
        ],
      },
      {
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache, must-revalidate" }],
      },
    ];
  },
};
