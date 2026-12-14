# Banc d'essai : factures fournisseur tunisiennes synthétiques (5 mises en page) + vérité terrain. Valeurs fictives.
import json, random, math, os, sys, asyncio
from decimal import Decimal, ROUND_HALF_UP
random.seed(20261211)
OUT = '/tmp/bench/docs'
D = lambda x: Decimal(str(x))
r3 = lambda x: x.quantize(Decimal('0.001'), rounding=ROUND_HALF_UP)
def fmt(x, style='fr'):
    s = f"{r3(D(x)):,.3f}"            # 1,250.000
    if style == 'fr': return s.replace(',', ' ').replace('.', ',')      # 1 250,000
    if style == 'dot': return s.replace(',', '.').replace('.', 'X', 1) if False else s.replace(',', '#').replace('.', ',').replace('#', '.')  # 1.250,000
    if style == 'plain': return s.replace(',', '').replace('.', ',')    # 1250,000
SUPPLIERS = [
 ('STE TUNISIE EMBALLAGE SARL', '1049283/B/A/M/000', 'Zone Industrielle Soliman, 8020 Soliman', '72 290 145', 'contact@tunemballage.tn'),
 ('Papeterie El Manar', '0587421/Z', '12 Avenue Habib Bourguiba, Nabeul', '72 285 310', None),
 ('Quincaillerie Ben Salah & Fils', '1328846/N/A/M/000', 'Route de Tunis km 3, Hammamet', '72 280 977', 'bensalah.quinc@gmail.com'),
 ('MEDIPLUS DISTRIBUTION', '1570093/D/P/M/000', 'Rue de la Santé, Cité El Khadra, Tunis', '71 802 466', 'commercial@mediplus.com.tn'),
 ('Auto Pièces Cap Bon SUARL', '0914427/C/A/M/000', 'Avenue de la République, Nabeul', '72 223 518', None),
 ('SOTUBAT Matériaux de Construction', '1186350/P/A/M/000', 'Zone Industrielle Bir Chaouech, Grombalia', '72 255 804', 'info@sotubat.tn'),
 ('Informatique Services Plus', '1402766/L/A/M/000', 'Immeuble Les Jasmins, Centre Urbain Nord, Tunis', '71 231 900', 'vente@isplus.tn'),
]
BUYER = ('Mami Tech', '1234567/A/M/000', 'Hammamet')
CATALOG = [
 ('Carton double cannelure 40x30x30', 1.850), ('Ruban adhésif 48mm x 100m', 2.400), ('Ramette papier A4 80g', 12.500), ('Stylo bille bleu (boîte de 50)', 18.000),
 ('Classeur à levier A4', 6.750), ('Agrafeuse bureau', 24.000), ('Cartouche encre noire HP 305', 85.000), ('Perceuse visseuse 18V', 289.000), ('Vis à bois 4x40 (boîte 200)', 7.900),
 ('Peinture acrylique blanc 25kg', 96.500), ('Gants de protection', 4.200), ('Câble réseau RJ45 cat6 (rouleau 305m)', 245.000), ('Souris sans fil', 29.900), ('Clavier AZERTY USB', 35.000),
 ('Filtre à huile Renault Clio', 14.300), ('Plaquettes de frein avant', 68.000), ('Compresses stériles 10x10 (boîte)', 3.600), ('Gel hydroalcoolique 500ml', 9.800), ('Ciment CPJ 42.5 (sac 50kg)', 11.200), ('Fer à béton Ø12 (barre 12m)', 38.400),
]
NUM_FORMATS = [lambda n: f"FA2026/{n:04d}", lambda n: f"2026-{n:05d}", lambda n: f"F-{n}/2026", lambda n: f"{n:06d}", lambda n: f"FC26-{n:04d}"]
MONTHS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre']

def make_doc(i, layout):
    sup = SUPPLIERS[i % len(SUPPLIERS)]
    n_lines = random.choice([2, 3, 4, 5, 6, 8])
    items = random.sample(CATALOG, n_lines)
    multi = layout == 'multitva'
    lines = []
    for name, price in items:
        qty = random.choice([1, 2, 3, 5, 10, 12, 20, 25, 1.5, 0.5]) if random.random() < .85 else random.choice([1, 2, 4])
        qty = D(qty); unit = D(price) * D(random.choice([1, 1, 1, 1.1, 0.9]))
        unit = r3(unit); disc = D(random.choice([0, 0, 0, 5, 10])) if layout in ('classic', 'multitva') else D(0)
        rate = D(random.choice([7, 13, 19])) if multi else D(19)
        lines.append(dict(description=name, quantity=float(qty), unitPriceExclTax=float(unit), discountPct=float(disc), taxRatePct=float(rate), ref=f"R{random.randint(100,999)}"))
    def lht(l): return r3(D(l['quantity']) * D(l['unitPriceExclTax']) * (1 - D(l['discountPct']) / 100))
    ht = sum(lht(l) for l in lines)
    rates = sorted({l['taxRatePct'] for l in lines})
    tax_by = {}
    for r in rates:
        base = sum(lht(l) for l in lines if l['taxRatePct'] == r); tax_by[r] = (base, r3(base * D(r) / 100))
    tax = sum(t for _, t in tax_by.values()); stamp = D('1.000'); ttc = ht + tax + stamp
    num = random.choice(NUM_FORMATS)(random.randint(12, 4890)); day = random.randint(1, 28); mon = random.randint(1, 12)
    dd = random.choice([0, 15, 30, 45]); 
    return dict(id=f"{layout}-{i:02d}", layout=layout, supplier=dict(name=sup[0], taxId=sup[1].split('/')[0] + '/' + sup[1].split('/')[1] if sup[1].count('/') >= 1 else sup[1], taxIdPrinted=sup[1], address=sup[2], phone=sup[3], email=sup[4]),
        documentNumber=num, issueDate=f"2026-{mon:02d}-{day:02d}", day=day, mon=mon, dueDelta=dd, lines=lines, totals=dict(totalExclTax=float(ht), totalTax=float(tax), totalInclTax=float(ttc), stampDuty=float(stamp)),
        tax_by={str(k): [float(a), float(b)] for k, (a, b) in tax_by.items()}, numstyle=random.choice(['fr', 'fr', 'dot', 'plain']), datestyle=random.choice(['slash', 'slash', 'text', 'iso', 'dash']))

def dstr(d):
    if d['datestyle'] == 'slash': return f"{d['day']:02d}/{d['mon']:02d}/2026"
    if d['datestyle'] == 'dash': return f"{d['day']:02d}-{d['mon']:02d}-2026"
    if d['datestyle'] == 'iso': return f"2026-{d['mon']:02d}-{d['day']:02d}"
    return f"{d['day']} {MONTHS[d['mon']-1]} 2026"

STYLE = {'classic': ("Liberation Sans", 12), 'minimal': ("Liberation Serif", 13), 'multitva': ("DejaVu Sans", 11), 'ticket': ("Liberation Mono", 12), 'bilingue': ("DejaVu Sans", 11), 'matriciel': ("Liberation Mono", 12)}
def html(d):
    L = d['layout']; f = lambda x: fmt(x, d['numstyle']); font, size = STYLE[L]; s = d['supplier']; t = d['totals']
    css = f"body{{font-family:'{font}';font-size:{size}px;margin:0;padding:38px 46px;width:700px;color:#111}} table{{border-collapse:collapse;width:100%}} td,th{{padding:5px 6px}} .r{{text-align:right}} h1{{font-size:22px;margin:0}} .box{{border:1px solid #222}} .hd th{{border:1px solid #222;background:#eee;font-size:{size-1}px}} .lines td{{border:1px solid #888}}"
    due = ''
    head_right = f"<div class='r'><h1>{'FACTURE' if L!='bilingue' else 'FACTURE / فاتورة'}</h1><div>N° : {d['documentNumber']}</div><div>Date : {dstr(d)}</div></div>"
    ident = f"<div><b style='font-size:{size+4}px'>{s['name']}</b><br>{s['address']}<br>Tél : {s['phone']}{('<br>'+s['email']) if s['email'] else ''}<br>MF : {s['taxIdPrinted']}</div>"
    buyer = f"<div style='margin:18px 0;padding:8px;border:1px solid #444;width:55%'><b>Client :</b> {BUYER[0]}<br>MF : {BUYER[1]}<br>{BUYER[2]}</div>"
    rows = ''; 
    for l in d['lines']:
        tot = r3(D(l['quantity']) * D(l['unitPriceExclTax']) * (1 - D(l['discountPct']) / 100)); q = ('%g' % l['quantity']).replace('.', ',')
        if L == 'classic': rows += f"<tr><td>{l['ref']}</td><td>{l['description']}</td><td class=r>{q}</td><td class=r>{f(l['unitPriceExclTax'])}</td><td class=r>{('%g'%l['discountPct'])+' %' if l['discountPct'] else ''}</td><td class=r>{int(l['taxRatePct'])} %</td><td class=r>{f(tot)}</td></tr>"
        elif L == 'multitva': rows += f"<tr><td>{l['ref']}</td><td>{l['description']}</td><td class=r>{q}</td><td class=r>{f(l['unitPriceExclTax'])}</td><td class=r>{('%g'%l['discountPct'])+' %' if l['discountPct'] else '0 %'}</td><td class=r>{int(l['taxRatePct'])}%</td><td class=r>{f(tot)}</td></tr>"
        elif L in ('minimal', 'bilingue'): rows += f"<tr><td>{l['description']}</td><td class=r>{q}</td><td class=r>{f(l['unitPriceExclTax'])}</td><td class=r>{f(tot)}</td></tr>"
        elif L == 'ticket': rows += f"<tr><td colspan=4>{l['description']}</td></tr><tr><td></td><td class=r>{q} x {f(l['unitPriceExclTax'])}</td><td></td><td class=r>{f(tot)}</td></tr>"
        else: rows += f"<tr><td>{l['description']}</td><td class=r>{q}</td><td class=r>{f(l['unitPriceExclTax'])}</td><td class=r>{f(tot)}</td></tr>"
    if L == 'classic': thead = "<tr class=hd><th>Réf.</th><th>Désignation</th><th>Qté</th><th>P.U. HT</th><th>Remise</th><th>TVA</th><th>Total HT</th></tr>"; tcls = 'lines'
    elif L == 'multitva': thead = "<tr class=hd><th>Code</th><th>Libellé</th><th>Qté</th><th>Prix U. HT</th><th>Rem.</th><th>TVA</th><th>Montant HT</th></tr>"; tcls = 'lines'
    elif L == 'minimal': thead = "<tr class=hd><th style='text-align:left'>Désignation</th><th>Quantité</th><th>Prix unitaire</th><th>Montant</th></tr>"; tcls = 'lines'
    elif L == 'bilingue': thead = "<tr class=hd><th>Désignation / البيان</th><th>Qté / الكمية</th><th>P.U / السعر</th><th>Total / المجموع</th></tr>"; tcls = 'lines'
    elif L == 'matriciel': thead = "<tr class=hd><th>Designation</th><th>Qte</th><th>Prix U.</th><th>Montant</th></tr>"; tcls = 'lines'
    else: thead = "<tr><th colspan=4>------------------------------------------</th></tr>"; tcls = ''
    table = f"<table class='{tcls}'>{thead}{rows}</table>"
    if L == 'multitva':
        rec = ''.join(f"<tr><td class=r>{f(b)}</td><td class=r>{int(float(r))} %</td><td class=r>{f(tx)}</td></tr>" for r, (b, tx) in d['tax_by'].items())
        foot = f"<table style='width:55%;margin-top:14px'><tr class=hd><th>Base HT</th><th>Taux</th><th>Montant TVA</th></tr>{rec}</table><table style='width:45%;margin:10px 0 0 auto'><tr><td>Total HT</td><td class=r>{f(t['totalExclTax'])}</td></tr><tr><td>Total TVA</td><td class=r>{f(t['totalTax'])}</td></tr><tr><td>Timbre fiscal</td><td class=r>{f(t['stampDuty'])}</td></tr><tr><td><b>Net à payer TTC</b></td><td class=r><b>{f(t['totalInclTax'])}</b></td></tr></table>"
    elif L == 'minimal':
        foot = f"<table style='width:45%;margin:14px 0 0 auto'><tr><td>Total H.T</td><td class=r>{f(t['totalExclTax'])} DT</td></tr><tr><td>T.V.A 19%</td><td class=r>{f(t['totalTax'])} DT</td></tr><tr><td>Timbre</td><td class=r>{f(t['stampDuty'])} DT</td></tr><tr><td><b>Total T.T.C</b></td><td class=r><b>{f(t['totalInclTax'])} DT</b></td></tr></table>"
    elif L == 'ticket':
        foot = f"<pre style='margin:6px 0'>------------------------------------------\nTOTAL HT        {f(t['totalExclTax']):>14}\nTVA 19%         {f(t['totalTax']):>14}\nTimbre fiscal   {f(t['stampDuty']):>14}\nNET A PAYER     {f(t['totalInclTax']):>14}</pre>"
    elif L == 'bilingue':
        foot = f"<table style='width:50%;margin:14px 0 0 auto'><tr><td>Total HT / المجموع دون أداء</td><td class=r>{f(t['totalExclTax'])}</td></tr><tr><td>TVA 19% / الأداء</td><td class=r>{f(t['totalTax'])}</td></tr><tr><td>Timbre fiscal / الطابع الجبائي</td><td class=r>{f(t['stampDuty'])}</td></tr><tr><td><b>Net à payer TTC</b></td><td class=r><b>{f(t['totalInclTax'])}</b></td></tr></table>"
    else:
        foot = f"<table class=box style='width:42%;margin:14px 0 0 auto'><tr><td>Total HT</td><td class=r>{f(t['totalExclTax'])}</td></tr><tr><td>TVA 19 %</td><td class=r>{f(t['totalTax'])}</td></tr><tr><td>Timbre fiscal</td><td class=r>{f(t['stampDuty'])}</td></tr><tr><td><b>Total TTC</b></td><td class=r><b>{f(t['totalInclTax'])}</b></td></tr></table>"
    top = f"<table><tr><td style='width:55%;vertical-align:top'>{ident}</td><td style='vertical-align:top'>{head_right}</td></tr></table>"
    if L == 'ticket': top = f"<div style='text-align:center'>{ident}<br>FACTURE N° {d['documentNumber']} du {dstr(d)}</div>"
    if L == 'matriciel': top = f"<pre style='font-size:{size}px'>{s['name']}\n{s['address']}  Tel: {s['phone']}\nM.F: {s['taxIdPrinted']}\n\nFACTURE N° {d['documentNumber']}      Date: {dstr(d)}</pre>"
    arrete = "<div style='margin-top:18px;font-size:10px'>Arrêtée la présente facture à la somme de : (voir total TTC). Conditions de règlement : 30 jours.</div>"
    return f"<html><head><meta charset=utf-8><style>{css}</style></head><body>{top}{buyer if L != 'ticket' else ''}{table}{foot}{arrete}</body></html>"

LAYOUTS = ['classic', 'minimal', 'multitva', 'ticket', 'bilingue', 'matriciel']
async def main():
    from playwright.async_api import async_playwright
    docs = []
    for i in range(len(LAYOUTS) * 4): docs.append(make_doc(i, LAYOUTS[i % len(LAYOUTS)]))
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 800, 'height': 1100}, device_scale_factor=2)
        for d in docs:
            await pg.set_content(html(d)); await pg.wait_for_timeout(80)
            await pg.pdf(path=f"{OUT}/{d['id']}.pdf", width='800px', print_background=True, margin={'top': '0', 'bottom': '0', 'left': '0', 'right': '0'})
            await pg.screenshot(path=f"{OUT}/{d['id']}.clean.png", full_page=True)
        await b.close()
    json.dump(docs, open(f'{OUT}/truth.json', 'w'), ensure_ascii=False, indent=1)
    print(len(docs), 'documents')
asyncio.run(main())
