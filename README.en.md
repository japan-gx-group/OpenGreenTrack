# OpenGreenTrack

[![CI](https://github.com/japan-gx-group/OpenGreenTrack/actions/workflows/ci.yml/badge.svg)](https://github.com/japan-gx-group/OpenGreenTrack/actions/workflows/ci.yml)

[日本語](README.md) | **English**

OpenGreenTrack is an open-source platform for greenhouse gas (GHG) accounting. Companies use it to record activity data, apply emission factors, and see Scope 1, 2 and 3 emissions by site and by category. You host it yourself, so the data stays with you.

**Try the demo in your browser: https://g-track.org/en** (English, sample data, no sign-up)

> [!NOTE]
> The app itself is in Japanese for now, and so are the docs under `docs/`. The built-in emission factors are Japan's official ones and cover CO2 only. See [What it covers](#what-it-covers) before you rely on the numbers.

---

## Features

- **Dashboard**: total emissions, the split by Scope, the monthly trend and progress against your reduction target
- **Data input**: one form for electricity, gas, heat, fuel, waste, business travel and commuting, with a searchable history
- **Invoice reading (optional)**: AI reads electricity, gas and fuel invoices and suggests values. Nothing is saved until a person has checked it. You need your own API key
- **Scope analysis**: how Scope 1, 2 and 3 add up, all 15 Scope 3 categories, and Scope 2 on both the location-based and the market-based method
- **Emission factors**: Japan's official factors, plus your own, added by hand or by CSV
- **Sites**: emissions by site
- **Reports**: PDF and CSV, for internal review and sharing

## What it covers

| Area | Status |
|---|---|
| Scope 1: city gas and 35 fuels | Supported. CO2 from fuel combustion only |
| Scope 1: refrigerant leaks, industrial processes, CH4 and N2O | Not supported |
| Scope 2: electricity and heat | Supported, location-based and market-based |
| Scope 2: renewable energy certificates and credits | Not supported |
| Scope 3: all 15 categories | Supported. For each category, enter a total you already have or calculate it bottom-up |
| Scope 3: bottom-up calculation with IDEA | You import the IDEA database yourself. It is not included, and it needs a license from SuMPO |
| Official filing formats | Not supported. Reports use our own layout |

The built-in factors cover Japan. To use OpenGreenTrack in another country, add that country's factors as custom factors. The full list of limits is in [`docs/coverage-and-limitations.md`](docs/coverage-and-limitations.md) (Japanese).

## Quick start

This runs the app with sample data on your own computer.

You need:

- Node.js 24 or later
- Git
- Docker Desktop, running

**1. Get the code and install the packages**

```bash
git clone https://github.com/japan-gx-group/OpenGreenTrack
cd OpenGreenTrack
npm install
```

**2. Start Supabase and load the sample data**

```bash
npx supabase start
npm run db:reset:demo
```

**3. Create `.env.local` with the local keys**

```bash
npx supabase status -o env \
  --override-name api.url=NEXT_PUBLIC_SUPABASE_URL \
  --override-name auth.anon_key=NEXT_PUBLIC_SUPABASE_ANON_KEY \
  --override-name auth.service_role_key=SUPABASE_SERVICE_ROLE_KEY > .env.local
```

The app reads only the three variables named in the command. The other lines in the file are not used. `.env.local` holds an administrator key, so never commit it.

**4. Start the app**

```bash
npm run dev
```

Open http://localhost:3000 and sign in with `org-a@example.com` / `password123`. This account exists only in the sample data. Don't load the sample data into a production database.

## Run it for your team

Create a Supabase project, then apply the schema and the official factors:

```bash
npx supabase link --project-ref <project-ref>
npx supabase db push --include-seed
```

Set the three variables from step 3 to your project's values, which you will find under Project Settings → API in the Supabase dashboard. Keep `SUPABASE_SERVICE_ROLE_KEY` on the server. The details are in [`docs/setup-guide.md`](docs/setup-guide.md) (Japanese).

## Built with

Next.js (App Router), React, TypeScript, Supabase (PostgreSQL, Auth, row-level security), Tailwind CSS and Recharts.

## Contributing

Issues in English are welcome. Two things would help people outside Japan most:

- Public emission factor datasets for your country
- Help translating the app

Please read [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`AGENTS.md`](AGENTS.md) before you open a pull request. Both are in Japanese, so ask in an issue if anything is unclear. To report a vulnerability, use **Report a vulnerability** on the Security tab, not a public issue.

## License

The source code is under the [Apache License 2.0](LICENSE). The emission factors are based on data published by the Government of Japan. Keep the attribution in [`NOTICE`](NOTICE) when you redistribute them.
