import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  onDemandEntries: { maxInactiveAge: 30 * 60 * 1000, pagesBufferLength: 12 },
  devIndicators: false,
  poweredByHeader: false,
  turbopack: { root: __dirname },
  outputFileTracingRoot: __dirname,
};

export default config;
