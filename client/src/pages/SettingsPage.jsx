import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../contexts/AuthContext.jsx';
import { api, errorMessage } from '../services/api.js';
import { Alert, Badge, Button, Card, Input, PageHeader, Select } from '../components/ui/index.jsx';
import BillingSettings from '../features/sales/BillingSettings.jsx';
import { passwordRules, PASSWORD_HINT } from './auth/parts.jsx';
import { ROLE_LABELS, cn } from '../utils/format.js';

const companySchema = z.object({
  name: z.string().trim().min(2, "Nom de l'entreprise requis").max(190),
  legalName: z.string().trim().max(190).optional(),
  taxId: z.string().trim().max(50).optional(),
});

function CompanyTab() {
  const { company, can, reload } = useAuth();
  const editable = can('settings.write');
  const [notice, setNotice] = useState({ tone: 'success', text: '' });
  const { register, handleSubmit, formState: { errors, isSubmitting, isDirty }, reset } = useForm({
    resolver: zodResolver(companySchema),
    defaultValues: { name: company.name, legalName: company.legalName ?? '', taxId: company.taxId ?? '' },
  });
  const onSubmit = async (v) => {
    setNotice({ tone: 'success', text: '' });
    try {
      await api.patch('/companies/current', { name: v.name, legalName: v.legalName || null, taxId: v.taxId || null });
      await reload();
      reset(v);
      setNotice({ tone: 'success', text: 'Informations enregistrées.' });
    } catch (e) { setNotice({ tone: 'error', text: errorMessage(e) }); }
  };
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <h2 className="mb-4 font-semibold text-slate-900">Informations de l'entreprise</h2>
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2" noValidate>
          <div className="sm:col-span-2"><Alert tone={notice.tone}>{notice.text}</Alert></div>
          <Input label="Nom commercial" disabled={!editable} error={errors.name?.message} {...register('name')} />
          <Input label="Raison sociale" disabled={!editable} error={errors.legalName?.message} {...register('legalName')} />
          <Input label="Matricule fiscal" disabled={!editable} error={errors.taxId?.message} {...register('taxId')} />
          <Input label="Langue" value="Français" disabled readOnly hint="L'application et les documents sont en français." />
          <Input label="Devise principale" value={company.currency} disabled readOnly hint="Le dinar tunisien est la devise principale." />
          <Input label="Fuseau horaire" value={company.timezone} disabled readOnly />
          {editable && <div className="sm:col-span-2"><Button type="submit" loading={isSubmitting} disabled={!isDirty}>Enregistrer</Button></div>}
        </form>
      </Card>
      {can('settings.read') && <BillingSettings />}
    </div>
  );
}

const pwdSchema = z.object({ currentPassword: z.string().min(1, 'Mot de passe actuel requis'), newPassword: passwordRules, confirm: z.string() })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Les mots de passe ne correspondent pas' });

// Double authentification (TOTP) : protège le compte même si le mot de passe est volé. Fortement conseillée pour le propriétaire et l'administrateur de la plateforme.
function TwoFactorCard() {
  const [st, setSt] = useState(null); const [setup, setSetup] = useState(null); const [codes, setCodes] = useState(null);
  const [code, setCode] = useState(''); const [pwd, setPwd] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [off, setOff] = useState(false);
  const load = () => api.get('/auth/2fa').then((r) => setSt(r.data.data)).catch(() => setSt(null));
  useEffect(() => { load(); }, []);
  const run = async (fn) => { setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(errorMessage(e)); } setBusy(false); };
  if (!st) return null;
  return (
    <Card className="p-5">
      <h2 className="mb-1 flex items-center gap-2 font-semibold text-slate-900">Double authentification {st.enabled ? <Badge tone="green">Activée</Badge> : <Badge tone="orange">Désactivée</Badge>}</h2>
      <p className="mb-3 text-sm text-slate-500">À chaque connexion, un code à 6 chiffres généré par une application (Google Authenticator, Microsoft Authenticator, Authy…) est demandé en plus du mot de passe.</p>
      <Alert tone="error">{err}</Alert>
      {codes && (
        <div className="mb-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
          <p className="font-medium text-amber-900">Conservez ces codes de secours dans un endroit sûr : ils ne seront plus affichés.</p>
          <p className="mb-2 text-amber-900">Chacun peut remplacer le code de l'application une seule fois (téléphone perdu).</p>
          <ul className="grid grid-cols-2 gap-1 font-mono text-sm">{codes.map((c) => <li key={c}>{c}</li>)}</ul>
          <Button variant="secondary" className="mt-3" onClick={() => setCodes(null)}>J'ai conservé mes codes</Button>
        </div>
      )}
      {!st.enabled && !setup && <Button loading={busy} onClick={() => run(async () => setSetup((await api.post('/auth/2fa/setup')).data.data))}>Activer</Button>}
      {!st.enabled && setup && (
        <div className="max-w-md space-y-3 text-sm">
          <p>1. Dans votre application d'authentification, ajoutez un compte et saisissez cette clé :</p>
          <p className="select-all break-all rounded bg-slate-100 p-2 font-mono text-base tracking-wider">{setup.secret}</p>
          <p className="text-xs text-slate-500">Sur téléphone, vous pouvez aussi <a className="text-brand-600 underline" href={setup.otpauthUrl}>ouvrir directement l'application</a>.</p>
          <p>2. Saisissez le code à 6 chiffres affiché :</p>
          <div className="flex items-end gap-2"><Input label="Code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} /><Button loading={busy} onClick={() => run(async () => { const r = await api.post('/auth/2fa/enable', { code }); setCodes(r.data.data.recoveryCodes); setSetup(null); setCode(''); await load(); })}>Confirmer</Button></div>
        </div>
      )}
      {st.enabled && !off && <div className="flex items-center gap-3 text-sm"><span className="text-slate-600">Codes de secours restants : {st.recoveryCodesLeft}</span><Button variant="secondary" onClick={() => setOff(true)}>Désactiver</Button></div>}
      {st.enabled && off && (
        <div className="max-w-sm space-y-3">
          <Input label="Mot de passe" type="password" autoComplete="current-password" value={pwd} onChange={(e) => setPwd(e.target.value)} />
          <Input label="Code à 6 chiffres (ou code de secours)" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
          <div className="flex gap-2"><Button loading={busy} onClick={() => run(async () => { await api.post('/auth/2fa/disable', { password: pwd, code }); setOff(false); setPwd(''); setCode(''); await load(); })}>Désactiver la double authentification</Button><Button variant="secondary" onClick={() => { setOff(false); setErr(''); }}>Annuler</Button></div>
        </div>
      )}
    </Card>
  );
}

function AccountTab() {
  const { user, company, role, logout } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(pwdSchema) });
  const onSubmit = async ({ currentPassword, newPassword }) => {
    setError('');
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      await logout(); // le serveur a revoque toutes les sessions
      navigate('/login', { replace: true, state: { notice: 'Mot de passe modifié. Reconnectez-vous.' } });
    } catch (e) { setError(errorMessage(e)); }
  };
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <h2 className="mb-3 font-semibold text-slate-900">Mon profil</h2>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-slate-500">Nom</dt><dd className="font-medium">{user.fullName}</dd></div>
          <div><dt className="text-slate-500">E-mail</dt><dd className="font-medium">{user.email} {user.emailVerified ? <Badge tone="green">Vérifié</Badge> : <Badge tone="orange">Non vérifié</Badge>}</dd></div>
          <div><dt className="text-slate-500">Entreprise</dt><dd className="font-medium">{company.name}</dd></div>
          <div><dt className="text-slate-500">Rôle</dt><dd className="font-medium">{ROLE_LABELS[role]}</dd></div>
        </dl>
      </Card>
      <TwoFactorCard />
      <Card className="p-5">
        <h2 className="mb-1 font-semibold text-slate-900">Changer de mot de passe</h2>
        <p className="mb-4 text-sm text-slate-500">Vous serez déconnecté de tous vos appareils.</p>
        <form onSubmit={handleSubmit(onSubmit)} className="max-w-sm space-y-4" noValidate>
          <Alert tone="error">{error}</Alert>
          <Input label="Mot de passe actuel" type="password" autoComplete="current-password" error={errors.currentPassword?.message} {...register('currentPassword')} />
          <Input label="Nouveau mot de passe" type="password" autoComplete="new-password" hint={PASSWORD_HINT} error={errors.newPassword?.message} {...register('newPassword')} />
          <Input label="Confirmer" type="password" autoComplete="new-password" error={errors.confirm?.message} {...register('confirm')} />
          <Button type="submit" loading={isSubmitting}>Modifier le mot de passe</Button>
        </form>
      </Card>
    </div>
  );
}

export default function SettingsPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const tabs = [...(can('settings.read') ? [{ key: 'company', label: 'Entreprise' }] : []), { key: 'account', label: 'Mon compte' }];
  const active = tabs.find((t) => t.key === params.get('tab'))?.key ?? tabs[0].key;
  return (
    <>
      <PageHeader title="Paramètres" />
      <div className="mb-5 flex gap-1 border-b border-slate-200" role="tablist">
        {tabs.map((t) => (
          <button key={t.key} role="tab" aria-selected={active === t.key} onClick={() => setParams({ tab: t.key })}
            className={cn('-mb-px border-b-2 px-4 py-2 text-sm font-medium', active === t.key ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800')}>{t.label}</button>
        ))}
      </div>
      {active === 'company' ? <CompanyTab /> : <AccountTab />}
    </>
  );
}
