# AVRON 360

AVRON 360 is a hospital asset and maintenance intelligence workspace built with Vite, React, TypeScript, Tailwind, Lucide, and Supabase.

## Setup

1. Copy `.env.example` to `.env` and use the Supabase URL and anonymous key supplied for the project.
2. Apply the migration through the Supabase migration workflow.
3. Deploy the functions listed in `supabase/config.toml`.
4. Configure the two registration values as Supabase Edge Function secrets only.
   - `AVRON_STAFF_REGISTRATION_KEY` and `AVRON_ADMIN_REGISTRATION_KEY` (minimum 12 characters, MUST be different). Generate each with `openssl rand -base64 32`.
   - These keys exist only as Edge Function secrets. Never put them in Vite environment variables, frontend `.env` files, or client code.
   - Registration is always available; there is no enable/disable switch. Abuse is limited by a database-backed rate limit (5 failed key attempts per 15 minutes per hashed IP).

## Security

Hospital records are protected by Supabase RLS. Profiles, roles, finance fields, audit history, and registration secrets are never trusted from the browser. Public registration only reaches the key-gated edge function and a narrow location lookup RPC. Existing Super Admin profiles and permissions are preserved; there is no public Super Admin creation path.

## Branding

The supplied AVRON 360 logo is stored as `public/image.png` and is used throughout the application. Branded favicon, Apple touch, Android, and maskable PWA icons are derived from the logo's medical mark without stretching the full wordmark. The PWA manifest is available at `/manifest.webmanifest`.
