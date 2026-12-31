import { FormEvent, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { AvronBrand, PartnerCredit } from '@/components/brand';
import './registration.css';

export default function AuthPage() {
  const navigate = useNavigate();
  const [gateway, setGateway] = useState<'employee' | 'admin'>('employee');
  const [userCode, setUserCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError('');
    const { data, error: invokeError } = await supabase.functions.invoke('auth-login', { body: { gateway, user_code: userCode, password } });
    setLoading(false);
    if (invokeError || !data || typeof data !== 'object' || 'error' in data) { setError(data && typeof data === 'object' && 'error' in data && typeof data.error === 'string' ? data.error : 'Invalid credentials'); return; }
    const session = (data as { session?: { access_token: string; refresh_token: string }; must_change_password?: boolean }).session;
    if (!session) { setError('Invalid credentials'); return; }
    const { error: sessionError } = await supabase.auth.setSession(session);
    if (sessionError) { setError('Invalid credentials'); return; }
    navigate((data as { must_change_password?: boolean }).must_change_password ? '/change-password' : '/dashboard', { replace: true });
  }

  return <div className="rg">
    <aside><div className="rg-logo"><AvronBrand /></div><h1>Every asset tracked. Every repair on time.</h1><PartnerCredit /></aside>
    <main><form onSubmit={submit}>
      <h2>Sign in</h2>
      <p>Choose your role and enter your User ID.</p>
      <div className="rg-tabs" role="group" aria-label="Role">
        {(['employee', 'admin'] as const).map((g) => <button type="button" key={g} aria-pressed={gateway === g} onClick={() => { setGateway(g); setError(''); }}>{g === 'admin' ? 'Admin' : 'Staff'}</button>)}
      </div>
      <label>User ID<input required autoFocus value={userCode} onChange={(e) => setUserCode(e.target.value)} autoComplete="username" /></label>
      <label>Password<span className="rg-code"><input required type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
      <button className="rg-main" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</button>
      {error && <p role="alert">{error}</p>}
      <p className="rg-foot">Need an account? <Link to="/register">Register here</Link></p>
    </form>
    </main>
  </div>;
}
