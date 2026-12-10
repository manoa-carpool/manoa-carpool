import { redirect } from 'next/navigation';
import { getArea } from '@/lib/areas';
import { auth } from '@/lib/auth';
import { adminProtectedPage } from '@/lib/page-protection';
import { currentLeaderboardSemester } from '@/lib/points';
import { prisma } from '@/lib/prisma';
import AdminClient, { type AdminRow } from './AdminClient';

const date = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeZone: 'Pacific/Honolulu',
});
const time = new Intl.DateTimeFormat('en-US', {
  timeStyle: 'short',
  timeZone: 'Pacific/Honolulu',
});
const person = { firstName: true, lastName: true, email: true } as const;

const fullName = (user: { firstName: string; lastName: string }) => (
  [user.firstName, user.lastName].filter(Boolean).join(' ')
);
const areaName = (id: string) => getArea(id)?.name ?? id;

export default async function AdminPage() {
  const session = await auth();
  adminProtectedPage(session as Parameters<typeof adminProtectedPage>[0]);
  const email = session?.user.email;

  if (!email) redirect('/auth/signin');

  const admin = await prisma.user.findUnique({ where: { email }, select: { role: true } });
  if (admin?.role !== 'ADMIN') redirect('/not-authorized');

  const [users, rides, reports, prizes, winners] = await Promise.all([
    prisma.user.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        ...person,
        id: true,
        role: true,
        homeArea: true,
        createdAt: true,
        _count: { select: { ridesDriven: true, rideRequests: true } },
      },
    }),
    prisma.ride.findMany({
      orderBy: [{ departureTime: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        driver: { select: person },
        origin: true,
        destination: true,
        departureTime: true,
        seats: true,
        status: true,
        notes: true,
        _count: { select: { requests: { where: { status: 'ACCEPTED' } } } },
      },
    }),
    prisma.report.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        reason: true,
        status: true,
        details: true,
        reporter: { select: { email: true } },
        reportedUser: { select: { email: true } },
        createdAt: true,
        rideId: true,
      },
    }),
    prisma.semesterPrize.findMany({ orderBy: [{ semester: 'desc' }, { place: 'asc' }] }),
    prisma.semesterWinner.findMany({ orderBy: [{ semester: 'desc' }, { place: 'asc' }] }),
  ]);

  const userRows: AdminRow[] = users.map((user) => ({
    id: user.id,
    title: user.email,
    subtitle: fullName(user),
    secondary: date.format(user.createdAt),
    status: user.role,
    details: [
      { label: 'Joined', value: date.format(user.createdAt) },
      ...(user.homeArea ? [{ label: 'Home area', value: areaName(user.homeArea) }] : []),
      { label: 'Rides offered', value: user._count.ridesDriven },
      { label: 'Seats requested', value: user._count.rideRequests },
    ],
  }));
  const rideRows: AdminRow[] = rides.map((ride) => {
    const departure = `${date.format(ride.departureTime)} · ${time.format(ride.departureTime)}`;
    const { email: driverEmail } = ride.driver;
    const driverName = fullName(ride.driver);

    return {
      id: ride.id,
      title: `${areaName(ride.origin)} → ${areaName(ride.destination)}`,
      subtitle: driverName || driverEmail,
      secondary: departure,
      status: ride.status,
      details: [
        { label: 'Driver', value: driverName ? `${driverName} (${driverEmail})` : driverEmail },
        { label: 'Departure (HST)', value: departure },
        { label: 'Seats booked', value: `${ride._count.requests} of ${ride.seats}` },
        ...(ride.notes ? [{ label: 'Ride notes', value: ride.notes }] : []),
      ],
    };
  });
  const reportRows: AdminRow[] = reports.map((report) => ({
    id: report.id,
    title: report.reason,
    subtitle: report.reportedUser.email,
    secondary: date.format(report.createdAt),
    status: report.status,
    details: [
      { label: 'Filed', value: date.format(report.createdAt) },
      { label: 'Filed by', value: report.reporter.email },
      { label: 'Reported account', value: report.reportedUser.email },
      ...(report.rideId ? [{ label: 'Ride ID', value: report.rideId }] : []),
      ...(report.details ? [{ label: 'Details', value: report.details }] : []),
    ],
  }));

  return (
    <AdminClient
      users={userRows}
      rides={rideRows}
      reports={reportRows}
      prizes={prizes}
      winners={winners}
      semester={currentLeaderboardSemester().id}
    />
  );
}
