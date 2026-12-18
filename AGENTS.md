# Project Guidelines

- The member application lives in `src/components/member/`; the Registrar portal lives in `src/components/admin/`; shared UI belongs in `src/components/shared/ui.tsx`.
- Keep route files thin and reuse the existing components and visual patterns.
- Payment, practice, and member list filters and search belong in URL search parameters.
- Supabase is self-managed and connected through the client/server boundary. Never expose privileged credentials to browser code.
- Use Supabase-backed records; do not add sample records or simulated authentication, payments, or notifications.
- Run `npm test` and `npm run build` after behavior or configuration changes.
