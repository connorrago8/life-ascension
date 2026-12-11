import type { NextConfig } from 'next';
import { quietDaysTestEnabled } from './lib/finance/quietDaysTest';

const quietDaysTest = quietDaysTestEnabled();

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_QUIET_DAYS_TEST_PROXY: quietDaysTest ? '1' : '0' },
  async rewrites() {
    if (!quietDaysTest) return [];
    return [
      { source: '/quiet-days-test-api/auth/v1/:path*', destination: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/:path*` },
      {
        source: '/quiet-days-test-api/storage/v1/object/sign/reward-photos/:path*',
        destination: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/sign/reward-photos/:path*`,
      },
      { source: '/quiet-days-test-api/rest/v1/:path*', destination: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/:path*` },
    ];
  },
  async redirects() {
    return [
      { source: '/companion/home', destination: '/', permanent: false },
      { source: '/companion/quests', destination: '/quests', permanent: false },
      { source: '/companion/character', destination: '/character', permanent: false },
      { source: '/companion/rewards', destination: '/more/rewards', permanent: false },
      { source: '/companion/history', destination: '/more/history', permanent: false },
      { source: '/companion/log', destination: '/log', permanent: false },
      {
        source: '/companion',
        has: [{ type: 'query', key: 'invite', value: '(?<invite>.*)' }],
        destination: '/izzy?invite=:invite',
        permanent: false,
      },
      { source: '/companion', destination: '/izzy', permanent: false },
      {
        source: '/more/relationship',
        has: [{ type: 'query', key: 'invite', value: '(?<invite>.*)' }],
        destination: '/izzy?invite=:invite',
        permanent: false,
      },
      { source: '/more/relationship', destination: '/izzy', permanent: false },
      { source: '/together', destination: '/izzy', permanent: false },
      { source: '/together/:path*', destination: '/izzy', permanent: false },
      { source: '/settings', destination: '/more', permanent: false },
      { source: '/settings/notifications', destination: '/more/notifications', permanent: false },
    ];
  },
};

export default nextConfig;
