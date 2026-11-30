# Booking Flows and Responsibilities

This guide describes the implemented Phase 1 booking lifecycle. It complements the scope in [01-feature-spec.md](01-feature-spec.md) (F-BKG-01 to F-BKG-10) and does not change it.

The client-facing booking API is `remote-bookings`. All routes require an authenticated user. The service records immutable booking events, saves a terms-and-policy snapshot at creation, audits writes, and creates an in-app notification for the other party.

## 1. Roles and responsibilities

| Role | Can do | Cannot do |
|---|---|---|
| Customer | Create scheduled, instant, and recurring bookings; view own bookings; propose or decide a modification; cancel an open booking; confirm a completed booking | Book their own listing; see another customer's bookings; accept, decline, start, or complete work for a vendor |
| Vendor owner | View only bookings delivered to a vendor they own; accept, decline, start, complete, cancel, or propose a modification | See a competing vendor's request; confirm completion on the customer's behalf |
| System | Expires an unanswered request when its configured response deadline passes; closes an unconfirmed completed booking after seven days | Invent a response deadline when the category has none; charge, refund, or pay out funds |
| Admin / sales agent | No operational booking action is provided by the booking API | Change a customer/vendor booking state through this API |

Payment is outside the booking lifecycle: a completed booking does not mean the platform collected funds. Phase 1 customers pay vendors directly, or use separately recorded offline/invoice terms where applicable.

## 2. Main lifecycle

```text
Scheduled: customer creates → requested → vendor accepts → confirmed
                                                     → vendor starts → in_progress
                                                     → vendor completes → completed_awaiting
                                                     → customer confirms → closed

Instant:   customer creates → capacity reserved atomically → confirmed
                                                     → vendor starts / completes → closed

Alternatives:
requested → vendor declines → declined
requested or confirmed → either party cancels → cancelled
requested past configured response deadline → expired
completed_awaiting past seven days → closed
```

The backend permits a vendor to complete directly from `confirmed` when an explicit in-progress step is unnecessary. Neither party can cancel an `in_progress` booking through the current client-facing booking API.

## 3. Customer flow

### 3.1 Before creating a booking

1. The customer opens an eligible public service listing.
2. The backend refuses the request if the listing is not bookable or belongs to that same user.
3. The customer chooses one of the supported modes:
   - **Scheduled:** chooses a future time slot; the vendor must respond if the category configures a response deadline.
   - **Instant:** chooses a future slot on a listing with instant booking enabled. The database reserves capacity atomically; if another customer takes the last place first, the request is refused rather than overbooked.
   - **Recurring:** supplies at least two future occurrences and a recurrence rule. Every occurrence is linked to a series; recurring instant bookings are not allowed.

### 3.2 Create and track

1. The client sends `POST /remote-bookings`, with an `Idempotency-Key` for a retry-safe create.
2. The server snapshots the listing terms, price representation, category configuration version, cancellation-policy reference, and configured response deadline. Later listing/category edits do not rewrite that record.
3. The customer sees the booking in `GET /remote-bookings` and can open `GET /remote-bookings/:bookingId` for the state, event history, saved terms, an open change proposal, and any overlapping bookings.
4. The vendor owner receives an in-app booking notification. External push, SMS, or email delivery depends on separately configured notification providers.

### 3.3 Change, cancel, or finish

- Either party can propose changed terms with `POST /remote-bookings/:bookingId/modifications`. Existing terms continue until the other party accepts; they can decline, and the proposer can withdraw.
- A customer can cancel a `requested` or `confirmed` booking. For a recurring series, `cancelSeries: true` cancels later still-open occurrences; otherwise only the selected occurrence is cancelled.
- Once the vendor completes the work, the customer uses `POST /remote-bookings/:bookingId/confirm` to close it. If the customer does nothing for seven days, the server closes it on the next relevant booking read.
- If bookings overlap, the detail response identifies the conflicting booking IDs. Nothing is cancelled automatically. The dedicated conflict-resolution UI/API still belongs to the legacy booking surface and has not yet been folded into `remote-bookings`.

## 4. Vendor flow

1. The vendor owner opens `GET /vendors/:vendorId/remote-bookings`. Ownership is checked; only that vendor's bookings are returned.
2. For a scheduled request, the vendor chooses one outcome:
   - **Accept**: `POST /remote-bookings/:bookingId/accept`, changing `requested` to `confirmed`.
   - **Decline**: `POST /remote-bookings/:bookingId/decline` with a required reason, changing `requested` to `declined`.
   - **Propose a change**: provide revised terms/time; the original booking remains in force until accepted.
3. For a confirmed booking, the vendor starts work with `/start`, then completes it with `/complete`. Completion sets the seven-day customer-confirmation window.
4. The vendor may cancel only a `requested` or `confirmed` booking, with an optional recorded reason. Declining or cancelling a capacity-backed booking releases the reserved capacity.
5. Each state change locks the booking row, validates the current state and actor, writes an event/audit entry, and notifies the other party. Invalid or duplicate state transitions are rejected.

## 5. RFQ-to-booking handoff

Service RFQs follow a related but distinct path. When a quote is accepted, category configuration selects the fulfillment type: `booking`, `work_order`, or `contract`; goods RFQs create purchase orders. A booking created from an accepted RFQ uses the legacy `BookingsService.createFromAcceptedTerms` path so the accepted quote terms remain the immutable source record.

That legacy handoff and `remote-bookings` write into the same booking data model. The client-facing direct-booking flow is still `remote-bookings`; reconciliation work remains to move legacy-only capabilities into it and retire the overlapping public API.

## 6. API reference

| Purpose | Route |
|---|---|
| Create scheduled, instant, or recurring booking | `POST /remote-bookings` |
| Customer booking list | `GET /remote-bookings?state=` |
| Vendor booking inbox | `GET /vendors/:vendorId/remote-bookings?state=` |
| Booking detail, history, terms, modification, conflicts | `GET /remote-bookings/:bookingId` |
| Vendor accept / decline / start / complete | `POST /remote-bookings/:bookingId/accept`, `/decline`, `/start`, `/complete` |
| Customer confirms completion | `POST /remote-bookings/:bookingId/confirm` |
| Customer or vendor cancel | `POST /remote-bookings/:bookingId/cancel` |
| Propose a change | `POST /remote-bookings/:bookingId/modifications` |
| Decide or withdraw a change | `POST /remote-bookings/:bookingId/modifications/:modificationId/accept`, `/decline`, `/withdraw` |

## 7. Current implementation limits

- Deadline transitions are applied when a booking is read; the dedicated scheduler worker is not implemented yet.
- The remote booking surface does not yet include the legacy explicit conflict-resolution or post-completion issue-report actions.
- A post-completion issue still needs trust/case integration.
- Cancellation penalties, refunds, checkout, escrow, vendor payouts, and platform commissions are not part of this Phase 1 booking flow.
- The current web flow uses `remote-bookings` when `VITE_API_BASE_URL` is set; it keeps the local demo only when no API URL is configured.

## Change Log

| Date & time (YYYY-MM-DD HH:MM, local) | Updated by | Change | Reason |
|---|---|---|---|
| 2026-11-30 15:59 | Amit | Added: booking flows and API guide | Document the implemented customer, vendor, system, and RFQ booking journeys and their remaining integration limits. |
