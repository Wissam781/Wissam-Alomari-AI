# WISSAM AL-OMARI AI — Phase 2 Product & Engineering Blueprint

Owner identity: **WISSAM AL-OMARI AI / وسام العمري AI**  
Brand: black and gold, royal falcon identity.  
Working branch: `development/phase-2-platform-systems`

This document records the approved product direction. It is a specification, not a claim that the listed services are already implemented or connected.

## Non-negotiable operating rules

- Keep the live site available while changes are built and tested in an isolated preview/staging environment.
- Use backward-compatible database changes, backups, health checks, staged/canary release where supported, and a tested rollback path.
- Never merge to `main`, publish a production release, spend money, subscribe to a paid service, create payment obligations, change owner credentials, or expose secrets without the owner's explicit approval.
- Zero mandatory owner budget at the start. Prefer verified free/open-source tiers; document quotas, card requirements, and upgrade costs before adoption.
- Keep provider credentials server-side. Never commit API keys, passwords, tokens, recovery codes, or personal member data.
- Record sensitive administrative actions in an append-only audit log. Apply least privilege, MFA, rate limits, CSRF protection, input validation, and session expiry.
- AI suggestions are not authority: enforce permissions and policy in server-side code, not in prompts alone.

## Phase 1 — Protect the platform: WISSAM SHIELD

### Monitoring
- Site availability, latency, server errors, worker health, database health, storage capacity, domain/DNS/TLS expiry, dependency advisories, rate-limit events, unusual traffic, failed authentication bursts, and provider quota/billing alerts.
- Collect only the minimum telemetry needed. Avoid collecting private message contents for routine monitoring.
- Provide an owner dashboard with severity, affected component, first-seen time, evidence, current status, and recommended next action.

### Safe automated response
- Automatically retry transient failures with bounded backoff.
- Automatically rate-limit abusive traffic and temporarily disable a clearly failing non-critical feature behind a feature flag.
- Quarantine suspicious uploads and block known malicious payloads.
- Create a backup/snapshot before approved schema migrations and verify restore procedures.
- Open an incident, preserve relevant logs, notify the owner, and prepare a remediation plan.
- For provider warnings, policy complaints, account restrictions, or takedown notices: capture the notice, identify the affected feature, pause only the implicated feature when necessary, prepare a factual appeal/draft response, and track the case. Never impersonate the owner, fabricate evidence, evade enforcement, or claim an appeal succeeded without confirmation.
- Require owner approval for destructive data changes, account closure, legal representations, external appeals submission where identity/attestation is required, spending, credential changes, and production-wide shutdowns.

## Phase 2 — Owner Command Center

- Private owner-only console protected by server-verified role checks and MFA/passkeys.
- Natural-language command interpreter that converts a request into a structured preview: target, action, scope, impact, reversibility, and permission check.
- Read-only commands (reports, usage, health, member lookup by internal ID) can run automatically.
- Low-risk reversible actions (send a platform notice, adjust a non-financial feature flag within owner-defined limits) may run under configured policies.
- High-impact actions (ban, grant subscription/points, delete content/data, refund, billing, payment, credentials, owner-role changes) require confirmation or step-up authentication according to policy.
- Every action must be idempotent where possible, logged with actor, reason, target, timestamp, result, and rollback/appeal reference.
- Never let an AI assistant elevate its own permissions or create a new owner.

## Phase 3 — Owner Support Assistant

- Answer common user questions from approved platform documentation and current service status.
- Guide account recovery without asking for passwords, one-time codes, or secret answers.
- Troubleshoot with consent and minimum necessary account metadata.
- Create support tickets, summarize cases, suggest fixes, and escalate suspected fraud, safety issues, privacy requests, payment disputes, and uncertain cases to a human.
- Clearly identify itself as the platform's AI assistant; do not impersonate the owner.
- Respect retention controls and user privacy.

## Phase 4 — WISSAM CYBER SECURITY / HACKING LAB

- Guided learning from beginner to advanced: Linux, Termux, Kali, networking, web security, secure coding, threat modeling, incident response, digital forensics, and defensive operations.
- Sandboxed practice targets, intentionally vulnerable labs, CTF challenges, and authorized scans of assets the user owns or is explicitly permitted to test.
- Report generation with evidence, severity, remediation, and retest status.
- Defensive tools for phishing/link analysis, malware triage in isolation, account/device hardening, and abuse-evidence preservation.
- No credential theft, unauthorized account/device access, doxxing/private-number discovery, remote wiping of third-party devices, account takedowns by intrusion, DDoS, or stealth/persistence tooling.
- Social-platform abuse reports use official reporting/appeal channels; the system cannot guarantee removal or suspension by third parties.

## Phase 5 — Creator and business suite

### WISSAM GROWTH ENGINE
- Connect accounts only through official OAuth/API integrations and user-granted scopes.
- Analyze real reach, watch time, retention, clicks, and audience trends; recommend posting windows and content experiments.
- Generate captions, scripts, thumbnails, schedules, and campaign plans.
- Support official paid advertising workflows only after budget and account-owner confirmation.
- No fake followers, likes, views, comments, artificial engagement, or platform metric manipulation.

### Creative and productivity services
- WISSAM CREATIVE: image/video/audio creation with provider and cost transparency.
- WISSAM DOCS: document summarization, extraction, translation, and reports.
- WISSAM VOICE: transcription, text-to-speech, and permitted dubbing.
- WISSAM WEB STUDIO / APP BUILDER: guided website and app generation.
- WISSAM CODE: code assistance, debugging, and explanations.
- WISSAM BUSINESS: business plans, feasibility worksheets, and pricing analysis.
- WISSAM BRAIN: user-controlled memory and project knowledge.
- WISSAM SOCIAL: member community, moderated groups, and events.

## Phase 6 — Sustainable finance

- Start with no mandatory owner payment. Verify free-plan quotas, card requirements, data limits, and terms before selecting any provider.
- Add a transparent ledger separating platform revenue, operating costs, user balances, and refundable liabilities.
- Never treat unspent user points or prepaid balances as unrestricted operating revenue.
- Self-funding may allocate only cleared, available platform earnings to approved operating expenses, within an owner-set budget cap.
- Require explicit owner approval before enabling recurring payments, increasing a budget cap, purchasing credits, or accepting any new financial obligation.
- Add local payment methods only after confirming lawful availability, settlement, fees, and withdrawal support for the owner's country.
- Do not promise that a payment gateway or AI service is available in Yemen until verified.

## Phase 7 — Reliable releases without planned downtime

- Develop on feature branches; production remains unchanged during implementation.
- Run lint/build/security checks and smoke tests against staging.
- Use compatible migrations (expand → migrate → contract), snapshots, and restore tests.
- Release behind feature flags; use canary/gradual rollout where hosting supports it.
- Monitor health after release and automatically roll back only when a tested rollback is safe.
- Explain that provider outages and unavoidable migrations can still cause brief disruption; do not promise absolute zero downtime.

## Suggested service architecture

- Static client UI, server-side API gateway, authentication/authorization service, AI provider adapter, persistent database, object storage, audit/event log, monitoring/alerting, and payment adapter.
- Keep AI providers replaceable behind one internal interface. All keys and privileged operations stay server-side.
- Separate public user APIs from owner-only administrative APIs.
- Begin with the smallest useful vertical slice: secure chat backend + owner health/incident view + audited support workflows.

## Acceptance criteria before any production release

1. Existing home page and chat navigation still work.
2. No secrets appear in repository history or client bundles.
3. Owner endpoints reject unauthenticated and non-owner requests.
4. Every privileged action is authorized server-side and audited.
5. A staging smoke test and rollback test pass.
6. No existing user data is lost or reset.
7. Actual provider costs and free quotas are documented.
8. The owner has reviewed the preview and explicitly approved production release.

## Current verified repository state at start of Phase 2

- Existing branch: `development/phase-1-foundation`.
- Existing chat page posts to `/api/chat`, but the repository state inspected for this phase does not establish that a working AI backend is deployed.
- Home-page section buttons still include placeholder alerts for sections not yet implemented.
- Therefore, no claim is made here that live AI chat, owner authentication, incident automation, payments, or the listed product modules are operational.
