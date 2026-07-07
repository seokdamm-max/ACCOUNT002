// dev(next dev)와 build(next build/Docker)가 같은 .next 폴더를 공유하면
// webpack 청크가 섞여 "Cannot find module './XXX.js'" 500 에러가 난다.
// NODE_ENV로 출력 폴더를 분리해 충돌을 원천 차단한다.
// - next dev   → NODE_ENV=development → .next-dev
// - next build/start, Docker → NODE_ENV=production → .next (Dockerfile 경로 그대로)
const isDev = process.env.NODE_ENV === "development";

// 원격(다른 PC)에서 msd0110.iptime.org:3000 으로 접속하므로 브라우저는 localhost 를
// 자기 PC로 해석한다. 따라서 API 는 절대주소(localhost:8000)가 아니라 같은 출처(:3000)로
// 호출하고, Next 가 서버 측에서 백엔드(127.0.0.1:8000)로 프록시한다.
// → 8000 포트포워딩/CORS 불필요. (.env.local 의 NEXT_PUBLIC_API_BASE=/api/v1 와 한 쌍)
const BACKEND_ORIGIN = process.env.BACKEND_ORIGIN ?? "http://127.0.0.1:8000";

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  distDir: isDev ? ".next-dev" : ".next",
  experimental: {
    webpackBuildWorker: false,
  },
  // 원격 호스트에서의 dev 자원 요청 허용(크로스 오리진 경고 제거)
  allowedDevOrigins: ["msd0110.iptime.org"],
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${BACKEND_ORIGIN}/api/:path*` },
    ];
  },
};

export default nextConfig;
