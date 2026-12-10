import type { NextConfig } from 'next';

// The app moved to Aaron's Vercel project (#196). The old project on Donald's account still
// deploys the same main branch, so this sends anyone using the old address to the new site.
const OLD_HOST = 'manoa-carpool.vercel.app';
const NEW_SITE = 'https://manoa-carpool-five.vercel.app';

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: OLD_HOST }],
        destination: `${NEW_SITE}/:path*`,
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
