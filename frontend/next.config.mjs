/** @type {import('next').NextConfig} */
function resolveBackendTarget() {
  const candidates = [
    process.env.BACKEND_API_URL,
    process.env.INTERNAL_API_URL,
    process.env.NEXT_PUBLIC_API_URL,
  ];
  for (const raw of candidates) {
    const cleaned = (raw || '')
      .trim()
      .replace(/^['"]+|['"]+$/g, '')
      .trim()
      .replace(/\/+$/, '');
    if (cleaned && /^https?:\/\//i.test(cleaned)) {
      return cleaned.replace(/(\/api\/v1)+$/i, '').replace(/\/+$/, '');
    }
  }
  if (process.env.HOSTNAME) return 'http://backend:8000';
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
    return 'https://parikshagrid-api.onrender.com';
  }
  return 'http://localhost:8000';
}

const backendTarget = resolveBackendTarget();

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
