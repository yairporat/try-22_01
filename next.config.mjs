/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // תמונות של מקומות ומשתמשים מהאחסון של Supabase – מותר להקטין אותן
    remotePatterns: [{ protocol: 'https', hostname: '*.supabase.co', pathname: '/storage/**' }],
    deviceSizes: [640, 828, 1080, 1200],
    imageSizes: [256, 384],
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 2678400, // חודש
  },
};

export default nextConfig;
