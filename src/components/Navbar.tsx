
'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { usePathname } from 'next/navigation';
import { NavDropdown } from 'react-bootstrap';
import NotificationBell from './NotificationBell';
import { SignOutDialog } from './SignOutDialog';
import {
  BoxArrowRight,
  Lock,
  PersonCircle,
  PersonFill,
  PersonPlusFill,
  ShieldLock,
  List,
  X,
} from 'react-bootstrap-icons';

const NavBar: React.FC = () => {
  const { data: session, status } = useSession();
  const pathName = usePathname();

  const [menuOpen, setMenuOpen] = useState(false);
  const [askSignOut, setAskSignOut] = useState(false);

  if (status === 'loading') return null;

  const currentUser = session?.user?.email;
  const role = session?.user?.role;
  // Signed out, the pages that need an account go straight to Sign In (and come back after),
  // so the bar never flashes the page and then jumps to Sign In.
  const signedIn = (href: string) => (session ? href : `/auth/signin?callbackUrl=${encodeURIComponent(href)}`);

  const closeMenu = () => setMenuOpen(false);

  const navLinks = [
    { name: 'Home', href: '/' },
    { name: 'Find a Ride', href: '/rides' },
    { name: 'Offer a Ride', href: '/drive', to: signedIn('/drive') },
    { name: 'My Rides', href: '/my-rides', to: signedIn('/my-rides') },
    { name: 'Leaderboard', href: '/leaderboard' },
    { name: 'Profile', href: '/profile', to: signedIn('/profile') },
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
          <span className="site-brand-words">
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
              href={'to' in link && link.to ? link.to : link.href}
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
                  <span className="site-account-name site-account-email">
                    {currentUser}
                  </span>
                </>
              }
              align="end"
            >
              {/* on phones the tab bar replaces the link menu (#229), so Profile and Admin live here too */}
              <NavDropdown.Item id="login-dropdown-profile" className="site-phone-only" as={Link} href="/profile">
                <PersonFill aria-hidden="true" /> Profile
              </NavDropdown.Item>
              {role === 'ADMIN' && (
                <NavDropdown.Item id="login-dropdown-admin" className="site-phone-only" as={Link} href="/admin">
                  <ShieldLock aria-hidden="true" /> Admin
                </NavDropdown.Item>
              )}
              <NavDropdown.Item id="login-dropdown-sign-out" as="button" onClick={() => setAskSignOut(true)}>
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
      {session && <SignOutDialog open={askSignOut} onClose={() => setAskSignOut(false)} />}
    </header>
  );
};

export default NavBar;
