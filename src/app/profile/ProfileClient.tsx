'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type PointerEvent } from 'react';
import { yupResolver } from '@hookform/resolvers/yup';
import { useForm, useWatch } from 'react-hook-form';
import {
  BoxArrowRight, CarFrontFill, CheckCircleFill, ChevronRight, HouseDoor, KeyFill, ListUl, PersonFill, StarFill,
} from 'react-bootstrap-icons';
import SignOutButton from '@/components/SignOutDialog';
import Avatar from '@/components/Avatar';
import { AREAS, getArea } from '@/lib/areas';
import { PRESET_AVATARS } from '@/lib/avatars';
import { addCar, removeCar, setActiveCar, setAvatar, updateCar, updateProfile } from '@/lib/dbActions';
import { unwrap } from '@/lib/actionResult';
import type { RatingSummary } from '@/lib/ratings';
import { ProfileSchema, type ProfileFormValues } from '@/lib/validationSchemas';
import styles from './profile.module.css';
import InviteFriends, { type InviteData } from './InviteFriends';

type Props = {
  avatar: string | null;
  email: string;
  memberSince: string;
  points: number;
  rating: RatingSummary;
  ridesGiven: number;
  ridesTaken: number;
  initial: ProfileFormValues;
  cars: { id: number; description: string; seats: number }[];
  activeCarId: number | null;
  invite?: InviteData | null;
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

// Same cursor tilt as the My Rides pass; written straight to CSS so pointer moves don't re-render.
function tiltPass(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== 'mouse' || !window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
  const el = event.currentTarget;
  const { left, top, width, height } = el.getBoundingClientRect();
  const x = (event.clientX - left) / width;
  const y = (event.clientY - top) / height;
  el.style.setProperty('--tilt-x', `${(0.5 - y) * 8}deg`);
  el.style.setProperty('--tilt-y', `${(x - 0.5) * 10}deg`);
  el.dataset.tilt = '';
}

function resetPass(event: PointerEvent<HTMLDivElement>) {
  delete event.currentTarget.dataset.tilt;
}

const ProfileClient = ({ avatar, email, memberSince, points, rating, ridesGiven, ridesTaken, initial, cars, activeCarId, invite }: Props) => {
  const router = useRouter();
  const [chosenAvatar, setChosenAvatar] = useState(avatar);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [avatarStatus, setAvatarStatus] = useState<{ kind: 'saved' | 'error'; text: string } | null>(null);
  // A new car has no id. Undefined keeps the form closed.
  const [editingCarId, setEditingCarId] = useState<number | null>();
  const [carPending, setCarPending] = useState(false);
  const [carStatus, setCarStatus] = useState<{ kind: 'saved' | 'error'; text: string } | null>(null);
  const [status, setStatus] = useState<{ kind: 'saved' | 'error'; text: string } | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileFormValues>({ resolver: yupResolver(ProfileSchema), defaultValues: initial });

  // The pass previews the form as you type.
  const live = useWatch({ control }) as Partial<ProfileFormValues>;
  const name = [live.firstName, live.lastName].filter(Boolean).join(' ').trim() || email.split('@')[0];
  const initials = (live.firstName?.[0] ?? email[0]).toUpperCase() + (live.lastName?.[0] ?? '').toUpperCase();
  const area = getArea(live.homeArea ?? '')?.name;
  const activeCar = cars.find((car) => car.id === activeCarId);
  const editingCar = cars.find((car) => car.id === editingCarId);
  const isDriver = Boolean(activeCar && activeCar.seats > 0);
  const verified = /@hawaii\.edu$/i.test(email);
  const ratingText = rating.average === null ? 'New' : rating.average.toFixed(1);
  const badges = [
    { earned: ridesTaken > 0, label: 'Completed a ride as a rider', icon: PersonFill, tone: styles.riderSticker },
    { earned: ridesGiven > 0, label: 'Completed a ride as a driver', icon: CarFrontFill, tone: styles.driverSticker },
    { earned: points > 0, label: 'Earned carpool points', icon: StarFill, tone: styles.pointsSticker },
  ].filter((badge) => badge.earned);

  const save = async (values: ProfileFormValues) => {
    setStatus(null);
    try {
      unwrap(await updateProfile(values));
      reset(values);
      setStatus({ kind: 'saved', text: 'Profile saved.' });
      router.refresh();
    } catch (error) {
      setStatus({ kind: 'error', text: error instanceof Error ? error.message : 'Could not save. Please try again.' });
    }
  };

  const changeCar = async (action: () => ReturnType<typeof addCar>, message: string) => {
    setCarStatus(null);
    setCarPending(true);
    try {
      unwrap(await action());
      setCarStatus({ kind: 'saved', text: message });
      return true;
    } catch (error) {
      setCarStatus({ kind: 'error', text: error instanceof Error ? error.message : 'Could not save the car.' });
      return false;
    } finally {
      setCarPending(false);
    }
  };

  const saveCar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const values = { description: String(data.get('description') ?? ''), seats: Number(data.get('seats')) };
    const saved = editingCar
      ? await changeCar(() => updateCar(editingCar.id, values), 'Car updated.')
      : await changeCar(() => addCar(values), 'Car added.');
    if (saved) {
      form.reset();
      setEditingCarId(undefined);
    }
  };

  const fieldError = (message?: string, id?: string) => (
    message ? <p id={id} className={styles.error}>{message}</p> : null
  );

  const chooseAvatar = async (key: string) => {
    setSavingAvatar(true);
    setAvatarStatus(null);
    try {
      unwrap(await setAvatar(key));
      setChosenAvatar(key);
      setAvatarStatus({ kind: 'saved', text: 'Avatar saved.' });
      router.refresh();
    } catch (error) {
      setAvatarStatus({ kind: 'error', text: error instanceof Error ? error.message : 'Could not save your avatar.' });
    } finally {
      setSavingAvatar(false);
    }
  };

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <h1>Profile</h1>
        </header>

        <div className={styles.layout}>
          <form className={styles.profileForm} onSubmit={handleSubmit(save)} noValidate aria-label="Edit profile">
            <details className={styles.avatarPicker}>
              <summary>
                <Avatar name={name} initials={initials} avatar={chosenAvatar} size={36} />
                Change avatar
              </summary>
              <div className={styles.avatarGrid}>
                {PRESET_AVATARS.map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    aria-label={label}
                    title={label}
                    aria-pressed={chosenAvatar === key}
                    disabled={savingAvatar}
                    onClick={() => chooseAvatar(key)}
                  >
                    <Avatar name={label} avatar={key} />
                  </button>
                ))}
              </div>
              <label className={styles.visibility}>
                <input type="checkbox" {...register('avatarPublic')} />
                Show profile photo publicly
              </label>
              {avatarStatus && (
                <p className={avatarStatus.kind === 'error' ? styles.error : undefined}
                  role={avatarStatus.kind === 'error' ? 'alert' : 'status'}
                >
                  {avatarStatus.text}
                </p>
              )}
            </details>

            <section className={styles.editor} aria-labelledby="name-heading">
              <div className={styles.panel}>
                <h2 id="name-heading">Name and area</h2>
                <div className={styles.row}>
                  <div className={styles.field}>
                    <label htmlFor="firstName">First name</label>
                    <input id="firstName" autoComplete="given-name" aria-invalid={!!errors.firstName} {...register('firstName')} />
                    {fieldError(errors.firstName?.message)}
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="lastName">Last name</label>
                    <input id="lastName" autoComplete="family-name" aria-invalid={!!errors.lastName} {...register('lastName')} />
                    {fieldError(errors.lastName?.message)}
                  </div>
                </div>
                <div className={styles.field}>
                  <label htmlFor="homeArea">Home area</label>
                  <select id="homeArea" {...register('homeArea')}>
                    <option value="">Choose your area</option>
                    {AREAS.filter((item) => item.id !== 'manoa-campus').map((item) => (
                      <option key={item.id} value={item.id}>{item.name}</option>
                    ))}
                  </select>
                  <label className={styles.visibility}>
                    <input type="checkbox" {...register('homeAreaPublic')} />
                    Show home area publicly
                  </label>
                  <p className={styles.hint}>Just the neighborhood. We never ask for your street address.</p>
                </div>
              </div>

              <div className={styles.panel}>
                <h2>About you</h2>
                <div className={styles.field}>
                  <label htmlFor="pronouns">Pronouns</label>
                  <input id="pronouns" maxLength={40} {...register('pronouns')} />
                  <label className={styles.visibility}>
                    <input type="checkbox" {...register('pronounsPublic')} />
                    Show pronouns publicly
                  </label>
                </div>
                <div className={styles.field}>
                  <label htmlFor="gender">Gender</label>
                  <input id="gender" maxLength={60} {...register('gender')} />
                  <label className={styles.visibility}>
                    <input type="checkbox" {...register('genderPublic')} />
                    Show gender publicly
                  </label>
                </div>
                <div className={styles.field}>
                  <label htmlFor="hobbies">Hobbies</label>
                  <input id="hobbies" maxLength={200} {...register('hobbies')} />
                  <label className={styles.visibility}>
                    <input type="checkbox" {...register('hobbiesPublic')} />
                    Show hobbies publicly
                  </label>
                </div>
                <div className={styles.field}>
                  <label htmlFor="bio">Short bio</label>
                  <textarea id="bio" maxLength={280} rows={4} {...register('bio')} />
                  <label className={styles.visibility}>
                    <input type="checkbox" {...register('bioPublic')} />
                    Show bio publicly
                  </label>
                </div>
              </div>

              <div className={styles.saveBar}>
                <p role="status" className={status?.kind === 'error' ? styles.statusError : styles.status}>
                  {status?.text ?? (isDirty ? 'Unsaved changes' : '')}
                </p>
                <button type="submit" className={styles.save} disabled={isSubmitting}>
                  {isSubmitting ? 'Saving…' : 'Save profile'}
                </button>
              </div>
            </section>
          </form>

          <section className={`${styles.editor} ${styles.panel}`} aria-labelledby="cars-heading">
            <h2 id="cars-heading">Cars</h2>
            {cars.length === 0 && <p className={styles.hint}>Add a car to offer rides.</p>}
            {cars.length > 0 && (
              <ul className={styles.cars} aria-label="Saved cars">
                {cars.map((car) => (
                  <li key={car.id}>
                    <div><b>{car.description}</b><p>{plural(car.seats, 'seat')}</p></div>
                    <div className={styles.carControls}>
                      {car.id === activeCarId ? <span>Active car</span> : (
                        <button type="button" disabled={carPending} onClick={() => changeCar(() => setActiveCar(car.id), 'Active car changed.')}>
                          Use this car
                        </button>
                      )}
                      <button type="button" disabled={carPending} onClick={() => setEditingCarId(car.id)}>Edit</button>
                      <button
                        type="button"
                        disabled={carPending}
                        onClick={async () => {
                          if (await changeCar(() => removeCar(car.id), 'Car removed.') && editingCarId === car.id) {
                            setEditingCarId(undefined);
                          }
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {editingCarId === undefined ? (
              <div className={styles.carControls}>
                <button type="button" onClick={() => setEditingCarId(null)} disabled={carPending}>Add car</button>
              </div>
            ) : (
              <form key={editingCar?.id ?? 'new'} className={styles.carForm} onSubmit={saveCar} aria-label={editingCar ? 'Edit car' : 'Add a car'}>
                <div className={styles.row}>
                  <div className={styles.field}>
                    <label htmlFor="car-description">Car description</label>
                    <input id="car-description" name="description" placeholder="e.g. Silver Toyota Corolla" maxLength={80} required defaultValue={editingCar?.description} disabled={carPending} />
                  </div>
                  <div className={`${styles.field} ${styles.narrow}`}>
                    <label htmlFor="car-seats">Seats to offer</label>
                    <input id="car-seats" name="seats" type="number" min={1} max={7} required defaultValue={editingCar?.seats} disabled={carPending} />
                  </div>
                </div>
                <div className={styles.carControls}>
                  <button type="submit" className={styles.save} disabled={carPending}>Save car</button>
                  <button type="button" disabled={carPending} onClick={() => setEditingCarId(undefined)}>Cancel</button>
                </div>
              </form>
            )}
            <p role="status" className={carStatus?.kind === 'error' ? styles.statusError : styles.status}>{carStatus?.text}</p>
            <Link className={styles.textLink} href="/drive">Go to Offer a Ride <ChevronRight aria-hidden="true" /></Link>
          </section>

          <div className={styles.passShell} onPointerMove={tiltPass} onPointerLeave={resetPass}>
            <article className={styles.pass} aria-label="Your pass" data-testid="profile-pass">
              <div className={styles.passTop}>
                <span>UH Mānoa · {isDriver ? 'Driver' : 'Rider'} Pass</span>
                {badges.length > 0 && (
                  <ul className={styles.stickers} aria-label="Pass badges">
                    {badges.map(({ label, icon: Icon, tone }) => (
                      <li key={label} className={`${styles.sticker} ${tone}`} title={label}>
                        <Icon aria-hidden="true" />
                        <span className="visually-hidden">{label}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className={styles.identity}>
                <Avatar name={name} initials={initials} avatar={chosenAvatar} className={styles.avatar} />
                <div>
                  <h2>{name}</h2>
                  <p>
                    {email}
                    {verified && (
                      <span className={styles.verified}><CheckCircleFill aria-hidden="true" /> UH verified</span>
                    )}
                  </p>
                </div>
              </div>
              <div className={styles.facts}>
                <p><HouseDoor aria-hidden="true" /> {area ? `Home area: ${area}` : 'No home area yet'}</p>
                {activeCar && (
                  <p><CarFrontFill aria-hidden="true" /> <span className={styles.clamp}>{activeCar.description} · {plural(activeCar.seats, 'seat')}</span></p>
                )}
              </div>
              <dl className={styles.stats}>
                <div><dt>Points</dt><dd>{points}</dd></div>
                <div><dt>Rating</dt><dd>{ratingText}</dd></div>
                <div><dt>Given</dt><dd>{ridesGiven}</dd></div>
                <div><dt>Taken</dt><dd>{ridesTaken}</dd></div>
              </dl>
              <p className={styles.since}>Member since {memberSince}</p>
            </article>
          </div>

          <InviteFriends invite={invite} />

          <nav className={styles.settings} aria-label="Account settings">
            <h2>Settings</h2>
            <Link href="/my-rides"><ListUl aria-hidden="true" /> My rides <ChevronRight aria-hidden="true" /></Link>
            <Link href="/auth/change-password"><KeyFill aria-hidden="true" /> Change password <ChevronRight aria-hidden="true" /></Link>
            <SignOutButton><BoxArrowRight aria-hidden="true" /> Sign out <ChevronRight aria-hidden="true" /></SignOutButton>
          </nav>
        </div>
      </div>
    </main>
  );
};

export default ProfileClient;
