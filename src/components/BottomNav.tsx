'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { BoxArrowInRight, CarFront, HouseDoor, Search, SignpostSplit, Trophy } from 'react-bootstrap-icons';
import styles from './BottomNav.module.css';

/**
 * Phone tab bar (#229, see also #172): the main places one thumb-tap away.
 * Wide screens keep the top navbar only; the menu button still has Profile and Admin.
 */
const BottomNav = () => {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  if (status === 'loading') return null;

  const tabs = session
    ? [
      { href: '/', label: 'Home', icon: HouseDoor },
      { href: '/rides', label: 'Find', icon: Search },
      { href: '/drive', label: 'Offer', icon: CarFront },
      { href: '/my-rides', label: 'Rides', icon: SignpostSplit },
      { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
    ]
    : [
      { href: '/', label: 'Home', icon: HouseDoor },
      { href: '/rides', label: 'Find', icon: Search },
      { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
      { href: '/auth/signin', label: 'Sign in', icon: BoxArrowInRight },
    ];

  const current = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <nav className={`${styles.bar} bottom-nav`} aria-label="Tab bar">
      {tabs.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className={styles.tab} aria-current={current(href) ? 'page' : undefined}>
          <Icon aria-hidden="true" />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
};

export default BottomNav;
