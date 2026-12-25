# LiveMarketHub Firestore Security Specification

## 1. Data Invariants
1. User PII (`users/{userId}`) is strictly readable and writable only by the authenticated owner (`request.auth.uid == userId`) or a verified admin.
2. Self-assigned privilege escalation is blocked: users can only create profiles with `role: 'user'`, `accountStatus: 'active'`, `kycStatus: 'unverified'`, and cannot alter `role`, `accountStatus`, or `kycStatus` on update.
3. Double-entry financial ledger records (`ledger/{entryId}`) are strictly append-only (`allow update, delete: if false`) and never mutable by users or admins.
4. Customer real wallet balances (`wallets/{userId}/accounts/{currency}`) are isolated from virtual demo balances (`wallets/{userId}/demoAccounts/{currency}`). Clients cannot arbitrarily credit real balances.
5. Deposit requests (`deposits/{depositId}`) created by clients MUST start in `pending` or `awaiting_provider` status; clients cannot mark deposits `confirmed`.
6. Withdrawal requests (`withdrawals/{withdrawalId}`) created by clients MUST start in `pending_review` status; clients cannot mark withdrawals `completed`.
7. Trading positions (`positions/{positionId}`) validate `mode` (`demo` or `live`) and allow closing only if owned by `request.auth.uid` and not already closed (`status != 'closed'`).
8. All timestamps (`createdAt`, `updatedAt`) are verified strictly against `request.time`.
9. All `list` queries enforce ownership (`resource.data.userId == request.auth.uid || isAdmin()`).
10. Admin audit logs (`adminLogs/{logId}`) are strictly append-only by admins.
11. Email verification (`request.auth.token.email_verified == true`) is required on all write operations and admin email matching.
12. All document IDs match `^[a-zA-Z0-9_\-]+$` and are `<= 128` characters.

## 2. The Dirty Dozen Adversarial Payloads
1. **Self-Role Escalation**: User writes `users/{uid}` with `role: "admin"` -> DENIED.
2. **Shadow Ghost Field**: User writes `users/{uid}` with extra field `isVerified: true` -> DENIED.
3. **Spoofed Admin Email**: Token has `email: "cozenwanjala20@gmail.com"` but `email_verified: false` -> DENIED.
4. **Cross-User PII Read**: User A reads `users/{userB}` -> DENIED.
5. **Fabricated Deposit Confirmation**: User creates `deposits/{id}` with `status: "confirmed"` -> DENIED.
6. **Self-Credited Real Wallet**: User writes `wallets/{uid}/accounts/USD` directly increasing `availableMinor` -> DENIED.
7. **Ledger Mutation**: Admin or User attempts `update` or `delete` on `ledger/{id}` -> DENIED.
8. **Withdrawal Bypass**: User updates `withdrawals/{id}` status from `pending_review` to `completed` -> DENIED.
9. **ID Poisoning**: User creates `positions/{1500_char_string}` -> DENIED.
10. **Forged Timestamp**: User creates `tickets/{id}` with `createdAt` in the past -> DENIED.
11. **Unscoped List Scraping**: User lists `deposits` without `where('userId', '==', uid)` -> DENIED.
12. **Terminal State Re-open**: User updates closed position back to `status: "open"` -> DENIED.
