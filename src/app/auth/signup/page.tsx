'use client';

import { useState } from 'react';
import Link from 'next/link';
import { signIn } from 'next-auth/react'; // v5 compatible
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as Yup from 'yup';
import { ExclamationCircleFill } from 'react-bootstrap-icons';
import { createUser } from '@/lib/dbActions';
import AuthShell from '../AuthShell';
import PasswordField from '../PasswordField';
import styles from '../auth.module.css';

type SignUpForm = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
};

const validationSchema = Yup.object().shape({
  firstName: Yup.string().trim().required('Enter your first name').max(40, 'Use 40 characters or fewer'),
  lastName: Yup.string().trim().required('Enter your last name').max(40, 'Use 40 characters or fewer'),
  email: Yup.string()
    .required('Enter your UH email')
    .email('That doesn’t look like an email address')
    .matches(/@hawaii\.edu$/i, 'Use your @hawaii.edu email'),
  password: Yup.string()
    .required('Choose a password')
    .min(6, 'Use at least 6 characters')
    .max(40, 'Use 40 characters or fewer'),
  confirmPassword: Yup.string()
    .required('Type your password again')
    .oneOf([Yup.ref('password'), ''], 'The passwords don’t match'),
});

/** The sign up page (#187); only @hawaii.edu emails can join (#111). */
const SignUp = () => {
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignUpForm>({ resolver: yupResolver(validationSchema) });

  const onSubmit = async (data: SignUpForm) => {
    setServerError('');
    const result = await createUser(data).catch(() => null);
    if (!result?.ok) {
      setServerError(result?.error ?? 'We couldn’t create that account. Try again in a moment.');
      return;
    }
    await signIn('credentials', { callbackUrl: '/', ...data });
  };

  return (
    <AuthShell>
      <h1>Make an account</h1>
      <p className={styles.lede}>Join with your <strong>@hawaii.edu</strong> email. Your name shows on rides so drivers and riders can find each other.</p>
      {serverError && (
        <div className={styles.alert} role="alert">
          <ExclamationCircleFill aria-hidden="true" className="mt-1" />
          <span>{serverError}</span>
        </div>
      )}
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className={styles.nameRow}>
          {(['firstName', 'lastName'] as const).map((field) => (
            <div className={styles.field} key={field}>
              <label htmlFor={`signup-${field}`}>{field === 'firstName' ? 'First name' : 'Last name'}</label>
              <input
                id={`signup-${field}`}
                type="text"
                autoComplete={field === 'firstName' ? 'given-name' : 'family-name'}
                className={styles.input}
                aria-invalid={errors[field] ? true : undefined}
                aria-describedby={errors[field] ? `signup-${field}-error` : undefined}
                {...register(field)}
              />
              {errors[field] && <p id={`signup-${field}-error`} className={styles.fieldError}>{errors[field]?.message}</p>}
            </div>
          ))}
        </div>
        <div className={styles.field}>
          <label htmlFor="signup-email">UH email</label>
          <input
            id="signup-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@hawaii.edu"
            className={styles.input}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? 'signup-email-error' : undefined}
            {...register('email')}
          />
          {errors.email && <p id="signup-email-error" className={styles.fieldError}>{errors.email.message}</p>}
        </div>
        <PasswordField
          id="signup-password"
          label="Password"
          autoComplete="new-password"
          hint="At least 6 characters."
          error={errors.password?.message}
          {...register('password')}
        />
        <PasswordField
          id="signup-confirm"
          label="Confirm password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <button type="submit" className={styles.primary} disabled={isSubmitting}>
          {isSubmitting ? 'Creating your account…' : 'Register'}
        </button>
      </form>
      <p className={styles.switch}>
        Already have an account? <Link href="/auth/signin">Sign in</Link>
      </p>
      <p className={styles.fine}>
        Meet at public spots and never share your home address. <Link href="/safety">Safety and privacy</Link>
      </p>
    </AuthShell>
  );
};

export default SignUp;
