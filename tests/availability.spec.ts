import type { Page } from '@playwright/test';
import { test } from './auth-utils';
import {
  AdminPage,
  type BasePage,
  ChangePasswordPage,
  DrivePage,
  FindRidePage,
  LandingPage,
  LeaderboardPage,
  MessagesPage,
  MyRidesPage,
  NotAuthorizedPage,
  NotFoundPage,
  ProfilePage,
  RideDetailsPage,
  SignInPage,
  SignOutPage,
  SignUpPage,
} from './pages';

type PageFactory = { name: string; make: (page: Page) => BasePage };

const signedOutPages: PageFactory[] = [
  { name: 'Landing', make: (page) => new LandingPage(page) },
  { name: 'Sign In', make: (page) => new SignInPage(page) },
  { name: 'Sign Up', make: (page) => new SignUpPage(page) },
  { name: 'Not Found', make: (page) => new NotFoundPage(page) },
];

const userPages: PageFactory[] = [
  { name: 'Landing', make: (page) => new LandingPage(page) },
  { name: 'Drive', make: (page) => new DrivePage(page) },
  { name: 'Find a Ride', make: (page) => new FindRidePage(page) },
  { name: 'Ride Details', make: (page) => new RideDetailsPage(page, 1) },
  { name: 'My Rides', make: (page) => new MyRidesPage(page) },
  { name: 'Leaderboard', make: (page) => new LeaderboardPage(page) },
  { name: 'Messages', make: (page) => new MessagesPage(page) },
  { name: 'Profile', make: (page) => new ProfilePage(page) },
  { name: 'Change Password', make: (page) => new ChangePasswordPage(page) },
  { name: 'Sign Out', make: (page) => new SignOutPage(page) },
];

test.describe('signed out', () => {
  for (const { name, make } of signedOutPages) {
    test(`the ${name} page loads`, async ({ page, isMobile }) => {
      const target = make(page);
      await target.goto();
      await target.isDisplayed();
      await target.hasCleanLayout(isMobile);
    });
  }
});

test.describe('signed in as john@foo.com', () => {
  for (const { name, make } of userPages) {
    test(`the ${name} page loads`, async ({ getUserPage, isMobile }) => {
      const page = await getUserPage('john@foo.com', 'changeme');
      const target = make(page);
      await target.goto();
      await target.isDisplayed();
      await target.isSignedInAs('john@foo.com');
      await target.hasCleanLayout(isMobile);
    });
  }

  test('the Messages page has a navbar entry', async ({ getUserPage }) => {
    const messages = new MessagesPage(await getUserPage('john@foo.com', 'changeme'));
    await messages.goto();
    await messages.isDisplayed();
    await messages.hasMessageNavigation();
  });

  test('the Not Authorized page loads when a regular user opens Admin', async ({ getUserPage, isMobile }) => {
    const page = await getUserPage('john@foo.com', 'changeme');
    await new AdminPage(page).goto();
    const denied = new NotAuthorizedPage(page);
    await denied.isDisplayed();
    await denied.isSignedInAs('john@foo.com');
    await denied.hasCleanLayout(isMobile);
  });
});

test.describe('signed in as admin@foo.com', () => {
  test('the Admin page loads', async ({ getUserPage, isMobile }) => {
    const page = await getUserPage('admin@foo.com', 'changeme');
    const admin = new AdminPage(page);
    await admin.goto();
    await admin.isDisplayed();
    await admin.isSignedInAs('admin@foo.com');
    await admin.hasCleanLayout(isMobile);
  });
});
