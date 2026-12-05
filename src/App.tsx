import { useEffect, useState } from 'react';
import { NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { DEMO, configured, supabase } from './lib/supabase';
import { useProfile } from './data/hooks';
import { FeedbackProvider, Icon, Loading, ErrorCard } from './ui/kit';
import { Login } from './screens/Login';
import { Onboarding } from './screens/Onboarding';
import { Now } from './screens/Now';
import { Plan } from './screens/Plan';
import { Life } from './screens/Life';
import { Assets, AssetNew } from './screens/Assets';
import { AssetDetail } from './screens/AssetDetail';
import { Coach } from './screens/Coach';
import { Protocols, Subscriptions, Vault } from './screens/Admin';
import { Rewards } from './screens/Rewards';
import { CaptureSheet, RadarSheet, SettingsSheet } from './screens/Sheets';

export type SheetName = 'capture' | 'settings' | 'radar' | null;

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    if (!configured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!configured) return <SetupNeeded />;
  if (session === undefined) return <div className="center"><div className="inner"><Loading /></div></div>;
  if (!session) return <FeedbackProvider calm={false}><Login /></FeedbackProvider>;
  return <SignedIn />;
}

function SignedIn() {
  const profile = useProfile();
  const [sheet, setSheet] = useState<SheetName>(null);
  const nav = useNavigate();

  useEffect(() => {
    const p = profile.data;
    document.documentElement.dataset.theme = p?.theme ?? 'premium';
    document.body.classList.toggle('calm', Boolean(p?.calm_motion));
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', p?.theme === 'hacker' ? '#050505' : p?.theme === 'calm' ? '#101715' : '#0F0F12');
  }, [profile.data]);

  // Keep the stored time zone in sync with the device, so reminders fire at the right local time.
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const p = profile.data;
    if (p && tz && p.timezone !== tz) void supabase.from('profiles').update({ timezone: tz }).eq('id', p.id);
  }, [profile.data]);

  if (profile.isLoading) return <div className="center"><div className="inner"><Loading /></div></div>;
  if (profile.error || !profile.data) return <div className="center"><div className="inner"><ErrorCard error={profile.error} retry={() => profile.refetch()} /></div></div>;
  const p = profile.data;

  return (
    <FeedbackProvider calm={p.calm_motion}>
      {!p.onboarded ? <Onboarding profile={p} /> : (
        <>
          <div className="app">
            {DEMO && <div className="demo-banner">Demo copy · sample data · nothing is saved</div>}
            <Routes>
              <Route path="/" element={<Now profile={p} openSheet={setSheet} />} />
              <Route path="/plan" element={<Plan profile={p} openSheet={setSheet} />} />
              <Route path="/life" element={<Life profile={p} openSheet={setSheet} />} />
              <Route path="/life/assets" element={<Assets openSheet={setSheet} />} />
              <Route path="/life/assets/new" element={<AssetNew />} />
              <Route path="/life/assets/:id" element={<AssetDetail profile={p} />} />
              <Route path="/life/vault" element={<Vault />} />
              <Route path="/life/subscriptions" element={<Subscriptions />} />
              <Route path="/life/protocols" element={<Protocols />} />
              <Route path="/life/rewards" element={<Rewards profile={p} />} />
              <Route path="/coach" element={<Coach profile={p} openSheet={setSheet} />} />
              <Route path="*" element={<Now profile={p} openSheet={setSheet} />} />
            </Routes>
          </div>
          <nav aria-label="Main">
            <Tab to="/" icon="now" label="Now" />
            <Tab to="/plan" icon="plan" label="Plan" />
            <button className="fab" aria-label="Capture" onClick={() => setSheet('capture')}><Icon name="plus" size={28} style={{ strokeWidth: 2.4 }} /></button>
            <Tab to="/life" icon="life" label="My life" />
            <Tab to="/coach" icon="coach" label="Coach" />
          </nav>
          {sheet === 'capture' && <CaptureSheet profile={p} onClose={() => setSheet(null)} onNewAsset={() => { setSheet(null); nav('/life/assets/new'); }} />}
          {sheet === 'settings' && <SettingsSheet profile={p} onClose={() => setSheet(null)} />}
          {sheet === 'radar' && <RadarSheet profile={p} onClose={() => setSheet(null)} />}
        </>
      )}
    </FeedbackProvider>
  );
}

function Tab({ to, icon, label }: { to: string; icon: string; label: string }) {
  return (
    <NavLink to={to} end={to === '/'} className={({ isActive }) => `tab ${isActive ? 'on' : ''}`}>
      <Icon name={icon} />{label}
    </NavLink>
  );
}

function SetupNeeded() {
  return (
    <div className="center"><div className="inner">
      <h1 style={{ fontSize: 26 }}>Almost there</h1>
      <p className="meta" style={{ marginTop: 10 }}>
        This build is missing its Supabase settings (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY).
        Follow docs/DEPLOY.md to connect it.
      </p>
    </div></div>
  );
}
