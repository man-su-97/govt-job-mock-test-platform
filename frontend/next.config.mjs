/** @type {import('next').NextConfig} */
const backendTarget = process.env.INTERNAL_API_URL || (process.env.HOSTNAME ? 'http://backend:8000' : 'http://localhost:8000');

const nextConfig = {
  reactStrictMode: true,
  output: process.env.NEXT_EXPORT === 'true' ? 'export' : undefined,
  allowedDevOrigins: ['*.ngrok-free.dev', '*.ngrok.app'],
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${backendTarget}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
