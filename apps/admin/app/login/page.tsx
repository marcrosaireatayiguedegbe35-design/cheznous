'use client';
import { useState } from 'react';
import { api, errMsg } from '../../lib/api';
import { BrandMark, Err } from '../../components/shell';

export default function Login() {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <main className="login-page">
      <form
        className="login-card"
        onSubmit={async (e) => {
          e.preventDefault();
          setErr(null);
          try {
            const r = await api('/auth/login', { body: { phone, password } });
            if (!r.user.staffRole) {
              await api('/auth/logout', { body: {} });
              setErr("Ce compte n'a pas accès à l'administration.");
              return;
            }
            window.location.href = '/';
          } catch (x) {
            setErr(errMsg(x));
          }
        }}
      >
        <BrandMark />
        <h1>Chez Nous</h1>
        <p className="sub">Espace administrateur</p>
        <label>
          Téléphone
          <input
            required
            inputMode="tel"
            autoComplete="username"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
        <label>
          Mot de passe
          <input
            required
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <div style={{ marginTop: '.8rem' }}>
          <Err m={err} />
        </div>
        <button className="primary">Se connecter</button>
      </form>
    </main>
  );
}
