import type { NextConfig } from "next";

const highchartsAliases = {
  "highcharts/es-modules/masters/highcharts.src.js": "highcharts/esm/highcharts.js",
  "highcharts/es-modules/masters/modules/accessibility.src.js":
    "highcharts/esm/modules/accessibility.js",
};

const nextConfig: NextConfig = {
  // Whoever has a group's link can open the group, so it stays out of the
  // terminal, of search engines and of other sites. Logging is only for dev.
  logging: {
    serverFunctions: false,
    // As a path, and encoded in the callbackUrl of the login page.
    incomingRequests: { ignore: [/(\/|%2F)nhom(\/|%2F)/i] },
  },
  headers: async () => [
    {
      source: "/nhom/:path*",
      headers: [
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ],
    },
  ],
  serverExternalPackages: ["mongoose", "exceljs", "highcharts", "@highcharts/react"],
  turbopack: {
    resolveAlias: highchartsAliases,
  },
  webpack: (config) => {
    config.resolve = config.resolve ?? {};
    config.resolve.alias = {
      ...config.resolve.alias,
      ...highchartsAliases,
    };
    return config;
  },
};

export default nextConfig;
