import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRunner } from '../ui/kit';

export function Login() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const { busy, run } = useRunner();

  const send = () => run(async () => {
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Enter a valid email address');
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
    if (error) throw new Error(error.message);
    setSent(true);
  });

  const verify = () => run(async () => {
    const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'email' });
    if (error) throw new Error('That code didn\'t work. Check it or request a new one.');
  });

  return (
    <div className="center"><div className="inner">
      <div className="meta">ADULTING_OS</div>
      <h1 style={{ fontSize: 30, marginTop: 6, lineHeight: 1.15 }}>Your life, in order.</h1>
      <p className="meta" style={{ marginTop: 8 }}>Sign in with your email. No password to remember.</p>
      {!sent ? (
        <>
          <div className="field"><label htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && send()} /></div>
          <button className="btn primary" style={{ marginTop: 14 }} disabled={busy} onClick={send}>Send sign-in link</button>
        </>
      ) : (
        <>
          <div className="coachline">Check {email}. Tap the link, or type the 6-digit code from the email here.</div>
          <div className="field"><label htmlFor="code">Code</label>
            <input id="code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && verify()} /></div>
          <button className="btn primary" style={{ marginTop: 14 }} disabled={busy || code.trim().length < 6} onClick={verify}>Sign in</button>
          <button className="btn line" style={{ marginTop: 10 }} onClick={() => setSent(false)}>Use a different email</button>
        </>
      )}
    </div></div>
  );
}
