
'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { usePathname } from 'next/navigation';
import { NavDropdown } from 'react-bootstrap';
import NotificationBell from './NotificationBell';
import {
  BoxArrowRight,
  Lock,
  PersonCircle,
  PersonFill,
  PersonPlusFill,
  List,
  X,
} from 'react-bootstrap-icons';

const NavBar: React.FC = () => {
  const { data: session, status } = useSession();
  const pathName = usePathname();

  const [menuOpen, setMenuOpen] = useState(false);

  if (status === 'loading') return null;

  const currentUser = session?.user?.email;
  const role = session?.user?.role;
  const profileLink = session
    ? '/auth/change-password'
    : '/auth/signin';

  const closeMenu = () => setMenuOpen(false);

  const navLinks = [
    { name: 'Home', href: '/' },
    { name: 'Find a Ride', href: '/rides' },
    { name: 'Offer a Ride', href: '/drive' },
    { name: 'My Rides', href: '/my-rides' },
    { name: 'Leaderboard', href: '/leaderboard' },
    { name: 'Profile', href: profileLink },
  ];

  if (currentUser && role === 'ADMIN') {
    navLinks.push({ name: 'Admin', href: '/admin' });
  }

  return (
    <header className="site-navbar">
      <div className="site-nav-inner">

        {/* Brand */}
        <Link
          className="site-brand"
          href="/"
          aria-label="Manoa Carpool home"
          onClick={closeMenu}
        >
          <Image
            className="site-brand-mark"
            src="/logo.svg"
            alt=""
            width={44}
            height={44}
            priority
          />
          <span>
            Manoa <span>Carpool</span>
          </span>
        </Link>

        {/* Mobile menu toggle */}
        <button
          type="button"
          className="site-menu-toggle"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls="main-navigation"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X size={28} /> : <List size={28} />}
        </button>

        {/* Navigation */}
        <nav
          id="main-navigation"
          className={`site-nav-links ${menuOpen ? 'is-open' : ''}`}
          aria-label="Main navigation"
        >
          {navLinks.map((link) => (
            <Link
              key={link.name}
              className={pathName === link.href ? 'active' : ''}
              aria-current={pathName === link.href ? 'page' : undefined}
              href={link.href}
              onClick={closeMenu}
            >
              {link.name}
            </Link>
          ))}
        </nav>

        {/* Notifications (#193), then the account dropdown */}
        <div className="site-account d-flex align-items-center gap-2">
          {session && <NotificationBell />}
          {session ? (
            <NavDropdown
              id="login-dropdown"
              title={
                <>
                  <PersonCircle aria-hidden="true" />
                  <span className="site-account-name">
                    {currentUser}
                  </span>
                </>
              }
              align="end"
            >
              <NavDropdown.Item
                id="login-dropdown-sign-out"
                href="/api/auth/signout"
              >
                <BoxArrowRight aria-hidden="true" /> Sign Out
              </NavDropdown.Item>

              <NavDropdown.Item
                id="login-dropdown-change-password"
                href="/auth/change-password"
              >
                <Lock aria-hidden="true" /> Change Password
              </NavDropdown.Item>
            </NavDropdown>
          ) : (
            <NavDropdown
              id="login-dropdown"
              title={
                <>
                  <PersonCircle aria-hidden="true" />
                  <span className="site-account-name">
                    Log In / Sign Up
                  </span>
                </>
              }
              align="end"
            >
              <NavDropdown.Item
                id="login-dropdown-sign-in"
                href="/auth/signin"
              >
                <PersonFill aria-hidden="true" /> Sign in
              </NavDropdown.Item>

              <NavDropdown.Item
                id="login-dropdown-sign-up"
                href="/auth/signup"
              >
                <PersonPlusFill aria-hidden="true" /> Sign up
              </NavDropdown.Item>
            </NavDropdown>
          )}
        </div>
      </div>
    </header>
  );
};

export default NavBar;
