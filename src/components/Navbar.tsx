
'use client';

import { useEffect, useState } from 'react';
import { rememberIntro } from './landing/intro';
import Image from 'next/image';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { usePathname } from 'next/navigation';
import { NavDropdown } from 'react-bootstrap';
import NotificationBell from './NotificationBell';
import { SignOutDialog } from './SignOutDialog';
import MessagesNavLink from './MessagesNavLink';
import {
  BoxArrowRight,
  ChatDots,
  Lock,
  PersonCircle,
  PersonFill,
  ShieldLock,
  List,
  X,
} from 'react-bootstrap-icons';

const NavBar: React.FC = () => {
  const { data: session, status } = useSession();
  const pathName = usePathname();

  const [menuOpen, setMenuOpen] = useState(false);
  const [askSignOut, setAskSignOut] = useState(false);

  useEffect(() => {
    if (status === 'authenticated') rememberIntro();
  }, [status]);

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
  ];

  if (session) {
    navLinks.push({ name: 'Messages', href: '/messages' });
  }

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
          {navLinks.map((link) => link.name === 'Messages' ? (
            <MessagesNavLink
              key={link.name}
              active={pathName === link.href}
              onClick={closeMenu}
            />
          ) : (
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
                  <span className="visually-hidden">
                    {currentUser}
                  </span>
                </>
              }
              align="end"
            >
              <NavDropdown.Header className="text-break">{currentUser}</NavDropdown.Header>
              <NavDropdown.Item id="login-dropdown-profile" as={Link} href="/profile">
                <PersonFill aria-hidden="true" /> Profile
              </NavDropdown.Item>
              {role === 'ADMIN' && (
                <NavDropdown.Item id="login-dropdown-admin" className="site-phone-only" as={Link} href="/admin">
                  <ShieldLock aria-hidden="true" /> Admin
                </NavDropdown.Item>
              )}
              <NavDropdown.Item id="login-dropdown-messages" className="site-phone-only" as={Link} href="/messages">
                <ChatDots aria-hidden="true" /> Messages
              </NavDropdown.Item>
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
            <>
              <Link className="site-sign-in" href="/auth/signin">Sign in</Link>
              <Link className="site-sign-up" href="/auth/signup">Make account</Link>
            </>
          )}
        </div>
      </div>
      {session && <SignOutDialog open={askSignOut} onClose={() => setAskSignOut(false)} />}
    </header>
  );
};

export default NavBar;
