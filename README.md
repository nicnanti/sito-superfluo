# superfluo

E-commerce di magliette con home esplorabile (mappa Phaser), minigiochi e admin nascosto.

**Stack:** React 18 · Vite · TypeScript · Tailwind/shadcn · Phaser 3 · Supabase (Postgres, Auth, Storage, Edge Functions) · Stripe Embedded Checkout · Vercel.

## Avvio in locale

Requisiti: Node 20+, npm, [Supabase CLI](https://supabase.com/docs/guides/cli), Docker (o colima) per Supabase locale, [Stripe CLI](https://stripe.com/docs/stripe-cli) per i webhook.

```sh
npm install
cp .env.example .env.local     # poi compila i valori
npm run dev                    # http://localhost:8080
```

### Contro Supabase locale (consigliato per sviluppo e test)

```sh
colima start                   # oppure Docker Desktop
supabase start                 # stampa API URL e publishable/anon key → mettili in .env.local
supabase db reset              # applica supabase/migrations da zero
supabase functions serve --env-file supabase/functions/.env.local
```

### Contro il progetto Supabase remoto

```sh
supabase login
supabase link --project-ref <PROJECT_REF>
supabase db push               # applica le migrazioni nuove
supabase functions deploy      # pubblica tutte le edge function
supabase gen types typescript --linked > src/integrations/supabase/types.ts
```

## Variabili d'ambiente

**Frontend** (`.env.local` in locale, Project Settings → Environment Variables su Vercel). Sono pubbliche: finiscono nel bundle.

| variabile | dove si trova |
|---|---|
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys (publishable / anon) |
| `VITE_STRIPE_PUBLISHABLE_KEY` | Stripe → Developers → API keys (`pk_test_…` / `pk_live_…`) |

**Secret delle edge function** (`supabase secrets set NOME=valore`, mai nel frontend):

| secret | a cosa serve |
|---|---|
| `STRIPE_SECRET_KEY` | `sk_test_…` / `sk_live_…`: decide da sola test o live |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` dell'endpoint webhook (o di `stripe listen` in locale) |
| `ADMIN_PANEL_PASSWORD` | password di sblocco di `/admin` |
| `SITE_URL` | es. `https://superfluo.it`, usato per gli URL di ritorno |
| `ALLOWED_RETURN_ORIGINS` | facoltativo: altre origini consentite come ritorno dal checkout (es. preview Vercel), separate da virgola |
| `APIFY_TOKEN` | facoltativo: quotazioni della colonna finanza di `/old-home` (cache 24h) |

`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` sono iniettati automaticamente da Supabase nelle funzioni.

## Pagamenti (Stripe)

Come funziona:

1. `create-checkout` (utente autenticato) ricalcola dal database prezzi, sconto camicazze e spedizione (`settings`), controlla lo stock, crea l'ordine `pending` e una Checkout Session embedded (`price_data` inline, EUR, IVA inclusa, scade dopo 30 minuti).
2. `stripe-webhook` verifica la firma e, a pagamento riuscito, chiama `fulfill_order(order_id)`: in una transazione segna l'ordine pagato, scala lo stock (mai sotto zero, altrimenti `needs_attention`), segna lo sconto usato, svuota il carrello e scrive `inventory_movements`. È idempotente.
3. `admin-refund` (solo admin sbloccato) rimborsa in tutto o in parte, con l'opzione "rimetti in magazzino".
4. `/checkout/return` controlla lo stato reale dell'ordine con un breve polling.

Test in locale:

```sh
supabase start
stripe listen --api-key sk_test_... \
  --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,charge.refunded \
  --forward-to http://127.0.0.1:54321/functions/v1/stripe-webhook
# copia il whsec_… stampato in STRIPE_WEBHOOK_SECRET di supabase/functions/.env.local, poi:
supabase functions serve --env-file supabase/functions/.env.local
npm run dev
```

Carta di test: `4242 4242 4242 4242`, qualsiasi data futura e CVC. Per un pagamento rifiutato: `4000 0000 0000 0002`.

In produzione crea un endpoint su Stripe → Developers → Webhooks verso
`https://<PROJECT_REF>.supabase.co/functions/v1/stripe-webhook` con gli eventi
`checkout.session.completed`, `checkout.session.async_payment_succeeded`,
`checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`.

## Admin

`/admin` richiede un utente con ruolo `admin` in `user_roles` **e** la password di sblocco (`ADMIN_PANEL_PASSWORD`).
Dopo esserti registrato, dalla SQL editor di Supabase:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'tua@email.it'
on conflict do nothing;
```

## Deploy su Vercel

```sh
vercel link
vercel env add VITE_SUPABASE_URL
vercel env add VITE_SUPABASE_PUBLISHABLE_KEY
vercel env add VITE_STRIPE_PUBLISHABLE_KEY
vercel --prod
```

`vercel.json` gestisce il rewrite SPA. Ricordati di aggiungere il dominio Vercel in Supabase → Authentication → URL Configuration.

## Test

```sh
npm test                       # unit (vitest): prezzi, sconto, spedizione, stock, foto, form prodotto, import
```

End-to-end (Playwright) contro Supabase locale:

```sh
supabase start
supabase functions serve --env-file supabase/functions/.env.local   # con STRIPE_*, ADMIN_PANEL_PASSWORD
stripe listen --api-key sk_test_... --events checkout.session.completed,charge.refunded --forward-to http://127.0.0.1:54321/functions/v1/stripe-webhook
npx playwright install chromium   # la prima volta
npm run test:e2e                  # E2E_PORT=8090 npm run test:e2e se la 8080 è occupata
```

Coprono: admin che crea un prodotto con 3 foto, riordina, modifica, mette in bozza, duplica ed elimina (foto rimosse dallo storage);
ordini e spedizione da telefono; registrazione → carrello → Checkout Stripe → webhook firmato → ordine pagato, stock scalato,
carrello vuoto, sconto usato; sicurezza con chiamate dirette (un utente non legge dati altrui e non scrive su catalogo, ordini, storage).

Nell'Embedded Checkout Stripe attiva hCaptcha nei browser automatizzati, quindi il test completa il pagamento con un evento
webhook firmato. **La carta `4242 4242 4242 4242` va provata a mano** prima di ogni rilascio importante.

## Go-live

1. Dominio collegato su Vercel e variabili `VITE_*` impostate (con `pk_live_…`).
2. Supabase → Authentication → URL Configuration: Site URL = dominio, Redirect URLs = `https://dominio/**` (tieni `http://localhost:8080/**` per lo sviluppo).
3. `supabase secrets set SITE_URL=https://dominio STRIPE_SECRET_KEY=sk_live_… STRIPE_WEBHOOK_SECRET=whsec_…` (quello dell'endpoint live).
4. Stripe live → Developers → Webhooks → endpoint `https://<PROJECT_REF>.supabase.co/functions/v1/stripe-webhook` con i 5 eventi sopra.
5. Stripe → Settings → Business: nome pubblico "superfluo", logo, colori, ricevute email attive.
6. Acquisto reale da 0,50€ (un prodotto di prova a 0,50€ con spedizione gratuita), verifica ordine pagato in admin, poi rimborso dall'admin.

## Comandi

| comando | cosa fa |
|---|---|
| `npm run dev` | dev server su :8080 |
| `npm run build` | build di produzione in `dist/` |
| `npm run lint` | ESLint |
| `npm test` | test unitari (vitest) |
| `npm run test:e2e` | test end-to-end (Playwright) |
