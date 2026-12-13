import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Compatível com @netlify/plugin-nextjs:
  // - cacheComponents e partialPrefetching ficam DESABILITADOS (são
  //   experimentais e exigem servidor Next.js em runtime; quebram o build
  //   servido pelo plugin na Netlify).
  // - Turbopack permanece como bundler padrão do Next 16.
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
