'use client';

import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { useSession } from 'next-auth/react'; // v5 compatible
import { yupResolver } from '@hookform/resolvers/yup';
import * as Yup from 'yup';
import swal from 'sweetalert';
import { changePassword } from '@/lib/dbActions';
import LoadingSpinner from '@/components/LoadingSpinner';
import AuthShell from '../AuthShell';
import PasswordField from '../PasswordField';
import styles from '../auth.module.css';

type ChangePasswordForm = {
  oldpassword: string;
  password: string;
  confirmPassword: string;
};

const validationSchema = Yup.object().shape({
  oldpassword: Yup.string().required('Enter your current password.'),
  password: Yup.string()
    .required('Enter a new password.')
    .min(6, 'Use at least 6 characters.')
    .max(40, 'Use 40 characters or fewer.'),
  confirmPassword: Yup.string()
    .required('Type the new password again.')
    .oneOf([Yup.ref('password'), ''], 'The passwords don’t match.'),
});

/** Change Password, restyled to match Sign In (#187) and reached from the Profile page (#190). */
const ChangePassword = () => {
  const { data: session, status } = useSession();
  const email = session?.user?.email || '';
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordForm>({ resolver: yupResolver(validationSchema) });

  const onSubmit = async (data: ChangePasswordForm) => {
    const result = await changePassword({ email, ...data });
    if (!result.ok) {
      await swal('Password not changed', result.error, 'error');
      return;
    }
    await swal('Password Changed', 'Your password has been changed', 'success', { timer: 2000 });
    reset();
  };

  if (status === 'loading') {
    return <LoadingSpinner />;
  }

  return (
    <AuthShell>
      <h1>Change Password</h1>
      <p className={styles.lede}>Signed in as <strong>{email}</strong>.</p>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <PasswordField
          id="change-old-password"
          label="Current password"
          autoComplete="current-password"
          error={errors.oldpassword?.message}
          {...register('oldpassword')}
        />
        <PasswordField
          id="change-new-password"
          label="New password"
          autoComplete="new-password"
          hint="At least 6 characters."
          error={errors.password?.message}
          {...register('password')}
        />
        <PasswordField
          id="change-confirm-password"
          label="Confirm new password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <button type="submit" className={styles.primary} disabled={isSubmitting}>
          {isSubmitting ? 'Changing…' : 'Change'}
        </button>
      </form>
      <p className={styles.switch}><Link href="/profile">Back to your profile</Link></p>
    </AuthShell>
  );
};

export default ChangePassword;
