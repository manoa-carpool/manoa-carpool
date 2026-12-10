'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { signIn, useSession } from 'next-auth/react';
import { ExclamationCircleFill } from 'react-bootstrap-icons';
import AuthShell from '../AuthShell';
import PasswordField from '../PasswordField';
import styles from '../auth.module.css';

const errorText = (code: string | null) => {
  if (!code) return '';
  if (code === 'CredentialsSignin') return 'That email and password don’t match. Check them and try again.';
  return 'We couldn’t sign you in. Try again in a moment.';
};

/** The sign in form; reads ?error= and ?callbackUrl= from the URL. */
function SignInForm() {
  const params = useSearchParams();
  const { data: session, status } = useSession();
  const [submitting, setSubmitting] = useState(false);
  const error = errorText(params.get('error'));
  const callbackUrl = params.get('callbackUrl') || '/';

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSubmitting(true);
    await signIn('credentials', {
      callbackUrl,
      email: String(form.get('email') ?? '').trim(),
      password: String(form.get('password') ?? ''),
    });
    setSubmitting(false);
  };

  if (status === 'authenticated' && !error) {
    return (
      <>
        <h1>Sign In</h1>
        <p className={styles.lede}>You’re already signed in as <strong>{session.user?.email}</strong>.</p>
        <Link href="/" className={styles.primary}>Go to Home</Link>
        <p className={styles.switch}>Not you? <Link href="/auth/signout">Sign out</Link></p>
      </>
    );
  }

  return (
    <>
      <h1>Sign In</h1>
      <p className={styles.lede}>Welcome back. Sign in with your UH email.</p>
      {error && (
        <div className={styles.alert} role="alert">
          <ExclamationCircleFill aria-hidden="true" className="mt-1" />
          <span>{error}</span>
        </div>
      )}
      <form method="post" onSubmit={handleSubmit} noValidate>
        <div className={styles.field}>
          <label htmlFor="signin-email">Email</label>
          <input
            id="signin-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            placeholder="you@hawaii.edu"
            className={styles.input}
            required
          />
        </div>
        <PasswordField id="signin-password" name="password" label="Password" autoComplete="current-password" required />
        <button type="submit" className={styles.primary} disabled={submitting}>
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className={styles.switch}>
        New to Manoa Carpool? <Link href="/auth/signup">Create an account</Link>
      </p>
    </>
  );
}

/** The sign in page (#187). */
const SignIn = () => (
  <AuthShell>
    <Suspense>
      <SignInForm />
    </Suspense>
  </AuthShell>
);

export default SignIn;
