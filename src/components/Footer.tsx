import Link from 'next/link';

const Footer = () => (
  <footer className="site-footer">
    <span>Manoa Carpool · UH Mānoa community rides</span>
    <span className="d-flex gap-3">
      <Link href="/safety">Safety and privacy</Link>
      <Link href="/auth/signup">Join the community</Link>
    </span>
  </footer>
);

export default Footer;
