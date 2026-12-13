import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Desabilitado: cacheComponents e partialPrefetching são experimentais
  // e requerem servidor Next.js; incompatíveis com @netlify/plugin-nextjs
  // em modo estático/híbrido. Removidos para garantir build estável na Netlify.
  // cacheComponents: true,
  // partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;