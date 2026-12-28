# O0 findings: orders, payments and cart, reproduced

2026-12-27, branch `plan-o/o0` (same code as `main`), local Supabase (76 migrations) and the real API with
`PAYMENTS_MODE=sandbox`. Plan: [`docs/plan-orders.md`](../../../plan-orders.md).

Run it again from `backend/`: `uv run python ../docs/status/evidence/o0/reproduce.py`. It makes its own users and
deletes them afterwards. Full output: [`output.txt`](output.txt). **19 of 19 confirmed.**

| # | Confirmed problem | Fixed in |
|---|---|---|
| F01 | An order holds no delivery address or contact phone | O1 |
| F02 | No order number; a deleted listing leaves an unnamed line in old orders | O1 |
| F03 | The buyer chooses the delivery charge (999999 accepted on a 100 item) | O1 |
| F04 | Quantity 0 answers 422 but leaves an order with no items | O1 |
| F05 | A failed two-seller checkout still creates orders; two tries left 4 | O1 |
| F06 | After dispatch the buyer has no action | O2 |
| F07 | A failed delivery or return cannot be recorded | O4 |
| F08 | Two orders can both be accepted for the last unit | O2 |
| F09 | The order that is then short is stuck in `ready` for both sides | O2 |
| F10 | A cash order completes with the cash never recorded | O2 |
| F11 | Cash can be marked received before the order is accepted | O2 |
| F12 | A failed cash collection leaves no way forward | O2, O4 |
| F13 | The seller is told about an online order before it is paid | O3 |
| F14 | An unfinished online payment locks the method | O3 |
| F15 | The seller is not told when the buyer pays | O3 |
| F16 | Nobody can give a reason for cancel or reject | O2 |
| F17 | A settled dispute can be opened again, with no limit or window | O2 |
| F18 | An order expires only when someone reads it | O2 |
| F19 | No server cart, return request or refund record | O4, O5 |

**From reading the code only** (they are app behaviour, not reachable through the API): the quantity control has no
upper limit, and the cart does not flag a sold-out or removed item before checkout. O5.

## Scheduled jobs

`pg_cron` 1.6.4 is available on the local stack and listed as available on the hosted project (not installed
there). Locally, a job scheduled every 2 seconds ran 3 times with status `succeeded`; the extension was then dropped.

## Baseline before O1

- pgTAP: 1945 of 1946 pass. The failure is `20261022080000_ai_advisory` test 112, which counts
  `consultation_assessed` notifications across the whole database; the local demo data already holds 3. A test
  isolation fault for `zl-db`, not an order problem.
- Reality gate (strict and count ratchets): passed.
- Not run: backend, Jest and type checks (O0 changes no product code).

## Local data

The stack still holds the job-fair demo data (15 users, 20 orders, 16 listings, unchanged by this phase). A data
backup taken before O0 is at `D:\FYP\ZaraiLink-Video\seed\backup_before_plan_o.sql`, outside the repository.
