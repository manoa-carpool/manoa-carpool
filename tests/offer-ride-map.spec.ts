import { test, expect } from '@playwright/test';
import { getArea } from '../src/lib/areas';
import { prisma } from '../src/lib/prisma';
import { DrivePage, RideDetailsPage, SignInPage } from './pages';
import { makeTestUser, removeTestUser } from './test-users';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('a driver can place pins on Oʻahu and see them on the posted ride', async ({ page }, testInfo) => {
  const driver = await makeTestUser('MapPoster', testInfo.project.name);
  try {
    const signIn = new SignInPage(page);
    await signIn.goto();
    await signIn.signIn(driver.email, 'changeme');
    const drive = new DrivePage(page);
    await drive.goto();
    await drive.isDisplayed();

    const pickup = drive.map().getByTitle('Your pickup');
    const dropoff = drive.map().getByTitle('Your drop-off');
    await drive.tapMapFromCenter(-95, 115);
    await expect(page.getByText('Choose a point on Oʻahu.')).toBeVisible();
    await expect(pickup).toHaveCount(0);

    await drive.tapMapFromCenter(-32, -6);
    await expect(page.getByLabel('From', { exact: true })).toHaveValue('pearl-city');
    await expect(pickup).toBeVisible();
    await expect(page.getByText('Choose a point on Oʻahu.')).toHaveCount(0);
    await drive.tapMapFromCenter(92, -22);
    await expect(page.getByLabel('Destination', { exact: true })).toHaveValue('kaneohe');
    await expect(dropoff).toBeVisible();

    const day = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const notes = 'Playwright map ride';
    await drive.fillRideDetails({ when: `${day}T08:30`, seats: 2, notes });
    await drive.submitRide();
    await expect(drive.statusMessage()).toHaveText('Ride posted!');
    await drive.dismissStatusMessage();

    const ride = await prisma.ride.findFirstOrThrow({ where: { driverId: driver.id } });
    expect(ride.originLat).toEqual(expect.any(Number));
    expect(ride.originLng).toEqual(expect.any(Number));
    expect(ride.originLng).not.toBe(getArea('pearl-city')?.lng);
    expect(ride.destinationLat).toEqual(expect.any(Number));
    expect(ride.destinationLng).toEqual(expect.any(Number));
    expect(ride.destinationLng).not.toBe(getArea('kaneohe')?.lng);

    // OSRM receives the same coordinates used by the route markers. Stub the service for CI.
    const routeUrl = `https://router.project-osrm.org/route/v1/driving/${ride.originLng},${ride.originLat};${ride.destinationLng},${ride.destinationLat}?overview=full&geometries=geojson`;
    await page.route('https://router.project-osrm.org/**', (route) => route.fulfill({ status: 503 }));
    const routeRequest = page.waitForRequest((request) => request.url() === routeUrl);
    await drive.postedRide(notes).getByRole('link', { name: `Ride #${ride.id}` }).click();
    const details = new RideDetailsPage(page, ride.id);
    await details.isDisplayed();
    // the driver's own ride leads with the trip card; the route and note are under Ride details (#229)
    await details.openDetails();
    await expect(details.notes(notes)).toBeVisible();
    await expect(page.locator('.ride-route-map .leaflet-interactive')).toHaveCount(2);
    await routeRequest;
  } finally {
    await removeTestUser(driver.id);
  }
});
