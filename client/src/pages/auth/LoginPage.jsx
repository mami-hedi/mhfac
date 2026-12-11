import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { errorCode, errorMessage } from '../../services/api.js';
import { Alert, Button, Input } from '../../components/ui/index.jsx';
import { Heading } from './parts.jsx';

const schema = z.object({
  email: z.string().trim().min(1, 'E-mail requis').email('E-mail invalide'),
  password: z.string().min(1, 'Mot de passe requis'),
  totpCode: z.string().trim().max(20).optional(),
  emailCode: z.string().trim().max(12).optional(),
  trustDevice: z.boolean().optional(),
});

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');
  const [idleNotice] = useState(() => { try { const v = sessionStorage.getItem('mhfac_idle'); sessionStorage.removeItem('mhfac_idle'); return !!v; } catch { return false; } });
  const [needCode, setNeedCode] = useState(false); // double authentification : le serveur a demandé le code après un mot de passe correct
  const [otp, setOtp] = useState(null); // code par e-mail : { email (masqué) } quand le serveur a envoyé un code
  const [info, setInfo] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const { register, handleSubmit, getValues, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });
  useEffect(() => { if (cooldown <= 0) return undefined; const t = setTimeout(() => setCooldown((c) => c - 1), 1000); return () => clearTimeout(t); }, [cooldown]);
  const details = (e) => e?.response?.data?.error?.details ?? {};
  const askedForCode = (e, notify) => { const d = details(e); setOtp({ email: d.email }); setCooldown(Number(d.retryAfter) || 60); setError(''); setInfo(notify === false ? '' : (d.sent === false ? 'Un code vient déjà d\'être envoyé. Patientez avant d\'en demander un nouveau.' : '')); };
  const resend = async () => {
    const { email, password } = getValues(); setError(''); setInfo('');
    try { await login({ email, password }); } catch (e) {
      if (errorCode(e) === 'EMAIL_OTP_REQUIRED') { const d = details(e); setCooldown(Number(d.retryAfter) || 60); setInfo(d.sent === false ? 'Un code vient déjà d\'être envoyé. Patientez avant d\'en demander un nouveau.' : 'Un nouveau code vient de vous être envoyé.'); } else setError(errorMessage(e));
    }
  };

  const onSubmit = async (values) => {
    setError(''); setInfo('');
    try {
      await login(values);
      navigate(location.state?.from ?? '/', { replace: true });
    } catch (e) {
      if (errorCode(e) === 'TOTP_REQUIRED') { setNeedCode(true); setError(''); return; }
      if (errorCode(e) === 'EMAIL_OTP_REQUIRED') { askedForCode(e); return; }
      setError(errorMessage(e));
    }
  };

  return (
    <>
      <Heading title="Connexion">Accédez à votre espace MHFac.</Heading>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {idleNotice && <Alert tone="success">Vous avez été déconnecté(e) après une période d'inactivité. Reconnectez-vous pour continuer.</Alert>}
        {location.state?.notice && <Alert tone="success">{location.state.notice}</Alert>}
        <Alert tone="error">{error}</Alert>
        <Input label="Adresse e-mail" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <Input label="Mot de passe" type="password" autoComplete="current-password" error={errors.password?.message} {...register('password')} />
        {needCode && <Input label="Code de vérification (6 chiffres) ou code de secours" inputMode="text" autoComplete="one-time-code" autoFocus hint="Ouvrez votre application d'authentification (Google Authenticator, Authy…)." {...register('totpCode')} />}
        {otp && (
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <Alert tone="info">Un code de connexion à 6 chiffres a été envoyé à <strong>{otp.email}</strong>. Il est valable 10 minutes. Pensez à vérifier vos courriers indésirables.</Alert>
            <Input label="Code reçu par e-mail" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={12} error={errors.emailCode?.message} {...register('emailCode')} />
            <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-1" {...register('trustDevice')} /> Faire confiance à cet appareil pendant 30 jours (ne cochez pas sur un ordinateur partagé)</label>
            <div className="flex items-center justify-between text-sm">
              <button type="button" onClick={resend} disabled={cooldown > 0 || isSubmitting} className="text-brand-600 hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline">Renvoyer le code{cooldown > 0 ? ` (${cooldown} s)` : ''}</button>
            </div>
            {info && <p role="status" className="text-sm text-slate-600">{info}</p>}
          </div>)}
        <div className="text-right text-sm"><Link to="/forgot-password" className="text-brand-600 hover:underline">Mot de passe oublié ?</Link></div>
        <Button type="submit" loading={isSubmitting} className="w-full">Se connecter</Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        Pas encore de compte ? <Link to="/register" className="font-medium text-brand-600 hover:underline">Créer mon entreprise</Link>
      </p>
    </>
  );
}
