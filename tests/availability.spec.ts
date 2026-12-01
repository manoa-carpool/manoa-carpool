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
  MyRidesPage,
  RideDetailsPage,
  SignInPage,
  SignOutPage,
  SignUpPage,
} from './pages';

// Availability tests (E62): every page on main loads and shows its heading.
// Add a row here whenever a new page object is added in tests/pages/.

type PageFactory = { name: string; make: (page: Page) => BasePage };

const signedOutPages: PageFactory[] = [
  { name: 'Landing', make: (page) => new LandingPage(page) },
  { name: 'Sign In', make: (page) => new SignInPage(page) },
  { name: 'Sign Up', make: (page) => new SignUpPage(page) },
];

const userPages: PageFactory[] = [
  { name: 'Drive', make: (page) => new DrivePage(page) },
  { name: 'Find a Ride', make: (page) => new FindRidePage(page) },
  { name: 'Ride Details', make: (page) => new RideDetailsPage(page, 1) },
  { name: 'My Rides', make: (page) => new MyRidesPage(page) },
  { name: 'Leaderboard', make: (page) => new LeaderboardPage(page) },
  { name: 'Change Password', make: (page) => new ChangePasswordPage(page) },
  { name: 'Sign Out', make: (page) => new SignOutPage(page) },
];

test.describe('signed out', () => {
  for (const { name, make } of signedOutPages) {
    test(`the ${name} page loads`, async ({ page }) => {
      const target = make(page);
      await target.goto();
      await target.isDisplayed();
    });
  }
});

test.describe('signed in as john@foo.com', () => {
  for (const { name, make } of userPages) {
    test(`the ${name} page loads`, async ({ getUserPage }) => {
      const page = await getUserPage('john@foo.com', 'changeme');
      const target = make(page);
      await target.goto();
      await target.isDisplayed();
      await target.isSignedInAs('john@foo.com');
    });
  }
});

test.describe('signed in as admin@foo.com', () => {
  test('the Admin page loads', async ({ getUserPage }) => {
    const page = await getUserPage('admin@foo.com', 'changeme');
    const admin = new AdminPage(page);
    await admin.goto();
    await admin.isDisplayed();
    await admin.isSignedInAs('admin@foo.com');
  });
});
