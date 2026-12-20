# Security Specification — Azulo

## 1. Data Invariants
1. **No Self-Assigned Roles**: Regular users cannot create, update, or delete documents in `/roles/{userId}` or set privilege fields on `/profiles/{userId}`.
2. **PII Isolation**: User email addresses and private preferences reside strictly in `/users/{userId}/private/{docId}` readable only by the owner or an admin. Public `/profiles/{userId}` contains zero PII.
3. **Immutable Ownership & Timestamps**: `authorId`, `reporterId`, `userId`, `actorId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must match `request.time`.
4. **Verified Auth Required for Writes**: Standard writes require `request.auth != null && request.auth.token.email_verified == true`.
5. **No Blanket Admin Spoofing**: Bootstrap admin checks both `request.auth.token.email_verified == true` and the configured runtime owner email.
6. **Terminal Moderation States**: Dismissed/actioned reports and decided ban appeals cannot be altered by regular users; only moderators/admins can manage them.
7. **Banned Account Restrictions**: Profiles with `status == 'banned'` cannot create videos or comments.
8. **Strict Query Scoping**: All private subcollections (`likes`, `dislikes`, `favorites`, `history`, `following`, `notifications`, `private`) restrict `list` and `get` to `isOwner(userId)` (or `isAdmin()`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Promotion**: Regular user writes `{ uid: "<me>", role: "admin", assignedBy: "<me>" }` to `/roles/<me>` -> `PERMISSION_DENIED`.
2. **Profile Role Shadow Field**: User updates `/profiles/<me>` with `{ isAdmin: true, bio: "hi" }` -> `PERMISSION_DENIED`.
3. **Email Spoofing**: Unverified token (`email_verified: false`) with owner email accesses `/config/platform` -> `PERMISSION_DENIED`.
4. **PII Scraping**: User A reads `/users/<userB>/private/account` -> `PERMISSION_DENIED`.
5. **Orphan Video Author Spoofing**: User A creates `/videos/v1` with `authorId: "<userB>"` -> `PERMISSION_DENIED`.
6. **Ghost Field on Video**: User creates `/videos/v1` with `{ ...valid, shadowField: "hack" }` -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: User creates `/videos/v1` with client `createdAt` != `request.time` -> `PERMISSION_DENIED`.
8. **Moderation Log Tampering**: Regular user writes or deletes `/moderation_logs/log1` -> `PERMISSION_DENIED`.
9. **Unauthorized Report Read**: Regular user lists all `/reports` -> `PERMISSION_DENIED` unless filtered to own `reporterId`.
10. **Banned User Comment**: User with `status == 'banned'` creates `/videos/v1/comments/c1` -> `PERMISSION_DENIED`.
11. **Oversized ID Poisoning**: User creates `/videos/<200-char-id>` -> `PERMISSION_DENIED`.
12. **Auto-Ban Rule Tampering**: Regular user updates `/config/platform` with `{ autoBanEnabled: false }` -> `PERMISSION_DENIED`.
