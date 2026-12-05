import { useState } from 'react';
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
});

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');
  const [idleNotice] = useState(() => { try { const v = sessionStorage.getItem('mhfac_idle'); sessionStorage.removeItem('mhfac_idle'); return !!v; } catch { return false; } });
  const [needCode, setNeedCode] = useState(false); // double authentification : le serveur a demandé le code après un mot de passe correct
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });

  const onSubmit = async (values) => {
    setError('');
    try {
      await login(values);
      navigate(location.state?.from ?? '/', { replace: true });
    } catch (e) {
      if (errorCode(e) === 'TOTP_REQUIRED') { setNeedCode(true); setError(''); return; }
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
        <div className="text-right text-sm"><Link to="/forgot-password" className="text-brand-600 hover:underline">Mot de passe oublié ?</Link></div>
        <Button type="submit" loading={isSubmitting} className="w-full">Se connecter</Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        Pas encore de compte ? <Link to="/register" className="font-medium text-brand-600 hover:underline">Créer mon entreprise</Link>
      </p>
    </>
  );
}
