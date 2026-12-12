# VIBRA Security Specification

## 1. Data Invariants
1. **Identity Integrity**: Every user-owned document (`profiles`, `users`, `settings`, `posts`, `comments`, `stories`, `collections`, `saved_posts`, `reports`, `support_tickets`) must bind its owner/author UID field strictly to `request.auth.uid` on creation and preserve it immutably on update.
2. **PII Isolation**: Sensitive fields (`email`, `phone`, `dob`) live exclusively in `/users/{userId}` and are readable and writable only by the owner (`request.auth.uid == userId`) or a verified admin (`shahenshahbabu2@gmail.com` with `email_verified == true`). Public `/profiles/{userId}` never stores PII.
3. **Private Account Gate**: Posts and stories belonging to private profiles (`isAuthorPrivate == true`) are restricted to the author or verified followers in `/followers/{authorId}/items/{uid}`.
4. **Unique Usernames**: `/usernames/{username}` enforces first-come unique claims (`!exists(...)`) and strictly forbids collection listing.
5. **Master Gate for Subcollections**: Comments, comment replies, post likes, story views/reactions, and conversation messages verify parent resource existence and membership via `get()`/`exists()`.
6. **Temporal Integrity & Anti-Shadow-Fields**: All timestamps require `request.time`, all strings enforce bounded `.size()`, and all writes enforce `keys().hasAll(...) && keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.

## 2. Dirty Dozen Payloads (Adversarial Test Matrix)
1. **Identity Spoofing on Post**: `{ authorId: "other_uid", ... }` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on Profile**: `{ uid, fullName, username, isVerified: true, role: "admin" }` -> `PERMISSION_DENIED` (profile create forbids `isVerified: true` self-grant and unknown `role` key).
3. **Email Spoofing Admin Bypass**: Token with `email: "shahenshahbabu2@gmail.com"` and `email_verified: false` -> `PERMISSION_DENIED`.
4. **PII Blanket Read**: Non-owner authenticated read of `/users/{otherUid}` -> `PERMISSION_DENIED`.
5. **Username Enumeration**: `list` query on `/usernames` -> `PERMISSION_DENIED`.
6. **1MB String Poisoning**: Post `caption` with length `> 2200` or document ID `> 128` chars -> `PERMISSION_DENIED`.
7. **Unbounded Array Injection**: Post `mediaItems` with `11` entries -> `PERMISSION_DENIED`.
8. **Duplicate Like / Spoofed Like Key**: Creating `/posts/{postId}/likes/{otherUid}` as `request.auth.uid` -> `PERMISSION_DENIED`.
9. **Unauthorized Private Account Post Read**: Reading private author's post without a follower record -> `PERMISSION_DENIED`.
10. **Conversation Eavesdropping**: Reading `/conversations/{convId}/messages/{msgId}` when `request.auth.uid` is not in `participantIds` -> `PERMISSION_DENIED`.
11. **Terminal State Tampering**: Updating a `follow_requests` document after `status` is `'accepted'` or `'declined'` -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Creating a post with `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
