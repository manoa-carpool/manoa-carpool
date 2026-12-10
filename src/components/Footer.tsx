import Link from 'next/link';
import { WatchIntroLink } from '@/components/FirstVisitIntro';

const Footer = () => (
  <footer className="site-footer">
    <span>Manoa Carpool · UH Mānoa community rides</span>
    <span className="d-flex flex-wrap justify-content-center gap-3">
      <WatchIntroLink />
      <Link href="/safety">Safety and privacy</Link>
      <Link href="/auth/signup">Join the community</Link>
    </span>
  </footer>
);

export default Footer;
