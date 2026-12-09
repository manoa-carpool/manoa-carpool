'use client';

import { signOut } from 'next-auth/react'; // v5 compatible
import { Button, Col } from 'react-bootstrap';

/** After the user clicks the "SignOut" link in the NavBar, log them out and display this page. */
const SignOut = () => (
  <Col id="signout-page" className="text-center py-3">
    <h2>Do you want to sign out?</h2>
    <div className="d-flex flex-wrap justify-content-center gap-3">
      <Button variant="danger" onClick={() => signOut({ callbackUrl: '/', redirect: true })}>
        Sign Out
      </Button>
      <Button variant="secondary" href="/">
        Cancel
      </Button>
    </div>
  </Col>
);

export default SignOut;
