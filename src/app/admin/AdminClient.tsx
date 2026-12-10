'use client';

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import type { ReportStatus, RideStatus, Role } from '@prisma/client';
import AdminAwards, { type AwardProps } from './AdminAwards';
import AdminSimulator from './AdminSimulator';
import { changeReportStatus } from './consoleActions';
import styles from './admin.module.css';

export type RatingScore = 'SCORE_1' | 'SCORE_2' | 'SCORE_3' | 'SCORE_4' | 'SCORE_5';

export type AdminRow = {
  id: number;
  title: string;
  subtitle: string;
  secondary: string;
  status: Role | RideStatus | ReportStatus | RatingScore;
  details: { label: string; value: string | number }[];
};

type Directory = 'Users' | 'Rides' | 'Reports' | 'Ratings';
type View = 'Overview' | Directory | 'Semester prizes';
type Props = AwardProps & { users: AdminRow[]; rides: AdminRow[]; reports: AdminRow[]; ratings: AdminRow[] };

const views: View[] = ['Overview', 'Users', 'Rides', 'Reports', 'Ratings', 'Semester prizes'];
const icons: Record<View, string> = {
  Overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  Users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 4a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-4 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  Rides: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M6 15V9a4 4 0 0 1 4-4h6 M18 9v6a4 4 0 0 1-4 4H8',
  Reports: 'M5 21V4 M5 4h11l-2 4 2 4H5',
  Ratings: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z',
  'Semester prizes': 'M8 21h8m-4 0v-5M7 3h10v7a5 5 0 0 1-10 0zm0 2H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4',
};

const columns = {
  Users: ['Email', 'Joined', 'Role'],
  Rides: ['Route', 'Departure (HST)', 'Status'],
  Reports: ['Reason', 'Filed', 'Status'],
  Ratings: ['Rated user', 'Rated on', 'Score'],
};
const filters: Record<Directory, AdminRow['status'][]> = {
  Users: ['ADMIN', 'USER'],
  Rides: ['OPEN', 'FULL', 'COMPLETED', 'CANCELLED'],
  Reports: ['OPEN', 'RESOLVED', 'DISMISSED'],
  Ratings: ['SCORE_5', 'SCORE_4', 'SCORE_3', 'SCORE_2', 'SCORE_1'],
};
const statusLabels: Record<AdminRow['status'], string> = {
  ADMIN: 'Admin',
  USER: 'User',
  OPEN: 'Open',
  FULL: 'Full',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  RESOLVED: 'Resolved',
  DISMISSED: 'Dismissed',
  SCORE_1: '1 ★',
  SCORE_2: '2 ★',
  SCORE_3: '3 ★',
  SCORE_4: '4 ★',
  SCORE_5: '5 ★',
};

const phoneQuery = '(max-width: 767px)';
function subscribeToPhone(callback: () => void) {
  const query = window.matchMedia(phoneQuery);
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
}
const isPhone = () => window.matchMedia(phoneQuery).matches;
const serverIsPhone = () => false;

function Pill({ status, view }: { status: AdminRow['status']; view: Directory }) {
  const tone = status === 'OPEN' && view === 'Reports' ? 'attention' : status.toLowerCase();
  return <span className={styles.pill} data-tone={tone}>{statusLabels[status]}</span>;
}

function RowTable({
  view,
  rows,
  activeId,
  inspectorId,
  onInspect,
}: {
  view: Directory;
  rows: AdminRow[];
  activeId?: number;
  inspectorId?: string;
  onInspect: (id: number) => void;
}) {
  return (
    <table className={styles.table} aria-label={view}>
      <thead>
        <tr>{columns[view].map((column) => <th key={column} scope="col">{column}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} data-active={activeId === row.id}>
            <td>
              <button
                type="button"
                id={`admin-row-${view}-${row.id}`}
                className={styles.rowButton}
                aria-expanded={Boolean(inspectorId && activeId === row.id)}
                aria-controls={activeId === row.id ? inspectorId : undefined}
                onClick={() => onInspect(row.id)}
              >
                <strong>{row.title}</strong>
                {row.subtitle && <span>{row.subtitle}</span>}
              </button>
            </td>
            <td className={styles.date}>{row.secondary}</td>
            <td><Pill status={row.status} view={view} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ReportControls({ id, status }: { id: number; status: ReportStatus }) {
  const [pending, startTransition] = useTransition();
  const [undo, setUndo] = useState<{ from: ReportStatus; to: ReportStatus } | null>(null);
  const [message, setMessage] = useState('');

  function change(from: ReportStatus, to: ReportStatus) {
    setMessage('');
    startTransition(async () => {
      try {
        const saved = await changeReportStatus(id, from, to);
        setUndo(saved && to !== 'OPEN' ? { from: to, to: from } : null);
        setMessage(saved ? `Report ${statusLabels[to].toLowerCase()}.` : 'The report changed. Review its current status.');
      } catch {
        setMessage('Could not update the report. Try again.');
      }
    });
  }

  return (
    <div className={styles.reportActions}>
      <div className={styles.inlineActions}>
        {status === 'OPEN' && (
          <>
            <button type="button" className={styles.primary} disabled={pending} onClick={() => change('OPEN', 'RESOLVED')}>Resolve</button>
            <button type="button" disabled={pending} onClick={() => change('OPEN', 'DISMISSED')}>Dismiss</button>
          </>
        )}
        {undo?.from === status && (
          <button type="button" disabled={pending} onClick={() => change(undo.from, undo.to)}>Undo</button>
        )}
      </div>
      <p role="status">{pending ? 'Saving…' : message}</p>
    </div>
  );
}

function Inspector({ row, view, close }: { row: AdminRow; view: Directory; close: () => void }) {
  const { status } = row;
  const canReview = view === 'Reports' && (status === 'OPEN' || status === 'DISMISSED' || status === 'RESOLVED');

  return (
    <>
      <header className={styles.inspectorHeader}>
        <div>
          <Pill status={status} view={view} />
          <h2 id="admin-inspector-title">{row.title}</h2>
          {row.subtitle && <p>{row.subtitle}</p>}
        </div>
        <button type="button" onClick={close} aria-label="Close inspector">×</button>
      </header>
      <dl className={styles.details}>
        {row.details.map(({ label, value }) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      {canReview && <ReportControls id={row.id} status={status} />}
    </>
  );
}

function DirectoryView({ view, records, initialId }: { view: Directory; records: AdminRow[]; initialId?: number }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [activeId, setActiveId] = useState(initialId);
  const phone = useSyncExternalStore(subscribeToPhone, isPhone, serverIsPhone);
  const searchRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const query = search.trim().toLowerCase();
  const rows = records.filter((row) => (
    (!status || row.status === status) &&
    [row.title, row.subtitle, row.secondary, ...row.details.map(({ value }) => value)]
      .some((value) => String(value).toLowerCase().includes(query))
  ));
  const activeRow = records.find((row) => row.id === activeId);
  const dialogOpen = Boolean(phone && activeRow);
  const rowButton = (id: number) => document.getElementById(`admin-row-${view}-${id}`);

  function close() {
    dialogRef.current?.close();
    setActiveId(undefined);
    if (activeRow) (rowButton(activeRow.id) ?? searchRef.current)?.focus({ preventScroll: true });
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialogOpen && dialog && !dialog.open) dialog.showModal();
  }, [dialogOpen]);

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey || dialogOpen) return;
    const target = event.target instanceof HTMLElement ? event.target : null;

    if (event.key === 'Escape' && activeRow) {
      event.preventDefault();
      close();
      return;
    }
    if (target?.closest('input, textarea, select, [contenteditable]')) return;
    if (event.key === '/') {
      event.preventDefault();
      searchRef.current?.focus();
      return;
    }
    if (!rows.length || (event.key !== 'j' && event.key !== 'k')) return;
    event.preventDefault();
    const focused = rows.findIndex((row) => rowButton(row.id) === target);
    const current = focused < 0 ? rows.findIndex((row) => row.id === activeId) : focused;
    const offset = event.key === 'j' ? 1 : -1;
    const next = rows[current < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, current + offset))];
    if (activeRow) setActiveId(next.id);
    rowButton(next.id)?.focus();
  });

  useLayoutEffect(() => {
    const listener = (event: KeyboardEvent) => handleKey(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const inspector = activeRow && <Inspector key={activeRow.id} row={activeRow} view={view} close={close} />;

  return (
    <>
      <p className={styles.shortcuts} aria-hidden="true">
        <span><kbd>/</kbd> search</span>
        <span><kbd>j</kbd> <kbd>k</kbd> move</span>
        <span><kbd>Enter</kbd> inspect</span>
        <span><kbd>Esc</kbd> close</span>
      </p>
      <div className={styles.split} data-inspecting={Boolean(activeRow)}>
        <section className={styles.panel} aria-label={`Browse ${view.toLowerCase()}`}>
          <div className={styles.toolbar}>
            <div>
              <label htmlFor="admin-search">Search {view.toLowerCase()}</label>
              <input
                ref={searchRef}
                id="admin-search"
                type="search"
                aria-keyshortcuts="/"
                value={search}
                onChange={(event) => { setSearch(event.target.value); setActiveId(undefined); }}
              />
            </div>
            <div>
              <label htmlFor="admin-filter">{{ Users: 'Role', Ratings: 'Score' }[view as string] ?? 'Status'}</label>
              <select id="admin-filter" value={status} onChange={(event) => { setStatus(event.target.value); setActiveId(undefined); }}>
                <option value="">{{ Users: 'All roles', Ratings: 'All scores' }[view as string] ?? 'All statuses'}</option>
                {filters[view].map((option) => <option key={option} value={option}>{statusLabels[option]}</option>)}
              </select>
            </div>
          </div>
          <p className={styles.resultCount} aria-live="polite">{rows.length} of {records.length} {view.toLowerCase()}</p>
          <RowTable
            view={view}
            rows={rows}
            activeId={activeId}
            inspectorId={activeRow ? 'admin-inspector' : undefined}
            onInspect={(id) => { if (activeId === id) close(); else setActiveId(id); }}
          />
          {!rows.length && (
            <p className={styles.empty}>{records.length ? 'No matches. Try another search or filter.' : `No ${view.toLowerCase()} yet.`}</p>
          )}
        </section>
        {activeRow && (phone ? (
          <dialog
            ref={dialogRef}
            id="admin-inspector"
            className={`${styles.inspector} ${styles.dialog}`}
            aria-labelledby="admin-inspector-title"
            onCancel={(event) => { event.preventDefault(); close(); }}
          >
            {inspector}
          </dialog>
        ) : (
          <aside id="admin-inspector" className={styles.inspector} aria-labelledby="admin-inspector-title">{inspector}</aside>
        ))}
      </div>
    </>
  );
}

export default function AdminClient({ users, rides, reports, ratings, prizes, winners, semester }: Props) {
  const [view, setView] = useState<View>('Overview');
  const [initialId, setInitialId] = useState<number>();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousView = useRef(view);
  const openReports = reports.filter((report) => report.status === 'OPEN');
  const records = { Users: users, Rides: rides, Reports: reports, Ratings: ratings };
  const metrics: { label: string; value: number; view: View }[] = [
    { label: 'Users', value: users.length, view: 'Users' },
    { label: 'Rides', value: rides.length, view: 'Rides' },
    { label: 'Open reports', value: openReports.length, view: 'Reports' },
    { label: 'Semester prizes', value: prizes.filter((prize) => prize.semester === semester).length, view: 'Semester prizes' },
  ];

  function go(next: View, id?: number) {
    if (next === view) return;
    setInitialId(id);
    setView(next);
  }

  useLayoutEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    const heading = headingRef.current;
    heading?.scrollIntoView({ block: 'nearest' });
    heading?.focus({ preventScroll: true });
  }, [view]);

  return (
    <main id="admin" className={styles.page}>
      <div className={styles.shell}>
        <aside className={styles.sidebar}>
          <div className={styles.brand}>
            <span aria-hidden="true">m.</span>
            <strong>Admin console</strong>
          </div>
          <nav aria-label="Admin sections">
            {views.map((item) => (
              <button type="button" key={item} aria-current={view === item ? 'page' : undefined} onClick={() => go(item)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={icons[item]} />
                </svg>
                {item}
              </button>
            ))}
          </nav>
        </aside>
        <div className={styles.content}>
          <header className={styles.header}>
            <h1 ref={headingRef} tabIndex={-1}>{view}</h1>
          </header>
          {view === 'Overview' && (
            <>
              <div className={styles.kpis}>
                {metrics.map((metric) => (
                  <button type="button" className={styles.kpi} key={metric.view} onClick={() => go(metric.view)}>
                    <span>{metric.label}</span>
                    <strong>{metric.value}</strong>
                    {metric.view === 'Semester prizes' && <small>{semester}</small>}
                  </button>
                ))}
              </div>
              <div className={styles.overview}>
                <section className={styles.panel} aria-labelledby="overview-users">
                  <header className={styles.panelHeader}>
                    <h2 id="overview-users">Users</h2>
                    <button type="button" onClick={() => go('Users')}>All users</button>
                  </header>
                  <RowTable view="Users" rows={users.slice(0, 5)} onInspect={(id) => go('Users', id)} />
                  {!users.length && <p className={styles.empty}>No users yet.</p>}
                </section>
                <section className={styles.panel} aria-labelledby="overview-reports">
                  <header className={styles.panelHeader}>
                    <h2 id="overview-reports">Reports</h2>
                    <button type="button" onClick={() => go('Reports')}>All reports</button>
                  </header>
                  {openReports.length > 0
                    ? <RowTable view="Reports" rows={openReports.slice(0, 5)} onInspect={(id) => go('Reports', id)} />
                    : <p className={styles.empty}>No open reports.</p>}
                </section>
              </div>
              <AdminSimulator emails={users.filter((user) => user.status === 'USER').map((user) => user.title)} />
            </>
          )}
          {view === 'Semester prizes' && <AdminAwards prizes={prizes} winners={winners} semester={semester} />}
          {view !== 'Overview' && view !== 'Semester prizes' && (
            <DirectoryView key={view} view={view} records={records[view]} initialId={initialId} />
          )}
        </div>
      </div>
    </main>
  );
}
