'use client';
import { useEffect, useState } from 'react';
import { api, errMsg } from '../../lib/api';
import { BrandMark } from '../../components/shell';

const REMEMBER_KEY = 'chez-nous-admin-phone';

function Eye({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.7" />
      {off && (
        <path
          d="M4 4l16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export default function Login() {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(false);
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_KEY);
      if (saved) {
        setPhone(saved);
        setRemember(true);
      }
    } catch {
      /* stockage indisponible : sans conséquence */
    }
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const r = await api('/auth/login', { body: { phone, password } });
      if (!r.user.staffRole) {
        await api('/auth/logout', { body: {} });
        setErr("Ce compte n'a pas accès à l'administration.");
        setShake((n) => n + 1);
        setBusy(false);
        return;
      }
      try {
        if (remember) localStorage.setItem(REMEMBER_KEY, phone.trim());
        else localStorage.removeItem(REMEMBER_KEY);
      } catch {
        /* ignoré */
      }
      window.location.href = '/';
    } catch (x) {
      setErr(errMsg(x));
      setShake((n) => n + 1);
      setBusy(false);
    }
  }

  return (
    <div className="lg4">
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        <defs>
          <clipPath id="lg4wave" clipPathUnits="objectBoundingBox">
            <path d="M0 0H0.6C0.57 0.1 0.5 0.22 0.5 0.34C0.5 0.46 0.585 0.51 0.58 0.6C0.572 0.69 0.49 0.76 0.5 0.86C0.505 0.93 0.54 0.98 0.56 1H0Z" />
          </clipPath>
        </defs>
      </svg>
      <div className="lg4-photo" aria-hidden="true" />
      <h2 className="lg4-slogan">
        Chaque annonce compte,
        <br />
        chaque foyer aussi
      </h2>
      <header className="lg4-top">
        <span className="lg4-logo">
          <BrandMark />
        </span>
        <span className="lg4-brand">CHEZ NOUS</span>
      </header>
      <main className="lg4-main">
        <h1 className="lg4-title">
          Bon
          <br />
          retour
        </h1>
        <p className="lg4-sub">
          Connectez-vous pour gérer les annonces, la modération et les équipes.
        </p>
        <form key={shake} className={`lg4-form${shake ? ' shake' : ''}`} onSubmit={submit}>
          <div aria-live="assertive">
            {err && (
              <p className="login-error" role="alert">
                {err}
              </p>
            )}
          </div>
          <label className="lg4-field">
            <span>Téléphone</span>
            <input
              required
              autoFocus
              inputMode="tel"
              autoComplete="username"
              placeholder="Votre numéro de téléphone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </label>
          <div className="lg4-field">
            <label htmlFor="pw">
              <span>Mot de passe</span>
            </label>
            <div className="lg4-pw">
              <input
                id="pw"
                required
                type={show ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Votre mot de passe"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="lg4-eye"
                aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                aria-pressed={show}
                onClick={() => setShow((v) => !v)}
              >
                <Eye off={show} />
              </button>
            </div>
          </div>
          <div className="lg4-meta">
            <label className="lg4-remember">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              <span>Se souvenir de moi</span>
            </label>
            <button type="button" className="lg4-forgot" onClick={() => setHelp((v) => !v)}>
              Mot de passe oublié ?
            </button>
          </div>
          {help && (
            <p className="lg4-help">
              Contactez un super administrateur : il peut vous attribuer un nouveau mot de passe.
            </p>
          )}
          <button type="submit" className={`lg4-go${busy ? ' busy' : ''}`} disabled={busy}>
            <i className="lg4-spin" aria-hidden="true" />
            <span>{busy ? 'Connexion…' : 'Connexion'}</span>
          </button>
          <p className="lg4-or">Espace réservé à l&apos;équipe Chez Nous</p>
          <p className="lg4-copy">© {new Date().getFullYear()} Chez Nous</p>
        </form>
      </main>
      <svg className="lg4-deco" viewBox="0 0 300 300" aria-hidden="true">
        <circle cx="185" cy="185" r="150" fill="none" stroke="#68b848" strokeWidth="1.2" />
        <circle cx="198" cy="198" r="150" fill="none" stroke="#0888c8" strokeWidth="1.2" />
        <circle cx="212" cy="215" r="150" fill="#0878b8" />
        <circle cx="262" cy="262" r="78" fill="#68b848" opacity=".92" />
      </svg>
    </div>
  );
}
