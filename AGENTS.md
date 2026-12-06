# Recovery architecture

- Restore features additively against the existing Cloud tables; never replay historic migrations because persisted records and policies must survive recovery.
- Use Trust Wallet headless context with app-owned pairing UI; the bundled modal previously caused initialization failures.
- Telegram reads remain admin-only under existing RLS and server-side role validation gates privileged function actions; UI gating is not an authorization boundary.
- Keep restored outgoing provider and ledger actions disabled until deployment and sandbox verification are explicitly authorized; historical connection suffixes do not prove separate bot identity.
- Use the AI Gateway SDK and generated Deno declarations for Telegram draft inference, with all model calls confined to the admin-validated function.