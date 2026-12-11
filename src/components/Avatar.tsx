import Image from 'next/image';
import { findPresetAvatar } from '@/lib/avatars';
import styles from './Avatar.module.css';

type Props = {
  name: string;
  initials?: string;
  avatar?: string | null;
  /** #169 can pass the uploaded photo URL here. */
  photoUrl?: string | null;
  className?: string;
  size?: number;
  'data-you'?: boolean;
};

export default function Avatar({ name, initials, avatar, photoUrl, className, size, 'data-you': isYou }: Props) {
  const preset = findPresetAvatar(avatar);
  const src = photoUrl || (preset && `/avatars/${preset.key}.svg`);
  const letters = initials ?? name.trim().split(/\s+/).slice(0, 2)
    .map((part) => Array.from(part)[0]?.toUpperCase()).join('');

  return (
    <span
      className={className ? `${styles.avatar} ${className}` : styles.avatar}
      style={size ? { width: size, height: size } : undefined}
      data-you={isYou}
      aria-hidden="true"
    >
      {src ? <Image src={src} alt="" width={64} height={64} className={styles.image} unoptimized /> : letters || '?'}
    </span>
  );
}
