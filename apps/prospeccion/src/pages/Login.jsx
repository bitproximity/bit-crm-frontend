import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { CRM_URL } from '../lib/api';
import { Spinner } from '../components/ui';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true); setError('');
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (err) setError(err.message === 'Invalid login credentials' ? 'Email o contraseña incorrectos.' : err.message);
    setLoading(false);
  };

  return (
    <div className="min-h-full flex items-center justify-center p-6" style={{ background: 'radial-gradient(ellipse at top, #1a0f33 0%, #080712 60%)' }}>
      <form onSubmit={submit} className="card w-full max-w-sm p-8">
        <img src="/brand/logo-on-black.png" alt="Bit" className="h-7 mb-6" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        <h1 className="font-sora text-xl font-semibold">Motor de Prospección</h1>
        <p className="text-sm text-brand-muted mt-1 mb-6">Entra con tu usuario de Bit CRM.</p>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" className="input mb-4" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <label className="label" htmlFor="pw">Contraseña</label>
        <input id="pw" className="input mb-5" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="text-sm text-red-400 mb-4">{error}</p>}
        <button className="btn-primary w-full" disabled={loading}>{loading ? <Spinner /> : 'Entrar'}</button>
        <a href={`${CRM_URL}/login`} className="block text-center text-xs text-brand-muted hover:text-brand-white mt-4">¿Olvidaste tu contraseña? Recupérala en Bit CRM</a>
      </form>
    </div>
  );
}
