# Security Specification — VIRALCUT AI Firestore Rules

## 1. Data Invariants
1. Every `users/{userId}` document belongs exclusively to `request.auth.uid == userId` with `request.auth.token.email_verified == true`. No user can list or read another user's profile/email.
2. Every `projects/{projectId}` document enforces `ownerId == request.auth.uid`, valid ID format (`^[a-zA-Z0-9_\-]+$`), bounded string lengths, and server-verified timestamps (`createdAt == request.time`, `updatedAt == request.time`).
3. Every `projects/{projectId}/clips/{clipId}` and `projects/{projectId}/exports/{exportId}` document validates parent project existence and ownership via `get(/databases/$(database)/documents/projects/$(projectId)).data.ownerId == request.auth.uid`, plus `ownerId == request.auth.uid` and `projectId == projectId`.
4. All updates use explicit action-based `affectedKeys().hasOnly(...)` allowlists, preserve immutable fields (`id`, `ownerId`, `projectId`, `createdAt`), and validate the full updated document through `isValid*()`.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read on `/users/u1` -> PERMISSION_DENIED
2. Unverified email write on `/users/u1` -> PERMISSION_DENIED
3. Cross-user read on `/users/u2` by `u1` -> PERMISSION_DENIED
4. Shadow field injection (`isAdmin: true`) on `/users/u1` -> PERMISSION_DENIED
5. List query without owner filter on `/projects` -> PERMISSION_DENIED
6. Project creation spoofing `ownerId: "victim"` -> PERMISSION_DENIED
7. Oversized ID (`>128` chars or `/..` traversal) on `/projects/{projectId}` -> PERMISSION_DENIED
8. Client-forged `createdAt` timestamp not equal to `request.time` -> PERMISSION_DENIED
9. Mutating `ownerId` during project update -> PERMISSION_DENIED
10. Creating a clip under a project owned by another user -> PERMISSION_DENIED
11. Injecting unbounded array (`hooks` > 8 items or `subtitles` > 400 items) -> PERMISSION_DENIED
12. Creating an export record with invalid resolution (`"8k"`) -> PERMISSION_DENIED
