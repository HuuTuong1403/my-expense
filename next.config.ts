import type { NextConfig } from "next";

const highchartsAliases = {
  "highcharts/es-modules/masters/highcharts.src.js": "highcharts/esm/highcharts.js",
  "highcharts/es-modules/masters/modules/accessibility.src.js":
    "highcharts/esm/modules/accessibility.js",
};

const nextConfig: NextConfig = {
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
