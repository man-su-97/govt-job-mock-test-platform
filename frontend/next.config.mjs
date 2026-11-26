/** @type {import('next').NextConfig} */
const rawInternalUrl = (process.env.INTERNAL_API_URL || '')
  .trim()
  .replace(/^['"]+|['"]+$/g, '')
  .trim()
  .replace(/\/+$/, '');

const backendTarget =
  rawInternalUrl ||
  (process.env.HOSTNAME ? 'http://backend:8000' : 'http://localhost:8000');

const nextConfig = {
  reactStrictMode: true,
  output: process.env.NEXT_EXPORT === 'true' ? 'export' : undefined,
  allowedDevOrigins: ['*.ngrok-free.dev', '*.ngrok.app'],
  images: {
    unoptimized: true,
  },
  async rewrites() {
    if (!/^https?:\/\//i.test(backendTarget)) {
      return [];
    }
    return [
      {
        source: '/api/v1/:path*',
        destination: `${backendTarget}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
