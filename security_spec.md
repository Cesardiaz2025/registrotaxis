# TOLITECNO Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Split Collection Isolation**: `/drivers/{driverId}` contains ONLY public QR verification data (name, plate, internal number, vehicle specs, document expiration dates, verification/disciplinary status, rating aggregates). All sensitive PII (`documentId`, `phone`, `email`, `address`, `birthDate`, `emergencyContact`, exact policy/certificate serial numbers) lives exclusively in `/drivers/{driverId}/private/dossier`.
2. **Orphan Prevention**: Every ride in `/rides/{rideId}` MUST reference an existing `/drivers/{driverId}` document verified via `exists()`.
3. **Admin Authorization**: Admin privileges are verified strictly by `isAdmin()` checking `request.auth != null && request.auth.token.email_verified == true` against either the bootstrapped admin emails (`diazperezcesara@gmail.com`, `info@tolitecno.com`) or existence in `/admins/{request.auth.uid}`. Never trust client-supplied role fields.
4. **Terminal State Locking**: Once a ride reaches `status == 'finalizado'` or `status == 'cancelado'`, non-admins cannot re-open or alter fare/status; rating can only be submitted once if `rating` was unset.
5. **Temporal Integrity**: `createdAt` and `updatedAt` MUST match `request.time` on create/update.
6. **Public Registration & Passenger Safety Flows**:
   - Unauthenticated or authenticated passengers can `get` a driver's public card (`/drivers/{driverId}`) to verify the QR sticker, and `list` public driver records (bounded queries) for plate/code lookup.
   - Public passengers CANNOT read `/drivers/{driverId}/private/dossier` or `/admins/{uid}`.
   - Submitting a new driver registration enforces strict schema keys, bounded lengths, server timestamps, and defaults `verificationStatus` to `'pendiente'` (unless created by an admin).
   - Starting a ride verifies the driver exists, enforces `status == 'en_curso'`, bounded coordinates and strings, and allows updating only allowed live/completion/rating fields.
7. **Array Guarding**: `ratingTags` is strictly bounded to `<= 6` items with element 0 checked as `string`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Admin Escalation**: Creating `/admins/{uid}` as a non-admin user.
2. **PII Leak Attempt**: Reading `/drivers/DRV-001/private/dossier` as an unauthenticated passenger or non-owner user.
3. **Shadow Field Injection on Driver**: Creating `/drivers/DRV-999` with extra field `isAdmin: true`.
4. **Status Forgery on Public Registration**: Non-admin creating `/drivers/DRV-888` with `verificationStatus: 'verificado'`.
5. **Invalid ID Poisoning**: Creating `/drivers/bad$id!with*symbols` or >128 char document ID.
6. **Oversized String DoW**: Creating `/rides/RIDE-1` with `ratingComment` > 400 characters.
7. **Fake Timestamp**: Creating `/rides/RIDE-2` with client-forged `createdAt` != `request.time`.
8. **Orphan Ride**: Creating `/rides/RIDE-3` with `driverId: 'NON_EXISTENT_DRIVER'`.
9. **Rating Out of Range**: Updating `/rides/RIDE-1` with `rating: 99` or `rating: 0`.
10. **Unbounded Tag Array**: Updating `/rides/RIDE-1` with 20 elements in `ratingTags`.
11. **Terminal State Reopen**: Non-admin updating a `status: 'finalizado'` ride back to `'en_curso'`.
12. **Admin Email Spoofing**: Request claiming admin email with `email_verified: false`.
