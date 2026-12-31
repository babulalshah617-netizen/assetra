import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Eye, EyeOff, KeyRound } from 'lucide-react';
import { AvronBrand } from '@/components/brand';
import { fetchRegistrationLookup, registerWithKey, verifyRegistrationKey, type AccountType, type RegistrationLookup } from '@/services/registration';
import './registration.css';

const rules: [string, (p: string) => boolean][] = [
  ['10+ characters', (p) => p.length >= 10], ['Capital letter', (p) => /[A-Z]/.test(p)],
  ['Small letter', (p) => /[a-z]/.test(p)], ['Number', (p) => /[0-9]/.test(p)],
];

export default function RegistrationPage() {
  const [key, setKey] = useState('');
  const [type, setType] = useState<AccountType | null>(null);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [facility, setFacility] = useState('');
  const [lookup, setLookup] = useState<RegistrationLookup[]>([]);
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => { fetchRegistrationLookup().then(setLookup).catch(() => setError('Could not load hospital locations.')); }, []);
  const facilities = [...new Map(lookup.map((r) => [r.facility_id, r.facility_name]))];
  const role = type === 'admin' ? 'Admin' : 'Staff';

  async function run(task: () => Promise<void>) {
    setBusy(true); setError('');
    try { await task(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }
  function verify(e: FormEvent) {
    e.preventDefault();
    void run(async () => setType(await verifyRegistrationKey(key)));
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (n: string) => String(f.get(n) ?? '');
    if (!rules.every(([, ok]) => ok(password))) return setError('Your password does not meet all the rules.');
    if (password !== get('confirm')) return setError('Passwords do not match.');
    void run(async () => {
      const r = await registerWithKey({ accountType: type!, key, password, full_name: get('full_name'), phone: get('phone') || undefined, designation: get('designation') || undefined, facility_id: facility || undefined, department_id: get('department') || undefined });
      setCode(r.user_code); setKey(''); setPassword('');
    });
  }

  return <div className="rg">
    <aside>
      <div className="rg-logo"><AvronBrand /></div>
      <h1>Join your hospital workspace</h1>
      <ol>
        <li className={type ? 'done' : 'now'}>Access code</li>
        <li className={code ? 'done' : type ? 'now' : ''}>Your details</li>
        <li className={code ? 'now' : ''}>Sign in</li>
      </ol>
    </aside>
    <main>
      {code ? <section>
        <h2>Account created</h2>
        <p>Save this User ID. You need it to sign in as {role}.</p>
        <output>{code}</output>
        <button type="button" className="rg-plain" onClick={() => void navigator.clipboard.writeText(code).then(() => setCopied(true))}>{copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copied' : 'Copy User ID'}</button>
        <Link className="rg-main" to="/login">Go to sign in</Link>
      </section> : !type ? <form onSubmit={verify}>
        <KeyRound size={30} />
        <h2>Enter your access code</h2>
        <p>Your administrator gives you this code.</p>
        <label>Access code<span className="rg-code"><input autoFocus required type={show ? 'text' : 'password'} value={key} onChange={(e) => setKey(e.target.value.trim())} autoComplete="off" /><button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide code' : 'Show code'}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
        <button className="rg-main" disabled={busy}>{busy ? 'Checking…' : 'Continue'}</button>
      </form> : <form onSubmit={submit}>
        <h2>Your details</h2>
        <p>Code accepted. You are registering as <strong>{role}</strong>.</p>
        <label>Full name<input name="full_name" required minLength={2} autoFocus autoComplete="name" /></label>
        <div className="rg-two">
          <label>Phone (optional)<input name="phone" type="tel" /></label>
          <label>Designation (optional)<input name="designation" /></label>
          <label>Facility<select value={facility} onChange={(e) => setFacility(e.target.value)} required={facilities.length > 0}><option value="">Select</option>{facilities.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
          <label>Department<select name="department" key={facility}><option value="">Select</option>{lookup.filter((r) => r.facility_id === facility && r.department_id).map((r) => <option key={r.department_id} value={r.department_id!}>{r.department_name}</option>)}</select></label>
          <label>Password<input type="password" required maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></label>
          <label>Confirm password<input name="confirm" type="password" required autoComplete="new-password" /></label>
        </div>
        <ul>{rules.map(([text, ok]) => <li key={text} className={ok(password) ? 'ok' : ''}><Check size={13} /> {text}</li>)}</ul>
        <button className="rg-main" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        <button type="button" className="rg-plain" onClick={() => { setType(null); setKey(''); setError(''); }}>Use another code</button>
      </form>}
      {error && <p role="alert">{error}</p>}
      {!code && <p>Already registered? <Link to="/login">Sign in</Link></p>}
    </main>
  </div>;
}
