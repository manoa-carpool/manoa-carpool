import type { NextConfig } from 'next';

// The app moved to Aaron's Vercel project (#196). The old project on Donald's account still
// deploys the same main branch, so this sends anyone using the old address to the new site.
// manoa-carpool.vercel.app is the old project's address; manoa-carpool-five is the new project's
// default address before it got its own name.
const OLD_HOSTS = ['manoa-carpool.vercel.app', 'manoa-carpool-five.vercel.app'];
const NEW_SITE = 'https://manoacarpool.vercel.app';

const nextConfig: NextConfig = {
  async redirects() {
    return OLD_HOSTS.map((host) => ({
      source: '/:path*',
      has: [{ type: 'host' as const, value: host }],
      destination: `${NEW_SITE}/:path*`,
      permanent: false,
    }));
  },
};

export default nextConfig;
