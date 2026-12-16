// Fenêtre de détails (lecture seule) ouverte en cliquant sur le nom d'un client, fournisseur ou article.
import { Button, Modal } from '../../components/ui/index.jsx';

export function DetailsModal({ title, subtitle, sections, onClose, onEdit, children }) {
  return (
    <Modal title={title} onClose={onClose} size="lg">
      {subtitle && <p className="-mt-3 mb-4 text-sm text-slate-500">{subtitle}</p>}
      <div className="space-y-5">
        {sections.map((s) => (
          <section key={s.title}>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{s.title}</h3>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {s.items.map(([label, value, wide]) => (
                <div key={label} className={wide ? 'sm:col-span-2' : ''}>
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="whitespace-pre-line break-words text-sm text-slate-900">{value === null || value === undefined || value === '' ? '—' : value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        {children}
      </div>
      <div className="mt-6 flex justify-end gap-2">
        {onEdit && <Button variant="secondary" onClick={onEdit}>Modifier</Button>}
        <Button onClick={onClose}>Fermer</Button>
      </div>
    </Modal>
  );
}

export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('fr-FR') : null);
