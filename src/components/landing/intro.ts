// Shared by the intro and signed-in navigation so signing out returns to welcome.
export function rememberIntro() {
  document.cookie = 'introSeen=1; Path=/; Max-Age=31536000; SameSite=Lax';
}

export function leaveIntro() {
  rememberIntro();
  // A fresh request avoids a prefetched redirect. Allow dismissal even if cookies are blocked.
  const saved = document.cookie.split('; ').includes('introSeen=1');
  window.location.replace(saved ? '/' : '/?welcome=1');
}
