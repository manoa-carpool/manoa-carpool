import { test as base, expect, Page } from '@playwright/test';

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SESSION_STORAGE_PATH = path.join(__dirname, 'playwright-auth-sessions');

// Ensure session directory exists
if (!fs.existsSync(SESSION_STORAGE_PATH)) {
  fs.mkdirSync(SESSION_STORAGE_PATH, { recursive: true });
}

// Define our custom fixtures
interface AuthFixtures {
  getUserPage: (email: string, password: string) => Promise<Page>;
}
/**
 * Authenticate using the UI with robust waiting and error handling
 */
async function authenticateWithUI(
  page: Page,
  email: string,
  password: string,
  sessionName: string
): Promise<void> {
  const sessionPath = path.join(SESSION_STORAGE_PATH, `${sessionName}.json`);

  // Try to restore session from storage if available
  if (fs.existsSync(sessionPath)) {
    try {
      const sessionData = JSON.parse(fs.readFileSync(sessionPath, 'utf8'));
      await page.context().addCookies(sessionData.cookies);

      // Navigate to homepage to verify session
      await page.goto('/');

      // Signed in means the navbar shows the user's email as the account menu button.
      // isVisible() doesn't wait, so wait for the button and treat a timeout as "signed out".
      const isAuthenticated = await page.getByRole('button', { name: email })
        .waitFor({ state: 'visible', timeout: 3000 })
        .then(() => true, () => false);

      if (isAuthenticated) {
        console.log(`✓ Restored session for ${email}`);
        return;
      }

      console.log(`× Saved session for ${email} expired, re-authenticating...`);
    } catch (error) {
      console.log(`× Error restoring session: ${error}`);
    }
  }

  // If session restoration fails, authenticate via UI
  try {
    console.log(`→ Authenticating ${email} via UI...`);

    // Navigate to login page
    await page.goto('/auth/signin');

    // fill() and click() wait for the elements themselves, so no extra waits or retries.
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole('button', { name: /sign[ -]?in/i }).click();

    // Wait for a clear post-login indicator (user button or sign out button)
    const userButton = page.getByRole('button', { name: email });
    const signOutButton = page.getByRole('button', { name: /sign out/i });
    await Promise.any([
      expect(userButton).toBeVisible({ timeout: 10000 }),
      expect(signOutButton).toBeVisible({ timeout: 10000 })
    ]);

    // Save session for future tests
    const cookies = await page.context().cookies();
    fs.writeFileSync(sessionPath, JSON.stringify({ cookies }));
    console.log(`✓ Successfully authenticated ${email} and saved session`);
  } catch (error) {
    console.error(`× Authentication failed for ${email}:`, error);

    throw new Error(`Authentication failed: ${error}`);
  }
}

const INTRO_SEEN_KEY = 'manoa-carpool-intro-seen';

// Create custom test with authenticated fixtures
export const test = base.extend<AuthFixtures>({
  context: async ({ context }, fixtureCallback) => {
    await context.addInitScript((key) => {
      window.localStorage.setItem(key, '1');
    }, INTRO_SEEN_KEY);
    await fixtureCallback(context);
  },
  getUserPage: async ({ browser, baseURL }, fixtureCallback) => {
    const createUserPage = async (email: string, password: string) => {
      const context = await browser.newContext({ baseURL });
      await context.addInitScript((key) => {
        window.localStorage.setItem(key, '1');
      }, INTRO_SEEN_KEY);
      const page = await context.newPage();

      await authenticateWithUI(page, email, password, `session-${email}`);
      return page;
    };

    await fixtureCallback(createUserPage);
  },
});

export { expect } from '@playwright/test';
