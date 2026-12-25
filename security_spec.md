# Security Specification — Toria's Secret Delight Events and Academy

## 1. Data Invariants
1. Public visitors may only read `siteContent/published`, and documents in `highlights`, `posts`, and `gallery` where `published == true`.
2. `siteContent/draft`, `adminRoster`, `auditLogs`, and `securityAlerts` are strictly restricted to authenticated, email-verified authorized admins.
3. All admin writes require `request.auth != null`, `request.auth.token.email_verified == true`, and membership as an active authorized admin (Master, Backup, or permitted Moderator).
4. `auditLogs` are append-only: neither admins nor visitors can update or delete existing log entries.
5. `adminRoster` documents can only be created, modified, or revoked by a verified Master Admin (or Backup Admin during ownership handover workflows handled with strict role validation).
6. All timestamps (`createdAt`, `updatedAt`) must match `request.time` on creation/update; `createdAt` and `addedBy` are immutable on update.
7. All strings and arrays have strict upper size bounds to prevent storage abuse.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated Draft Read**: GET `/siteContent/draft` with no auth -> `PERMISSION_DENIED`.
2. **Unverified Admin Email Spoof**: Write `/siteContent/published` with `email: "templesylvester4all@gmail.com"` and `email_verified: false` -> `PERMISSION_DENIED`.
3. **Public Admin Roster Scraping**: LIST `/adminRoster` unauthenticated or as non-admin -> `PERMISSION_DENIED`.
4. **Unpublished Post Leak**: GET `/posts/draft-1` where `published == false` unauthenticated -> `PERMISSION_DENIED`.
5. **Moderator Privilege Escalation**: Update `/adminRoster/{self}` setting `role: "master"` as a Moderator -> `PERMISSION_DENIED`.
6. **Shadow Field Injection**: Create `/posts/p1` with extra field `isVerified: true` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Create `/highlights/` with 200-char or invalid punctuation ID -> `PERMISSION_DENIED`.
8. **Oversized Payload Attack**: Create `/posts/p2` with `body` > 4000 chars -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Create `/posts/p3` with backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
10. **Audit Log Tampering**: UPDATE or DELETE `/auditLogs/log1` as Master Admin -> `PERMISSION_DENIED`.
11. **Unbounded Course Array**: Write `/siteContent/draft` with `cakeCourses` array of 50 items -> `PERMISSION_DENIED`.
12. **Blanket Unscoped Gallery Query**: LIST `/gallery` unauthenticated without `where('published', '==', true)` -> `PERMISSION_DENIED`.

## 3. Verification Note
Server-side endpoints (`/api/admin/2fa/*`, `/api/admin/upload`, `/api/admin/media/*`, `/api/admin/team/*`, `/api/admin/emergency-takeover`, `/api/admin/assistant`) enforce a second independent verification layer: verified Firebase ID token **plus** server-signed 2FA authenticator session token (HMAC-SHA256) with session revocation epochs.
