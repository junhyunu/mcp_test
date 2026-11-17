import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 로그인 쿠키를 읽는 대시보드라 매 요청마다 서버에서 그린다 (Cache Components 사용 안 함)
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
