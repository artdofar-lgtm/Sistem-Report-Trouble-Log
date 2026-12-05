# Security Specification — MesinTrack CMMS

## 1. Data Invariants

1. **Role Isolation (Strict Financial Confidentiality)**: Documents in `/repairCosts/{reportId}` store spare part costs, technician fees, and external vendor charges. Only verified users whose role is `manajemen` (or bootstrapped admin `artdofar@gmail.com` with `email_verified == true`) may read, list, create, update, or delete `/repairCosts`. Operators and technicians are strictly denied at the Firestore rules layer.
2. **No Self-Assigned Privileges**: When a new non-admin user registers their profile at `/users/{userId}`, `role` MUST be `"operator"`. Non-management users cannot elevate their own `role` during `create` or `update`.
3. **PII Isolation**: Operational profiles at `/users/{userId}` contain zero PII (no email, phone, or address). Email addresses are isolated in `/users/{userId}/private/contact`, readable only by the owner (`request.auth.uid == userId`) or `manajemen`.
4. **Relational Integrity**: Every `/troubleReports/{reportId}` and `/preventiveSchedules/{scheduleId}` must reference an existing machine in `/machines/{machineId}` (`exists()`). Every `/repairCosts/{reportId}` must reference an existing trouble report in `/troubleReports/{reportId}`.
5. **Identity & Temporal Integrity**: `reportedByUid`, `createdByUid`, `recordedByUid`, and `createdAt` must match `request.auth.uid` and `request.time` upon creation, and remain strictly immutable on update. Every `update` requires `updatedAt == request.time`.
6. **Terminal State Locking**: Once a trouble report reaches `status == "selesai"` or a preventive schedule reaches `status == "selesai"`, non-management users are blocked from modifying it further.
7. **Action-Based Updates & No Shadow Fields**: Every write runs through its `isValid[Entity]()` blueprint enforcing strict `hasAll`/`hasOnly` keys, string `.size()` bounds, numeric bounds, and `affectedKeys().hasOnly(...)` per action branch.

## 2. Adversarial Test Payloads ("Dirty Dozen")

1. **Operator reads confidential repair costs** (`GET /repairCosts/rep_001` as `operator`) -> `PERMISSION_DENIED`.
2. **Technician lists confidential repair costs** (`LIST /repairCosts` as `teknisi`) -> `PERMISSION_DENIED`.
3. **Self-privilege escalation on registration** (`CREATE /users/uid_op` with `role: "manajemen"`) -> `PERMISSION_DENIED`.
4. **Self-privilege escalation on profile update** (`UPDATE /users/uid_op` changing `role` to `"manajemen"`) -> `PERMISSION_DENIED`.
5. **PII cross-user read** (`GET /users/uid_other/private/contact` as `operator`) -> `PERMISSION_DENIED`.
6. **Unverified email admin spoofing** (`GET /repairCosts/rep_001` with `email: "artdofar@gmail.com", email_verified: false`) -> `PERMISSION_DENIED`.
7. **Shadow field injection on trouble report** (`CREATE /troubleReports/rep_999` adding ghost key `isApproved: true`) -> `PERMISSION_DENIED`.
8. **Orphaned trouble report for nonexistent machine** (`CREATE /troubleReports/rep_998` with `machineId: "fake_machine"`) -> `PERMISSION_DENIED`.
9. **Identity spoofing on trouble report** (`CREATE /troubleReports/rep_997` with `reportedByUid: "another_uid"`) -> `PERMISSION_DENIED`.
10. **Terminal state tampering** (`UPDATE /troubleReports/rep_done` by `teknisi` when `existing().status == "selesai"`) -> `PERMISSION_DENIED`.
11. **ID poisoning / oversized document ID** (`CREATE /troubleReports/<1500_char_id>` or invalid chars `rep/bad!`) -> `PERMISSION_DENIED`.
12. **Tampered totalCost math in repairCosts** (`CREATE /repairCosts/rep_001` with `sparePartCost: 100000, technicianFee: 50000, externalVendorFee: 0, totalCost: 1`) -> `PERMISSION_DENIED`.
