// Vercel build (#196). Only production deploys migrate the database: preview builds for branches
// share the same database, so letting them migrate could change the live schema from an unmerged
// branch (and two builds migrating at once time out on Prisma's lock, error P1002).
import { execSync } from 'node:child_process';

const run = (command) => execSync(command, { stdio: 'inherit' });

if (process.env.VERCEL_ENV === 'production') {
  run('npx prisma migrate deploy');
} else {
  console.log(`Skipping prisma migrate deploy for VERCEL_ENV=${process.env.VERCEL_ENV ?? 'unset'} (production only).`);
}
run('npx next build');
