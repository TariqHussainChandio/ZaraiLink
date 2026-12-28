# ZaraiLink function index

Generated from the source by a script (Python `ast` for the backend, a pattern scan for the app's exports). Every row is `line · name · kind`; backend route handlers show their HTTP method and path. Read [CODE-MAP.md](CODE-MAP.md) for the feature map and [VIVA-GUIDE.md](VIVA-GUIDE.md) for how it all works.


## Backend (FastAPI, `backend/app/`)


### [backend/app/admin/repository.py](../backend/app/admin/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 18 | `fetch_role_counts` | async def |  | Reads every profile's role, for the per-role user counts. |
| 25 | `count_listings` | async def |  | Counts all listings. |
| 32 | `count_orders` | async def |  | Counts all orders. |
| 39 | `fetch_all_profiles` | async def |  | Lists profiles, optionally filtered by role and account status. |
| 55 | `fetch_profile_role` | async def |  | Returns one profile's role, or None if it does not exist. |
| 63 | `set_profile_suspended` | async def |  | Sets or clears a profile's suspension. |
| 69 | `update_profile_role` | async def |  | Changes a profile's role. |
| 75 | `fetch_reports` | async def |  | Lists abuse reports with their reporter, optionally by status. |
| 85 | `resolve_report` | async def |  | Marks a report resolved or dismissed, with who did it and their notes. |
| 103 | `fetch_audit_logs` | async def |  | Lists audit-log rows with their actor, newest first, with optional filters. |
| 120 | `fetch_audit_event_names` | async def |  | Reads the SRDS section 51 audit event names and labels. |
| 129 | `fetch_queue_counts` | async def |  | Reads the admin's queue counts from one database function. |
| 144 | `fetch_required_documents` | async def |  | Lists every required-document entry. |
| 151 | `create_required_document` | async def |  | Creates a required-document entry. |
| 163 | `update_required_document` | async def |  | Updates a required-document entry. |
| 182 | `_fetch_all_since` | async def |  | Reads all rows of a table created since a time, page by page. |
| 201 | `fetch_disease_cases_since` | async def |  | Reads the disease scans since a time, with their confidence scores. |
| 206 | `fetch_ai_referrals_since` | async def |  | Reads consultations referred from an AI result since a time. |
| 212 | `fetch_disease_knowledge` | async def |  | Lists every disease knowledge entry. |
| 219 | `fetch_disease_knowledge_entry` | async def |  | Reads one disease knowledge entry, or None. |
| 227 | `update_disease_knowledge` | async def |  | Updates one disease knowledge entry and returns it. |
| 236 | `review_disease_knowledge_urdu` | async def |  | Marks one entry's Urdu advice reviewed and returns the entry. |

### [backend/app/admin/router.py](../backend/app/admin/router.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 41 | `get_platform_stats` | async def | GET /stats | Returns the platform totals for the dashboard. |
| 46 | `get_admin_queues` | async def | GET /queues | The moderation queue counts for the dashboard (SRDS §14). A read, so no audit row. |
| 53 | `list_users` | async def | GET /users | Lists users, optionally by role and account status, a page at a time. |
| 64 | `suspend_user` | async def | PATCH /users/{profile_id}/suspend | Suspends or reactivates a user (audited, BR-15). |
| 72 | `change_user_role` | async def | PATCH /users/{profile_id}/role | Changes a user's role (audited, BR-15). |
| 80 | `decide_dealer_application` | async def | PATCH /users/{profile_id}/account-status | Approves or rejects a dealer application (audited, BR-15). |
| 87 | `list_dealer_applications` | async def | GET /dealer-applications | The dealer queue (SRDS §12): submitted applications waiting for a decision, oldest first, by default. Crop names |
| 100 | `get_dealer_application` | async def | GET /dealer-applications/{dealer_id} | Returns one dealer application. |
| 107 | `get_dealer_document_url` | async def | GET /dealer-applications/{dealer_id}/documents/{document_id}/url | A ten-minute link to one of the dealer's documents, so the admin inspects it before deciding (SRDS §12). |
| 117 | `list_required_documents` | async def | GET /required-documents | Lists every required-document entry, English and Urdu raw: the source of the admin's bilingual edit form (D21), so it never follows the request language. |
| 123 | `create_required_document` | async def | POST /required-documents | Creates a required-document entry (audited, BR-15). |
| 131 | `update_required_document` | async def | PATCH /required-documents/{document_id} | Updates or retires a required-document entry (audited, BR-15). |
| 139 | `list_reports` | async def | GET /reports | Lists abuse reports, optionally by status. |
| 147 | `resolve_report` | async def | PATCH /reports/{report_id}/resolve | Resolves a report (audited, BR-15). |
| 155 | `dismiss_report` | async def | PATCH /reports/{report_id}/dismiss | Dismisses a report (audited, BR-15). |
| 162 | `list_audit_logs` | async def | GET /audit-logs | The audit log, newest first, each row with its §51 label (BR-15). `action` filters by one event name. |
| 174 | `list_audit_events` | async def | GET /audit-events | The SRDS §51 audit event names with their labels, for the audit screen's filter. Reference data, so no paging. |
| 181 | `list_all_orders` | async def | GET /orders | Lists every order on the platform, optionally by status. |
| 190 | `get_ai_activity` | async def | GET /ai-activity | Scans, failures, low-confidence results and expert referrals over the last 30 days (SRDS §37). Counts only. |
| 196 | `list_disease_knowledge` | async def | GET /disease-knowledge | The advisory text per model class, English and Urdu raw with a review state each (SRDS §37, D21). One row per |
| 204 | `get_disease_knowledge` | async def | GET /disease-knowledge/{class_label} | Returns one disease knowledge entry. |
| 209 | `update_disease_knowledge` | async def | PATCH /disease-knowledge/{class_label} | Edits the text in either language; an edited language that was reviewed goes back to pending review, the other |
| 218 | `review_disease_knowledge` | async def | POST /disease-knowledge/{class_label}/review | Signs the English text off as reviewed by this admin. Audited as AI Configuration Changed (BR-15). |
| 224 | `review_disease_knowledge_urdu` | async def | POST /disease-knowledge/{class_label}/review-urdu | Signs the Urdu advice off, on its own (D21, BR-13); 409 while there is no Urdu advisory. Audited as AI |

### [backend/app/admin/schemas.py](../backend/app/admin/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 18 | `Profile` | class |  | A user profile as the admin sees it. |
| 39 | `PlatformStats` | class |  | Platform totals for the dashboard. |
| 47 | `SuspendUserRequest` | class |  | Body to suspend or reactivate a user. |
| 52 | `UpdateUserRoleRequest` | class |  | Body to change a user's role (never to admin). |
| 57 | `ReporterRef` | class |  | The person who filed a report. |
| 63 | `Report` | class |  | An abuse report. |
| 77 | `ReportWithReporter` | class |  | A report with its reporter. |
| 82 | `ResolveReportRequest` | class |  | Body to resolve or dismiss a report, with optional notes. |
| 87 | `ActorRef` | class |  | The person who did an audited action. |
| 99 | `AuditEventNameEntry` | class |  | One audit event name and the label the audit screen shows for it (SRDS §51). |
| 107 | `AuditLogEntryWithActor` | class |  | One audit-log row with its actor and readable label. |
| 122 | `AdminQueues` | class |  | What waits for the admin (SRDS §14), from admin_queue_counts(): submitted dealer and expert applications, open or |
| 133 | `DecideAccountRequest` | class |  | An admin's decision on a pending dealer (SRDS §8, §12). A rejection carries the reason the applicant will read |
| 142 | `DecideAccountRequest._rejection_has_reason` | def |  | Refuses a rejection without a reason of at least 10 characters. |
| 148 | `AdminRequiredDocument` | class |  | A required-document entry as the admin edits it: the English and the Urdu text side by side, raw (D21). The |
| 157 | `_blank_is_none` | def |  | An empty or all-space Urdu value means "not translated": the admin cleared the field, and the reads then fall |
| 163 | `_at_least_two_letters` | def |  |  |
| 184 | `RequiredDocumentInput` | class |  | A new document applicants of a role are asked for (SRDS §7: configurable). `code` is a stable machine name. |
| 197 | `RequiredDocumentUpdate` | class |  | A change to one entry. It is never deleted, only retired (`active: false`): sent documents point at it. |
| 213 | `AiActivityDay` | class |  | One UTC day of the activity window. |
| 223 | `AiActivity` | class |  | The AI module at a glance for the last `window_days` days (SRDS §37). Counts only; no image, no farmer. |
| 243 | `DiseaseKnowledgeEntry` | class |  | One disease knowledge entry with both languages raw, each with its own review state (D21, BR-13). The Urdu text |
| 275 | `DiseaseKnowledgeUpdate` | class |  | An admin's edit of one entry. class_label is the model's own label and is_healthy follows from it, so neither |
| 297 | `DiseaseKnowledgeUpdate._no_blank_text` | def |  | Refuses blank text and blank list lines, in either language. |

### [backend/app/admin/service.py](../backend/app/admin/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 17 | `fetch_platform_stats` | async def |  | Counts users by role, listings and orders for the dashboard. |
| 36 | `fetch_all_profiles` | async def |  | Lists user profiles, optionally filtered. |
| 43 | `set_profile_suspended` | async def |  | Suspends or reactivates a user; the admin cannot suspend themselves. |
| 53 | `update_user_role` | async def |  | Changes a user's role; the admin's own role cannot change. |
| 66 | `decide_dealer_application` | async def |  | A dealer's application from User Management. Experts are decided from their verification route, which shows |
| 84 | `fetch_reports` | async def |  | Lists abuse reports. |
| 89 | `resolve_report` | async def |  | Marks a report resolved by this admin. |
| 95 | `dismiss_report` | async def |  | Marks a report dismissed by this admin. |
| 101 | `fetch_audit_logs` | async def |  | Lists audit-log rows with a readable label for each action. |
| 116 | `fetch_audit_event_names` | async def |  | Returns the audit event names and labels. |
| 120 | `fetch_queue_counts` | async def |  | The dashboard's moderation queues (SRDS §14), counted by admin_queue_counts() in one call. The function checks |
| 127 | `fetch_all_orders` | async def |  | Lists every order, through the orders module. |
| 137 | `fetch_dealer_applications` | async def |  | Lists dealer applications, through the dealer module, with the reference names (crops) in the admin's language (D21). A display read only: no admin edit form is filled from it. |
| 142 | `fetch_dealer_application` | async def |  | Returns one dealer application, through the dealer module, in the admin's language (D21). |
| 147 | `dealer_document_url` | async def |  | Returns a short-lived signed link to one dealer document. |
| 155 | `fetch_required_documents` | async def |  | Lists every required-document entry. |
| 160 | `create_required_document` | async def |  | Creates a required-document entry. |
| 165 | `update_required_document` | async def |  | Updates a required-document entry; an empty change is refused. |
| 180 | `_best_confidence` | def |  | The highest confidence score of a scan, or None if it has none. |
| 186 | `fetch_ai_activity` | async def |  | Counts scans, failures, low-confidence results and referrals per day. |
| 237 | `_utc_day` | def |  | The UTC date (YYYY-MM-DD) of a timestamp. |
| 247 | `fetch_disease_knowledge` | async def |  | Lists every disease knowledge entry. |
| 252 | `fetch_disease_knowledge_entry` | async def |  | Returns one disease knowledge entry, or a 404. |
| 266 | `_changed` | def |  | The fields of `names` whose new value differs from the stored one. |
| 271 | `update_disease_knowledge` | async def |  | Saves an edit; reviewed text that changes goes back to pending review, per language. |
| 288 | `review_disease_knowledge` | async def |  | Marks an entry as reviewed by this admin, with the time. |
| 298 | `review_disease_knowledge_urdu` | async def |  | Signs off the Urdu advice of an entry (D21, BR-13), separately from the English: until then the farmer's Urdu |

### [backend/app/ai/engine.py](../backend/app/ai/engine.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 13 | `ModelUnavailableError` | class |  | Raised when `model.pth` is still the placeholder, otherwise fails to load, or torch/ |
| 19 | `DiseaseClassifier` | class |  | torch/torchvision/PIL are imported lazily inside `_load()`, not at module scope — so this |
| 28 | `DiseaseClassifier.__init__` | def |  |  |
| 34 | `DiseaseClassifier._load` | def |  | Builds MobileNetV2 with our class count and loads the saved weights; logs and keeps the error on failure. |
| 60 | `DiseaseClassifier.available` | def |  | True when the model loaded and can predict. |
| 64 | `DiseaseClassifier.predict` | def |  | Resizes and normalises the photo, runs the model, and returns (class label, confidence). |
| 110 | `load_classifier` | def |  | Creates the classifier on first use and reuses it after that. |
| 122 | `get_classifier` | def |  | Returns the shared classifier (loading it if needed). |

### [backend/app/ai/repository.py](../backend/app/ai/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 18 | `get_disease_case` | async def |  | Gets one disease case by id (service role; the service checks ownership). |
| 27 | `create_case` | async def |  | Inserts a new disease case for the user's uploaded photo. |
| 37 | `create_signed_url` | async def |  | Mints a time-limited URL for display — the bucket is private (security fix C2), so this |
| 47 | `download_case_image` | async def |  | Fetches the case photo's bytes for inference through the Storage API — replaces the old |
| 58 | `insert_prediction` | async def |  | Stores one model prediction for a case. |
| 84 | `set_case_status` | async def |  | Records the case's processing state. |
| 98 | `get_knowledge` | async def |  | The reviewed advisory text for one model class (service role holds select on disease_knowledge). |
| 117 | `get_case_with_prediction_as_user` | async def |  | Gets a case with crop and predictions, as the caller (RLS decides access). |
| 126 | `list_knowledge_as_user` | async def |  | Lists every disease knowledge row, sorted by crop and disease. |

### [backend/app/ai/router.py](../backend/app/ai/router.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 25 | `list_supported_crops` | async def | GET /crops | Any signed-in user may read the list (it is reference data); the dependency only keeps it off the open internet. |
| 33 | `create_case` | async def | POST /cases | D11: the AI advisory is a farmer tool, so creating a case and running the model are farmer-only. The database's insert policy says the same (caller_role() = 'farmer'), but the backend writes with the service role, so the API must enforce it itself. |
| 44 | `get_case` | async def | GET /cases/{disease_case_id} | Any signed-in user may ask; row-level security answers. The owner, an admin, or the expert assigned through a consultation sees the case (BR-13: the result routes to an expert); everyone else gets the same 404 as a missing id. |
| 57 | `predict_disease` | async def | POST /predict | POST /predict: runs the model on a case photo (farmers only, 10 per minute). slowapi needs the parameter named `request`, so the report language (D21) is read from it directly rather than through a second `Depends`. |
| 69 | `list_knowledge` | async def | GET /knowledge | The advisory text per model class (SRDS §34-§35); reference content any signed-in user may read. |

### [backend/app/ai/schemas.py](../backend/app/ai/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 16 | `DiseaseKnowledge` | class |  | One row of `disease_knowledge`: the advisory text for one model class (SRDS §34-§35). |
| 32 | `DiseaseReport` | class |  | The AI report contract (plan A6): what the farmer and the assigned expert see for one prediction. |
| 57 | `SupportedCrop` | class |  | A crop the model can check: a key for the app and a display name. |
| 63 | `SupportedCropsResponse` | class |  | The list of supported crops. |
| 68 | `PredictRequest` | class |  | Body for running the model on a case. |
| 74 | `PredictionRecord` | class |  | A stored `disease_predictions` row, kept as history. |
| 92 | `PredictResponse` | class |  | The stored prediction plus the full AI report. |
| 104 | `CreateCaseRequest` | class |  | Security fix C2 (SSRF): the client used to hand the backend an arbitrary `image_url` that predict() fetched server-side. It now hands only a path inside the disease-images bucket, shaped exactly like the frontend's own upload path (`<uploader-id>/<timestamp>-< |
| 110 | `CropRef` | class |  | A crop's id and name, embedded in a case. |
| 116 | `DiseaseCaseResponse` | class |  | A disease case as the API returns it, with a signed photo link. |
| 128 | `DiseaseCaseWithPredictionResponse` | class |  | A case with its crop, latest prediction, status and AI report. |

### [backend/app/ai/service.py](../backend/app/ai/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 89 | `_crop_of_class` | def |  | Turns a model class like "Corn_(maize)___Common_rust" into a crop key and display name. |
| 95 | `supported_crops` | def |  | The crops the model knows, as `{key, name}` sorted by name (the scan screen's only crop choices). |
| 101 | `_label` | def |  | The farmer-facing name, "Crop — Disease", built from the knowledge row rather than parsed from the raw label. |
| 106 | `_match_key` | def |  | Letters and digits only, lower case. |
| 117 | `_index_knowledge` | def |  | Indexes knowledge rows by their class label and by crop + disease, for lookup. |
| 126 | `_fallback_names` | def |  | Splits a raw model label into crop and disease names. |
| 132 | `_localized_knowledge` | def |  | A `disease_knowledge` row with its English text fields replaced by the Urdu ones the request may use (D21). |
| 180 | `build_report` | def |  | The AI report (schemas.DiseaseReport) for one stored prediction and its knowledge row, if any. |
| 240 | `_assert_owner` | def |  | Returns the case only if the caller owns it; otherwise a 404. |
| 250 | `create_case` | async def |  | Creates a case for a photo in the caller's own storage folder and returns it with a signed link. |
| 260 | `_is_missing_object` | def |  | True when storage says the object is not there. |
| 268 | `_with_signed_url` | async def |  | Replaces the stored storage_path with a freshly minted signed URL before the response |
| 292 | `fetch_case_report` | async def |  | The case, a signed link to its photo, its latest prediction and the AI report, read as the caller. |
| 318 | `get_case_for_user` | async def |  | Gets a case and its report for the caller, or a 404. |
| 326 | `list_knowledge` | async def |  | Lists the disease knowledge rows the caller may read, text in the request's language (D21; same shape). |
| 331 | `_fail` | async def |  | Records the failure on the case before the error goes back, so a case never stays `pending` after a run. |
| 337 | `_crop_mismatch_advisory` | def |  | The D16 sentence naming the crop the photo looks like, in the request's language. The Urdu name is the |
| 346 | `predict` | async def |  | Runs the model on the case photo. `chosen_crop` is a `supported_crops()` key the farmer picked; when the model |

### [backend/app/auth/dependencies.py](../backend/app/auth/dependencies.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 27 | `AuthenticatedUser` | class |  | The signed-in caller: id, email, role, account status and the access token. |
| 37 | `_ProfileState` | class |  | The role, suspension and approval status read from the caller's profile row. |
| 52 | `forget_profile` | def |  | Drops a user's cached profile state after an admin decision about them (suspension, role, approval), so their |
| 60 | `get_bearer_token` | async def |  | Takes the token out of the "Authorization: Bearer ..." header, or returns 401. |
| 74 | `_fetch_profile_state` | async def |  | Reads the caller's role, suspension and account status from the profiles table. |
| 96 | `_authenticate` | async def |  | Authorization: Bearer <supabase_access_token> |
| 155 | `get_current_user` | async def |  | The signed-in caller, refused (403 `account_not_approved`) while a dealer or expert is not approved: until then |
| 164 | `get_optional_user` | async def |  | The caller on a public route: None when anonymous. A token that is sent must be valid (401 otherwise); an account |
| 178 | `get_current_user_any_status` | async def |  | The signed-in caller whatever their approval status. Only for what a pending or rejected dealer or expert still |
| 198 | `require_role` | def |  | Builds a dependency that lets only the given roles (and approved accounts) through. |
| 209 | `require_role_any_status` | def |  | `require_role` without the approval check, for the routes a pending dealer or expert needs to apply. |

### [backend/app/auth/jwt_verifier.py](../backend/app/auth/jwt_verifier.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 35 | `JWKSUnavailableError` | class |  | The JWKS endpoint could not be reached or returned no usable key — a Supabase-side outage |
| 41 | `TokenVerificationError` | class |  | The token itself is invalid: bad signature, expired, wrong audience/issuer, or an |
| 49 | `VerifiedClaims` | class |  | The claims the app uses from a verified token: user id, email and sign-in time. |
| 58 | `_signed_in_at` | def |  | Returns the latest sign-in time from the token's `amr` list, or None. |
| 66 | `_get_jwk_client` | def |  | Returns the shared client that fetches Supabase's public signing keys (JWKS). |
| 76 | `verify_access_token` | def |  | Verifies a Supabase-issued access token locally: signature (against the JWKS-published |

### [backend/app/common/account_status.py](../backend/app/common/account_status.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 15 | `decide` | async def |  | Decides a pending dealer or expert application (SRDS §8, §11, §12) through the database's one decision path, |

### [backend/app/common/analytics/repository.py](../backend/app/common/analytics/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 7 | `fetch_own_listings` | async def |  | The caller's listings as id + status: ids feed the view counts, statuses feed the dashboard's active count. |
| 21 | `fetch_all_profiles_summary` | async def |  | Reads every profile's role and join date (row-level security limits it to an admin). |
| 28 | `fetch_all_listings_status` | async def |  | Reads the status of every listing. |
| 35 | `fetch_all_orders_summary` | async def |  | Reads the status, total and date of every order. |
| 42 | `fetch_all_payments_summary` | async def |  | Reads the status and amount of every payment. |
| 49 | `fetch_all_reports_status` | async def |  | Reads the status of every report. |
| 56 | `fetch_all_experts_status` | async def |  | Reads the verification status of every expert. |
| 63 | `fetch_all_consultations_status` | async def |  | Reads the status of every consultation. |

### [backend/app/common/analytics/router.py](../backend/app/common/analytics/router.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 14 | `get_farmer_analytics` | async def | GET /farmer | Returns the farmer dashboard numbers (farmers only). |
| 20 | `get_dealer_analytics` | async def | GET /dealer | Returns the dealer dashboard numbers (dealers only). |
| 26 | `get_expert_analytics` | async def | GET /expert | Returns the expert dashboard numbers (experts only). |
| 32 | `get_admin_analytics` | async def | GET /admin | Returns the admin dashboard numbers (admins only). |

### [backend/app/common/analytics/schemas.py](../backend/app/common/analytics/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 7 | `MonthlyPoint` | class |  | One point of a monthly chart: the month and its value. |
| 13 | `PopularProduct` | class |  | A listing in the best-sellers list, with units sold. |
| 21 | `FarmerAnalytics` | class |  | The numbers on the farmer dashboard. |
| 36 | `DealerAnalytics` | class |  | The numbers on the dealer dashboard. |
| 50 | `ExpertAnalytics` | class |  | The numbers on the expert dashboard. |
| 59 | `AdminAnalytics` | class |  | The numbers on the admin dashboard. |

### [backend/app/common/analytics/service.py](../backend/app/common/analytics/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 17 | `_month_key` | def |  | Turns an ISO date into its year-month key. |
| 21 | `_group_by_month` | def |  | Buckets ISO timestamps by month, sorted ascending, capped to the most recent 6 months. |
| 30 | `_accumulate_product_stats` | def |  | Units/revenue per listing from an order's line items, keyed by listing id. |
| 51 | `_top_products` | def |  | Returns the best-selling products, most units first. |
| 56 | `_count_active` | def |  | Counts the listings that are active. |
| 60 | `_count_pending` | def |  | Orders the seller still has to act on (the dashboard's "Pending Orders"). |
| 65 | `_count_ready` | def |  | Orders packed and waiting for the seller to dispatch them (D5, A4), when the stock leaves. |
| 71 | `fetch_farmer_analytics` | async def |  | Builds the farmer dashboard: listing views, listings, orders and sales. |
| 111 | `fetch_dealer_analytics` | async def |  | Builds the dealer dashboard: sales, orders, listings and stock figures. |
| 149 | `fetch_expert_analytics` | async def |  | Builds the expert dashboard from their consultations and reviews. |
| 168 | `fetch_admin_analytics` | async def |  | Builds the admin dashboard: users, listings, orders, payments, reports and experts. |

### [backend/app/common/application_documents.py](../backend/app/common/application_documents.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 37 | `Kind` | class |  | Where one role's application documents live: table, owner column and Storage bucket. |
| 49 | `localize_document` | def |  | One document row with its required document's label in the request language (D21). |
| 65 | `list_documents` | async def |  | Lists the documents attached to one application, labelled in the request language. |
| 79 | `register` | async def |  | Records an uploaded document after checking it is in the owner's own folder; the answer is labelled in the request language like the list. |
| 121 | `remove` | async def |  | Deletes a document row and its file from Storage. |
| 151 | `signed_url` | async def |  | A short-lived link to one document of one applicant, for an admin. The path is looked up here from the |

### [backend/app/common/consultations/repository.py](../backend/app/common/consultations/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 31 | `_flatten_expert` | def |  | Collapses the two-hop `expert: {profile: {...}}` embed (see CONSULTATION_SELECT's |
| 42 | `create_request` | async def |  | Inserts a new consultation request for the user. |
| 52 | `update_images` | async def |  | Saves the list of photo paths on a consultation. |
| 58 | `fetch_for_user` | async def |  | Lists the consultations the user asked for. |
| 73 | `fetch_for_expert` | async def |  | Lists the consultations assigned to an expert. |
| 88 | `get_by_id` | async def |  | Reads one consultation with its related rows, or None. |
| 98 | `update_status` | async def |  | Sets a consultation's status. |
| 104 | `fetch_messages` | async def |  | Lists the messages of a consultation. |
| 118 | `send_message` | async def |  | Inserts a message (text, photos or a recommended listing) into a consultation. |
| 152 | `create_assessment` | async def |  | Inserts an expert assessment for a consultation. |
| 165 | `fetch_assessments` | async def |  | Lists the expert assessments of a consultation. |
| 184 | `fetch_for_admin` | async def |  | Lists consultations for the admin, optionally by status and age. |
| 196 | `moderate` | async def |  | Changes a consultation's status as an admin moderation, with its reason. |

### [backend/app/common/consultations/router.py](../backend/app/common/consultations/router.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 30 | `create_request` | async def | POST  | Only a farmer asks an expert (D20, 2026-11-22): buyers and dealers have no expert advisory. The database refuses the same insert for anyone else (consultations_insert_requester), so a call that skips this API is refused too. |
| 49 | `list_for_user` | async def | GET /mine | Lists the signed-in user's own consultation requests. |
| 57 | `list_for_expert` | async def | GET /assigned | Lists the consultations assigned to the signed-in expert. |
| 65 | `get_consultation` | async def | GET /{consultation_id} | Returns one consultation by id, with its AI case report. |
| 75 | `update_images` | async def | PATCH /{consultation_id}/images | Replaces the photo list of a consultation. |
| 85 | `update_status` | async def | PATCH /{consultation_id}/status | Moves a consultation to a new status. |
| 95 | `list_messages` | async def | GET /{consultation_id}/messages | Lists the messages of a consultation. |
| 105 | `send_message` | async def | POST /{consultation_id}/messages | Sends a message in a consultation. |
| 117 | `list_assessments` | async def | GET /{consultation_id}/assessments | Lists the expert assessments of a consultation. |
| 126 | `create_assessment` | async def | POST /{consultation_id}/assessments | Adds an expert assessment to a consultation. |
| 147 | `admin_list` | async def | GET  | Admin: lists consultations, filtered by status and age. |
| 160 | `admin_get` | async def | GET /{consultation_id} | Admin: returns one consultation, its AI report in the request language like the user's own read (D21). |
| 170 | `admin_moderate` | async def | PATCH /{consultation_id}/moderate | Admin: closes or cancels a consultation, with a reason. |

### [backend/app/common/consultations/schemas.py](../backend/app/common/consultations/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 16 | `ConsultationProfileRef` | class |  | A short profile (id, name, avatar) shown with a consultation. |
| 23 | `CropRef` | class |  | A short crop reference (id and name). |
| 29 | `ConsultationListingRef` | class |  | A short listing reference that an expert can recommend. |
| 37 | `Consultation` | class |  | One consultation row as stored. |
| 58 | `ConsultationWithRelations` | class |  | A consultation with its requester, expert and crop attached. |
| 64 | `AiCaseSummary` | class |  | The AI result attached to a consultation (SRDS §34-§35). Advisory only (BR-13): the expert's own answer is a |
| 74 | `ConsultationDetail` | class |  | A single consultation with its AI case report attached. |
| 81 | `CreateConsultationRequest` | class |  | Body for asking an expert for a consultation. |
| 94 | `UpdateImagesRequest` | class |  | Body for replacing a consultation's photo list. |
| 99 | `UpdateStatusRequest` | class |  | Body for moving a consultation to a new status. |
| 104 | `ConsultationMessage` | class |  | One message in a consultation thread. |
| 115 | `ConsultationMessageWithListing` | class |  | A message with its recommended listing attached. |
| 120 | `SendConsultationMessageRequest` | class |  | Body for sending a consultation message. |
| 131 | `ConsultationAssessment` | class |  | The Expert Assessment, stored apart from the AI report and always labelled as the expert's. Append-only: a later |
| 145 | `ConsultationAssessmentInput` | class |  | Body for an expert's assessment of the case. |
| 158 | `ModerateConsultationRequest` | class |  | Body for an admin moderation action (close or cancel) with a reason. |

### [backend/app/common/consultations/service.py](../backend/app/common/consultations/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 53 | `create_request` | async def |  | Creates a consultation request to a verified expert. |
| 72 | `update_images` | async def |  | Saves the photo paths of a consultation. |
| 77 | `fetch_for_user` | async def |  | Lists the user's own consultation requests. |
| 82 | `fetch_for_expert` | async def |  | Lists the consultations assigned to the expert. |
| 88 | `fetch_by_id` | async def |  | Returns one consultation, or 404 when it is missing or not visible. `language` is the attached AI report's language (D21): the report's names, advice and disclaimer follow the request; the expert's own assessment is stored text. |
| 97 | `_ai_case_summary` | async def |  | The attached AI result for the expert to review (SRDS §34-§35), read with the caller's own token so the |
| 127 | `update_status` | async def |  | Moves a consultation to a new status if the change is allowed. |
| 152 | `fetch_messages` | async def |  | Lists the messages of a consultation. |
| 157 | `send_message` | async def |  | Sends a message in a consultation. |
| 170 | `create_assessment` | async def |  | Adds the expert's assessment (append-only, kept apart from the AI report). |
| 189 | `fetch_assessments` | async def |  | Lists the expert assessments of a consultation. |
| 201 | `fetch_for_admin` | async def |  | Lists consultations for the admin, by status and age in days. |
| 210 | `moderate` | async def |  | Applies an admin moderation action (close or cancel) with its reason. |

### [backend/app/common/email.py](../backend/app/common/email.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 26 | `_build` | def |  | Builds the email message (plain text, with optional HTML). |
| 38 | `_deliver` | def |  | Sends the message through the configured SMTP server. |
| 48 | `send_email` | async def |  | Sends one message; True once the SMTP server accepted it. False, never an exception, when email is off or the |

### [backend/app/common/errors.py](../backend/app/common/errors.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 58 | `default_code` | def |  | The default error code for an HTTP status. |
| 64 | `AppHTTPException` | class |  | An HTTPException that names its error code, for the cases the app must distinguish. |
| 68 | `AppHTTPException.__init__` | def |  | Stores the stable error code next to the usual status, detail and headers. |

### [backend/app/common/idempotency.py](../backend/app/common/idempotency.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 35 | `Claim` | class |  | One claimed idempotency key for a request, with any saved reply to replay. |
| 42 | `Claim.complete` | async def |  | Saves the response so a repeat with the same key gets the same answer. |
| 54 | `Claim.abandon` | async def |  | Releases the key after a failure so the request can be retried. |
| 66 | `fingerprint` | def |  | Stable hash of a request body: field order and whitespace cannot change it. |
| 72 | `begin` | async def |  | Returns None when the caller sent no key (the endpoint then behaves exactly as before). |

### [backend/app/common/language.py](../backend/app/common/language.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 23 | `_quality` | def |  | The `q` weight of one language range (RFC 9110 §12.4.2); a missing or malformed weight counts as 1. |
| 36 | `language_from_header` | def |  | 'ur' when the most preferred language range has the primary subtag `ur` (`ur`, `ur-PK`), else 'en'. |
| 58 | `get_language` | def |  | FastAPI dependency: the language to answer in, from the request's `Accept-Language` (D21). |
| 64 | `_use_urdu` | def |  | A TypeGuard so the caller sees `urdu` as `str` on the Urdu branch. |
| 68 | `pick` | def |  | The Urdu text when the request is in Urdu and the Urdu column holds text, otherwise the English (D21). |
| 78 | `pick_optional` | def |  | `pick` for a column that may itself be null in English (a description, an optional label). |
| 85 | `pick_list` | def |  | `pick` for a `text[]` column (disease symptoms, treatments): the Urdu list when the request is in Urdu and it |

### [backend/app/common/logging_config.py](../backend/app/common/logging_config.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 14 | `JSONFormatter` | class |  | Formats each log record as one JSON line, with the request id. |
| 16 | `JSONFormatter.format` | def |  | Turns a log record into a JSON string. |
| 44 | `configure_logging` | def |  | Sends all logs to stdout as JSON at the given level. |

### [backend/app/common/marketplace/repository.py](../backend/app/common/marketplace/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 35 | `fetch_listings` | async def |  | Reads the listings that match the browse filters (category, search, price and more). |
| 77 | `fetch_availability` | async def |  | One `listing_availability` call for a page of listings (20261019080000_order_dispatch.sql). With the caller's |
| 98 | `fetch_listing_by_id` | async def |  | Reads one listing with its relations, or None. |
| 109 | `fetch_filter_option_rows` | async def |  | The rows the market's filter options come from (D20): every listing for sale's location, and its cheapest and |
| 140 | `fetch_categories` | async def |  | Reads all categories, sorted by their English name: the order and the pages stay the same in both languages. `*` brings `name_ur` beside `name`; the service picks one (D21). |
| 146 | `create_category` | async def |  | Inserts a category (admin). |
| 155 | `update_category` | async def |  | Updates a category (admin). |
| 162 | `delete_category` | async def |  | Deletes a category (admin). |
| 168 | `fetch_crops` | async def |  | Reads all crops, sorted by name. |
| 174 | `create_listing` | async def |  | Inserts a listing for its owner. |
| 183 | `update_listing` | async def |  | Edit and delete match the owner as well as the id: only the owner changes or removes a listing (BR-15). An admin moderates through update_listing_status instead, which is audited; anyone else matches no row and gets a 404. |
| 190 | `delete_listing` | async def |  | Deletes the owner's own listing. |
| 197 | `update_listing_status` | async def |  | Changes a listing's status (moderation). |
| 206 | `fetch_all_listings_for_moderation` | async def |  | Reads all listings for the admin moderation screen. |
| 219 | `record_listing_view` | async def |  | Records that a user viewed a listing. |
| 236 | `fetch_listing_view_counts` | async def |  | Counts the views of each given listing. |

### [backend/app/common/marketplace/router.py](../backend/app/common/marketplace/router.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 37 | `list_listings` | async def | GET /listings | Lists listings for browsing, with filters and paging. |
| 60 | `list_listings_for_moderation` | async def | GET /listings/moderation | Admin: lists all listings for moderation. |
| 71 | `get_listing_filter_options` | async def | GET /listings/filter-options | Declared before /listings/{listing_id}, which would otherwise take "filter-options" for an id. Public, like browsing. |
| 77 | `get_listing` | async def | GET /listings/{listing_id} | Returns one listing; others than the owner see it only while it is for sale. |
| 87 | `create_listing` | async def | POST /listings | Creates a listing for the signed-in seller. |
| 93 | `update_listing` | async def | PATCH /listings/{listing_id} | Updates the seller's own listing. |
| 101 | `delete_listing` | async def | DELETE /listings/{listing_id} | Deletes the seller's own listing. |
| 108 | `update_listing_status` | async def | PATCH /listings/{listing_id}/status | Admin moderation of a listing's status, audited, matching the listings policy's admin branch (migration 20260928090000); an admin cannot edit or delete the listing. No second factor (D19). |
| 117 | `list_categories` | async def | GET /categories | Lists all categories (public), each name in the request's language for every caller, the admin included (D21 amendment, 2026-11-28). `name_ur` never appears here; the admin's edit form reads /admin/categories. |
| 125 | `list_categories_for_admin` | async def | GET /admin/categories | Admin: every category with `name` and `name_ur` untranslated, whatever the request language, for the bilingual edit form (D21 amendment): Rename is filled from the raw English, so a translated name is never saved as the English one. The categories table is pub |
| 132 | `create_category` | async def | POST /categories | Category changes are admin writes, audited as category_changed (SRDS §51, BR-15); a `name_ur` change too, since the audit trigger records the changed columns. The answer is the raw row, like the admin read. |
| 138 | `update_category` | async def | PATCH /categories/{category_id} | Admin: updates a category. |
| 146 | `delete_category` | async def | DELETE /categories/{category_id} | Admin: deletes a category. |
| 152 | `list_crops` | async def | GET /crops | Lists all crops (public). |
| 158 | `record_listing_view` | async def | POST /listings/{listing_id}/views | Records a view of a listing by the signed-in user. |
| 164 | `get_listing_view_counts` | async def | POST /listings/view-counts | Returns the view counts of a set of listings. |

### [backend/app/common/marketplace/schemas.py](../backend/app/common/marketplace/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 15 | `_blank_is_none` | def |  | An empty or all-space Urdu name means "no Urdu name": the admin cleared the field, and the reads then fall back |
| 31 | `CategoryInput` | class |  | Body for creating a category. The admin writes the English and the Urdu name side by side (D21 amendment). |
| 39 | `CategoryUpdateInput` | class |  | Body for editing a category; every field is optional. `name_ur: null` (or blank) clears the Urdu name. |
| 47 | `ListingInput` | class |  | Body for creating a listing. |
| 67 | `ListingUpdateInput` | class |  | Body for editing a listing; every field is optional. |
| 87 | `UpdateListingStatusRequest` | class |  | Body for changing a listing's status. |
| 92 | `ViewCountsRequest` | class |  | Body asking for the view counts of some listings. |
| 100 | `Category` | class |  | A category as returned by the API. |
| 108 | `AdminCategory` | class |  | A category as the admin's edit form reads it (D21 amendment): both names untranslated, side by side, so the |
| 117 | `CategoryRef` | class |  | A short category reference shown with a listing. |
| 124 | `OwnerRef` | class |  | A short owner (seller) reference shown with a listing. |
| 130 | `ListingFilterOptions` | class |  | What the market's filters can offer right now (D20), from the listings for sale: the cities they are in and the |
| 140 | `Crop` | class |  | A crop as returned by the API. |
| 148 | `Listing` | class |  | A listing as returned by the API. |
| 169 | `ListingWithRelations` | class |  | Browse, detail and moderation reads embed the category and the owner; create and update do not. |

### [backend/app/common/marketplace/service.py](../backend/app/common/marketplace/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 14 | `_for_viewer` | def |  | Which IMS product a listing sells from is the dealer's private inventory (SRDS §15): only the listing's owner |
| 24 | `_with_availability` | async def |  | Adds each listing's stock word. Browsing never fails because of it: the repository answers `unknown` when the |
| 33 | `_foreign_product` | def |  | True when the write was refused because the linked IMS product is not the caller's. The trigger |
| 46 | `_location` | def |  | Builds the location object, or None when no part of it is given. |
| 53 | `fetch_listings` | async def |  | Lists listings for browsing with the given filters. |
| 87 | `fetch_listing_by_id` | async def |  | Returns one listing, or 404 when it is not visible to this viewer. |
| 95 | `fetch_filter_options` | async def |  | The cities and the price range of what is for sale now, for the market's filters (D20): a city or a price is |
| 113 | `_category_in` | def |  | The category with `name` in the request's language (D21): the Urdu name replaces the English one in the same |
| 121 | `listings_in` | def |  | Browse, detail and moderation listings with their embedded category name in the request's language (D21). |
| 132 | `fetch_categories` | async def |  | Lists all categories, each name in the given language (D21). Everyone reads the request's language, the admin included (D21 amendment, 2026-11-28): the admin's edit form reads `fetch_categories_raw` instead, so a translated name never reaches the English `name |
| 137 | `fetch_categories_raw` | async def |  | The admin edit form's read: every category with `name` and `name_ur` untranslated (D21 amendment). |
| 142 | `create_category` | async def |  | Creates a category (admin). |
| 149 | `update_category` | async def |  | Updates a category (admin). |
| 156 | `delete_category` | async def |  | Deletes a category (admin). |
| 162 | `fetch_crops` | async def |  | Lists all crops. |
| 167 | `create_listing` | async def |  | Creates a listing for the signed-in seller. |
| 191 | `update_listing` | async def |  | Updates only the listing fields the seller sent. |
| 206 | `delete_listing` | async def |  | Deletes the seller's own listing. |
| 211 | `update_listing_status` | async def |  | Changes a listing's status as an admin moderation. |
| 218 | `fetch_all_listings_for_moderation` | async def |  | Lists all listings for admin moderation, the category names in the admin's language (D21 amendment). |
| 223 | `record_listing_view` | async def |  | Records a listing view. |
| 228 | `fetch_listing_view_counts` | async def |  | Returns the view counts of the given listings. |

### [backend/app/common/messaging/repository.py](../backend/app/common/messaging/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 20 | `fetch_conversations` | async def |  | Lists the caller's conversations with the other person and the last message, newest first. |
| 71 | `fetch_messages` | async def |  | Loads the messages of one conversation. |
| 85 | `send_message` | async def |  | Inserts a new message from the caller into a conversation. |
| 103 | `find_conversation` | async def |  | Finds an existing conversation between the caller and another user. |
| 119 | `create_conversation` | async def |  | Creates a new conversation about a listing, order or consultation. |
| 140 | `fetch_message_by_id` | async def |  | Loads one message by id, or None. |
| 148 | `redact_message` | async def |  | Replaces a message's text with a "removed by moderator" note (admin). |
| 154 | `mark_conversation_read` | async def |  | Marks the other person's unread messages in a conversation as read. |

### [backend/app/common/messaging/router.py](../backend/app/common/messaging/router.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 21 | `list_conversations` | async def | GET /conversations | Lists the caller's conversations with a last-message preview. |
| 29 | `find_or_create_conversation` | async def | POST /conversations | Opens the existing chat with a user, or starts a new one. |
| 40 | `list_messages` | async def | GET /conversations/{conversation_id}/messages | Lists the messages of one conversation. |
| 50 | `send_message` | async def | POST /conversations/{conversation_id}/messages | Sends a message as the caller. |
| 60 | `mark_conversation_read` | async def | PATCH /conversations/{conversation_id}/read | Marks the conversation read for the caller. |
| 68 | `get_message` | async def | GET /messages/{message_id} | Returns one message the caller may see (the admin reports screen uses it). |
| 74 | `redact_message` | async def | PATCH /messages/{message_id}/redact | Admin only: removes a message's text. |

### [backend/app/common/messaging/schemas.py](../backend/app/common/messaging/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 13 | `ParticipantProfile` | class |  | The other person's public name and photo. |
| 20 | `Message` | class |  | One chat message. |
| 31 | `Conversation` | class |  | A conversation between two users. |
| 43 | `ConversationWithPreview` | class |  | A conversation plus the other person and the last message, for the inbox. |
| 49 | `SendMessageRequest` | class |  | Body for sending a message: text and photo storage paths. |
| 55 | `FindOrCreateConversationRequest` | class |  | Body for opening a chat with another user about a listing, order or consultation. |

### [backend/app/common/messaging/service.py](../backend/app/common/messaging/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 11 | `fetch_conversations` | async def |  | Returns the caller's conversations. |
| 16 | `fetch_messages` | async def |  | Returns the messages of one conversation. |
| 21 | `send_message` | async def |  | Sends a message; a non-participant gets 403. |
| 37 | `find_or_create_conversation` | async def |  | Reuses the chat with this user if one exists, otherwise creates it. |
| 60 | `fetch_message_by_id` | async def |  | Returns one message, or 404 if it is missing or not visible. |
| 68 | `redact_message` | async def |  | Redacts a message as an admin. |
| 74 | `mark_conversation_read` | async def |  | Marks the conversation's incoming messages as read. |

### [backend/app/common/notifications/emails.py](../backend/app/common/notifications/emails.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 181 | `Email` | class |  | A ready-to-send email: subject, plain text and HTML. |
| 187 | `application_decision` | def |  | The email for one decision: `decision` is `approved` or `rejected`, `role` is `dealer` or `expert`, `language` |
| 217 | `_urdu_decision` | def |  | The Urdu version of `application_decision`. Urdu has no capital letters, so the role title is the role name. |

### [backend/app/common/notifications/repository.py](../backend/app/common/notifications/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 12 | `fetch_notifications` | async def |  | Lists the user's notifications, newest first. |
| 26 | `fetch_unread_count` | async def |  | Counts the user's unread notifications. |
| 39 | `get_notification` | async def |  | Loads one notification by id, or None. |
| 49 | `mark_read` | async def |  | Marks one notification as read. |
| 55 | `mark_all_read` | async def |  | Marks all of the user's unread notifications as read. |
| 60 | `fetch_recipient` | async def |  | The address, name and language an application decision email goes to. The name and the language (D21, |

### [backend/app/common/notifications/router.py](../backend/app/common/notifications/router.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 15 | `list_notifications` | async def | GET  | Lists the caller's notifications. |
| 23 | `unread_count` | async def | GET /unread-count | Returns how many notifications are unread, for the bell badge. |
| 29 | `mark_read` | async def | PATCH /{notification_id}/read | Marks one notification read. |
| 35 | `mark_all_read` | async def | PATCH /read-all | Marks all of the caller's notifications read. |

### [backend/app/common/notifications/schemas.py](../backend/app/common/notifications/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 9 | `Notification` | class |  | One in-app notification; `payload` holds the event details. |
| 19 | `UnreadCountResponse` | class |  | The number of unread notifications. |

### [backend/app/common/notifications/service.py](../backend/app/common/notifications/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 20 | `fetch_notifications` | async def |  | Returns the caller's notifications. |
| 25 | `fetch_unread_count` | async def |  | Returns the caller's unread count. |
| 30 | `mark_read` | async def |  | Marks one notification read; 404 if it is not the caller's. |
| 38 | `mark_all_read` | async def |  | Marks all of the caller's notifications read. |
| 42 | `send_application_decision` | async def |  | Emails the applicant the decision an admin just made (SRDS §8, §9, §11). True once the mail server accepted it; |

### [backend/app/common/observability.py](../backend/app/common/observability.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 24 | `scrub_event` | def |  | `before_send` hook. The API carries phone numbers, addresses, chat messages and JWTs, so an |
| 44 | `init_sentry` | def |  | Returns True when error tracking was switched on. `transport` exists so tests can capture the real |

### [backend/app/common/openapi.py](../backend/app/common/openapi.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 50 | `operation_id` | def |  | `<tag>_<function name>`, unique because a router never defines two handlers with one name. |
| 57 | `_is_paginated` | def |  | True when an operation takes limit and offset query parameters. |
| 63 | `customize` | def |  | Replaces app.openapi with a version that adds auth, error and paging details. |

### [backend/app/common/orders/repository.py](../backend/app/common/orders/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 20 | `fetch_listings_for_checkout` | async def |  | Reads the cart's listings with today's price and seller. |
| 31 | `get_available_stock` | async def |  | The exact figures behind a checkout (available_stock, 20261022090000_inventory_sync.sql), read server side. |
| 43 | `insert_order` | async def |  | Inserts one order; the delivery charge is its own column (BR-09). |
| 66 | `insert_order_items` | async def |  | Inserts the items of an order. |
| 72 | `fetch_orders_for_user` | async def |  | Lists the user's orders as buyer or as seller. |
| 87 | `fetch_all_orders` | async def |  | Lists all orders (admin), optionally by status. |
| 97 | `fetch_order_by_id` | async def |  | Reads one order with its items, or None. |
| 105 | `fetch_order_status_history` | async def |  | Reads the status history of an order. |
| 119 | `update_order_status` | async def |  | Sets an order's status (with an admin reason when settling a dispute). |
| 132 | `cancel_order_as_admin` | async def |  | Cancels an order as an admin, with a reason. |
| 146 | `fetch_stale_pending_order_ids` | async def |  | Finds the user's pending orders older than the cutoff. |

### [backend/app/common/orders/router.py](../backend/app/common/orders/router.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 32 | `checkout` | async def | POST /checkout | Places orders from the cart, one per seller (safe to retry with an idempotency key). |
| 56 | `list_orders` | async def | GET  | Lists the user's orders as buyer or as seller. |
| 66 | `get_order` | async def | GET /{order_id} | Returns one order. |
| 72 | `get_status_history` | async def | GET /{order_id}/status-history | Returns an order's status history. |
| 80 | `update_order_status` | async def | PATCH /{order_id}/status | Moves an order to a new status (accept, dispatch, complete, cancel and so on). |
| 90 | `cancel_order_as_admin` | async def | POST /{order_id}/cancel | An admin cancels an order before dispatch, with a reason (SRDS §14). No second factor (D19). No money moves through the platform (BR-11). Audited (BR-15). The admin's other order action, resolving a dispute, goes through PATCH /orders/{id}/status (see update_o |

### [backend/app/common/orders/schemas.py](../backend/app/common/orders/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 24 | `CartItemInput` | class |  | One cart line sent at checkout. |
| 30 | `CheckoutRequest` | class |  | Body for checkout: the cart lines and each seller's delivery charge (BR-09). |
| 36 | `UpdateOrderStatusRequest` | class |  | Body for changing an order's status. |
| 44 | `OrderProfileRef` | class |  | A short profile reference (buyer or seller). |
| 50 | `OrderListingRef` | class |  | A short listing reference shown on an order item. |
| 56 | `OrderItem` | class |  | One item of an order. |
| 66 | `OrderItemWithListing` | class |  | An order item with its listing attached. |
| 71 | `Order` | class |  | One order row as stored. |
| 87 | `OrderWithItems` | class |  | An order with its items, buyer and seller attached. |
| 94 | `OrderStatusHistoryEntry` | class |  | One entry of an order's status history. |
| 104 | `AdminCancelOrderRequest` | class |  | Body for an admin cancelling an order, with a reason. |

### [backend/app/common/orders/service.py](../backend/app/common/orders/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 64 | `_expire_stale_pending_orders` | async def |  | Runs on every order list/detail read rather than on a schedule — nothing in this stack runs |
| 83 | `_linked_stock` | async def |  | The exact IMS figures for the cart's linked listings, or None when the IMS cannot answer in time. |
| 99 | `_assert_available` | async def |  | Re-validates every cart item against the database immediately before creating any order — |
| 135 | `checkout` | async def |  | `orders` is single-buyer/single-seller, so a cart spanning multiple sellers becomes one |
| 181 | `fetch_orders_for_user` | async def |  | Lists the user's orders after expiring stale pending ones. |
| 186 | `read_orders_for_user` | async def |  | The orders as fetch_orders_for_user returns them, without first expiring stale pending orders: for |
| 192 | `fetch_all_orders` | async def |  | Every order on the platform, for the admin console (row-level security admits only an admin). The status filter |
| 199 | `fetch_order_by_id` | async def |  | Returns one order, or 404. |
| 208 | `fetch_order_status_history` | async def |  | Returns an order's status history. |
| 212 | `update_order_status` | async def |  | Never trusts a client-supplied "current status" — the order (and therefore its real current |
| 279 | `cancel_order_as_admin` | async def |  | SRDS §14: an admin may cancel an order before dispatch, always with a reason the buyer and seller can read. No money |

### [backend/app/common/pagination.py](../backend/app/common/pagination.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 29 | `Page` | class |  | The limit and offset of the current request, with the request and response. |
| 35 | `Page.finish` | def |  | Sets `Link: rel="next"` when the page came back full (another page may exist). |
| 48 | `page_range` | def |  | The row range (start, end) for the current page, used in database queries. |
| 55 | `pagination` | def |  | Dependency factory. `default_limit` is 100 (the cap) for lists that were unbounded before, so |

### [backend/app/common/payments/repository.py](../backend/app/common/payments/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 9 | `get_order_for_payment` | async def |  | Reads the order fields needed to start a payment, or None. |
| 19 | `insert_payment` | async def |  | Inserts a payment row for an order. |
| 41 | `fetch_payment_by_id` | async def |  | Reads one payment, or None. |
| 49 | `fetch_payment_by_order_id` | async def |  | Reads the latest payment of an order, or None. |
| 59 | `fetch_payment_transactions` | async def |  | Lists the transaction events of a payment. |
| 73 | `update_payment_status` | async def |  | Sets a payment's status. |

### [backend/app/common/payments/router.py](../backend/app/common/payments/router.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 16 | `initiate_payment` | async def | POST  | Starts a payment for an order (safe to retry with an idempotency key). |
| 38 | `get_payment` | async def | GET /{payment_id} | Returns one payment. |
| 44 | `get_payment_by_order` | async def | GET /by-order/{order_id} | Returns the payment of an order, or null. |
| 52 | `list_payment_transactions` | async def | GET /{payment_id}/transactions | Lists the transaction events of a payment. |
| 60 | `mark_received` | async def | PATCH /{payment_id}/received | Marks a payment as received. |
| 66 | `mark_failed` | async def | PATCH /{payment_id}/failed | Marks a payment as failed, with an optional reason. |

### [backend/app/common/payments/schemas.py](../backend/app/common/payments/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 12 | `InitiatePaymentRequest` | class |  | Body for starting a payment: the order and the method. |
| 19 | `MarkPaymentFailedRequest` | class |  | Body for marking a payment as failed. |
| 24 | `Payment` | class |  | One payment row. |
| 39 | `PaymentTransaction` | class |  | One event in a payment's history. |

### [backend/app/common/payments/service.py](../backend/app/common/payments/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 19 | `_assert_seller` | def |  | Returns the order it just authorised, so callers use the narrowed (non-None) value. |
| 32 | `_assert_payment_open` | def |  | Refuses a change when the payment or its order is already settled. |
| 40 | `initiate_payment` | async def |  | The client supplies only `order_id` and `method` — never an amount. The payable amount is |
| 58 | `fetch_payment_by_id` | async def |  | Returns one payment, or 404. |
| 66 | `fetch_payment_by_order_id` | async def |  | Returns the payment of an order, or None. |
| 71 | `fetch_payment_transactions` | async def |  | Lists the transaction events of a payment. |
| 76 | `mark_payment_received` | async def |  | Marks a payment as received after checking it is still open. |
| 88 | `mark_payment_failed` | async def |  | Mirrors the frontend's original cross-domain behavior: if the order hasn't moved past |

### [backend/app/common/problem_details.py](../backend/app/common/problem_details.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 27 | `FieldError` | class |  | One field error: where it is (loc) and what is wrong (msg). |
| 33 | `ProblemDetail` | class |  | The RFC 9457 error body every API error uses. |
| 44 | `problem_response` | def |  | Builds a JSON error response in the problem-details format. |
| 70 | `http_exception_handler` | async def |  | Turns an HTTPException into a problem-details response. |
| 87 | `validation_exception_handler` | async def |  | Turns a request validation error (422) into a problem-details response with field errors. |
| 102 | `rate_limit_exception_handler` | async def |  | Turns a rate limit error into a 429 problem-details response. |
| 115 | `unhandled_exception_handler` | async def |  | Logs an unexpected error and returns a generic 500 response. |
| 157 | `database_error_handler` | async def |  | Maps known database errors to clear API errors, others to a 500. |

### [backend/app/common/profile/repository.py](../backend/app/common/profile/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 23 | `update_profile` | async def |  | Saves the given profile fields on the caller's own profile row. |
| 28 | `reauthenticate` | async def |  | Confirms the caller really knows their current password before a destructive action |
| 41 | `anonymize_profile` | async def |  | Scrubs the caller's own PII in place — the row itself is kept (never deleted), so every |
| 54 | `delete_owned_storage_objects` | async def |  | Sweeps the owner-prefixed buckets (see _OWNER_PREFIXED_BUCKETS) for this user's objects. |
| 74 | `soft_delete_auth_user` | async def |  | `should_soft_delete=True`: GoTrue marks the auth.users row deleted and blocks future |
| 82 | `log_self_deletion` | async def |  | `audit_logs`' insert policy is admin-only (this isn't an admin action), so this one entry |
| 103 | `fetch_required_documents` | async def |  | Lists the active documents an admin requires for the given role. `*` brings `label_ur` and `description_ur` beside the English; the service picks one of each pair (D21). |
| 121 | `submit_application` | async def |  | submit_application() checks the caller is a dealer or expert with a draft or rejected application that is |

### [backend/app/common/profile/router.py](../backend/app/common/profile/router.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 16 | `update_profile` | async def | PATCH  | Updates the signed-in user's own profile fields. |
| 27 | `delete_own_account` | async def | DELETE /me | Deletes the caller's own account after checking their password. |
| 35 | `list_required_documents` | async def | GET /application/required-documents | The documents the caller's role is asked for (SRDS §7, §10), as an admin last set them; empty for a role |
| 45 | `submit_application` | async def | POST /application/submit | A dealer or expert sends their application for review, the first time or after a rejection (SRDS §8, §11; |

### [backend/app/common/profile/schemas.py](../backend/app/common/profile/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 8 | `DeleteAccountRequest` | class |  |  |
| 16 | `ProfileUpdateRequest` | class |  | Fields a user may change on their own profile; all optional. |

### [backend/app/common/profile/service.py](../backend/app/common/profile/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 17 | `update_profile` | async def |  | Updates the caller's profile; the admin cannot change the fields the system sets. |
| 26 | `delete_own_account` | async def |  | Deletes the caller's account. Order matters and is deliberate: |
| 63 | `fetch_required_documents` | async def |  | Returns the documents a dealer or expert must upload; empty for other roles. D21: the Urdu label and description replace the English in the same fields when the request is in Urdu and the admin has written them; a missing Urdu text falls back to English, so th |
| 78 | `submit_application` | async def |  | Sends the caller's application for review and clears the cached profile. |

### [backend/app/common/reference_data/repository.py](../backend/app/common/reference_data/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 13 | `fetch_currencies` | async def |  | Reads all currencies. |
| 19 | `fetch_units` | async def |  | Reads all measurement units. `*` brings `label_ur` beside `label`; the service picks one (D21). |
| 25 | `fetch_rows` | async def |  | Reads every row of one reference table. |
| 31 | `create_row` | async def |  | Inserts a row into a reference table and returns it. |
| 38 | `update_row` | async def |  | Updates a row in a reference table. |
| 44 | `delete_row` | async def |  | Deletes a row from a reference table. |

### [backend/app/common/reference_data/router.py](../backend/app/common/reference_data/router.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 24 | `list_currencies` | async def | GET /currencies | Public list of currencies, each name in the request's language. |
| 30 | `list_units` | async def | GET /units | Public list of measurement units. |
| 37 | `list_rows` | async def | GET /{table}/rows | Every row of one reference table, for the admin editor: raw, so a unit has `label_ur` beside `label` and a currency `name_ur` beside `name` (D21). Public like the reads above: `anon` may already select both tables, Urdu included. |
| 47 | `create_row` | async def | POST /{table}/rows | Admin only: adds a row to a reference table. A unit may carry `label_ur`, a currency `name_ur` (blank clears it, at most 120 characters). |
| 57 | `update_row` | async def | PATCH /{table}/rows/{row_id} | Admin only: edits a row of a reference table, the Urdu `label_ur` or `name_ur` included (checked as on create). |
| 68 | `delete_row` | async def | DELETE /{table}/rows/{row_id} | Admin only: deletes a row of a reference table. |

### [backend/app/common/reference_data/schemas.py](../backend/app/common/reference_data/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 8 | `Currency` | class |  | A currency: code, symbol and name. The public read answers `name` in the request's language, so it carries no `name_ur` (D21: one shape in both languages). The symbol stays "Rs." in both (plan-localization §4). |
| 17 | `CurrencyRow` | class |  | A currency as the admin editor reads it: raw, the English `name` and the Urdu `name_ur` side by side, so an edit form filled from it saves each language into its own column (D21 follow-up, 2026-11-29). |
| 23 | `Unit` | class |  | A measurement unit: code, label and what it applies to. The public read answers `label` in the request's language, so it carries no `label_ur` (D21: one shape in both languages). |
| 32 | `UnitRow` | class |  | A unit as the admin editor reads it: raw, with the English `label` and the Urdu `label_ur` side by side, never translated, so an edit form filled from it saves each language into its own column (D21 amendment, 2026-11-28). |
| 39 | `UrduName` | class |  | The Urdu text of one reference row in an admin create or update: a unit's `label_ur` or a currency's `name_ur`. Trimmed; a blank one clears it (null), so the row falls back to its English text; otherwise 1 to 120 characters, the `units_label_ur_check` of 20261 |
| 44 | `UrduName._blank_is_none` | def |  |  |

### [backend/app/common/reference_data/service.py](../backend/app/common/reference_data/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 17 | `fetch_currencies` | async def |  | Returns all currencies, each name in the request's language (D21 follow-up): the Urdu name replaces the English in the same field when there is one, as for units. |
| 24 | `fetch_units` | async def |  | Returns all measurement units, each label in the request's language (D21): the Urdu label replaces the English in the same field when there is one, so the response shape is the same in both languages. |
| 31 | `fetch_rows` | async def |  | Returns every row of one reference table, raw: a unit keeps `label` and `label_ur` apart, whatever the request's language, because the admin editor fills both fields from this read (D21 amendment). |
| 41 | `_checked` | def |  | Checks the table's Urdu column when the body has one (see `UrduName`): a blank one becomes null, an over-long or non-text one is a 422 like any request validation error. Other fields are left to the table's own constraints. |
| 55 | `create_row` | async def |  | Adds a row as the admin. |
| 62 | `update_row` | async def |  | Updates a row as the admin. |
| 68 | `delete_row` | async def |  | Deletes a row as the admin. |

### [backend/app/common/reviews/repository.py](../backend/app/common/reviews/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 21 | `get_order_for_review` | async def |  | Reads the order a review is about, or None. |
| 36 | `get_consultation_for_review` | async def |  | Reads the consultation a review is about, or None. |
| 50 | `create_review` | async def |  | Inserts a review of an order. |
| 80 | `create_consultation_review` | async def |  | Inserts a review of an expert's consultation. |
| 108 | `fetch_review_by_id` | async def |  | Reads one review by id (public). |
| 122 | `_fetch_one_review_for_subject` | async def |  | The one review of an order or a consultation. Anonymous: the public read, visible reviews only. Signed in |
| 139 | `fetch_review_by_order_id` | async def |  | Reads the review of an order, or None. |
| 144 | `fetch_review_by_consultation_id` | async def |  | Reads the review of a consultation, or None. |
| 149 | `fetch_reviews_for_listing` | async def |  | Lists the reviews of a listing. |
| 164 | `fetch_reviews_for_seller` | async def |  | Lists the reviews of a seller. |
| 179 | `fetch_reviews_for_expert` | async def |  | Lists the reviews of an expert. |
| 200 | `fetch_review_for_moderation` | async def |  | Reads one review for admin moderation, or None. |
| 208 | `fetch_reviews_for_moderation` | async def |  | Lists reviews for moderation; hidden ones only when asked. |
| 218 | `set_review_hidden` | async def |  | Hides or restores a review, with a reason. |

### [backend/app/common/reviews/router.py](../backend/app/common/reviews/router.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 31 | `list_reviews_for_moderation` | async def | GET /admin | The admin's moderation list (SRDS §14), declared before /{review_id} so "admin" is not read as an id. A read, so the admin role is enough (aal1); include_hidden=true adds the hidden reviews so one can be restored. |
| 41 | `get_review` | async def | GET /{review_id} | Returns one review. |
| 48 | `get_review_by_order` | async def | GET /by-order/{order_id} | Still public; a signed-in author also gets their own hidden review with its reason, so the order or consultation tells them it was hidden instead of offering "Write a Review" again (the migration's select policy allows the same). |
| 56 | `get_review_by_consultation` | async def | GET /by-consultation/{consultation_id} | Returns the review of a consultation, or null. |
| 64 | `list_reviews_for_listing` | async def | GET /by-listing/{listing_id} | Lists the reviews of a listing. |
| 70 | `list_reviews_for_seller` | async def | GET /by-seller/{seller_id} | Lists the reviews of a seller. |
| 76 | `list_reviews_for_expert` | async def | GET /by-expert/{expert_id} | Lists the reviews of an expert. |
| 86 | `create_review` | async def | POST  | Writes a review of an order. |
| 95 | `create_consultation_review` | async def | POST /consultation | Writes a review of the expert on a consultation. |
| 105 | `hide_review` | async def | PATCH /{review_id}/hide | Moderation writes (SRDS §14): a review is hidden with a reason and can be restored; it is never deleted. Only the admin, matching reviews_admin_update. Audited (BR-15). |
| 113 | `restore_review` | async def | PATCH /{review_id}/restore | Admin: restores a hidden review. |

### [backend/app/common/reviews/schemas.py](../backend/app/common/reviews/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 9 | `BuyerRef` | class |  | A short reviewer reference shown with a review. |
| 16 | `Review` | class |  | One review row. |
| 33 | `ReviewWithBuyer` | class |  | A review with its reviewer attached. |
| 38 | `CreateReviewRequest` | class |  | Body for reviewing an order. |
| 46 | `CreateConsultationReviewRequest` | class |  | Body for reviewing a consultation. |
| 53 | `HideReviewRequest` | class |  | Body for hiding a review; the reason is required. |

### [backend/app/common/reviews/service.py](../backend/app/common/reviews/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 10 | `create_review` | async def |  | The existing RLS policy (`reviews_insert_buyer_completed_order_or_consultation`) only checks |
| 36 | `create_consultation_review` | async def |  | Same reasoning as create_review — expert_id is derived from the consultation record, not |
| 55 | `fetch_review_by_id` | async def |  | Returns one review, or 404. |
| 63 | `_viewer` | def |  | Turns the signed-in user into a (token, id) pair, or None for a guest. |
| 67 | `fetch_review_by_order_id` | async def |  | Public; a signed-in author also gets their own hidden review, with the reason (SRDS §14, see the repository). |
| 73 | `fetch_review_by_consultation_id` | async def |  | Returns the review of a consultation, or None. |
| 78 | `fetch_reviews_for_listing` | async def |  | Lists the reviews of a listing. |
| 83 | `fetch_reviews_for_seller` | async def |  | Lists the reviews of a seller. |
| 88 | `fetch_reviews_for_expert` | async def |  | Lists the reviews of an expert. |
| 93 | `fetch_reviews_for_moderation` | async def |  | Lists reviews for admin moderation. |
| 98 | `_raise_moderation_refusal` | def |  | Turns a database refusal into a clear HTTP error. |
| 108 | `hide_review` | async def |  | SRDS §14 "moderate reviews": an admin hides a review with a reason instead of deleting it, so the review, its |
| 127 | `restore_review` | async def |  | Undoes hide_review: the review is public again and counts in ratings. A visible review has nothing to restore, |

### [backend/app/common/rows.py](../backend/app/common/rows.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 16 | `_HasData` | class |  | Any Supabase response object that has a `data` field. |
| 20 | `as_rows` | def |  | All returned rows; an empty result is an empty list. |
| 25 | `first_row` | def |  | The first returned row of an insert or update. |
| 37 | `maybe_row` | def |  | The first returned row, or None when the query matched nothing. |
| 43 | `row_or_none` | def |  | The object a `.maybe_single()` query returns (None for no match, or for no response at all). |

### [backend/app/common/schemas.py](../backend/app/common/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 8 | `Location` | class |  | The structured place stored as jsonb on farms, stores, listings and experts. |
| 16 | `AccountDecision` | class |  | The outcome of an admin's decision on a dealer or expert application (common/account_status.py), returned by |
| 32 | `RequiredDocument` | class |  | One document an applicant of a role is asked for (SRDS §7: the list is configurable, by an admin). |
| 46 | `RequiredDocumentRef` | class |  | The required document a file was attached for. |
| 52 | `RegisterDocumentRequest` | class |  | A file the applicant has uploaded to their own folder of their role's bucket, to attach to the application. |
| 62 | `ApplicationDocument` | class |  | One attached application document. |
| 73 | `SignedUrl` | class |  | A temporary signed link for opening a file. |

### [backend/app/config/settings.py](../backend/app/config/settings.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 25 | `_load_model_metadata` | def |  | Reads the trained model's own metadata file, dropped in alongside model.pth by the |
| 43 | `Settings` | class |  | All backend settings: Supabase keys, CORS, email, rate limits, AI model paths and more. |
| 90 | `Settings._not_empty` | def |  | Fails at startup if a Supabase setting is empty. |
| 102 | `Settings._url_has_scheme` | def |  | Fails at startup if the Supabase URL does not start with http:// or https://. |
| 116 | `Settings.cors_origins` | def |  | The allowed CORS origins as a list. |
| 139 | `get_settings` | def |  | Preferred entry point for new code (`Depends(get_settings)` — testable via |

### [backend/app/database/supabase_client.py](../backend/app/database/supabase_client.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 23 | `init_shared_clients` | async def |  | P5 (item 2): called once from main.py's lifespan startup. Building both singletons here — |
| 34 | `close_shared_clients` | async def |  | Called once from main.py's lifespan shutdown. `AsyncClient` has no single composite close — |
| 46 | `get_service_role_client` | def |  | Bypasses RLS entirely. Reserved for the narrow, explicitly documented cases where that's |
| 56 | `get_public_client` | def |  | Unauthenticated PostgREST calls (the anon key, no user token attached) — only for reads |
| 66 | `get_user_scoped_client` | async def |  | The default repository-access path: a fresh client per request, authenticated as the |
| 82 | `get_reauth_client` | async def |  | A fresh, throwaway client for re-authentication checks (P4, account deletion) — |

### [backend/app/dealer/repository.py](../backend/app/dealer/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 16 | `fetch_dealer_listings` | async def |  | Reads the dealer's own marketplace listings for the listing picker. |
| 42 | `fetch_dealer_profile` | async def |  | Reads the dealer's business details row, or None if not saved yet. |
| 48 | `save_dealer_profile` | async def |  | Creates or replaces the caller's business details; None when the policies refused (the application is locked). |
| 63 | `fetch_applications_for_admin` | async def |  | Lists dealer applications with the given status for the admin queue. |
| 76 | `fetch_application_for_admin` | async def |  | Reads one dealer's application (account plus business details) for an admin. |

### [backend/app/dealer/router.py](../backend/app/dealer/router.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 36 | `get_my_application` | async def | GET /application | Returns the caller's dealer application (business details), or null. |
| 41 | `save_my_application` | async def | PUT /application | The business details (SRDS §7). Accepted while the application is a draft or rejected, and once approved; |
| 51 | `list_my_documents` | async def | GET /application/documents | Lists the documents attached to the caller's dealer application. |
| 58 | `add_my_document` | async def | POST /application/documents | Attaches a file the dealer uploaded to `dealer-documents/<their id>/...`. |
| 72 | `remove_my_document` | async def | DELETE /application/documents/{document_id} | Removes one document from the caller's dealer application. |
| 81 | `list_inventory` | async def | GET /inventory | Lists the dealer's inventory items (legacy shape, served from the IMS). |
| 89 | `list_dealer_listings` | async def | GET /inventory/listings | Lists the dealer's own marketplace listings for the listing picker. |
| 97 | `create_inventory_item` | async def | POST /inventory | Creates an inventory item (stored as an IMS product). |
| 103 | `get_inventory_item` | async def | GET /inventory/{inventory_id} | Returns one of the dealer's inventory items. |
| 109 | `update_inventory_item` | async def | PATCH /inventory/{inventory_id} | Updates one of the dealer's inventory items. |
| 117 | `delete_inventory_item` | async def | DELETE /inventory/{inventory_id} | Deletes one of the dealer's inventory items. |
| 123 | `list_inventory_transactions` | async def | GET /inventory/{inventory_id}/transactions | Lists the stock history of one inventory item. |
| 131 | `adjust_stock` | async def | POST /inventory/{inventory_id}/adjust | Changes an item's stock (addition, reduction, sale...) as a ledger movement. |
| 142 | `list_stores` | async def | GET /stores | Lists the dealer's stores (the legacy name for inventory locations). |
| 148 | `create_store` | async def | POST /stores | Creates a store (an inventory location). |
| 154 | `get_store` | async def | GET /stores/{store_id} | Returns one of the dealer's stores. |
| 160 | `update_store` | async def | PATCH /stores/{store_id} | Updates one of the dealer's stores. |
| 168 | `delete_store` | async def | DELETE /stores/{store_id} | Deletes one of the dealer's stores. |
| 177 | `list_suppliers` | async def | GET /suppliers | Lists the dealer's suppliers. |
| 185 | `create_supplier` | async def | POST /suppliers | Creates a supplier. |
| 191 | `get_supplier` | async def | GET /suppliers/{supplier_id} | Returns one of the dealer's suppliers. |
| 197 | `update_supplier` | async def | PATCH /suppliers/{supplier_id} | Updates one of the dealer's suppliers. |
| 205 | `delete_supplier` | async def | DELETE /suppliers/{supplier_id} | Deletes one of the dealer's suppliers. |

### [backend/app/dealer/schemas.py](../backend/app/dealer/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 35 | `InventoryInput` | class |  | Body to create a legacy inventory item. |
| 45 | `InventoryUpdateInput` | class |  | Body to update a legacy inventory item; every field is optional. |
| 57 | `AdjustStockRequest` | class |  | `quantity` is the size of the change for addition, restock, sale and reduction, so it must be positive (a |
| 67 | `AdjustStockRequest._positive_change` | def |  | Refuses a zero or negative quantity for a change-type adjustment. |
| 74 | `StoreInput` | class |  | Body to create a store (an inventory location). |
| 86 | `StoreUpdateInput` | class |  | Body to update a store; every field is optional. |
| 98 | `SupplierInput` | class |  | Body to create a supplier. |
| 107 | `SupplierUpdateInput` | class |  | Body to update a supplier; every field is optional. |
| 119 | `ListingSummary` | class |  | The id and title of a linked marketplace listing. |
| 125 | `InventoryItem` | class |  | A legacy inventory item as the API returns it. |
| 138 | `InventoryItemWithListing` | class |  | The list and detail reads embed the linked listing; create, update and adjust return the bare row. |
| 145 | `InventoryTransaction` | class |  | One stock change of a legacy inventory item. |
| 156 | `DealerStore` | class |  | A store as the legacy API returns it. |
| 170 | `Supplier` | class |  | A supplier as the legacy API returns it. |
| 188 | `DealerApplicationInput` | class |  | The business half of a dealer's application. The lengths match the table's checks. |
| 201 | `DealerProfile` | class |  | A dealer's saved business details, with the row's ids. |
| 207 | `DealerApplicant` | class |  | The account half an admin reviews next to the business (SRDS §12). |
| 220 | `DealerApplicationForAdmin` | class |  | A dealer application as an admin reviews it: account plus business details. |

### [backend/app/dealer/service.py](../backend/app/dealer/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 14 | `_location` | def |  | Packs country, province and city into one location object, or None when all are empty. |
| 21 | `_store_fields` | def |  | Turns a store body into table fields, folding the address parts into `location`. |
| 39 | `_found` | def |  | Returns the row, or raises 404 when it is missing or not the caller's. |
| 46 | `fetch_inventory` | async def |  | Lists the dealer's inventory items through the IMS service. |
| 51 | `fetch_inventory_by_id` | async def |  | Returns one inventory item, or 404. |
| 56 | `fetch_dealer_listings` | async def |  | Lists the dealer's own listings for the listing picker. |
| 62 | `create_inventory_item` | async def |  | Creates an inventory item through the IMS service. |
| 67 | `update_inventory_item` | async def |  | Updates an inventory item, or 404. |
| 72 | `delete_inventory_item` | async def |  | Deletes an inventory item. |
| 77 | `fetch_inventory_transactions` | async def |  | Lists an item's stock history. |
| 82 | `adjust_stock_as_user` | async def |  | Applies a legacy stock adjustment through the IMS ledger. |
| 93 | `fetch_stores` | async def |  | Lists the dealer's stores. |
| 98 | `fetch_store_by_id` | async def |  | Returns one store, or 404. |
| 103 | `create_store` | async def |  | Creates a store from the legacy store body. |
| 109 | `update_store` | async def |  | Updates a store, or 404. |
| 117 | `delete_store` | async def |  | Deletes a store. |
| 122 | `fetch_suppliers` | async def |  | Lists the dealer's suppliers. |
| 127 | `fetch_supplier_by_id` | async def |  | Returns one supplier, or 404. |
| 132 | `create_supplier` | async def |  | Creates a supplier. |
| 137 | `update_supplier` | async def |  | Updates a supplier, or 404. |
| 142 | `delete_supplier` | async def |  | Deletes a supplier. |
| 150 | `fetch_my_application` | async def |  | Reads the caller's own dealer application. |
| 155 | `save_my_application` | async def |  | Saves the caller's application; refuses with 403 once it is locked. |
| 163 | `fetch_my_documents` | async def |  | Lists the documents of the caller's application, labelled in the request language (D21). |
| 168 | `add_my_document` | async def |  | Registers an uploaded document on the caller's application; the answer is labelled like the list. |
| 181 | `remove_my_document` | async def |  | Removes one document from the caller's application. |
| 187 | `_localized_application` | def |  | Each embedded document's required-document label in the request language (D21), through the shared helper, which also drops `label_ur` so the response keeps the shape of `DealerApplicationForAdmin`. |
| 194 | `fetch_applications_for_admin` | async def |  | For the admin module's dealer queue: it reaches the dealer's tables only through this service. |
| 201 | `fetch_application_for_admin` | async def |  | Reads one dealer application for the admin review screen. |
| 206 | `document_url_for_admin` | async def |  | Returns a short-lived signed link to one application document for an admin. |

### [backend/app/expert/repository.py](../backend/app/expert/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 25 | `_replace_specializations` | async def |  | Replaces an expert's specialisations: deletes the old ones, inserts the new list. |
| 36 | `create_application` | async def |  | The expert's draft: the professional details and specializations. Since A3b the submission record is written by |
| 54 | `update_profile` | async def |  | The expert's details; None when the policies matched no row, which for the expert's own row means the |
| 68 | `fetch_expert_profile` | async def |  | Gets one expert through the public client (only approved experts are visible). |
| 74 | `fetch_own_expert_profile` | async def |  | The caller's own expert row, whatever its verification status. |
| 88 | `fetch_expert_by_id` | async def |  | Gets one public expert profile by id. |
| 93 | `fetch_specialization_matches` | async def |  | Returns the ids of experts with the given specialisation. |
| 105 | `fetch_experts` | async def |  | Lists approved experts, optionally only the given ids, newest first. |
| 114 | `fetch_experts_for_admin` | async def |  | Lists experts with account, history and documents for the admin, by status. |
| 127 | `fetch_expert_for_admin_by_id` | async def |  | Gets one expert with the admin details, or None. |
| 135 | `fetch_profile_role` | async def |  | Returns the role of a profile (expert, dealer, ...), or None if not found. |

### [backend/app/expert/router.py](../backend/app/expert/router.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 29 | `create_application` | async def | POST /application | Starts the expert's application with their professional details (a draft). Documents are attached next, and |
| 40 | `update_profile` | async def | PATCH /application | PATCH /application: update the caller's expert profile. |
| 49 | `get_my_profile` | async def | GET /me | GET /me: the caller's own expert profile, whatever its status. |
| 55 | `list_my_documents` | async def | GET /application/documents | GET /application/documents: the caller's uploaded application documents. |
| 63 | `add_my_document` | async def | POST /application/documents | Attaches a file the expert uploaded to `expert-documents/<their id>/...`. |
| 76 | `remove_my_document` | async def | DELETE /application/documents/{document_id} | DELETE a document from the caller's application. |
| 82 | `list_experts_for_admin` | async def | GET /admin | GET /admin: experts for the admin to review, filtered by status (admins only). |
| 93 | `review_verification` | async def | PATCH /admin/{expert_id}/verification | PATCH: an admin approves or rejects an expert application. |
| 103 | `get_document_url` | async def | GET /admin/{expert_id}/documents/{document_id}/url | GET: a short-lived signed link to one document (admins only). |
| 113 | `get_expert_for_admin` | async def | GET /admin/{expert_id} | GET /admin/{id}: one expert with the admin details. |
| 127 | `list_experts` | async def | GET  | GET: the public expert directory, optionally by specialisation. |
| 133 | `get_expert` | async def | GET /{expert_id} | GET /{id}: one expert's public profile. |

### [backend/app/expert/schemas.py](../backend/app/expert/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 24 | `ExpertProfileInput` | class |  | Body for creating or editing an expert's professional profile. |
| 40 | `ReviewVerificationRequest` | class |  | An admin's decision on a pending expert application (SRDS §11, §12). Suspension is no longer a decision: it |
| 49 | `ReviewVerificationRequest._rejection_has_reason` | def |  |  |
| 59 | `ExpertProfileRef` | class |  | An expert's name and photo, joined in from their profile. |
| 66 | `ExpertSpecializationRef` | class |  | One specialisation of an expert. |
| 71 | `ExpertVerification` | class |  | One admin review record of an expert application. |
| 81 | `Expert` | class |  | An expert as the public API returns them. |
| 98 | `ExpertApplicantRef` | class |  | The account half of an expert's application, for the admin (SRDS §12). |
| 107 | `ExpertForAdmin` | class |  | The admin reads add the account, the verification history (one record per submission) and the documents. |

### [backend/app/expert/service.py](../backend/app/expert/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 15 | `_to_location` | def |  | Builds the location object, or None when no part of it is given. |
| 22 | `_to_fields` | def |  | Turns the profile request into the database columns for the experts table. |
| 40 | `create_application` | async def |  | Starts the caller's application; 403 if it is locked under review. |
| 48 | `update_profile` | async def |  | Updates the caller's profile; 404 if none yet, 403 if locked under review. |
| 59 | `fetch_my_profile` | async def |  | Gets the caller's own expert profile. |
| 63 | `find_expert` | async def |  | A verified expert, or None: for callers that decide themselves what a missing expert means. |
| 69 | `fetch_expert_by_id` | async def |  | Gets a public expert profile, or a 404. |
| 77 | `fetch_experts` | async def |  | Lists approved experts, narrowed to one specialisation when given. |
| 87 | `_sorted_verifications` | def |  | Sorts an expert's review records newest first. |
| 93 | `_for_admin` | def |  | The review history newest first, and each document's required-document label in the request language (D21), |
| 104 | `fetch_experts_for_admin` | async def |  | Lists experts for the admin, in the request language like every display read (D21, admin console localized). |
| 110 | `fetch_expert_for_admin_by_id` | async def |  | Gets one expert for the admin, in the request language, or a 404. |
| 118 | `review_verification` | async def |  | Records an admin's approve or reject decision and emails the expert. |
| 137 | `fetch_my_documents` | async def |  | Lists the caller's application documents, each labelled in the request language (D21). |
| 142 | `add_my_document` | async def |  | Registers an uploaded document on the caller's application. |
| 158 | `remove_my_document` | async def |  | Removes one of the caller's application documents. |
| 162 | `document_url_for_admin` | async def |  | A signed link to one of this expert's documents. The path is looked up from the document's own row (never |

### [backend/app/farmer/repository.py](../backend/app/farmer/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 14 | `fetch_farms` | async def |  | Lists one owner's farms, newest first, one page at a time. |
| 28 | `fetch_farm_by_id` | async def |  | Gets one farm by id, or None if missing or not visible to the user. |
| 36 | `create_farm` | async def |  | Inserts a farm for the owner and returns the new row. |
| 45 | `update_farm` | async def |  | Updates a farm's fields and returns the changed row. |
| 52 | `delete_farm` | async def |  | Deletes a farm. |
| 58 | `fetch_farm_crops` | async def |  | Lists the crops on one farm, newest first, one page at a time. |
| 72 | `fetch_farm_crop_by_id` | async def |  | Gets one farm crop by id, or None if missing or not visible. |
| 80 | `create_farm_crop` | async def |  | Inserts a crop on a farm and returns the new row. |
| 88 | `update_farm_crop` | async def |  | Updates a farm crop and returns the changed row. |
| 95 | `delete_farm_crop` | async def |  | Deletes a farm crop. |
| 101 | `fetch_farmer_profile` | async def |  | Gets the user's farmer profile, or None if not created yet. |
| 108 | `upsert_farmer_profile` | async def |  | Creates or updates the user's farmer profile. |

### [backend/app/farmer/router.py](../backend/app/farmer/router.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 24 | `list_farms` | async def | GET /farms | GET /farms: the caller's farms. |
| 30 | `create_farm` | async def | POST /farms | POST /farms: create a farm. |
| 36 | `get_farm` | async def | GET /farms/{farm_id} | GET /farms/{id}: one farm. |
| 42 | `update_farm` | async def | PATCH /farms/{farm_id} | PATCH /farms/{id}: change a farm. |
| 50 | `delete_farm` | async def | DELETE /farms/{farm_id} | DELETE /farms/{id}: delete a farm. |
| 56 | `list_farm_crops` | async def | GET /farms/{farm_id}/crops | GET /farms/{id}/crops: the crops on a farm. |
| 64 | `create_farm_crop` | async def | POST /farms/{farm_id}/crops | POST /farms/{id}/crops: add a crop to a farm. |
| 72 | `get_farm_crop` | async def | GET /crops/{farm_crop_id} | GET /crops/{id}: one recorded crop. |
| 78 | `update_farm_crop` | async def | PATCH /crops/{farm_crop_id} | PATCH /crops/{id}: change only the fields sent. |
| 86 | `delete_farm_crop` | async def | DELETE /crops/{farm_crop_id} | DELETE /crops/{id}: remove a recorded crop. |
| 92 | `get_farmer_profile` | async def | GET /profile | GET /profile: the caller's farmer profile, or null. |
| 98 | `upsert_farmer_profile` | async def | PUT /profile | PUT /profile: create or update the caller's farmer profile. |

### [backend/app/farmer/schemas.py](../backend/app/farmer/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 9 | `FarmInput` | class |  | Body for creating a farm. |
| 20 | `FarmUpdateInput` | class |  | Body for editing a farm; every field is optional. |
| 31 | `FarmCropInput` | class |  | Body for adding or editing a crop on a farm. |
| 42 | `FarmerProfileInput` | class |  | Body for saving the farmer profile. |
| 51 | `Farm` | class |  | A farm as the API returns it. |
| 64 | `CropRef` | class |  | A crop's id and name, embedded in a farm crop. |
| 70 | `FarmCrop` | class |  | A crop recorded on a farm. |
| 84 | `FarmCropWithCrop` | class |  | Reads embed the crop; create and update return the bare row. |
| 91 | `FarmerProfile` | class |  | The farmer's profile details. |

### [backend/app/farmer/service.py](../backend/app/farmer/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 11 | `_location` | def |  | Builds the location object, or None when no part of it is given. |
| 18 | `fetch_farms` | async def |  | Lists the caller's own farms. |
| 23 | `fetch_farm_by_id` | async def |  | Gets one farm, or a 404 if not found. |
| 31 | `create_farm` | async def |  | Creates a farm for the caller from the request body. |
| 43 | `update_farm` | async def |  | Updates only the fields sent; country, province and city become one location. |
| 53 | `delete_farm` | async def |  | Deletes a farm. |
| 58 | `fetch_farm_crops` | async def |  | Lists the crops on a farm. |
| 63 | `fetch_farm_crop_by_id` | async def |  | Gets one farm crop, or a 404 if not found. |
| 71 | `create_farm_crop` | async def |  | Adds a crop to a farm. |
| 76 | `update_farm_crop` | async def |  | Updates a farm crop with the given changes. |
| 81 | `delete_farm_crop` | async def |  | Deletes a farm crop. |
| 86 | `fetch_farmer_profile` | async def |  | Gets the caller's farmer profile. |
| 91 | `upsert_farmer_profile` | async def |  | Saves the caller's farmer profile. |

### [backend/app/inventory/alerts.py](../backend/app/inventory/alerts.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 20 | `stock_alert` | def |  | The alert for one ProductView, or None when it is stocked above its threshold. |
| 43 | `alerts_for` | def |  | Builds the alert list for many products, dropping those with no alert. |
| 52 | `list_alerts` | async def |  | Lists the dealer's stock alerts, optionally only low or only out of stock. |
| 62 | `get_settings` | async def |  | Reads the dealer's alert settings, or the defaults if never saved. |
| 71 | `save_settings` | async def |  | Saves the dealer's alert settings. |
| 80 | `get_alerts` | async def | GET /alerts | GET: every stock alert of the dealer. |
| 86 | `get_low_stock` | async def | GET /alerts/low-stock | GET: only the low-stock alerts. |
| 92 | `get_out_of_stock` | async def | GET /alerts/out-of-stock | GET: only the out-of-stock alerts. |
| 98 | `get_alert_settings` | async def | GET /alerts/settings | GET: the dealer's alert settings. |
| 104 | `put_alert_settings` | async def | PUT /alerts/settings | PUT: saves the dealer's alert settings. |

### [backend/app/inventory/dashboard.py](../backend/app/inventory/dashboard.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 29 | `daily_trend` | def |  | Units in and out per UTC day for the last `days` days, today included, with empty days as zero so a chart has |
| 46 | `trend_movements` | async def |  | Every non-transfer movement of the last `days` days. Every page is read: one capped read (PostgREST returns at |
| 61 | `build_dashboard` | async def |  | Gathers the totals, recent movements, alerts, trend and sync failures in one answer. |
| 113 | `get_dashboard` | async def | GET /dashboard | GET: the dealer's inventory dashboard. |

### [backend/app/inventory/errors.py](../backend/app/inventory/errors.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 45 | `stock_errors` | def |  | Turns database errors from the stock functions into clear API errors with a status code. |

### [backend/app/inventory/exports.py](../backend/app/inventory/exports.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 108 | `_runs_as_formula` | def |  | True when a cell starts with =, +, - or @, which a spreadsheet would run as a formula. |
| 119 | `_cell` | def |  | Numbers stay unformatted, dates ISO, booleans plain words, an unknown value empty. |
| 132 | `table_rows` | def |  | The report's rows as flat dicts keyed by COLUMNS[report]. |
| 149 | `to_csv` | def |  | Writes the report's rows as CSV bytes. |
| 161 | `_remove_expired` | async def |  | Deletes this dealer's exports older than KEEP_FOR. A failure here is logged, not raised: an old file left a |
| 179 | `create_export` | async def |  | Builds the report CSV, uploads it to the dealer's folder and returns a signed link. |
| 206 | `post_export` | async def | POST /exports | One report as a CSV file; the link in the answer is valid for ten minutes. |

### [backend/app/inventory/idempotent.py](../backend/app/inventory/idempotent.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 21 | `idempotency_key` | async def |  | The optional header, as a dependency the routes share (8 to 128 characters, checked by idempotency.begin). |
| 26 | `run_once` | async def |  | Runs `work` once per (dealer, key, endpoint). `endpoint` scopes the key, so the same key on two routes is two |

### [backend/app/inventory/movements.py](../backend/app/inventory/movements.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 32 | `day_start` | def |  | Days are UTC days, as everywhere else in the API (admin analytics buckets the same way). |
| 38 | `list_movements` | async def |  | Lists the dealer's stock movements with the given filters. |
| 60 | `get_movement` | async def |  | Returns one movement, or 404. |
| 67 | `record` | async def |  | One movement through record_movement, returned as the ledger row it wrote. |
| 88 | `get_movements` | async def | GET /movements | The ledger, newest first. `source` may repeat; `from` and `to` are inclusive dates (UTC). |
| 106 | `get_one_movement` | async def | GET /movements/{movement_id} | GET: one movement. |
| 115 | `post_stock_in` | async def | POST /movements/stock-in | POST: records new stock arriving (Stock In). |
| 134 | `post_stock_out` | async def | POST /movements/stock-out | POST: records stock leaving (Stock Out). |
| 153 | `post_adjustment` | async def | POST /movements/adjustment | POST: records a manual correction with its reason. |

### [backend/app/inventory/products.py](../backend/app/inventory/products.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 21 | `product_view` | def |  | A product row with its embedded stock and listings (repository.PRODUCT_SELECT) made into a ProductView. |
| 33 | `_default_location_id` | async def |  | The id of the dealer's default location, or None. |
| 39 | `list_products` | async def |  | Lists the dealer's products with their stock and linked listings. |
| 46 | `get_product` | async def |  | Returns one product view, or 404. |
| 54 | `create_product` | async def |  | Creates a product; without its own threshold it takes the dealer's default. |
| 65 | `update_product` | async def |  | Updates a product and returns its fresh view. |
| 71 | `delete_product` | async def |  | Unlinks its listings (they fall back to their own quantity, as before the IMS), then deletes the product, or |
| 79 | `link_listing` | async def |  | Points one of the dealer's own listings at this product, so its availability and dispatch use the product's |
| 91 | `unlink_listing` | async def |  | Unlinks one of the dealer's listings from this product. |
| 104 | `get_products` | async def | GET /products | GET: the dealer's products. |
| 112 | `post_product` | async def | POST /products | POST: creates a product. |
| 118 | `get_one_product` | async def | GET /products/{product_id} | GET: one product. |
| 124 | `patch_product` | async def | PATCH /products/{product_id} | PATCH: updates a product. |
| 132 | `remove_product` | async def | DELETE /products/{product_id} | DELETE: removes a product. |
| 138 | `post_product_listing` | async def | POST /products/{product_id}/listings | POST: links a marketplace listing to a product. |
| 146 | `remove_product_listing` | async def | DELETE /products/{product_id}/listings/{listing_id} | DELETE: unlinks a marketplace listing from a product. |

### [backend/app/inventory/purchasing.py](../backend/app/inventory/purchasing.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 33 | `list_suppliers` | async def |  | Lists the dealer's suppliers, inactive ones too unless asked not to. |
| 38 | `get_supplier` | async def |  | Returns one supplier, or 404. |
| 46 | `create_supplier` | async def |  | Creates a supplier. |
| 51 | `update_supplier` | async def |  | Updates a supplier and returns it. |
| 58 | `delete_supplier` | async def |  | Deletes a supplier; its purchases keep their record. |
| 68 | `list_purchases` | async def |  | Lists the dealer's purchases, optionally by status. |
| 73 | `get_purchase` | async def |  | Returns one purchase with its lines, or 404. |
| 81 | `_get_draft` | async def |  | Returns the purchase only while it is a draft; refuses otherwise. |
| 93 | `_refused_as_transition` | async def |  | A 22023 from a purchase function is either a figure or shape the dealer must fix, or "This purchase is already |
| 103 | `_purchase_fields` | def |  | The purchase header fields to store (no items, no null purchase date). |
| 108 | `create_purchase` | async def |  | A draft with its lines, in one transaction (create_purchase). The function refuses a supplier, product or |
| 116 | `update_purchase` | async def |  | Edits a draft. With `items`, the lines and the header changes are one replace_purchase_items call under the |
| 134 | `receive_purchase` | async def |  | Moves the stock in, one PURCHASE movement per line, in one transaction. A purchase that is no longer a draft is |
| 150 | `cancel_purchase` | async def |  | Cancels a draft purchase. |
| 162 | `get_suppliers` | async def | GET /suppliers | GET: the dealer's suppliers. |
| 170 | `post_supplier` | async def | POST /suppliers | POST: creates a supplier. |
| 176 | `get_one_supplier` | async def | GET /suppliers/{supplier_id} | GET: one supplier. |
| 182 | `patch_supplier` | async def | PATCH /suppliers/{supplier_id} | PATCH: updates a supplier. |
| 190 | `remove_supplier` | async def | DELETE /suppliers/{supplier_id} | DELETE: removes a supplier. |
| 199 | `get_purchases` | async def | GET /purchases | GET: the dealer's purchases, optionally by status. |
| 209 | `post_purchase` | async def | POST /purchases | POST: creates a draft purchase (once per Idempotency-Key). |
| 228 | `get_one_purchase` | async def | GET /purchases/{purchase_id} | GET: one purchase. |
| 234 | `patch_purchase` | async def | PATCH /purchases/{purchase_id} | PATCH: edits a draft purchase. |
| 242 | `post_receive_purchase` | async def | POST /purchases/{purchase_id}/receive | POST: receives a purchase, moving its stock in. |
| 248 | `post_cancel_purchase` | async def | POST /purchases/{purchase_id}/cancel | POST: cancels a draft purchase. |

### [backend/app/inventory/reports.py](../backend/app/inventory/reports.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 70 | `report_period` | def |  | The report's first and last day (default: the last days up to today); refuses a bad range. |
| 80 | `_q` | def |  | A quantity or an amount as the report shows it: two decimals. Every ledger quantity has at most two (B1), so a |
| 88 | `_days` | def |  | Every day from `start` to `to`, inclusive. |
| 93 | `_envelope` | def |  | The period fields every report answer starts with. |
| 98 | `_day_of` | def |  | The UTC day (YYYY-MM-DD) a movement happened on. |
| 103 | `_movements` | async def |  | Every movement of the dealer inside the period. |
| 110 | `_products` | async def |  | Every product as a ProductView keyed by id, and the default location (the one the marketplace sells from, D8). |
| 120 | `_label` | def |  | A product's SKU and name for a report row. |
| 125 | `_flows` | def |  | Units in and out per `key` of a movement. |
| 135 | `_sold` | def |  | A sale's units, net: an `in` row under a sales source gives units back, so it counts against the sales. |
| 145 | `stock_summary` | async def |  | Stock summary: each product's stock now and its units in and out in the period. |
| 170 | `valuation` | async def |  | Stock on hand at cost price (SRDS §18 inventory value, the dashboard's rule) per product, with the total. |
| 201 | `movements_by_source` | async def |  | Totals per SRDS §24 source, every source listed (zero when unused) so a chart keeps the same bars. |
| 223 | `low_out_of_stock` | async def |  | The alert list (alerts.py: the default location against the reorder threshold, as the low-stock notification |
| 255 | `supplier_purchases` | async def |  | Purchases received in the period (SRDS §17 suppliers), by supplier: how many, how many units, the cost. |
| 294 | `sales_split` | async def |  | Marketplace orders against local sales (SRDS §25 keeps the two sources apart) per day and per product. |
| 328 | `analytics` | async def |  | The daily in/out trend, the fastest and slowest movers among active products (units out per day, any outward |
| 373 | `reconciliation` | async def |  | inventory_reconciliation() per product (SRDS §25), named, the unbalanced ones first: those are what the dealer |
| 395 | `_reconciliation_report` | async def |  | The reconciliation report with the period signature (the period is ignored). |
| 416 | `period_query` | async def |  | `from` and `to` of every report route, resolved to the period (report_period). |
| 426 | `get_stock_summary` | async def | GET /reports/stock-summary | GET: the stock summary report. |
| 434 | `get_valuation` | async def | GET /reports/valuation | GET: the stock valuation report. |
| 442 | `get_movements_by_source` | async def | GET /reports/movements-by-source | GET: the movements-by-source report. |
| 450 | `get_low_out_of_stock` | async def | GET /reports/low-out-of-stock | GET: the low and out-of-stock report. |
| 458 | `get_supplier_purchases` | async def | GET /reports/supplier-purchases | GET: the supplier purchases report. |
| 466 | `get_sales_split` | async def | GET /reports/sales-split | GET: the marketplace against local sales report. |
| 474 | `get_analytics` | async def | GET /reports/analytics | GET: the analytics report (trend, fast and slow movers, best sellers). |
| 482 | `get_reconciliation_report` | async def | GET /reports/reconciliation | GET: the reconciliation report over the whole ledger. |

### [backend/app/inventory/repository.py](../backend/app/inventory/repository.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 22 | `_editable` | def |  | Refuses a table that is not written directly through these helpers. |
| 29 | `_two_decimals` | def |  | Rounds a computed quantity to two decimals before it reaches the database. |
| 41 | `_purchase_line` | def |  | Builds one purchase line with only the keys the database functions accept. |
| 51 | `list_rows` | async def |  | The request's page of rows, or every row when the request has no page. A page is at most MAX_LIMIT rows, so a |
| 68 | `list_active_or_all` | async def |  | Lists a table's rows by name, only active ones unless asked for all. |
| 77 | `fetch_row` | async def |  | Reads one row by id, or None. |
| 84 | `create_row` | async def |  | Inserts a row for the dealer into an editable table and returns it. |
| 91 | `update_row` | async def |  | Updates a row in an editable table and returns it. |
| 98 | `delete_row` | async def |  | Deletes one row from an editable table. |
| 105 | `delete_or_deactivate` | async def |  | Deletes a row with no history; one that stock rows or ledger movements point at is kept (the ledger must stay |
| 122 | `fetch_stock` | async def |  | Reads stock levels, optionally for one product or one location. |
| 132 | `fetch_movements` | async def |  | The ledger, newest first. `since` is inclusive and `before` exclusive (ISO timestamps). With no `limit` the |
| 165 | `fetch_transfer_movements` | async def |  | Reads both movements (out and in) of one transfer. |
| 174 | `record_movement` | async def |  | Records one stock movement through the database's record_movement function. |
| 199 | `transfer_stock` | async def |  | Moves stock between two locations through the database's transfer function. |
| 223 | `fetch_products` | async def |  | The request's page of products, or with `paged=False` every one of them, read page by page (the alerts, the |
| 241 | `fetch_product` | async def |  | Reads one product with its stock and linked listings, or None. |
| 253 | `fetch_owned_listing` | async def |  | Reads one of the dealer's own listings, or None. |
| 266 | `set_listing_product` | async def |  | Links (or, with None, unlinks) one of the dealer's own listings. The owner filter and the listings policy keep it |
| 280 | `link_unlinked_listing` | async def |  | Links one of the dealer's own listings to a product only while the listing has none (B2 re-verification N1). |
| 296 | `unlink_product_listings` | async def |  | Lets go of the product's listings (they fall back to their own quantity), sparing `except_listing_id`: an edit |
| 317 | `fetch_default_location` | async def |  | Reads the dealer's default location, or None. |
| 323 | `fetch_oldest_location` | async def |  | The dealer's oldest active location (an inactive one cannot become the default, stock.INACTIVE_DEFAULT). |
| 338 | `set_default_location` | async def |  | Moves the dealer's default to one of their active locations in one transaction (set_default_location, B2 |
| 353 | `fetch_purchases` | async def |  | Lists the dealer's purchases, optionally by status and up to a limit. |
| 364 | `fetch_purchase` | async def |  | Reads one purchase with its lines, or None. |
| 372 | `create_purchase` | async def |  | A draft and its lines in one transaction (create_purchase, B2 verification F1/F2); returns its id. The function |
| 391 | `update_purchase` | async def |  | Updates a purchase header and returns it. |
| 399 | `replace_purchase_items` | async def |  | Replaces every line of a draft, and applies `header` (supplier_id, purchased_on, reference, notes) when given, |
| 414 | `receive_purchase` | async def |  | Receives a purchase through the database function, moving its stock in. |
| 423 | `fetch_alert_settings` | async def |  | Reads the dealer's alert settings, or None. |
| 430 | `upsert_alert_settings` | async def |  | Creates or updates the dealer's alert settings. |
| 440 | `fetch_sync_log` | async def |  | Lists the dealer's marketplace sync log, optionally by status. |
| 449 | `count_sync_failures` | async def |  | Counts the dealer's failed sync entries. |
| 461 | `retry_dispatch_events` | async def |  | Applies the dealer's own pending dispatch events (retry_dispatch_events, SRDS §53.39); returns how many. |
| 469 | `fetch_reconciliation` | async def |  | inventory_reconciliation() for every product. The function returns a row per product and PostgREST caps a call at |
| 484 | `_every_page` | async def |  | Every row of a query, one page at a time. `build` returns a fresh, fully ordered query each call (a builder's |
| 497 | `fetch_all_movements` | async def |  | The ledger between two ISO timestamps (`since` inclusive, `before` exclusive; either may be left open), oldest |
| 526 | `fetch_all_products` | async def |  | Every product, inactive ones too: an inactive product can still hold stock or appear in the ledger. |
| 534 | `fetch_all_names` | async def |  | `id` and `name` of every location or supplier, for labelling report rows. |
| 542 | `fetch_received_purchases` | async def |  | Purchases received between two ISO timestamps, with their lines. Drafts and cancelled purchases moved no stock, |
| 566 | `list_exports` | async def |  | The files directly in one dealer's folder, oldest first (storage objects carry `name` and `created_at`). |
| 573 | `remove_exports` | async def |  | Deletes export files from storage. |
| 578 | `upload_export` | async def |  | Uploads one CSV export to storage. |
| 584 | `sign_export` | async def |  | Makes a short-lived signed download link for an export, or None. |

### [backend/app/inventory/schemas.py](../backend/app/inventory/schemas.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 28 | `_two_decimals_at_most` | def |  | B1 refuses a finer figure rather than round it into the ledger; the API refuses it the same way, as a field |
| 50 | `_calendar_day` | def |  | A period is whole days written YYYY-MM-DD. Pydantic also reads a timestamp at midnight ('2026-10-01T00:00:00', |
| 61 | `_within_range` | def |  | Refuses a day outside the range the API accepts. |
| 99 | `_plausible_purchase_day` | def |  | Refuses a purchase date too far in the past or the future. |
| 114 | `Location` | class |  | A storage place (shop, godown, shelf) as the API returns it. |
| 127 | `LocationInput` | class |  | Body to create a location. |
| 136 | `Supplier` | class |  | A supplier as the API returns it. |
| 149 | `SupplierInput` | class |  | Body to create a supplier. |
| 158 | `Product` | class |  | A product in the dealer's own catalogue. |
| 174 | `ProductInput` | class |  | Body to create a product. |
| 186 | `StockLevel` | class |  | The quantity of one product at one location. |
| 195 | `Movement` | class |  | One line of the stock ledger. |
| 215 | `TransferInput` | class |  | Body to move stock from one location to another. |
| 224 | `PurchaseItem` | class |  | One line of a purchase. |
| 236 | `PurchaseItemInput` | class |  | One line of a purchase as the dealer sends it. |
| 244 | `Purchase` | class |  | A purchase with its lines. |
| 259 | `PurchaseInput` | class |  | Body to create a draft purchase. |
| 268 | `AlertSettings` | class |  | The dealer's alert settings. |
| 278 | `AlertSettingsInput` | class |  | Body to save the alert settings. |
| 285 | `SyncLogEntry` | class |  | One entry of the marketplace sync log. |
| 300 | `ReconciliationRow` | class |  | SRDS §25 per product: the ledger's totals by source, and whether they add up to the stock on hand. |
| 320 | `LocationUpdateInput` | class |  | Body to update a location; every field is optional. |
| 329 | `SupplierUpdateInput` | class |  | Body to update a supplier; every field is optional. |
| 338 | `ProductUpdateInput` | class |  | Body to update a product; every field is optional. |
| 350 | `ListingSummary` | class |  | The id and title of a linked marketplace listing. |
| 356 | `ProductStock` | class |  | A product's quantity at one location. |
| 361 | `ProductView` | class |  | A product with where its stock is and the marketplace listings it feeds (D8). |
| 372 | `ListingLinkInput` | class |  | Body to link a marketplace listing to a product. |
| 376 | `StockInInput` | class |  | Stock In (SRDS §22-§23): new stock arriving by hand. Purchases from a supplier go through /purchases. |
| 388 | `StockOutInput` | class |  | Stock Out (SRDS §22-§23): a local sale, a loss, or own use (OTHER). A loss or own use needs a reason, as |
| 400 | `StockOutInput._reason_when_required` | def |  | Requires a reason for every stock-out except a local sale. |
| 406 | `AdjustmentInput` | class |  | A manual correction (SRDS §23): always with a reason, so the ledger explains every change. |
| 416 | `PurchaseUpdateInput` | class |  | Edits a draft purchase. `items`, when sent, replaces every line. |
| 430 | `StockAlert` | class |  | One low or out-of-stock alert. |
| 442 | `DashboardTotals` | class |  | The headline figures of the dashboard. |
| 452 | `TrendPoint` | class |  | Units in and out on one day. |
| 460 | `Dashboard` | class |  | SRDS §18: the figures, the recent activity, the alerts and the stock trend. |
| 474 | `RetryResult` | class |  | How many sync events a retry applied. |
| 492 | `ReportPeriod` | class |  | The inclusive UTC days a report covers, and when it was computed (its stock figures are as of that moment). |
| 503 | `StockSummaryRow` | class |  | One product's row of the stock summary report. |
| 517 | `StockSummaryReport` | class |  | The stock summary report. |
| 523 | `ValuationRow` | class |  | One product's row of the valuation report. |
| 537 | `ValuationReport` | class |  | The stock valuation report. |
| 545 | `SourceTotal` | class |  | Units in and out for one movement source. |
| 556 | `MovementsBySourceReport` | class |  | The movements-by-source report. |
| 561 | `LowStockRow` | class |  | An alert row with the period's outflow and the days the stock will last. |
| 569 | `LowOutOfStockReport` | class |  | The low and out-of-stock report. |
| 576 | `SupplierPurchaseRow` | class |  | One supplier's received purchases in the period. |
| 587 | `SupplierPurchasesReport` | class |  | The supplier purchases report. |
| 595 | `SalesDay` | class |  | Marketplace and local sales on one day. |
| 602 | `SalesProduct` | class |  | One product's marketplace and local sales. |
| 611 | `SalesSplitReport` | class |  | Marketplace orders (ZARAILINK_ORDER) against local sales (LOCAL_SALE), net of any returned units. |
| 621 | `MoverRow` | class |  | A product with its units out, for the fast and slow movers. |
| 630 | `BestSellerRow` | class |  | A best-selling product with its units sold. |
| 638 | `AnalyticsReport` | class |  | The analytics report: trend, fast and slow movers, best sellers. |
| 646 | `ReconciliationReportRow` | class |  | A reconciliation row with the product's SKU and name. |
| 651 | `ReconciliationReport` | class |  | SRDS §25 over the whole ledger (it must add up to the stock on hand, so it has no period), unbalanced first. |
| 660 | `ExportInput` | class |  | Body to export a report as a CSV file. |
| 670 | `ExportResult` | class |  | The signed download link of an export. |

### [backend/app/inventory/service.py](../backend/app/inventory/service.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 43 | `_status` | def |  | The legacy `status` text from the IMS `is_active` flag. |
| 47 | `_active` | def |  | The old `status` field as the IMS `is_active` flag. |
| 61 | `_legacy_item` | def |  | A product view in the old inventory item shape. |
| 80 | `_default_location_id` | async def |  | The id of the dealer's default location, or None. |
| 86 | `_active_product` | async def |  | Returns an active product, or 404 (a deactivated one counts as deleted). |
| 95 | `legacy_list_inventory` | async def |  | Lists the dealer's products as legacy inventory items. |
| 102 | `legacy_get_inventory` | async def |  | Returns one product as a legacy inventory item. |
| 107 | `_move_to` | async def |  | Brings the default location's stock to `target` with one MANUAL_ADJUSTMENT (none when it is already there). |
| 122 | `_owned_listing` | async def |  | Returns one of the dealer's own listings; refuses one linked to another item. |
| 132 | `legacy_create_inventory` | async def |  | A product named after its listing (or `Item <SKU>`), linked to that listing, with the starting stock recorded as |
| 175 | `_move_listing` | async def |  | Points the item at `new_listing` (or at none). The new listing is taken first, and only while no other item |
| 190 | `legacy_update_inventory` | async def |  | Updates a product through the legacy item fields. |
| 212 | `legacy_delete_inventory` | async def |  | Unlinks the listing (it falls back to its own quantity), then deletes the product, or deactivates it when the |
| 221 | `_legacy_transaction` | def |  | A ledger movement in the old inventory transaction shape. |
| 237 | `legacy_list_transactions` | async def |  | Lists a product's movements as legacy transactions. |
| 243 | `legacy_adjust_stock` | async def |  | The old adjustment types as ledger movements at the default location: |
| 277 | `_legacy_store` | def |  | A location in the old store shape. |
| 294 | `_location_fields` | def |  | Maps legacy store fields to location fields. |
| 302 | `legacy_list_stores` | async def |  | Lists the dealer's locations as legacy stores. |
| 307 | `legacy_get_store` | async def |  | Returns one location as a legacy store, or 404. |
| 315 | `legacy_create_store` | async def |  | Creates a location from a legacy store body. |
| 320 | `legacy_update_store` | async def |  | Updates a location from a legacy store body. |
| 325 | `legacy_delete_store` | async def |  | Deletes (or deactivates) a location. |
| 333 | `_legacy_supplier` | def |  | A supplier in the old supplier shape. |
| 339 | `_supplier_fields` | def |  | Maps legacy supplier fields to IMS supplier fields. |
| 346 | `legacy_list_suppliers` | async def |  | Lists the dealer's suppliers in the old shape. |
| 351 | `legacy_get_supplier` | async def |  | Returns one supplier in the old shape, or 404. |
| 359 | `legacy_create_supplier` | async def |  | Creates a supplier from the legacy body. |
| 364 | `legacy_update_supplier` | async def |  | Updates a supplier from the legacy body. |
| 372 | `legacy_delete_supplier` | async def |  | Deletes a supplier through the legacy route. |
| 380 | `fetch_dealer_inventory_summary` | async def |  | For the dealer analytics (common/analytics): the low-stock count (at or under the threshold at the default |

### [backend/app/inventory/stock.py](../backend/app/inventory/stock.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 26 | `ensure_default_location` | async def |  | The dealer's default location, the one marketplace dispatch takes from (D8). A dealer with none yet gets a |
| 50 | `_make_default` | async def |  | Moves the default to `location_id` with set_default_location: one transaction, the current default locked first, |
| 61 | `list_locations` | async def |  | Lists the dealer's locations, inactive ones too unless asked not to. |
| 66 | `get_location` | async def |  | Returns one location, or 404. |
| 79 | `create_location` | async def |  | Creates a location; the first one, or one asked for, becomes the default. |
| 94 | `update_location` | async def |  | Updates a location, and moves the default to it when asked. |
| 106 | `delete_location` | async def |  | A location with stock or history is deactivated, not deleted (the ledger keeps pointing at it). The default |
| 116 | `list_stock` | async def |  | Lists stock levels, optionally for one product or one location. |
| 120 | `transfer` | async def |  | Both halves of the transfer (one TRANSFER out, one TRANSFER in, sharing a transfer id; SRDS §24). |
| 139 | `get_stock` | async def | GET /stock | GET: stock levels by product and location. |
| 150 | `post_transfer` | async def | POST /stock/transfer | POST: moves stock between two locations (once per Idempotency-Key). |
| 161 | `get_locations` | async def | GET /locations | GET: the dealer's locations. |
| 169 | `post_location` | async def | POST /locations | POST: creates a location. |
| 175 | `get_one_location` | async def | GET /locations/{location_id} | GET: one location. |
| 181 | `patch_location` | async def | PATCH /locations/{location_id} | PATCH: updates a location. |
| 189 | `remove_location` | async def | DELETE /locations/{location_id} | DELETE: removes or deactivates a location. |

### [backend/app/inventory/sync.py](../backend/app/inventory/sync.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 22 | `list_sync_log` | async def |  | Lists the dealer's marketplace sync log, optionally by status. |
| 26 | `retry_pending` | async def |  | Re-applies the dealer's own pending dispatch events, oldest first. Idempotent: a line already deducted is |
| 39 | `get_sync_log` | async def | GET /sync/log | GET: the sync log. |
| 47 | `post_sync_retry` | async def | POST /sync/retry | POST: retries the dealer's pending marketplace sync events. |

### [backend/app/main.py](../backend/app/main.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 38 | `lifespan` | async def |  | Startup and shutdown: logging, Sentry, the AI model and shared Supabase clients. |
| 93 | `liveness` | def | GET /health/live | Process is up and serving — says nothing about Supabase reachability. See /health/ready |
| 100 | `health` | def | GET /health | Deprecated alias for /health/live, kept for one release for any external monitor already |
| 108 | `readiness` | async def | GET /health/ready | Readiness check: confirms the database answers. |
| 124 | `version` | def | GET /version | Returns the AI model version and the environment name. |

### [backend/app/middleware/http_middleware.py](../backend/app/middleware/http_middleware.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 22 | `RequestIDMiddleware` | class |  | Trusts an inbound `X-Request-ID` if present (an upstream proxy/load balancer's own id, |
| 28 | `RequestIDMiddleware.__init__` | def |  |  |
| 32 | `RequestIDMiddleware.__call__` | async def |  | Adds the request id to the log context and to the response headers. |
| 49 | `SecurityHeadersMiddleware` | class |  | A pure JSON API serves no HTML except Swagger/ReDoc (already gated to dev-only elsewhere), |
| 53 | `SecurityHeadersMiddleware.__init__` | def |  |  |
| 57 | `SecurityHeadersMiddleware.__call__` | async def |  | Adds the security headers to every HTTP response. |
| 78 | `MaxBodySizeMiddleware` | class |  | Rejects an oversized request body before it is buffered. Comfortably above the largest legitimate |
| 88 | `MaxBodySizeMiddleware.__init__` | def |  |  |
| 93 | `MaxBodySizeMiddleware._too_large` | def |  | The 413 error returned when a body is too large. |
| 97 | `MaxBodySizeMiddleware.__call__` | async def |  | Rejects a request whose declared or streamed body is over the limit. |

### [backend/app/middleware/rate_limit.py](../backend/app/middleware/rate_limit.py)

| Line | Name | Kind | Route | Purpose |
|---|---|---|---|---|
| 19 | `rate_limit_key` | def |  | P5 (item 4): buckets by the caller's bearer token when there is one, else by IP — so one heavy |
| 52 | `_find_endpoint` | def |  | The endpoint function this request will run, found the way FastAPI itself routes. |
| 68 | `RateLimitMiddleware` | class |  | slowapi's default-limit check as a pure ASGI middleware, with the route lookup above. The limiting |
| 74 | `RateLimitMiddleware.__init__` | def |  |  |
| 78 | `RateLimitMiddleware.__call__` | async def |  | Checks the route's rate limit before running it, and returns 429 when it is exceeded. |


## App (React Native, `frontend/`)


### [frontend/admin/components/AdminActionSheet.tsx](../frontend/admin/components/AdminActionSheet.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 37 | `AdminActionSheet` | function | The one confirmation every admin act goes through (suspend, hide, dismiss, retire, remove): a ConfirmSheet whose button names the act, which stays open with the typed reason if the server refuses, and then a Snackbar wit |
| 9 | `AdminAction` | type | One admin act that needs a confirmation (AD-04, BR-15): what it does in words, the reason the audit log keeps where the API takes one, and what to say when it is done. |

### [frontend/admin/components/AdminMenu.tsx](../frontend/admin/components/AdminMenu.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 156 | `AdminMenu` | function | The admin's menu (D19, a dropdown since D20): every admin screen in one place, grouped, each group opening and closing, with what is waiting beside the queues. It drops down from the Menu bar under the app bar (`top` is  |
| 294 | `AdminMenuBar` | function | The admin's Menu button (D20), in the left corner under the Overview's app bar: the menu's name and what is waiting across the queues. Pressing it drops the menu down from its lower edge. |

### [frontend/admin/components/DocumentViewer.tsx](../frontend/admin/components/DocumentViewer.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 32 | `DocumentViewer` | function | The application's photographed documents, full screen, from their ten-minute signed links (SRDS §12): pinch or double-tap to zoom (a CNIC number is unreadable otherwise), next and previous through the set, and each photo |

### [frontend/admin/components/LoadMore.tsx](../frontend/admin/components/LoadMore.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 16 | `LoadMore` | function | The end of a paged admin list: a button that asks for the next page (AD-02). Nothing when the list has ended. |

### [frontend/admin/components/UrduTextField.tsx](../frontend/admin/components/UrduTextField.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 17 | `UrduTextField` | const fn | The Urdu field beside an English one (categories, units, required documents, the disease advice). The admin edits both whatever the console's language, so the field sets its own direction rather than following the layout |

### [frontend/admin/hooks/admin.ts](../frontend/admin/hooks/admin.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 88 | `useAdminAnalytics` | function | Reads the admin analytics (monthly charts). |
| 93 | `usePlatformStats` | function | Reads the platform totals: users by role, listings and orders. |
| 101 | `useAuditLogPages` | function | The audit log newest first, a page at a time, filtered on the server by one SRDS §51 event name when `action` is given and by one table when `entity` is. |
| 110 | `useAuditEvents` | function | The §51 event names and labels; reference data, so it is kept for the session. |
| 115 | `useAdminQueues` | function | The Overview's queue counts (SRDS §14). |
| 120 | `useOrderPages` | function | Every order a page at a time, or only the disputed ones (the dispute queue). |
| 143 | `useProfilePages` | function | Users, filtered by the server on role and account status. Dealer applications are decided from Approvals, after reading them (A3b). |
| 152 | `useSetProfileSuspended` | function | Suspends or reactivates a user account, then refreshes admin data. |
| 161 | `useDecideDealerApplication` | function | Approves or rejects a dealer application, then refreshes admin data. |
| 171 | `useUpdateUserRole` | function | Changes a user's role, then refreshes admin data. |
| 182 | `useModerationListingPages` | function | Every listing for moderation, a page at a time. |
| 187 | `useSetListingStatus` | function | A moderation change to a listing shows in the marketplace as well as in the admin list. |
| 212 | `useAdminCategories` | function | Every category with its English and Urdu name, untranslated. The list is short, so every page is read. |
| 217 | `useSaveCategory` | function | Creates a category, or updates it when an id is given. |
| 227 | `useDeleteCategory` | function | Deletes a category. |
| 235 | `useExpertVerifications` | function | Lists expert verification requests, optionally by status. |
| 244 | `useReviewVerification` | function | Approves or rejects an expert's verification with notes. |
| 266 | `useExpertApplication` | function | Reads one expert's application for the detail screen. |
| 279 | `useDealerApplications` | function | Lists dealer applications with the given account status. |
| 288 | `useDealerApplication` | function | Reads one dealer's application for the detail screen. |
| 302 | `useApplicationDocumentUrl` | function | A ten-minute signed link to one application document, asked for when the admin opens it and never kept in the cache. The server looks the file up from the document's own row under that applicant. |
| 321 | `useApplicationDocumentLinks` | function | Fresh links to a set of photographed documents, asked for each time the viewer opens (`enabled`) and dropped when it closes, because a link lasts ten minutes. A document whose link cannot be had is left out; if none can, |
| 347 | `useAllRequiredDocuments` | function | Reads every required-document entry, including retired ones. |
| 352 | `useSaveRequiredDocument` | function | Creates a required-document entry, or updates it when an id is given. |
| 369 | `useReportPages` | function | The abuse reports, a page at a time, optionally by status. |
| 431 | `useReportTarget` | function | The reported item behind one report, read when its sheet opens (not once for every row of the list). |
| 466 | `useModerateReport` | function | Takes the action a report calls for, then resolves the report with the admin's reason as its notes (BR-15). |
| 484 | `useDismissReport` | function | Dismisses a report with the admin's notes. |
| 502 | `useAiActivity` | function | Reads the AI activity counts for the recent window. |
| 507 | `useDiseaseKnowledge` | function | Reads every disease knowledge entry. |
| 512 | `useDiseaseKnowledgeEntry` | function | Reads one disease knowledge entry by its model class label. |
| 534 | `useUpdateDiseaseKnowledge` | function | Saves an admin's edit of a disease knowledge entry. |
| 544 | `useReviewDiseaseKnowledge` | function | Marks a disease knowledge entry as reviewed. |
| 550 | `useReviewDiseaseKnowledgeUrdu` | function | Marks an entry's Urdu advice as reviewed (D21), separately from the English. |
| 558 | `useAdminOrder` | function | Reads one order with its history and payment for the admin. |
| 563 | `useCancelOrderAsAdmin` | function | An admin cancellation changes the order for its buyer and seller too, so their order lists refetch. |
| 576 | `useResolveDispute` | function | Settling a dispute changes the order for its buyer and seller too, so their order lists refetch. |
| 592 | `useAdminConsultations` | function | Lists consultations, optionally by status and minimum age in days. |
| 601 | `useAdminConsultation` | function | Reads one consultation for the admin's detail screen. |
| 610 | `useModerateConsultation` | function | Closing or cancelling a consultation changes it for the farmer and the expert too. |
| 626 | `useModerationReviews` | function | Reads the reviews for moderation. |
| 631 | `useSetReviewHidden` | function | Hiding or restoring a review changes what buyers read on the listing and the seller's rating. |
| 136 | `ProfileFilter` | type |  |
| 310 | `DocumentLink` | type | A photographed document's name and its fresh signed link. |
| 374 | `ReportTarget` | type | The reported item as the admin needs to judge it: what it is, what it says, and the facts around it. |

### [frontend/admin/hooks/useAdminPages.ts](../frontend/admin/hooks/useAdminPages.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 14 | `useAdminPages` | function | One admin list read a page at a time (AD-02): the API caps a request at 100 rows, so a list that needs more has to ask again from where the last page ended, using the `Link: rel="next"` header `apiFetchPage` reads. `rows |

### [frontend/admin/i18n/translations.ts](../frontend/admin/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 11 | `useAdminText` | function | The admin console's translate function: `t('dashboard.title')`. |
| 19 | `adminText` | function | For text made outside React (a thrown error, a label map): read in the current language when it is called. |
| 16 | `AdminText` | type | The translate function's type, for helpers that build text from it (the audit summaries, form schemas). |

### [frontend/admin/screens/AdminOrderDetailScreen.tsx](../frontend/admin/screens/AdminOrderDetailScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 67 | `AdminOrderDetailScreen` | function | One order as the admin sees it (SRDS §14): what was bought, by whom, its timeline and payment, and the admin's cancellation with a reason both parties read, and the settlement of a dispute. Both are audited by the API as |

### [frontend/admin/screens/AiActivityScreen.tsx](../frontend/admin/screens/AiActivityScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 23 | `AiActivityScreen` | function | The AI module at a glance (SRDS §37): scans, failures, low-confidence results and expert referrals over the recent window, then the same per day. Counts only: the admin sees no image and no farmer here. |

### [frontend/admin/screens/AnalyticsScreen.tsx](../frontend/admin/screens/AnalyticsScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 30 | `AdminAnalyticsScreen` | function | Shows the analytics charts, refreshed when the screen gains focus. |

### [frontend/admin/screens/ApplicationDetailScreen.tsx](../frontend/admin/screens/ApplicationDetailScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 78 | `ApplicationDetailScreen` | function | One dealer or expert application, as SRDS §12 lists it (D4): who applied and where it stands, the documents named by what they are (each opens in a zoomable viewer, or the phone's PDF viewer), the business or professiona |

### [frontend/admin/screens/ApprovalsScreen.tsx](../frontend/admin/screens/ApprovalsScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 32 | `ApprovalsScreen` | function | The admin's review queue (SRDS §12): dealer and expert applications that were submitted, oldest first, and those already decided. A decision is made only from an application's own screen, after reading it and its documen |

### [frontend/admin/screens/AuditLogScreen.tsx](../frontend/admin/screens/AuditLogScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 38 | `AuditLogScreen` | function | Every admin action, newest first, in plain words (BR-15, SRDS §51). The event filter asks the server for one §51 event, from the list of event names the API publishes (/admin/audit-events), so no matching entry is missed |

### [frontend/admin/screens/CategoryManagementScreen.tsx](../frontend/admin/screens/CategoryManagementScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 31 | `CategoryManagementScreen` | function | The marketplace categories (SRDS §8). Every change is audited by the API (BR-15), an Urdu name too. The list and the editor read the raw admin list (/marketplace/admin/categories), never the marketplace's translated one: |

### [frontend/admin/screens/ConsultationModerationDetailScreen.tsx](../frontend/admin/screens/ConsultationModerationDetailScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 43 | `ConsultationModerationDetailScreen` | function | One consultation as the admin moderates it (SRDS §14): who asked whom about what, the AI report it started from (if any, advisory only: BR-13), and Close or Cancel with a reason the farmer and the expert read. Moderation |

### [frontend/admin/screens/ConsultationModerationScreen.tsx](../frontend/admin/screens/ConsultationModerationScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 30 | `ConsultationModerationScreen` | function | Every consultation on the platform (SRDS §14), filtered on the server by status and by age. The admin opens one to close or cancel it; the list itself changes nothing. |

### [frontend/admin/screens/DashboardScreen.tsx](../frontend/admin/screens/DashboardScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 27 | `AdminDashboardScreen` | function | Shows the admin Overview with stats and the 'needs attention' queues. |

### [frontend/admin/screens/DiseaseKnowledgeEditScreen.tsx](../frontend/admin/screens/DiseaseKnowledgeEditScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 119 | `DiseaseKnowledgeEditScreen` | function | One disease knowledge entry (SRDS §37), in English and in Urdu side by side whatever the console's language (D21). Each language is reviewed on its own: saving a change to a reviewed language sends that language back to  |

### [frontend/admin/screens/DiseaseKnowledgeScreen.tsx](../frontend/admin/screens/DiseaseKnowledgeScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 26 | `DiseaseKnowledgeScreen` | function | The disease knowledge base the AI report reads (SRDS §37): one entry per class the model can predict. An entry stays pending until a qualified agronomist reviews it; edits are audited by the API (BR-15). |

### [frontend/admin/screens/ListingModerationScreen.tsx](../frontend/admin/screens/ListingModerationScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 32 | `ListingModerationScreen` | function | Every listing, hidden and sold ones too, so the admin can hide one that breaks the rules and list it again (SRDS §8). The API takes a status and nothing else for a listing, so no reason is asked; the audit row records wh |

### [frontend/admin/screens/ModerationScreen.tsx](../frontend/admin/screens/ModerationScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 33 | `ModerationScreen` | function | The admin's Moderation tab: every moderation screen, one row each, with what is waiting beside the queues (the same server counts as the Overview and the side menu, /admin/queues). |

### [frontend/admin/screens/PlatformOrdersScreen.tsx](../frontend/admin/screens/PlatformOrdersScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 23 | `PlatformOrdersScreen` | function | Platform-wide order overview: every order, not scoped to a buyer or seller. The Overview's "Disputes" tile opens it filtered to disputed orders, and that filter runs in the database (/admin/orders?status=disputed), so no |

### [frontend/admin/screens/ReferenceDataScreen.tsx](../frontend/admin/screens/ReferenceDataScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 50 | `ReferenceDataScreen` | function | The lists the app offers as choices: currencies and units (SRDS §8). Every change is audited by the API (BR-15), the Urdu names too. |

### [frontend/admin/screens/ReportsScreen.tsx](../frontend/admin/screens/ReportsScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 51 | `ReportsScreen` | function | The reports people sent about listings, users, reviews and messages (SRDS §8). A row opens the reported item with the reason it was reported; from there the admin acts on it or dismisses the report, and either way writes |

### [frontend/admin/screens/RequiredDocumentsScreen.tsx](../frontend/admin/screens/RequiredDocumentsScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 50 | `RequiredDocumentsScreen` | function | The documents dealers and experts are asked for (SRDS §7: "the exact required documents should be configurable"). An entry is never deleted, only retired, because sent documents point at it; every change is audited by th |

### [frontend/admin/screens/ReviewModerationScreen.tsx](../frontend/admin/screens/ReviewModerationScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 24 | `ReviewModerationScreen` | function | Every review, hidden ones included (SRDS §14). The admin hides a review with a reason or restores it; nothing is deleted. Both are audited by the API (BR-15); a refusal shows in the banner. |

### [frontend/admin/screens/UserManagementScreen.tsx](../frontend/admin/screens/UserManagementScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 58 | `UserManagementScreen` | function | Every user: role and suspension (SRDS §8). A dealer's or expert's application is decided in Approvals, after reading it and its documents (A3b), so this list shows the status but offers no decision. The list pages (AD-02 |

### [frontend/admin/services/adminService.ts](../frontend/admin/services/adminService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 40 | `fetchPlatformStats` | function | Reads the platform totals and maps them to the app's shape. |
| 51 | `ADMIN_PAGE_SIZE` | const | How many rows one request asks for; the API's own ceiling is 100. Every list pages past it with "Load more". |
| 61 | `fetchProfilesPage` | function | One page of users, filtered on the server by role and account status (a queue filtered in the app lost everyone past the first page). The API has no name search, so the screen searches the pages it has loaded. |
| 75 | `setProfileSuspended` | function | No `actorId` param — the acting admin is derived from the verified session token. |
| 81 | `updateUserRole` | function | Takes only the profile id — the backend reads the real current role itself (for the audit log's "previous state") rather than trusting whatever a possibly-stale client object claims. |
| 90 | `decideDealerApplication` | function | Decides a submitted dealer application (A3a, A3b; SRDS §8, §12). The decision and its audit row are one database transaction. A rejection's reason is what the dealer reads on their Application Status screen and in the em |
| 102 | `fetchReportsPage` | function | Reads one page of abuse reports, optionally by status. |
| 107 | `resolveReport` | function | Marks a report resolved with the admin's notes. |
| 112 | `dismissReport` | function | Marks a report dismissed with the admin's notes. |
| 127 | `fetchAuditLogsPage` | function | Newest first. The API filters by one `target_entity`, one actor and one SRDS §51 event name (`action`, from fetchAuditEvents); nothing else. |
| 137 | `fetchOrdersPage` | function | Platform-wide order overview: every order, not scoped to the caller, or only the disputed ones. Admin-only. |
| 142 | `fetchModerationListingsPage` | function | Every listing for moderation, hidden and sold ones too. The route belongs to the marketplace API (admin-only there). |
| 151 | `fetchAdminCategoriesPage` | function | One page of the raw category list: the bilingual edit form's source, so Rename is filled from the raw English name, never from a name translated for the console's language. |
| 156 | `createAdminCategory` | function | Creates a category with both names. |
| 161 | `updateAdminCategory` | function | Changes a category's names (the slug and icon are sent unchanged). |
| 166 | `fetchAuditEvents` | function | The SRDS §51 event names with the label the audit screen shows for each; the audit filter's options. |
| 171 | `fetchAdminQueues` | function | What waits for the admin (SRDS §14): the counts behind the Overview's queue tiles. |
| 182 | `fetchOrderForAdmin` | function | One order as the admin reads it, with its status history and payment; the order routes let an admin read every order. |
| 195 | `cancelOrderAsAdmin` | function | Cancels an order that has not left the seller (pending, confirmed, processing or ready; SRDS §14). Needs a second factor; the reason is stored on the order for both parties to read and the API writes the audit entry (BR- |
| 205 | `resolveDisputeAsAdmin` | function | Settles a disputed order (SRDS §14). The platform holds no money (BR-11): "refunded" records the outcome, and any refund is paid by the seller to the buyer off the platform. The API writes the audit entry as "Order Admin |
| 212 | `fetchConsultationsForAdmin` | function | Lists consultations, optionally by status and age. |
| 221 | `fetchConsultationForAdmin` | function | Reads one consultation for the admin. |
| 226 | `moderateConsultation` | function | Closes or cancels a consultation with a reason. |
| 234 | `fetchReviewsForModeration` | function | Reads the reviews for moderation. |
| 239 | `hideReview` | function | Hides a review with a reason. |
| 244 | `restoreReview` | function | Restores a hidden review. |
| 271 | `fetchDealerApplications` | function | The dealer queue: submitted applications in the order they came in (pending), or those decided either way. |
| 278 | `fetchDealerApplication` | function | Reads one dealer's application. |
| 283 | `resolveDealerDocumentUrl` | function | A ten-minute link to one of the dealer's documents; the server finds the file from the document's own row. |
| 291 | `fetchAllRequiredDocuments` | function | Reads every required-document entry, both languages raw. |
| 296 | `createRequiredDocument` | function | Creates a required-document entry. |
| 301 | `updateRequiredDocument` | function | Updates a required-document entry. |
| 311 | `fetchAiActivity` | function | Scan, failure, low-confidence and referral counts for the recent window. Counts only: no image, no farmer. |
| 316 | `fetchDiseaseKnowledge` | function | Reads every disease knowledge entry. |
| 321 | `fetchDiseaseKnowledgeEntry` | function | Reads one disease knowledge entry by class label. |
| 326 | `updateDiseaseKnowledge` | function | An edit; the server sends a reviewed entry back to pending review, so a changed text is never shown as reviewed. |
| 331 | `reviewDiseaseKnowledge` | function | Records that a qualified agronomist reviewed the English text; the server stamps who and when from the session. |
| 337 | `reviewDiseaseKnowledgeUrdu` | function | Records that the Urdu advice was reviewed in its own right (D21, BR-13); a 409 while there is no Urdu advisory. The audit row names the admin (BR-15). |
| 25 | `PlatformStats` | type |  |
| 54 | `AdminPage` | type | One page of a list: the rows and where the next page starts (null on the last page). |
| 116 | `FetchAuditLogsParams` | type |  |
| 175 | `AdminOrderDetail` | type |  |
| 250 | `DealerApplicationForAdmin` | type |  |

### [frontend/admin/types/consultations.ts](../frontend/admin/types/consultations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 11 | `ConsultationStatus` | type |  |

### [frontend/admin/types/orders.ts](../frontend/admin/types/orders.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 6 | `DisputeOutcome` | type | The outcomes the order status graph allows from a dispute (guard_orders_update): the admin settles it either way. |

### [frontend/admin/types/reports.ts](../frontend/admin/types/reports.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 2 | `ReportTargetType` | type | Admin: types for abuse reports and their statuses. |
| 3 | `ReportStatus` | type |  |
| 18 | `ReportWithReporter` | type |  |

### [frontend/admin/utils/auditText.ts](../frontend/admin/utils/auditText.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 243 | `describeAudit` | function | Builds the full plain-language description of one audit entry. |
| 255 | `changeSummary` | function | "Under review → Approved" for a single recorded change, for the line under a row's sentence. |
| 24 | `AuditDescription` | type |  |

### [frontend/ai/hooks/disease.ts](../frontend/ai/hooks/disease.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 17 | `useDiseaseCase` | function | A disease case with its prediction and report (BR-13: the report is advisory; the screen routes to an expert). |
| 25 | `useSupportedCrops` | function | The crops the model knows (D16). Reference data that changes only with a new model, so it is kept for the session. |
| 43 | `useRunDiseaseAnalysis` | function | Uploads the photo to the private bucket, records the case and runs the model on it. A retry after a failure part way through repeats only the step that failed: the photo is not uploaded again and the same case is reused, |
| 81 | `failureCause` | function | Why a check failed, in the terms the farmer can act on (FA-07): a bad photo, no connection, or the service. |
| 34 | `AnalysisStage` | type | Which step of the analysis is running: uploading the photo, or checking it. |

### [frontend/ai/i18n/translations.ts](../frontend/ai/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 12 | `useAiText` | function | The Scan Disease module's translate function: `t('result.symptoms')`. |
| 18 | `aiText` | function | For text made outside React (the expert hand-off subject, a thrown error): read in the current language when it is called, never at import time. |
| 24 | `cropName` | function | A supported crop's name in the current language, by its stable key (`tomato`, `bell-pepper`). The model's crop list is derived on the server from its class names (D16); a crop this table does not know yet keeps the serve |

### [frontend/ai/screens/DiseaseProcessingScreen.tsx](../frontend/ai/screens/DiseaseProcessingScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 30 | `DiseaseProcessingScreen` | function | Only ever reached by Farmer — Disease Advisory is farmer-only (like Inventory is dealer-only), gated at the farmer home's "Is a crop sick?" card. Shows progress while the photo is checked, and clear options if it fails. |

### [frontend/ai/screens/DiseaseResultScreen.tsx](../frontend/ai/screens/DiseaseResultScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 48 | `DiseaseResultScreen` | function | Only ever reached by Farmer — Disease Advisory is farmer-only (like Inventory is dealer-only), gated at the farmer home's "Is a crop sick?" card, so the expert action and the marketplace tap-through can assume a farmer's |

### [frontend/ai/screens/DiseaseUploadScreen.tsx](../frontend/ai/screens/DiseaseUploadScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 28 | `DiseaseUploadScreen` | function | Registered in the shared `HomeNavigator` (Buyer/Farmer/Dealer's Home stack), but farmer-only in practice — reached from the farmer's home and the Advisory tab's scan action. The app bar already says "Check a sick plant", |

### [frontend/ai/screens/expertHandoff.ts](../frontend/ai/screens/expertHandoff.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 30 | `navigateToConsultExpert` | function | Opens the expert list in the Consultations tab with the photo and crop of a scan. Goes through `navigateInTab` so the tab's first screen stays underneath and Back works (FA-02). The farmer's problem field is left empty:  |

### [frontend/ai/services/diseaseService.ts](../frontend/ai/services/diseaseService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 15 | `uploadDiseaseImage` | function | Uploads the photo and returns its storage PATH, not a URL — the disease-images bucket is private (security fix C2), so a public URL was never valid to begin with, and the backend mints its own signed URL for display rath |
| 33 | `createDiseaseCase` | function | Records a disease case for the uploaded photo and the chosen crop. |
| 41 | `fetchSupportedCrops` | function | The crops the model knows (D16): the only crops the scan offers. |
| 55 | `predictDisease` | function | Calls the FastAPI inference endpoint. It answers 503 when the model is unavailable (checkpoint missing or failing to load), which the Processing screen shows as its own "unavailable" state, and 422 when the stored image  |
| 63 | `fetchDiseaseCaseWithPrediction` | function | Gets one case with its prediction and advisory report. |

### [frontend/ai/types/disease.ts](../frontend/ai/types/disease.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 55 | `confidenceLevel` | function | Confidence in words (FA-06). Low is the backend's `confidence_band`, so the app and the expert's view never disagree on it; a confident result is split into "very likely" and "likely" for the farmer only. |
| 15 | `DiseaseCase` | type | A recorded case. `image_signed_url` is minted fresh by the backend on every response: the disease-images bucket is private (security fix C2), so it is never a stable or cacheable URL. |
| 18 | `SupportedCrop` | type | A crop the model was trained on (D16). `key` is what the app sends back as `chosen_crop`. |
| 23 | `DiseasePredictResult` | type | What `POST /disease/predict` answers: the stored prediction plus the report built from the knowledge base. `crop_matches` is false when the model reads the photo as another crop than the one chosen: the report then carri |
| 27 | `DiseaseReport` | type | The advisory report for one prediction (SRDS §34-§35). Its text comes from the expert-reviewed knowledge base; `confidence_band` is decided by the backend (threshold 0.60) and `disclaimer` is shown on every result (BR-13 |
| 31 | `DiseaseCaseWithPrediction` | type | A case with its latest prediction and report. `status` is 'failed' with a `failure_reason` when the model could not run on the photo; `report` is null until a prediction exists. |
| 38 | `DiseasePrefill` | type | Carries a disease case's context into `RequestConsultationScreen`. The farmer still describes the problem in their own words: the AI's advisory text is never put forward as theirs (BR-13, FA-09). `diseaseCaseId` links th |
| 51 | `ConfidenceLevel` | type | The three confidence words the result screen can show. |

### [frontend/buyer/i18n/translations.ts](../frontend/buyer/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `useBuyerText` | function | The buyer module's translate function: `t('wishlist.emptyTitle')`. |

### [frontend/buyer/screens/DashboardScreen.tsx](../frontend/buyer/screens/DashboardScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 29 | `BuyerDashboardScreen` | function | The buyer's home: their figures, what needs them (orders to pay, goods to confirm), then recent purchases. The market is a tab of its own, so the home carries no "find products" card (D20). |

### [frontend/buyer/screens/WishlistScreen.tsx](../frontend/buyer/screens/WishlistScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 21 | `WishlistScreen` | function | The buyer's saved listings (D20), kept on this phone. Each row opens the listing as it is now, where the price and stock are current; the row itself shows what was saved. |

### [frontend/common/analytics/hooks/analytics.ts](../frontend/common/analytics/hooks/analytics.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 11 | `useFarmerAnalytics` | function | The farmer dashboard's numbers. `enabled` is false for other roles: the endpoint is farmer-only (403 otherwise). |
| 16 | `useExpertAnalytics` | function | The expert dashboard's numbers; enabled only for experts. |
| 21 | `useDealerAnalytics` | function | The dealer dashboard's numbers; enabled only for dealers. |

### [frontend/common/analytics/services/analyticsService.ts](../frontend/common/analytics/services/analyticsService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 17 | `fetchFarmerAnalytics` | function | All aggregation (product-stat accumulation, month-bucketing, completed-orders-only sales filtering, etc.) moved server-side (`backend/app/common/analytics/service.py`), reusing the other domains' repository functions in- |
| 22 | `fetchDealerAnalytics` | function | Fetches the dealer dashboard numbers. |
| 27 | `fetchExpertAnalytics` | function | Fetches the expert dashboard numbers. |
| 32 | `fetchAdminAnalytics` | function | Fetches the admin dashboard numbers. |

### [frontend/common/analytics/types/analytics.ts](../frontend/common/analytics/types/analytics.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 17 | `FarmerAnalytics` | type | The numbers on the farmer dashboard. |
| 33 | `DealerAnalytics` | type | The numbers on the dealer dashboard. |
| 48 | `ExpertAnalytics` | type | The numbers on the expert dashboard. |
| 57 | `AdminAnalytics` | type | The numbers on the admin dashboard. |

### [frontend/common/auth/components/application/DealerBusinessStep.tsx](../frontend/common/auth/components/application/DealerBusinessStep.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 38 | `DealerBusinessStep` | function | The dealer's business details (SRDS §7): the second step of their application, and the dealer's profile form. |

### [frontend/common/auth/components/application/DocumentsStep.tsx](../frontend/common/auth/components/application/DocumentsStep.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 31 | `DocumentsStep` | function | The documents an applicant sends (SRDS §7, §10; §53 rules 4 and 5): one card per document the admin asks for, with the files attached to it. A file comes from the camera, the gallery or the phone's files (PDF or image),  |
| 15 | `DocumentsStepProps` | type |  |

### [frontend/common/auth/components/application/ExpertProfessionalStep.tsx](../frontend/common/auth/components/application/ExpertProfessionalStep.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 43 | `ExpertProfessionalStep` | function | The expert's professional details (SRDS §10): the second step of their application, and, once approved, the expert's professional profile (the same form, so one set of labels and one set of rules). |

### [frontend/common/auth/components/application/RejectionReason.tsx](../frontend/common/auth/components/application/RejectionReason.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `RejectionReason` | function | Why an administrator did not approve the application, for as long as it is being corrected. Shown on the status screen and on every step of the wizard, because the person needs it while they fix the thing it describes, n |

### [frontend/common/auth/components/application/ReviewStep.tsx](../frontend/common/auth/components/application/ReviewStep.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 33 | `ReviewStep` | function | Everything the applicant is about to send, with anything missing called out before they submit. The server checks the same again (submit_application()), and its answer, naming what is missing, is shown if it disagrees. |
| 17 | `ReviewStepProps` | type |  |

### [frontend/common/auth/components/application/StepParts.tsx](../frontend/common/auth/components/application/StepParts.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 11 | `FormSkeleton` | function | The shape of a form that is still loading: a label and a box, four times. A blank form would read as "nothing was ever saved", which is the wrong thing to tell a rejected applicant who is about to correct what they sent. |
| 29 | `StepLoadFailure` | function | A load that failed. The form is not drawn behind it: saving an empty form over what was sent before, or starting a new application where one exists, is worse than waiting for a retry. |
| 49 | `StepActions` | function | Back and the step's main action side by side, at the end of the step. Back is the way between steps: the header's and the system's Back leave the whole application and are caught by the wizard too. |
| 38 | `StepActionsProps` | type |  |

### [frontend/common/auth/components/AuthScreen.tsx](../frontend/common/auth/components/AuthScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 26 | `AuthScreen` | function | The frame of every screen outside the app shell (sign-in, sign-up, codes, reset), D20: a padded card centred on the field, its shadow falling to the right and below, instead of a form spread over the whole screen. The pa |
| 11 | `AuthScreenProps` | type |  |

### [frontend/common/auth/components/BrandPanel.tsx](../frontend/common/auth/components/BrandPanel.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 17 | `BrandPanel` | function | The brand's one big moment (D15): the board panel with the wordmark in chalk. No control sits on it. It reaches under the status bar, so its top padding is the safe-area inset plus the usual margin. |
| 8 | `BrandPanelProps` | type |  |

### [frontend/common/auth/components/ChoiceGroup.tsx](../frontend/common/auth/components/ChoiceGroup.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 23 | `ChoiceGroup` | function | A label above a set of chips, set like a TextField's label so a form reads as one: the label is in the `label` style, the chips wrap onto new lines instead of scrolling out of sight, and an error sits under them with its |
| 8 | `ChoiceGroupProps` | type |  |

### [frontend/common/auth/components/FormErrorSummary.tsx](../frontend/common/auth/components/FormErrorSummary.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 8 | `collectErrorMessages` | function | Every message in a form's errors, once each, in field order (nested objects such as an address included). |
| 35 | `FormErrorSummary` | function | What stops the form from being sent, in one place above the button. On a long form the field that is wrong can be screens above the button; this says so where the finger is, and the first wrong field is focused as well. |
| 24 | `FormErrorSummaryProps` | type |  |

### [frontend/common/auth/hooks/application.ts](../frontend/common/auth/hooks/application.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 23 | `useRequiredDocuments` | function | Loads the documents the administrator requires for the user's role. |
| 28 | `useDealerApplication` | function | Loads the dealer's saved business details. |
| 33 | `useApplicationDocuments` | function | Loads the files already attached to the application. |
| 42 | `useSaveDealerApplication` | function | Saves the dealer's business details and updates the cached copy. |
| 51 | `useAttachDocument` | function | Checks the file size, uploads the file and attaches it to the application. |
| 65 | `useRemoveDocument` | function | Removes an attached document and refreshes the list. |
| 74 | `useSubmitApplication` | function | Sends the application for review and refreshes the application data. |

### [frontend/common/auth/hooks/auth.ts](../frontend/common/auth/hooks/auth.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 20 | `useSignIn` | function | Signs in with email and password. |
| 25 | `useSignUp` | function | Creates a new account. |
| 30 | `useVerifySignupOtp` | function | Checks the sign-up code from the email. |
| 37 | `useResendSignupOtp` | function | Sends a new sign-up code. |
| 44 | `useResetPassword` | function | Sends a password reset code by email. |
| 49 | `useVerifyRecoveryOtp` | function | Checks the password reset code. |
| 56 | `useResendRecoveryOtp` | function | Sends a new password reset code. |

### [frontend/common/auth/hooks/mfa.ts](../frontend/common/auth/hooks/mfa.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `useVerifiedTotpFactor` | function | The id of the user's verified authenticator factor, or `null`. It decides whether two-factor sign-in is on, so it is read fresh every time the screen opens and never kept in the cache afterwards. |
| 30 | `useEnrollTotp` | function | Starts adding an authenticator app (returns the QR code). |
| 35 | `useVerifyTotpEnrollment` | function | Confirms the new authenticator app with its first code. |
| 42 | `useVerifySecondFactor` | function | Checks the authenticator code at sign-in. |
| 47 | `useUnenrollTotp` | function | Removes the authenticator app from the account. |

### [frontend/common/auth/hooks/useResendCooldown.ts](../frontend/common/auth/hooks/useResendCooldown.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 9 | `formatCountdown` | function | "0:42" for the countdown text. |
| 17 | `useResendCooldown` | function | A countdown to when a new code may be asked for. It starts running when the screen opens (the code was just sent) and again on `restart()`. The end time is kept, not a counter, so a timer the phone delays in the backgrou |

### [frontend/common/auth/i18n/translations.ts](../frontend/common/auth/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `useAuthText` | function | The auth module's translate function: `t('login.title')`. |
| 18 | `authText` | function | For text made outside React (the error mappers, a thrown error): read in the current language when it is called. |
| 15 | `AuthText` | type | The translate function's type, for the form schemas, which are built at render time from it (never at import). |

### [frontend/common/auth/screens/ApplicationStatusScreen.tsx](../frontend/common/auth/screens/ApplicationStatusScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 35 | `ApplicationStatusScreen` | function | The one screen a dealer or expert sees while their application is pending or rejected (A3a; decision D10; SRDS §8, §11). It never offers the role's tools: those wait for an administrator's approval. It learns of a decisi |

### [frontend/common/auth/screens/ApplicationWizardScreen.tsx](../frontend/common/auth/screens/ApplicationWizardScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 26 | `ApplicationWizardScreen` | function | A dealer's or expert's application (A3b; SRDS §7–§11): the details, the documents, then a review and the submission. A draft or a rejected application can be changed; one under review opens on the review, read only, beca |

### [frontend/common/auth/screens/ApprovalGrantedScreen.tsx](../frontend/common/auth/screens/ApprovalGrantedScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 16 | `ApprovalGrantedScreen` | function | Shown when a dealer's or expert's application is approved while they are signed in (A3a; SRDS §8: an approved account logs in again before its dashboard). The API refuses their old session with `sign_in_again` until they |

### [frontend/common/auth/screens/CreateAccountScreen.tsx](../frontend/common/auth/screens/CreateAccountScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 23 | `CreateAccountScreen` | function | Shows one card per public role; picking one opens the registration form. |

### [frontend/common/auth/screens/ForgotPasswordScreen.tsx](../frontend/common/auth/screens/ForgotPasswordScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 23 | `ForgotPasswordScreen` | function | Email form that sends a reset code and opens the code screen. |

### [frontend/common/auth/screens/LoginScreen.tsx](../frontend/common/auth/screens/LoginScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 30 | `LoginScreen` | function | Sign-in form; also shows a notice left by the previous screen. |

### [frontend/common/auth/screens/mapAuthError.ts](../frontend/common/auth/screens/mapAuthError.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 16 | `isSendRateLimited` | function | True when a send was refused only because one went out a moment ago. The code in the inbox is still good. |
| 21 | `isEmailNotConfirmed` | function | True when sign-in was refused because the email code was never entered. |
| 29 | `mapPasswordFlowErrorMessage` | function | The same idea for the password flows (sign in, sign up, forgot and reset password). `invalid_credentials` means a wrong password here, where in the one-time-code flow below it means a wrong code, so the two have separate |
| 63 | `mapMfaErrorMessage` | function | Two-factor enrolment and verification: a wrong or expired code says so; everything else shows the screen's own text. |
| 84 | `mapAuthErrorMessage` | function | P4 (4B.3): maps known GoTrue error codes to readable copy — a raw `error.message` off the SDK is inconsistent in tone and occasionally exposes implementation detail (e.g. Postgres error text). Falls back to `fallbackMess |

### [frontend/common/auth/screens/RegisterScreen.tsx](../frontend/common/auth/screens/RegisterScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 47 | `RegisterScreen` | function | Sign-up screen for one role; on success opens the email code screen. |

### [frontend/common/auth/screens/ResetPasswordScreen.tsx](../frontend/common/auth/screens/ResetPasswordScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 24 | `ResetPasswordScreen` | function | Rendered directly by RootNavigator when authStore's status is 'passwordRecovery' (the reset code was just entered and exchanged for a session): no navigation props and no route params, unlike ChangePasswordScreen, its si |

### [frontend/common/auth/screens/SecondFactorScreen.tsx](../frontend/common/auth/screens/SecondFactorScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 15 | `SecondFactorScreen` | function | The second factor at sign-in, for anyone who turned on two-step verification in their Account (optional; the admin has none, D19). Their shell opens only after the code. A correct code makes Supabase issue the stronger s |

### [frontend/common/auth/screens/SplashScreen.tsx](../frontend/common/auth/screens/SplashScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `SplashScreen` | function | The board panel, full screen, while the session is restored. The spinner is chalk-coloured: the accent mark would be the farmer green on the blackboard green. |

### [frontend/common/auth/screens/SuspendedScreen.tsx](../frontend/common/auth/screens/SuspendedScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 12 | `SuspendedScreen` | function | What a suspended person sees instead of the app (SRDS §8). Suspended is a neutral status, not an alarm: the account is set aside by an administrator, and the only thing to do here is read why and sign out. |

### [frontend/common/auth/screens/VerifyOtpScreen.tsx](../frontend/common/auth/screens/VerifyOtpScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `VerifyOtpScreen` | function | Code entry screen with a resend button and a cooldown. |

### [frontend/common/auth/screens/WelcomeScreen.tsx](../frontend/common/auth/screens/WelcomeScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 14 | `WelcomeScreen` | function | Where a guest's profile button leads (D20): the profile mark, then Sign up and Log in. Browsing needs neither (D18), so Back returns to the market. |

### [frontend/common/auth/services/applicationService.ts](../frontend/common/auth/services/applicationService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 24 | `fetchRequiredDocuments` | function | The documents the caller's role is asked for, as an admin last set them. |
| 29 | `submitApplication` | function | Sends the application for review, the first time or after a rejection. |
| 34 | `fetchDealerApplication` | function | Loads the dealer's saved business details, or null if none yet. |
| 39 | `saveDealerApplication` | function | Saves the dealer's business details. |
| 44 | `fetchApplicationDocuments` | function | Lists the files attached to the application. |
| 52 | `attachDocument` | function | Uploads a file into the applicant's own folder of their role's bucket, then attaches it to the application. If the attach is refused (the application is locked, say), the uploaded file is removed again so nothing is left |
| 79 | `removeDocument` | function | Removes an attached document and its file; refused while the application is under review. |

### [frontend/common/auth/services/authService.ts](../frontend/common/auth/services/authService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 31 | `signUp` | function | Creates the account; profile details go as metadata for handle_new_user(). |
| 45 | `signIn` | function | Signs in with email and password. |
| 52 | `signOut` | function | Signs the user out. |
| 58 | `verifySignupOtp` | function | Checks the sign-up code from the email. |
| 65 | `resendSignupOtp` | function | Sends the sign-up code again. |
| 74 | `resetPassword` | function | P4 (4B.4): recovery via a numeric code (VerifyOtpScreen, `type: 'recovery'`), not a deep link — no `redirectTo`, since there is no link to follow anymore. `verifyOtp` below returns a real session on success, the same way |
| 80 | `verifyRecoveryOtp` | function | Checks the reset code, which starts a password-recovery session. |
| 90 | `resendRecoveryOtp` | function | There is no `resend` type for recovery (GoTrue's ResendParams only covers 'signup'/ 'email_change' — a recovery code has no "pending confirmation" to resend). Requesting the reset again generates a fresh code the same wa |
| 12 | `SignUpInput` | type | What the sign-up form sends (SRDS §5–§7, §10). Everything besides the email and password goes as sign-up metadata, which handle_new_user() copies into the profile, trimmed and cut to length; the village only for a farmer |
| 25 | `SignInInput` | type |  |

### [frontend/common/auth/services/mfaService.ts](../frontend/common/auth/services/mfaService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 22 | `getVerifiedTotpFactorId` | function | The verified TOTP factor's id, or null if none is enrolled — needed either way: to show the enrolled state, and to actually call unenrollTotp(factorId) for a factor enrolled in an earlier session (enrollTotp()'s own resp |
| 29 | `enrollTotp` | function | Starts adding an authenticator; returns its QR code and secret. |
| 36 | `verifyTotpEnrollment` | function | Confirms the new authenticator with the first code from the app. |
| 42 | `unenrollTotp` | function | Removes the authenticator from the account. |
| 51 | `verifySecondFactor` | function | The second factor at sign-in (A3a verification, H1): the code from the authenticator turns this session into aal2, which every admin write needs. Supabase then emits MFA_CHALLENGE_VERIFIED and the auth store applies the  |
| 10 | `TotpEnrollment` | type |  |

### [frontend/common/auth/state/loginNotice.ts](../frontend/common/auth/state/loginNotice.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 22 | `useLoginNotice` | const fn | Store holding the current notice, with actions to leave or clear it. |

### [frontend/common/auth/types/application.ts](../frontend/common/auth/types/application.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 3 | `ApplicationRole` | type |  |
| 6 | `BusinessType` | type | The five business types the maintainer decided on (2026-10-04); the database enum matches. |
| 9 | `RequiredDocument` | type | One document an applicant of a role is asked for; an admin manages the list (SRDS §7). |
| 21 | `ApplicationDocument` | type | A file attached to an application. Its type and size come from Storage, never from the app. |
| 31 | `DealerApplicationInput` | type |  |
| 41 | `DealerProfile` | type |  |

### [frontend/common/components/Avatar.tsx](../frontend/common/components/Avatar.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 27 | `Avatar` | function | A person, by their photo or by their initials on their role's tint. |
| 7 | `AvatarProps` | type |  |

### [frontend/common/components/Badge.tsx](../frontend/common/components/Badge.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 18 | `Badge` | function | A short label on a tone's tint. Only `danger` is a solid block, so a failure stands out by lightness as well as hue. For a status, use StatusBadge, which takes the tone, icon and word from the shared vocabulary. |
| 8 | `BadgeProps` | type |  |

### [frontend/common/components/Banner.tsx](../frontend/common/components/Banner.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 30 | `Banner` | function | A message about the whole screen, at its top: what happened and what to do next. The message is in `body` (16), because people act on it. |
| 9 | `BannerTone` | type | advisory is for AI results (BR-13): it cannot be dismissed and its action leads to a verified expert. |
| 20 | `BannerProps` | type |  |

### [frontend/common/components/Button.tsx](../frontend/common/components/Button.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 37 | `Button` | function | Pressable button in the role's accent, with a spinner while loading and a 48 dp target. |
| 23 | `ButtonProps` | type |  |

### [frontend/common/components/Card.tsx](../frontend/common/components/Card.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `Card` | function | The facts about one thing (a listing, an order, an application) on `surface` with a 1px `line` border. Cards sit on `ground`, never on another card, and cast no shadow: only floating layers take elevation. A pressable ca |
| 6 | `CardProps` | type |  |

### [frontend/common/components/Chip.tsx](../frontend/common/components/Chip.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `Chip` | function | Filters a list or picks one option. Selected takes the scope's tint, a 2px accent border and a check, so selection is shown by shape as well as colour. 40 dp tall with hitSlop to 48. |
| 60 | `ChipRow` | function | A row of single-choice chips, such as the status filter above a list. |
| 7 | `ChipProps` | type |  |
| 43 | `ChipOption` | type |  |
| 50 | `ChipRowProps` | type |  |

### [frontend/common/components/CodeField.tsx](../frontend/common/components/CodeField.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 26 | `CodeField` | const fn | A one-time code: ONE text input, shown as `length` cells. A password manager or the keyboard's code suggestion fills it (`one-time-code` autofill), and a pasted "Your code is 123456" works. It sets no `maxLength` on purp |
| 7 | `CodeFieldProps` | type |  |

### [frontend/common/components/ConfirmSheet.tsx](../frontend/common/components/ConfirmSheet.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 49 | `ConfirmSheet` | function | A sheet that asks before a destructive, money or approval action (D15, "Confirm and feedback"): it names the consequence and the object, asks for a reason when someone else is told, and its button is named for the act. I |
| 26 | `ConfirmSheetProps` | type |  |

### [frontend/common/components/dashboards/ActivityFeed.tsx](../frontend/common/components/dashboards/ActivityFeed.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 26 | `ActivityFeed` | function | @deprecated Retired by D15 (Rate Board): use `ListGroup` and `ListRow` (one fact per row, the status under the meta). Kept only until the dashboards have stopped using it. |
| 16 | `ActivityFeedProps` | type |  |

### [frontend/common/components/dashboards/BarChart.tsx](../frontend/common/components/dashboards/BarChart.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 28 | `summarizeBars` | function | A short sentence for a chart a screen reader cannot see, naming only the highest bar: "7 bars. Highest: Mon, Rs 1,200." For a caller whose chart has too many bars to read out one by one (the inventory reports). |
| 37 | `BarChart` | function | Draws one bar per data point, scaled to the highest value. |
| 8 | `BarChartDatum` | type |  |
| 13 | `BarChartProps` | type |  |

### [frontend/common/components/dashboards/QuickActions.tsx](../frontend/common/components/dashboards/QuickActions.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 27 | `QuickActions` | function | A dashboard's shortcuts: secondary buttons in the role's accent, so none competes with a screen's one primary action. Each is a Button, so TalkBack reads its label as a button and it keeps the 48dp target. When every act |
| 16 | `QuickActionsProps` | type |  |

### [frontend/common/components/dashboards/StatTile.tsx](../frontend/common/components/dashboards/StatTile.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 27 | `StatTile` | function | One number that matters on a dashboard, with its unit and a plain note. Two to a row on phones. |
| 8 | `StatTileProps` | type |  |

### [frontend/common/components/directionalIcons.tsx](../frontend/common/components/directionalIcons.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 28 | `BackIcon` | const | "Back": points left in English, right in Urdu. |
| 30 | `PreviousIcon` | const | "Previous" in a sequence (photos). |
| 32 | `NextIcon` | const | "Next" in a sequence, or "opens" at the end of a row. |

### [frontend/common/components/DocumentTile.tsx](../frontend/common/components/DocumentTile.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 33 | `DocumentTile` | function | One attached file of an application (A3b): what it is, how big, and what can be done with it. |
| 9 | `DocumentTileProps` | type |  |

### [frontend/common/components/Dropdown.tsx](../frontend/common/components/Dropdown.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 18 | `measureAnchor` | function | Where a control is on the screen, for the dropdown it opens. Call it from the press handler with the control's ref (a plain View or Pressable); null when there is nothing to measure. |
| 30 | `anchorFromPress` | function | The point a finger pressed, as an anchor: a menu opened from a list row appears where the row was tapped. A press with no position (TalkBack's double tap can send none) opens the menu centred. |
| 59 | `Dropdown` | function | Options open where they were asked for (D19): directly under the field or button that was tapped, as wide as it, and above it when there is no room below (near the bottom of the screen, or with the keyboard up). Tapping  |
| 134 | `DropdownMenu` | function | A short list of actions on one thing (a person, a listing), opened at the press. Choosing one closes the menu first; the action then asks for its own confirmation where it needs one. |
| 9 | `AnchorRect` | type | Where the control that opened a dropdown sits on the screen, from `measureInWindow`. |
| 37 | `DropdownProps` | type |  |
| 125 | `DropdownMenuItem` | type |  |

### [frontend/common/components/EmptyState.tsx](../frontend/common/components/EmptyState.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `EmptyState` | function | Fills a list that has nothing in it yet, or failed to load, and offers the next step. |
| 8 | `EmptyStateProps` | type |  |

### [frontend/common/components/ErrorBoundary.tsx](../frontend/common/components/ErrorBoundary.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 40 | `ErrorBoundary` | class | Catches a render error below it and shows a retry screen instead of a blank app. One at the root and one around each role's navigator, so a crash in the admin screens cannot take down another role's navigator. It catches |

### [frontend/common/components/FormCard.tsx](../frontend/common/components/FormCard.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 14 | `FormCard` | function | The raised card a form sits in (D20): the sign-up card's padding, border and shadow falling to the right and below, so a form reads as one panel on the field instead of spreading over the whole screen. Sign-in, sign-up,  |
| 6 | `FormCardProps` | type |  |

### [frontend/common/components/ListRow.tsx](../frontend/common/components/ListRow.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 59 | `ListRow` | function | One line of a list group: a leading mark, a title with its metadata and status, and a trailing figure. At least 64 dp tall; the title wraps instead of truncating. Put rows inside ListGroup. A row that opens something rip |
| 101 | `ListGroup` | function | A card holding list rows, with a hairline between each. |
| 117 | `ListRowIcon` | function | A leading icon tile in the scope's tint. |
| 11 | `ListRowProps` | type |  |

### [frontend/common/components/LocationPicker.tsx](../frontend/common/components/LocationPicker.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 25 | `LocationPicker` | function | Province from the list, city as text. |
| 9 | `LocationPickerProps` | type |  |

### [frontend/common/components/OfflineBanner.tsx](../frontend/common/components/OfflineBanner.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `OfflineBanner` | function | The banner alone, in the flow of whatever holds it. Its words are true on every screen, forms included: it says what is wrong and what still works, not that a list is being shown from the phone. |
| 40 | `OfflineFrame` | function | The app's frame: the offline banner on top, the app below it. While the banner is showing it has already cleared the status bar, so the app below is told it has no top inset; otherwise every app bar would pad for the sta |

### [frontend/common/components/OrderTimeline.tsx](../frontend/common/components/OrderTimeline.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 48 | `OrderTimeline` | function | An order's steps, with the time each was reached; where it stopped, the stop is its own final step. |
| 38 | `OrderTimelineProps` | type |  |

### [frontend/common/components/PhoneInput.tsx](../frontend/common/components/PhoneInput.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 40 | `PhoneInput` | function | A phone number, read as Pakistani unless it starts with another country's code (+44, +971, ...). The value out is E.164. Letters, symbols and digits past the country's longest number are refused as they are typed (D20). |
| 97 | `isValidE164` | function | A complete E.164 number: the shape, and a number that exists in its country (a short "+92 300" fits the shape only). |
| 7 | `PhoneInputProps` | type |  |

### [frontend/common/components/PhotoViewer.tsx](../frontend/common/components/PhotoViewer.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 111 | `PhotoViewer` | function | A full-screen look at the photos of one thing (a listing, a plant, an application's documents): pinch or double-tap to zoom, drag a zoomed photo around, next and previous, "2 of 4", and a labelled close. TalkBack cannot  |
| 18 | `PhotoViewerProps` | type |  |

### [frontend/common/components/Price.tsx](../frontend/common/components/Price.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `Price` | function | The price a person is deciding on: the figure in the brand's earth brown (D20) with its unit under it, on the paper itself. D20 retired the blackboard plate that used to frame it. It is never a control, and TalkBack read |
| 7 | `PriceProps` | type |  |

### [frontend/common/components/PriceBreakdown.tsx](../frontend/common/components/PriceBreakdown.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 23 | `PriceBreakdown` | function | Products, the delivery charge and the total, each on its own line (BR-09). ZaraiLink never holds money (BR-11), so the payment note names the person who is paid. |
| 9 | `PriceBreakdownProps` | type |  |

### [frontend/common/components/QuantityStepper.tsx](../frontend/common/components/QuantityStepper.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 25 | `QuantityStepper` | function | Sets a whole quantity: − / the number / +. Each button is a 48 dp target; − stops at `min` and + at `max`. The number is in the board face, and tapping it opens a numeric box, for a large order. Over the stock it says so |
| 9 | `QuantityStepperProps` | type |  |

### [frontend/common/components/QueryState.tsx](../frontend/common/components/QueryState.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 45 | `QueryState` | function | The four states of a screen that reads from the server, in one place so every list handles them the same way: the screen's own skeleton while loading; a danger Banner with the reason and "Try again" when it failed; the e |
| 14 | `QueryLike` | type | What QueryState reads from a React Query result (`useQuery`, `useInfiniteQuery`): any of them fits as it is. |
| 25 | `QueryStateProps` | type |  |

### [frontend/common/components/RoleBadge.tsx](../frontend/common/components/RoleBadge.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 21 | `RoleBadge` | function | A person's role in the role's own colour (SRDS §44), with its icon. |
| 16 | `RoleBadgeProps` | type |  |

### [frontend/common/components/ScreenScaffold.tsx](../frontend/common/components/ScreenScaffold.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 27 | `ScreenScaffold` | function | The frame of a screen: `ground` behind everything (never `surface`), the screen margin and the gap between sections, safe areas, and a body that scrolls clear of the keyboard and keeps taps on buttons while a field is fo |
| 8 | `ScreenScaffoldProps` | type |  |

### [frontend/common/components/ScreenState.tsx](../frontend/common/components/ScreenState.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 75 | `ScreenState` | function | The four states of a screen that reads server data, in one place so every screen loads, fails and empties alike. - first load (no copy yet): the skeleton; - failed with no copy: a danger Banner with Retry; - failed with  |
| 33 | `ScreenStateProps` | type |  |

### [frontend/common/components/SelectField.tsx](../frontend/common/components/SelectField.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 43 | `SelectField` | function | Units, categories, provinces and cities always come from a select, never free text. It shares TextField's label and box, and a chevron says it opens a list; the list opens right under the field (D19), or above it near th |
| 23 | `SelectOption` | type |  |
| 28 | `SelectFieldProps` | type |  |

### [frontend/common/components/Sheet.tsx](../frontend/common/components/Sheet.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 39 | `Sheet` | function | A bottom sheet for a task that belongs to the screen behind it: filters, a reason, recording stock, a confirmation. It rises over the scrim with elevation 3. The body scrolls and the sheet stops at 90% of the window, so  |
| 21 | `SheetProps` | type |  |

### [frontend/common/components/Skeleton.tsx](../frontend/common/components/Skeleton.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 21 | `Skeleton` | function | One pulsing block in `surfaceSunken`: the shape of content that is still loading. The pulse stops when the phone asks for reduced motion. Every other skeleton shape in this file is built from it. |
| 49 | `SkeletonCard` | function | A listing card: image block, title line, price line. |
| 64 | `SkeletonListItem` | function | A list row: a leading tile, two text lines and a trailing figure. |
| 80 | `SkeletonList` | function | N list rows: the list-shaped placeholder for a loading list. |

### [frontend/common/components/Snackbar.tsx](../frontend/common/components/Snackbar.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 22 | `Snackbar` | function | Confirms what just happened, with one follow-up. `ink` ground with `surface` text; the action is bold and underlined, so it needs no colour of its own. It replaces the blocking success Alert: an Alert is only for a real  |
| 66 | `SnackbarProvider` | function | Mounted once, near the root (App.tsx), above navigation: it draws the one snackbar over whatever screen is open. |
| 123 | `useSnackbar` | function | `show("Listing published", { label: "View", onPress })` from a screen or a mutation's `onSuccess`. The snackbar sits above the tab bar when the calling screen is inside one, and above the gesture area when it is not. |
| 8 | `SnackbarAction` | type |  |
| 13 | `SnackbarProps` | type |  |

### [frontend/common/components/Spinner.tsx](../frontend/common/components/Spinner.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 13 | `Spinner` | function | Work in progress that has no shape to show. Lists and cards load as skeletons instead. |
| 7 | `SpinnerProps` | type |  |

### [frontend/common/components/StatusBadge.tsx](../frontend/common/components/StatusBadge.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 15 | `StatusBadge` | function | Where something stands, as an icon and a word from the shared status vocabulary (common/constants/status.ts), so the same state reads the same on every screen. Replaces the separate order, payment and consultation badges |
| 6 | `StatusBadgeProps` | type |  |

### [frontend/common/components/StepIndicator.tsx](../frontend/common/components/StepIndicator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 16 | `StepIndicator` | function | Where a person is in a multi-step form (the dealer and expert applications, A3b): numbered discs, done ones ticked. |
| 8 | `StepIndicatorProps` | type |  |

### [frontend/common/components/StickyActionBar.tsx](../frontend/common/components/StickyActionBar.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 18 | `StickyActionBar` | function | The screen's one primary action, pinned to the bottom with the figure it acts on: `surface`, a top hairline and elevation 1. It clears the gesture area itself on a screen with no tab bar under it. Pass it to ScreenScaffo |
| 7 | `StickyActionBarProps` | type |  |

### [frontend/common/components/SwitchRow.tsx](../frontend/common/components/SwitchRow.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 22 | `SwitchRow` | function | A setting that is on or off: the label, an optional description and a Switch, where the whole row is the target. The bare Android Switch is 46 x 27 dp, under the 48 dp minimum (A8 accessibility run), so the row is the co |
| 6 | `SwitchRowProps` | type |  |

### [frontend/common/components/TabBar.tsx](../frontend/common/components/TabBar.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 11 | `TabBar` | function | Each role's bottom navigation (passed as a bottom-tab navigator's `tabBar`): three to five destinations, the active one in the shell's tint. A tab's `tabBarBadge` shows as the amber dot. `large` (the farmer's shell, D20) |

### [frontend/common/components/TextField.tsx](../frontend/common/components/TextField.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 29 | `TextField` | const fn | A labelled input: the label stays above the box, the helper or error below. Autofill hints (`autoComplete`, `textContentType`) and the ref pass straight to the input, so a password manager and react-hook-form's focus wor |
| 9 | `TextFieldProps` | type |  |

### [frontend/common/components/Toast.tsx](../frontend/common/components/Toast.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 85 | `useToast` | function | The short, self-dismissing confirmation that replaces a success `Alert` (maintainer decision 2026-10-11). Call it from any screen under `ToastProvider` (mounted once in App.tsx): @example const toast = useToast(); const  |
| 96 | `ToastProvider` | function | Holds the one visible toast and renders it above every screen. Mount once, inside ThemeProvider and SafeAreaProvider. |
| 33 | `ToastTone` | type |  |
| 35 | `ToastApi` | type |  |

### [frontend/common/components/TopAppBar.tsx](../frontend/common/components/TopAppBar.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 49 | `IconButton` | function | A 48 dp icon button with a spoken label, and the amber count badge when `count` is set. `color` is for the rare dark ground (the photo viewer); everywhere else the icon is `ink`. |
| 78 | `TopAppBar` | function | Names the screen and holds back and up to three actions. Every ZaraiLink bar is the brand olive (D20). The inventory variant draws the Dealer Inventory Management System as a separate app in earth brown, with the warehou |
| 11 | `AppBarAction` | type |  |
| 22 | `TopAppBarProps` | type |  |

### [frontend/common/constants/crops.ts](../frontend/common/constants/crops.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 9 | `cropLabel` | function | A stored crop name in the language shown, read when it is called (at render). A crop the table does not know yet, such as one an admin adds later, shows its stored name. Only the label changes: the crop id and name that  |

### [frontend/common/constants/labels.ts](../frontend/common/constants/labels.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `SPECIALIZATION_LABELS` | const |  |
| 22 | `PAYMENT_METHOD_LABELS` | const | Labels for the two payment methods (cash on delivery, bank transfer). |
| 28 | `BUSINESS_TYPE_LABELS` | const | The five dealer business types decided on 2026-10-04 (A3b; SRDS §7). |

### [frontend/common/constants/locations.ts](../frontend/common/constants/locations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 5 | `COUNTRY` | const |  |
| 7 | `PROVINCES` | const |  |
| 31 | `provinceLabel` | function | A stored province in the language shown, read when it is called (at render). A value from before the list existed ("Sind") is shown as it was saved. |
| 37 | `countryLabel` | function | The stored country in the language shown. Only Pakistan is offered; any other saved value shows as it was saved. |
| 45 | `placeLabel` | function | A place line such as "Chak 12, Sargodha, Punjab, Pakistan", read in the language shown (D21). The province and the country are system options, stored in English, so they are translated. The village and city are what the  |

### [frontend/common/constants/roles.ts](../frontend/common/constants/roles.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 4 | `ROLES` | const |  |
| 12 | `ROLE_LABELS` | const | The name shown on screen for each role, in the language shown when it is read (D21). |
| 6 | `Role` | type |  |
| 9 | `RegistrableRole` | type | The roles a person can sign up as (SRDS §4); admin is never public (§50). |

### [frontend/common/constants/routes.ts](../frontend/common/constants/routes.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 2 | `AUTH_ROUTES` | const | Every navigation route name in the app, grouped by navigator, so names are never typed twice. |
| 14 | `APPROVAL_ROUTES` | const | A dealer or expert whose application is pending or rejected sees only these (A3a, decision D10). |
| 22 | `APP_TABS` | const | The bottom tabs of the signed-in app. |
| 37 | `GUEST_SIGN_IN_TAB` | const | The guest's sign-in tab (D18, D20). Its own name, not the signed-in shells' `Profile`: when someone signs in, React Navigation carries the focused tab over to the new shell if a tab of the same name exists there, so sign |
| 41 | `EXPERT_TABS` | const | The expert's shell (A2): Requests (Home) · Cases (Consultations) · Messages · Account (Profile). No Market or Orders; notifications open from the bell on Requests. |
| 51 | `EXPERT_HOME_ROUTES` | const | Expert's own Home stack: Dashboard + the application/edit-profile screen (Module 14). Qualifications/credentials stay here rather than in the shared ProfileNavigator per Module 17's own note ("most role-specific data ... |
| 60 | `ADMIN_TABS` | const | The admin's shell (A2): Overview (Home) · Approvals · Moderation · Audit · Account (Profile). Dense and operational; every decision screen writes an audit entry (BR-15). |
| 69 | `MARKETPLACE_ROUTES` | const | Screens in the marketplace stack (browse, listing detail, create and edit listing...). |
| 84 | `ORDERS_ROUTES` | const | PaymentMethod/Processing/Result (Module 10) live in the orders stack rather than a separate nested navigator — `payments` rows are single-order (matches `payments.order_id`), and every other domain in this app (Home, Mar |
| 96 | `MESSAGING_ROUTES` | const | Screens in the messaging stack. |
| 105 | `HOME_ROUTES` | const | Shared Home stack for buyer/farmer/dealer. Farms/Crops (Module 7), Disease Advisory (Module 15) and My Listings are real screens. Every route here is reachable via Quick Actions on the dashboard, but not every role gets  |
| 125 | `ADMIN_HOME_ROUTES` | const | Every admin screen, across the admin's tab stacks (they share one param list, AdminStackParamList). |
| 156 | `CONSULTATIONS_ROUTES` | const | The farmer's Advisory tab: since D20 (2026-11-22) only farmers ask experts; buyers lost their Experts tab and dealers never had one. Real screens as of Module 14. Expert's own consultations stack (ExpertNavigator) reuses |
| 165 | `PROFILE_ROUTES` | const | Screens in the profile stack. |

### [frontend/common/constants/status.ts](../frontend/common/constants/status.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 192 | `STATUS` | const | All status tables, keyed by kind (order, payment, application...). |
| 215 | `statusMeta` | function | A status's tone, icon and word. Read statuses through this, never by indexing STATUS: an installed build meets API values it does not know yet (a status added after it was built), and an unknown one must read as a neutra |
| 209 | `StatusKind` | type |  |
| 210 | `StatusOf` | type |  |

### [frontend/common/consultations/components/AddAssessmentSheet.tsx](../frontend/common/consultations/components/AddAssessmentSheet.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 23 | `AddAssessmentSheet` | function | The assigned expert records an Expert Assessment: a verdict on the AI result plus their own diagnosis and advice. It is stored apart from the AI report (SRDS §35); the server enforces who may add one and when, this form  |

### [frontend/common/consultations/components/AiAssessmentCard.tsx](../frontend/common/consultations/components/AiAssessmentCard.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `AiAssessmentCard` | function | The AI result on the consultation's disease case. It is advisory only (BR-13) and kept visually and in data apart from the Expert Assessment (SRDS §35), so it is always headed "AI assessment" and carries the disclaimer. |

### [frontend/common/consultations/components/AiSuggestionBlock.tsx](../frontend/common/consultations/components/AiSuggestionBlock.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 20 | `AiSuggestionBlock` | function | What the plant scan suggested, on its own advisory block and never in anyone's words (BR-13): the farmer did not write it and the expert did not assess it. The expert's assessment is a separate thing. |
| 7 | `AiSuggestion` | type | What the AI suggested for a case: the disease and how confident it was. |

### [frontend/common/consultations/components/CaseSummaryCard.tsx](../frontend/common/consultations/components/CaseSummaryCard.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 29 | `CaseSummaryCard` | function | The top of a case thread (D4): status, urgency and age; the requester's own words in `bodyLg`; their photos, each opening full screen; and the AI's suggestion as its own advisory block, kept apart from both people (BR-13 |
| 16 | `CaseSummaryCardProps` | type | Props for CaseSummaryCard. |

### [frontend/common/consultations/components/ConsultationCard.tsx](../frontend/common/consultations/components/ConsultationCard.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 33 | `ConsultationCard` | function | One consultation: what it is about, who with, how urgent, how long ago, and how many photos came with it. |
| 22 | `ConsultationCardProps` | type | Props for ConsultationCard. |

### [frontend/common/consultations/components/ConsultationMessageBubble.tsx](../frontend/common/consultations/components/ConsultationMessageBubble.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 29 | `ConsultationMessageBubble` | function | One message in a consultation. The sender is written and spoken, not only shown by side and colour; the text is one stop for a screen reader ("Dr Ahsan, 3:42 pm: …"); each photo is its own labelled button that opens it. |
| 13 | `ConsultationMessageBubbleProps` | type | Props for ConsultationMessageBubble. |

### [frontend/common/consultations/components/ExpertAssessmentPanel.tsx](../frontend/common/consultations/components/ExpertAssessmentPanel.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `ExpertAssessmentPanel` | function | The Expert Assessments, newest first, always labelled as the expert's and kept apart from the AI assessment (SRDS §35). They are append-only: a later one supersedes an earlier one, so the history stays visible. |

### [frontend/common/consultations/components/ExpertCard.tsx](../frontend/common/consultations/components/ExpertCard.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 11 | `ExpertCard` | function | Shows one expert's name and specialisations; tapping opens the profile. |

### [frontend/common/consultations/components/ListGap.tsx](../frontend/common/consultations/components/ListGap.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 7 | `ListGap` | function | The space between two cards of a list (FlashList draws no gap of its own). |

### [frontend/common/consultations/components/PriorityBadge.tsx](../frontend/common/consultations/components/PriorityBadge.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 18 | `priorityLabel` | function | Returns the readable label of a priority. |
| 23 | `PriorityBadge` | function | How urgent the farmer or buyer said the request is. |

### [frontend/common/consultations/hooks/consultations.ts](../frontend/common/consultations/hooks/consultations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 27 | `useConsultations` | function | A farmer or buyer sees the consultations they asked for; an expert sees the ones addressed to them. |
| 36 | `useConsultation` | function | Loads one consultation by id. |
| 47 | `useConsultationAssessments` | function | The Expert Assessments on a consultation (SRDS §35), shown apart from the AI report. |
| 55 | `useCreateConsultationAssessment` | function | Saves an expert assessment, then refreshes the case. |
| 68 | `useConsultationMessages` | function | A consultation's messages, kept current by the realtime subscription (a new row is appended to the cache). |
| 85 | `useConsultationReview` | function | Loads the review of a consultation, if there is one. |
| 93 | `useConsultationAttachmentUrls` | function | Signed URLs for a consultation's photos and message attachments; they expire, so they are refreshed in good time. |
| 115 | `useUpdateConsultationStatus` | function | Moves a consultation to a new status, then refreshes the lists. |
| 124 | `useDecideConsultation` | function | Accepts or declines a request from a list, where the consultation is not yet the open screen (so the id is a variable). |
| 141 | `useSendConsultationMessage` | function | Uploads any photos, posts the message, and appends it to the open consultation. |
| 161 | `useCreateConsultationReview` | function | Saves the requester's review of the expert, then refreshes the review. |
| 184 | `useRequestConsultation` | function | Sends a consultation request, then attaches any photos (they need the new consultation's id for their path). A photo failure does not fail the request: it was sent, so the result says the photos did not upload and the pe |
| 174 | `RequestConsultationResult` | type | The new consultation, and whether its photos reached the server: the request exists either way. |

### [frontend/common/consultations/i18n/translations.ts](../frontend/common/consultations/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `useConsultationsText` | function | The consultations module's translate function: `t('list.active')`. |
| 15 | `ConsultationsText` | type | The translate function as a value, for helpers that build text outside a component (`priorityLabel`). |

### [frontend/common/consultations/screens/ConsultationDetailScreen.tsx](../frontend/common/consultations/screens/ConsultationDetailScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 86 | `ConsultationDetailScreen` | function | A consultation: the case on top, the conversation under it, and what this person can do about it pinned at the bottom for the case's status (D4), so a long thread never pushes "Mark resolved" off the screen (FA-17). |

### [frontend/common/consultations/screens/ConsultationListScreen.tsx](../frontend/common/consultations/screens/ConsultationListScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 28 | `ConsultationListScreen` | function | Every consultation of the signed-in person, split into the ones still being worked on and the ones that are over (resolved, closed, declined, cancelled or expired: each card still carries its own status). |
| 17 | `ConsultationListShow` | type | Which half of the list is shown; a dashboard figure opens the half it counts (`show` route param, D20). |

### [frontend/common/consultations/screens/ExpertListScreen.tsx](../frontend/common/consultations/screens/ExpertListScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 21 | `ExpertListScreen` | function | The verified experts. From a plant scan the list starts narrowed to one specialisation; that filter is shown as a chip that removes itself when tapped, and an empty narrowed list offers every expert (FA-25). |

### [frontend/common/consultations/screens/ExpertProfileScreen.tsx](../frontend/common/consultations/screens/ExpertProfileScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 15 | `ExpertProfileScreen` | function | Shows one expert's profile and lets the user ask them for help. |

### [frontend/common/consultations/screens/RequestConsultationScreen.tsx](../frontend/common/consultations/screens/RequestConsultationScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 53 | `RequestConsultationScreen` | function | Asks one expert for help. The words in "Describe the problem" are the person's own: a plant scan's description is never put there (BR-13, FA-09); only its crop and photo come along, and both can be changed. |

### [frontend/common/consultations/services/consultationService.ts](../frontend/common/consultations/services/consultationService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 34 | `createConsultationRequest` | function | No userId param — always the caller's own consultation, derived from the session token. |
| 58 | `uploadConsultationAttachments` | function | `consultation-attachments` RLS scopes both read and upload to the consultation's two participants via the object path — which means the consultation row must already exist before an upload can succeed (unlike `listing-im |
| 85 | `resolveConsultationAttachmentUrls` | function | Creates short-lived signed URLs for attachment paths. |
| 99 | `updateConsultationImages` | function | Saves the photo paths of a consultation. |
| 104 | `fetchConsultationsForUser` | function | No userId param — always the caller's own consultations. |
| 109 | `fetchConsultationsForExpert` | function | No expertId param — always the caller's own assigned consultations. |
| 114 | `fetchConsultationById` | function | The consultation with its relations and, when a disease case is attached, the AI report (`ai_report`). |
| 124 | `updateConsultationStatus` | function | No `from` param — the client used to supply the current status alongside the target, but the backend now always re-reads the actual current status itself (never trusts a client-asserted "current state"), and additionally |
| 129 | `fetchConsultationMessages` | function | Fetches the messages of a consultation. |
| 134 | `sendConsultationMessage` | function | No senderId param — always the caller's own id. |
| 147 | `fetchConsultationAssessments` | function | Every Expert Assessment on the consultation, newest first (the server's order); a later one supersedes an earlier one. |
| 153 | `createConsultationAssessment` | function | No expertId param: the server takes the caller as the expert and allows only the assigned one while the consultation is accepted or in progress (403 otherwise). |
| 21 | `ConsultationRequestInput` | type | Inputs for a new consultation request. |

### [frontend/common/consultations/types/consultations.ts](../frontend/common/consultations/types/consultations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 64 | `VERDICTS_NEEDING_DIAGNOSIS` | const | The server refuses these verdicts without a diagnosis (422); the form checks first so the expert is told sooner. |
| 30 | `AiCaseSummary` | type | The AI case shown with a consultation: its report and photo. |
| 38 | `ConsultationDetail` | type | One consultation as the detail endpoint returns it: the AI report rides along when a disease case is attached. |
| 43 | `AssessmentVerdict` | type | The verdicts an expert can give on the AI result. |
| 46 | `ConsultationAssessment` | type | The Expert Assessment (SRDS §35): stored apart from the AI report, append-only, always shown as the expert's. |
| 57 | `ConsultationAssessmentInput` | type | Inputs for adding an expert assessment. |

### [frontend/common/consultations/utils/requests.ts](../frontend/common/consultations/utils/requests.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 17 | `isActiveStatus` | const fn | True while the case is still being worked on. |
| 19 | `isClosedStatus` | const fn | True when the thread is closed to new messages. |
| 22 | `sortRequests` | function | The expert's queue: most urgent first, and within a priority the request that has waited longest (FA-16). |

### [frontend/common/marketplace/components/FilterBar.tsx](../frontend/common/marketplace/components/FilterBar.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 44 | `FilterBar` | function | The market's search box, the filters, and a removable chip for each filter in force. The market shows every listing until it is searched or filtered (D20: no category chips). The filters open as a panel directly under th |
| 29 | `FilterBarProps` | type | Props for FilterBar. |

### [frontend/common/marketplace/components/ListingCard.tsx](../frontend/common/marketplace/components/ListingCard.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 29 | `ListingCard` | function | One listing in the market grid: the photo (with the buyer's wishlist heart), the price (first, with its unit), the name, who sells it, and the stock word. The whole card is one button whose spoken label carries all of it |
| 16 | `ListingCardProps` | type | Props for ListingCard. |

### [frontend/common/marketplace/components/listingCondition.ts](../frontend/common/marketplace/components/listingCondition.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `conditionLabel` | function | Returns the readable label of a condition, or null when it is empty. |

### [frontend/common/marketplace/components/ListingFormFields.tsx](../frontend/common/marketplace/components/ListingFormFields.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 38 | `listingSchema` | const | Validation rules for the listing form. |
| 65 | `listingFormDefaults` | const | Price and quantity start empty, not as a visible "0" the seller must type after (MK-09). |
| 94 | `ListingFormFields` | function | The data-entry fields shared by CreateListingScreen and EditListingScreen: what is sold, how it is priced, where it is, and the optional details. Photos are the screens' own (new photos and saved ones differ). |
| 60 | `ListingFormInput` | type | The price and quantity boxes hold text (digits), the submitted values are numbers: react-hook-form's useForm needs the input shape for the fields and the output shape for what handleSubmit hands over. |
| 62 | `ListingFormValues` | type | The form values after validation. |
| 85 | `ListingFormFieldsProps` | type | Props for ListingFormFields. |

### [frontend/common/marketplace/components/ListingPhotos.tsx](../frontend/common/marketplace/components/ListingPhotos.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 9 | `MAX_LISTING_PHOTOS` | const | The most photos a listing can carry. |
| 25 | `ListingPhotos` | function | The photos of a listing form: "3 of 5", an add tile that stays until the limit, and a remove button on each photo (MK-07). Adding appends to what is there; it never replaces it. |
| 12 | `ListingPhotosProps` | type | Props for ListingPhotos. |

### [frontend/common/marketplace/components/WishlistButton.tsx](../frontend/common/marketplace/components/WishlistButton.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 14 | `WishlistButton` | function | The heart that saves a listing to the buyer's wishlist (D20), on a listing card's photo and on the listing page. Only a buyer has a wishlist, so for anyone else it draws nothing. A filled heart in earth brown means saved |

### [frontend/common/marketplace/hooks/marketplace.ts](../frontend/common/marketplace/hooks/marketplace.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 25 | `useCategories` | function | Loads all categories. |
| 35 | `useListingFilterOptions` | function | The cities and price range of what is for sale now (D20). Listings come and go, so it is asked for again whenever the filters open rather than kept for a day like the reference data. |
| 43 | `useCrops` | function | Loads all crops. |
| 52 | `useListings` | function | The marketplace feed: one query per filter set, one page appended per `fetchNextPage` (the API pages by number). |
| 67 | `useListing` | function | Loads one listing by id. |
| 75 | `useListingOptions` | function | Every listing, as choices for an expert recommending a product; fetched only once the picker is opened. |
| 91 | `useLinkableInventoryProducts` | function | The dealer's active inventory products, for linking a listing to one (D8). `enabled` only for an approved dealer: the API refuses everyone else. The key sits under `marketplace` so a listing change also refreshes it. |
| 103 | `useMyListings` | function | Loads the listings of one owner. |
| 112 | `useRecordListingView` | function | Records a view. Fire-and-forget: view counting must never block or fail the listing screen. |
| 139 | `useCreateListing` | function | Uploads the photos, creates the listing, then refreshes the lists. |
| 161 | `useUpdateListing` | function | Uploads new photos, saves the changes, then refreshes the lists. |
| 185 | `useDeleteListing` | function | Deletes a listing, then refreshes the lists. |

### [frontend/common/marketplace/i18n/translations.ts](../frontend/common/marketplace/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `useMarketplaceText` | function | The marketplace module's translate function: `t('browse.noMatch')`. |
| 19 | `marketplaceText` | function | The same text for code outside React (the listing form's zod messages). It reads the language at the moment it is called, so call it when the message is made (zod calls an `error` function while validating), never at imp |
| 15 | `MarketplaceText` | type | The translate function as a value, for helpers that build text outside a component (`conditionLabel`). |

### [frontend/common/marketplace/screens/BrowseScreen.tsx](../frontend/common/marketplace/screens/BrowseScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 20 | `BrowseScreen` | function | The market: a two-column grid people scan for price. Each card leads with its price, then the name and who sells it. Search waits for typing to stop, the old grid stays until the new one arrives, and a list that is empty |

### [frontend/common/marketplace/screens/CreateListingScreen.tsx](../frontend/common/marketplace/screens/CreateListingScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `CreateListingScreen` | function | A new listing: photos first, then what it is, its price and quantity, where it is. Back from a half-filled form asks before throwing it away; Publish ends on the new listing with "Listing published". |

### [frontend/common/marketplace/screens/EditListingScreen.tsx](../frontend/common/marketplace/screens/EditListingScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 18 | `EditListingScreen` | function | Edit or delete one of your listings. The form fills from the current copy of the listing (never a cached one about to be replaced), photos can be removed and added, and leaving with unsaved changes asks first. |

### [frontend/common/marketplace/screens/ListingDetailScreen.tsx](../frontend/common/marketplace/screens/ListingDetailScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 48 | `ListingDetailScreen` | function | One listing: every photo in a pager ("1 of 4", tap for full screen), the price, who sells it, and a bar that sets the quantity before Add to cart (MK-02, MK-07, MK-08). The seller sees Edit listing there instead. |

### [frontend/common/marketplace/screens/MyListingsScreen.tsx](../frontend/common/marketplace/screens/MyListingsScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `MyListingsScreen` | function | Shared by the farmer's "My listings" and the dealer's "Products": both are the same need, the seller's own listings, reached from different home screens. A row opens the listing inside the Market tab, under that tab's ow |

### [frontend/common/marketplace/screens/SellerProfileScreen.tsx](../frontend/common/marketplace/screens/SellerProfileScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 30 | `SellerProfileScreen` | function | A seller's shop (D20), opened from the seller row of a listing: who they are, their rating, everything they have for sale, and what buyers said about their orders. Every read here is public, as browsing is (D18): the lis |

### [frontend/common/marketplace/services/inventoryProductsService.ts](../frontend/common/marketplace/services/inventoryProductsService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 13 | `fetchLinkableInventoryProducts` | function | The signed-in dealer's active inventory products, every page, for the listing form's "Linked inventory product" picker (D8). Called by path rather than through frontend/inventory, which this module may not import; the AP |

### [frontend/common/marketplace/services/listingsService.ts](../frontend/common/marketplace/services/listingsService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 30 | `fetchListings` | function | Fetches the listings that match the filters. |
| 57 | `fetchListingById` | function | Fetches one listing by id. |
| 64 | `fetchListingFilterOptions` | function | The cities and the lowest and highest price of the listings for sale now, for the market's filters (D20). |
| 69 | `fetchCategories` | function | Fetches all categories. |
| 74 | `deleteCategory` | function | Deletes a category (admin). |
| 79 | `fetchCrops` | function | Fetches all crops. |
| 127 | `createListing` | function | No ownerId param — the backend always uses the caller's own id. |
| 135 | `updateListing` | function | Updates a listing. |
| 146 | `deleteListing` | function | Deletes a listing. |
| 156 | `updateListingStatus` | function | Admin moderation: reuses `active`/`inactive` rather than a separate "flagged" state. Its two callers (`ListingModerationScreen`, `ReportsScreen`) are both admin-only contexts — kept admin-only server-side too, even thoug |
| 167 | `fetchAllListingsForModeration` | function | Fetches all listings for admin moderation. |
| 175 | `recordListingView` | function | Records a view of a listing. Callers should skip this for the listing's own owner. No `viewerId` param — always the caller's own id. |
| 182 | `fetchListingViewCounts` | function | Owner-only under RLS; used by farmer/dealer analytics, never shown to buyers. |
| 193 | `uploadListingImages` | function | Uploads listing photos to storage and returns their URLs. |
| 17 | `FetchListingsParams` | type | Filters for the listings list. |
| 84 | `ListingInput` | type | Inputs for creating or editing a listing. |

### [frontend/common/marketplace/types/marketplace.ts](../frontend/common/marketplace/types/marketplace.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 5 | `Category` | type | A product category. |
| 14 | `ListingStatus` | type | The states a listing can be in. |
| 17 | `Crop` | type | A crop. |
| 24 | `Listing` | type | A listing as stored. |
| 54 | `ListingWithRelations` | type | Listing joined with its category and owner profile, as returned by `fetchListings`/`fetchListingById`. |
| 66 | `LinkableInventoryProduct` | type | A dealer's inventory product as the listing form offers it for linking (D8): only what the picker shows. |

### [frontend/common/marketplace/utils/digits.ts](../frontend/common/marketplace/utils/digits.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 6 | `digitsOnly` | function | The digits of what was typed, as typed ("1,500" -> "1500"); "" when there are none. |
| 11 | `parseWhole` | function | The whole number typed, or null when no digit was typed (an empty box is "nothing", not zero). |

### [frontend/common/messaging/components/ChatInput.tsx](../frontend/common/messaging/components/ChatInput.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 22 | `ChatInput` | function | Message composer with photo previews and a send button. |
| 11 | `ChatInputProps` | type |  |

### [frontend/common/messaging/components/ConversationListItem.tsx](../frontend/common/messaging/components/ConversationListItem.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 27 | `previewOf` | function | What the row says the last message was: its words, or "Photo" / "3 photos" when it had none. |
| 43 | `ConversationListItem` | function | One conversation. Unread ones have a bold name and the amber notification dot (the colour of the bell's count), and say "unread" aloud. A row of its own, not a ListRow, because ListRow's title is always bold and so canno |
| 17 | `ConversationListItemProps` | type |  |

### [frontend/common/messaging/components/DaySeparator.tsx](../frontend/common/messaging/components/DaySeparator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 8 | `DaySeparator` | function | "Today", "Yesterday", "8 Nov": marks where the day changes in a conversation. A heading, so a screen reader can jump between days. |

### [frontend/common/messaging/components/MessageBubble.tsx](../frontend/common/messaging/components/MessageBubble.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 30 | `MessageBubble` | function | One message. To a screen reader the whole bubble is a single element ("You, 3:42 pm: Hello, 2 photos, read"); the photos are opened from it with the "Open photos" action, and by touch each photo is its own target (FA-10) |
| 10 | `MessageBubbleProps` | type |  |

### [frontend/common/messaging/hooks/announceIncoming.ts](../frontend/common/messaging/hooks/announceIncoming.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 21 | `incomingAnnouncement` | function | The sentence for messages that just arrived from the other person; the latest is read in full. |
| 38 | `useAnnounceIncomingMessages` | function | Tells a screen-reader user when the other person's message arrives in an open chat or consultation thread (A8, WCAG 4.1.3 Status Messages): the list is a FlashList, which has no live region, so a new bubble at the bottom |
| 7 | `AnnounceableMessage` | type | The fields of a chat or consultation message that an announcement needs. |

### [frontend/common/messaging/hooks/chatRows.ts](../frontend/common/messaging/hooks/chatRows.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `dayLabel` | function | What a day separator says: "Today", "Yesterday", otherwise "8 Nov" ("8 Nov 2025" for another year). The days are compared the way a person sees them on the wall, in the phone's own zone. |
| 33 | `isDelivered` | function | True once a message of ours that was not there when the send was first tried has the same words and photos: the send got through even though its reply never came back. |
| 44 | `buildChatRows` | function | The rows of the chat, oldest first: a day separator wherever the day changes, then each message, then the ones still being sent. A pending photo is drawn from the file on the phone, so its "attachment" is that file's own |
| 17 | `ChatRow` | type |  |

### [frontend/common/messaging/hooks/messaging.ts](../frontend/common/messaging/hooks/messaging.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `useOpenConversation` | function | Opens (or creates) the conversation with another user about a listing or order, for a "Message" button. |
| 27 | `useConversations` | function | Loads the signed-in user's conversations for the inbox. |
| 44 | `useConversationMessages` | function | A conversation's messages: loaded, then kept current by the realtime subscription (a new row is appended to the cache, not refetched). Opening the conversation marks it read. |
| 69 | `useSendMessage` | function | Uploads any photos, then posts the message and appends it to the open conversation. `attachments` are photos already uploaded (a retry), which are posted as they are. |
| 86 | `isUnread` | function | The conversation ends with a message from the other person that has not been read: the unread dot and bold name. |
| 92 | `useAttachmentUrls` | function | Signed URLs for attachment paths. They expire after an hour, so they are refreshed well before that. |

### [frontend/common/messaging/hooks/outbox.ts](../frontend/common/messaging/hooks/outbox.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 18 | `useChatOutbox` | function | The messages being sent (FA-03). `send` returns at once and the message is drawn as "Sending…"; the photos are uploaded, then the message is posted. If anything fails it stays on screen as "Not sent" with its text and ph |

### [frontend/common/messaging/i18n/translations.ts](../frontend/common/messaging/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `useMessagingText` | function | The messaging module's translate function: `t('chatInput.send')`. |
| 16 | `MessagingText` | type | The translate function handed to the pure helpers (row building, previews, announcements), which run inside a component that already holds it. |

### [frontend/common/messaging/screens/ChatScreen.tsx](../frontend/common/messaging/screens/ChatScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 25 | `ChatScreen` | function | Shows the conversation, keeps it live, and sends new messages through the outbox. |

### [frontend/common/messaging/screens/ConversationListScreen.tsx](../frontend/common/messaging/screens/ConversationListScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 31 | `ConversationListScreen` | function | Lists conversations, refreshes on return, and opens a chat on tap. |

### [frontend/common/messaging/services/messagingService.ts](../frontend/common/messaging/services/messagingService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 12 | `fetchConversations` | function | No userId param — always the caller's own conversations, derived from the session token. |
| 17 | `fetchMessages` | function | Loads the messages of one conversation. |
| 23 | `sendMessage` | function | No senderId param — the backend always uses the caller's own id (RLS's own insert policy already required this; the backend now never even accepts a client-supplied alternative). |
| 40 | `uploadMessageAttachments` | function | `message-attachments` is a private bucket (unlike `avatars`/`listing-images`) — a chat is between two people, so images live at `${conversationId}/${senderId}/...` and RLS scopes both upload and read to that conversation |
| 68 | `resolveAttachmentUrls` | function | Batch-resolves storage paths to time-limited signed URLs. Storage-direct, unchanged. |
| 86 | `findOrCreateConversation` | function | No userId param — always the caller's own id as one side of the pair; the race-safe find-or-create retry now lives in the backend service. A new conversation needs the listing, order or consultation the two share (A5, SR |
| 97 | `fetchMessageById` | function | Used by `ReportsScreen` to preview a reported message's current body before redacting it. |
| 102 | `redactMessage` | function | Admin-only content moderation. No `actorId` param — derived from the verified session token. |
| 107 | `markConversationRead` | function | No userId param — always the caller's own read receipt. |

### [frontend/common/messaging/types/messaging.ts](../frontend/common/messaging/types/messaging.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 4 | `Message` | type |  |
| 22 | `ConversationContextType` | type | What a conversation was started from (SRDS §30). Conversations from before A5 have none. |
| 24 | `ConversationContext` | type |  |
| 29 | `Conversation` | type |  |
| 40 | `ConversationWithPreview` | type |  |
| 49 | `OutgoingMessage` | type | A message the person has sent that the server has not confirmed yet (FA-03). It is drawn at once, "Sending…", and becomes "Not sent · Tap to retry" if the request fails; the draft is therefore never lost. |

### [frontend/common/notifications/components/NotificationBellButton.tsx](../frontend/common/notifications/components/NotificationBellButton.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `NotificationBellButton` | function | The app bar bell, with the amber count of unread notifications, plus `extra`: alerts that live elsewhere but are read in the same list (a dealer's stock alerts from the inventory system, D20). |

### [frontend/common/notifications/components/NotificationRow.tsx](../frontend/common/notifications/components/NotificationRow.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 109 | `NotificationRow` | function | One notification: an icon tile in its module's tint, what changed, when. Unread ones carry the amber notification dot (the colour of the bell's count) and `bodyStrong`; read ones are `body` (FA-20). |
| 98 | `NotificationRowProps` | type |  |

### [frontend/common/notifications/hooks/notifications.ts](../frontend/common/notifications/hooks/notifications.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 14 | `useNotifications` | function | Loads the signed-in user's notifications. |
| 19 | `useUnreadNotificationsCount` | function | Drives the notification bell badge (header buttons, the Expert tab's `tabBarBadge`). |
| 41 | `useMarkNotificationRead` | function | Marks one notification as read. |
| 47 | `useMarkAllNotificationsRead` | function | Marks every notification as read. |

### [frontend/common/notifications/hooks/notificationTargets.ts](../frontend/common/notifications/hooks/notificationTargets.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `notificationTarget` | function | What a notification opens, or `null` when it has nothing to open (a type this build does not know, or a payload without the id it needs). Every jump goes through `navigateInTab`, so the target is pushed on top of its tab |
| 9 | `NotificationTabs` | type |  |

### [frontend/common/notifications/i18n/translations.ts](../frontend/common/notifications/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 11 | `useNotificationsText` | function | The notifications module's translate function: `t('list.markAll')`. |
| 15 | `NotificationsText` | type |  |

### [frontend/common/notifications/screens/NotificationListScreen.tsx](../frontend/common/notifications/screens/NotificationListScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 28 | `NotificationListScreen` | function | `header`: alerts from elsewhere shown above the notifications, in the same list (a dealer's stock alerts, D20). |

### [frontend/common/notifications/services/notificationsService.ts](../frontend/common/notifications/services/notificationsService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 7 | `fetchNotifications` | function | No userId params — the backend always scopes these to the caller's own notifications (derived from the verified session token), never from a client-supplied id. |
| 12 | `fetchUnreadCount` | function | Gets how many notifications are unread. |
| 18 | `markRead` | function | Marks one notification as read. |
| 23 | `markAllRead` | function | Marks all notifications as read. |

### [frontend/common/notifications/types/notifications.ts](../frontend/common/notifications/types/notifications.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 18 | `Notification` | type |  |

### [frontend/common/orders/components/CartItemRow.tsx](../frontend/common/orders/components/CartItemRow.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 24 | `CartItemRow` | function | One cart line: photo, name, price per unit, a − / quantity / + control for any amount, and the line total. Removing is its own button (the screen offers Undo); "−" at 1 stops instead of deleting the line. |
| 13 | `CartItemRowProps` | type | Props for CartItemRow. |

### [frontend/common/orders/components/OrderCard.tsx](../frontend/common/orders/components/OrderCard.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 27 | `OrderCard` | function | One order in a list: who it is with, what is in it, the day, the total (in the board face) and its status under the meta. The whole row is one button and reads the total and status aloud. |
| 12 | `OrderCardProps` | type | Props for OrderCard. |

### [frontend/common/orders/hooks/orders.ts](../frontend/common/orders/hooks/orders.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 20 | `useOrders` | function | The signed-in user's orders as buyer or as seller (the same cache entry the order history screen reads). |
| 32 | `useCartListings` | function | The current copy of each listing in the cart, by listing id: today's price (the server charges that, not the price saved when the item was added), the seller's name and town for a card title, and whether it is still on s |
| 46 | `useOrderDetail` | function | An order with its timeline, payment and review: what the order screen shows, fetched together. |
| 63 | `useOrderPaymentContext` | function | What the payment screens need: the order's amounts (BR-09: products and delivery on their own lines), who the seller is, and any payment already started for it. Waits for an order id, so a screen can ask before it knows  |
| 82 | `useUpdateOrderStatus` | function | An order status change shows in the order list, the detail screen, the payment screens and the dashboards. |
| 94 | `useCheckout` | function | Places the orders from the cart, then refreshes the order lists. |

### [frontend/common/orders/i18n/translations.ts](../frontend/common/orders/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `useOrdersText` | function | The orders module's translate function: `t('cart.checkout')`. |
| 15 | `OrdersText` | type | The translate function as a value, for helpers that build text outside a component (`orderNextStep`). |

### [frontend/common/orders/screens/CartScreen.tsx](../frontend/common/orders/screens/CartScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 24 | `CartScreen` | function | The cart, one card per seller (checkout makes one order per seller). Prices are today's, line totals are shown, a removed line can be brought back, and the sum is labelled "Products": delivery is agreed per seller at che |

### [frontend/common/orders/screens/CheckoutScreen.tsx](../frontend/common/orders/screens/CheckoutScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 49 | `CheckoutScreen` | function | Checkout: one section per seller, each with its own delivery charge, price breakdown and way to pay, and one total in the action bar. Placing the order also starts each payment, so there is no separate "Pay now" step aft |

### [frontend/common/orders/screens/OrderDetailScreen.tsx](../frontend/common/orders/screens/OrderDetailScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 65 | `OrderDetailScreen` | function | Untyped navigation/route: this screen is mounted inside two different stacks (the buyer/farmer/dealer Orders tab, and Admin's Home stack for platform-wide order oversight) with different param lists. The navigations belo |

### [frontend/common/orders/screens/OrderHistoryScreen.tsx](../frontend/common/orders/screens/OrderHistoryScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 44 | `OrderHistoryScreen` | function | Lists the user's orders and opens one when tapped. |

### [frontend/common/orders/services/ordersService.ts](../frontend/common/orders/services/ordersService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 16 | `checkout` | function | Cart validation, stock validation, listing-status validation, seller grouping, subtotal pricing, and order/order_items/status-history creation all now live server-side (`backend/app/common/orders/service.py`) — this is a |
| 36 | `fetchOrdersForUser` | function | No userId param — always the caller's own orders. |
| 41 | `fetchOrderById` | function | Fetches one order. |
| 46 | `fetchOrderStatusHistory` | function | Fetches an order's status history. |
| 55 | `updateOrderStatus` | function | No `from`/`actorId` params — the client only ever states the requested destination state. The backend always re-reads the order's actual current status itself (never trusts a client-asserted "current state") and derives  |

### [frontend/common/orders/types/orders.ts](../frontend/common/orders/types/orders.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 4 | `OrderStatus` | type | Full SRDS v4.0 §12.2 lifecycle. See ALLOWED_TRANSITIONS in backend/app/common/orders/service.py for which moves are reachable and by whom. `expired` is system-only — a `pending` order the seller never acts on gets flippe |
| 19 | `Order` | type | One order: products subtotal, delivery charge (BR-09) and total. |
| 45 | `OrderWithItems` | type | An order with its items, buyer and seller. |
| 52 | `OrderStatusHistoryEntry` | type | One change in an order's status. |

### [frontend/common/orders/utils/cartGroups.ts](../frontend/common/orders/utils/cartGroups.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 12 | `groupBySeller` | function | The cart split by seller, in the order sellers first appear. |
| 27 | `currentPrice` | function | The price per unit the server will charge: the listing's current price, or the one saved with the item when the listing could not be loaded (offline). |
| 32 | `productsTotal` | function | Adds up the products' cost at today's prices (delivery not included). |
| 38 | `sellerLabel` | function | The seller's name and town for a card title, from whichever of their listings loaded; `fallbackName` (the translated "Seller") when none did. |
| 6 | `SellerGroup` | type | One seller's part of the cart: checkout makes one order per seller, so the cart and the checkout both group this way. |
| 23 | `CartListings` | type | The current copies of the cart's listings, by listing id. A listing that could not be loaded is simply absent. |

### [frontend/common/orders/utils/orderCopy.ts](../frontend/common/orders/utils/orderCopy.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 20 | `orderNextStep` | function | The order's status and what happens next, in a sentence, for whoever is looking (D15, "Order"): a badge says where the order is, this says what is waiting and on whom. ZaraiLink tracks no delivery (BR-10), so after dispa |
| 7 | `OrderViewer` | type | Who is looking at the order. |

### [frontend/common/payments/components/PaymentMethodOptions.tsx](../frontend/common/payments/components/PaymentMethodOptions.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 36 | `PaymentMethodOptions` | function | How the buyer pays, as a radio group: the chosen method carries a check and the radio state, so it is not marked by its border alone. Used at checkout (one group per seller) and when paying for an order that has no payme |
| 10 | `PaymentMethodOptionsProps` | type | Props for PaymentMethodOptions. |

### [frontend/common/payments/hooks/payments.ts](../frontend/common/payments/hooks/payments.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 14 | `usePayment` | function | A payment by id. The seller changes its status, so it is always refetched when a screen shows it. |
| 23 | `useInitiatePayment` | function | Starts a payment for an order, then refreshes the orders. |
| 33 | `useResolvePayment` | function | The seller's decision on a payment: received, or failed. A failure can carry the reason the buyer is told (the API accepts it for `failed` only). |

### [frontend/common/payments/i18n/translations.ts](../frontend/common/payments/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `usePaymentsText` | function | The payments module's translate function: `t('methods.cod')`. |

### [frontend/common/payments/methods.ts](../frontend/common/payments/methods.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 11 | `usePaymentMethodName` | function | Names a payment method in sentence case (D15) and the current language. A payment row stores its method as text; a value this build does not know is shown as stored. |

### [frontend/common/payments/screens/PaymentMethodScreen.tsx](../frontend/common/payments/screens/PaymentMethodScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 18 | `PaymentMethodScreen` | function | Choose how to pay for an order that has no payment yet (checkout normally starts it; this is for an order whose payment could not be started then). Shows the products and delivery lines (BR-09) and says who is paid (BR-1 |

### [frontend/common/payments/screens/PaymentProcessingScreen.tsx](../frontend/common/payments/screens/PaymentProcessingScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 26 | `PaymentProcessingScreen` | function | Where a started payment waits for the seller to record it. A failed load shows a Banner with "Try again" instead of spinning forever, and "Back to order" is always on screen (this screen has no Back arrow). |

### [frontend/common/payments/screens/PaymentResultScreen.tsx](../frontend/common/payments/screens/PaymentResultScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 27 | `PaymentResultScreen` | function | Shows the payment result and a way back to the order. |

### [frontend/common/payments/services/paymentsService.ts](../frontend/common/payments/services/paymentsService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 12 | `initiatePayment` | function | No `amount`/`buyerId` params — the backend always prices the payment from the order's own `total` (server-authoritative), never from anything the client sends, and derives the buyer from the session token. This closes a  |
| 24 | `fetchPaymentById` | function | Fetches one payment. |
| 29 | `fetchPaymentByOrderId` | function | Fetches the payment of an order, or null. |
| 34 | `fetchPaymentTransactions` | function | Fetches the transaction events of a payment. |
| 39 | `markPaymentReceived` | function | Seller-only, enforced server-side. |
| 47 | `markPaymentFailed` | function | Seller-only. No `actorId` param. The order-transition side-effect (auto-moving a pending/confirmed order to `payment_failed`) now happens server-side, in the same request. |

### [frontend/common/payments/types/payments.ts](../frontend/common/payments/types/payments.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 3 | `PaymentStatus` | type | Payment types: status, method, payment and transaction. The states a payment can be in. |
| 8 | `PaymentMethod` | type | No real gateway sandbox is wired up yet (Module 10 built against manual confirmation) — both methods create the same kind of `payments` row, just with a different `method` label; the seller confirms receipt either way. ` |
| 11 | `Payment` | type | One payment for an order. |
| 26 | `PaymentTransaction` | type | One event in a payment's history. |

### [frontend/common/profile/components/AccountSections.tsx](../frontend/common/profile/components/AccountSections.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 68 | `AccountSections` | function | How the app looks, how the person signs in, and the ways out: the lower half of the Account tab. Sign out is an ordinary secondary button and never red, because signing out is not a loss; deleting the account is a quiet  |

### [frontend/common/profile/components/ProfilePhoto.tsx](../frontend/common/profile/components/ProfilePhoto.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 29 | `ProfilePhoto` | function | The person's own photo in their Account's app bar (D20; `compact`), or anywhere larger. Tapping it opens the photo full screen with "Edit photo" at the top right; without a photo yet, tapping goes straight to choosing on |

### [frontend/common/profile/hooks/profile.ts](../frontend/common/profile/hooks/profile.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 15 | `useUpdatePassword` | function | Changes the password, with the emailed code when Supabase asks for one. |
| 23 | `useRequestReauthentication` | function | Sends the code a password change asks for; nothing is cached (each request sends a new code). |
| 28 | `useDeleteOwnAccount` | function | Deleting the account signs the user out through the auth store's session listener, so nothing is invalidated here. |
| 33 | `useUpdateProfile` | function | Saves changes to the user's own profile. |
| 38 | `useUploadAvatar` | function | Uploads a new profile photo and returns its address. |
| 45 | `useFarmerProfile` | function | Loads the farmer's extra profile details. |
| 50 | `useUpsertFarmerProfile` | function | Creates or updates the farmer's extra profile details. |

### [frontend/common/profile/i18n/translations.ts](../frontend/common/profile/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `useProfileText` | function | The profile module's translate function: `t('language.title')`. |
| 18 | `profileText` | function | For text made outside React (a thrown error): read in the current language when it is called. |
| 15 | `ProfileText` | type | The translate function's type, for the form schemas, which are built at render time from it (never at import). |

### [frontend/common/profile/screens/ChangePasswordScreen.tsx](../frontend/common/profile/screens/ChangePasswordScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 26 | `ChangePasswordScreen` | function | The new password, and then, only when Supabase asks for it, the code it emails to confirm the account's owner (A3a). The project requires that code for a session older than a day (secure_password_change, answered with `r |

### [frontend/common/profile/screens/DeleteAccountScreen.tsx](../frontend/common/profile/screens/DeleteAccountScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 25 | `DeleteAccountScreen` | function | P4 (4A.5). No navigation prop used — on success, signOut() flips authStore's status to 'unauthenticated' and RootNavigator swaps to the auth flow on its own, the same way every other sign-out in this app already works. |

### [frontend/common/profile/screens/EditProfileScreen.tsx](../frontend/common/profile/screens/EditProfileScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 40 | `EditProfileScreen` | function | Profile form filled from the saved profile; saves through the API. |

### [frontend/common/profile/screens/MfaEnrollmentScreen.tsx](../frontend/common/profile/screens/MfaEnrollmentScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 24 | `MfaEnrollmentScreen` | function | Optional sign-in protection for farmers, buyers, dealers and experts (D19): once on, the app asks for a code from the authenticator app after the password at every sign-in (authStore). The admin has no second factor and  |

### [frontend/common/profile/screens/SettingsScreen.tsx](../frontend/common/profile/screens/SettingsScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `SettingsScreen` | function | The Account tab's own settings, kept as a route of its own for anything that still links here (the tab itself now shows the same sections under the profile, D3). There is no Notifications switch: the setting is stored bu |

### [frontend/common/profile/screens/ViewProfileScreen.tsx](../frontend/common/profile/screens/ViewProfileScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `ViewProfileScreen` | function | The Account tab (D3): who you are, what is on your profile, how the app looks and how you sign in, in one scrolling list. A value that is missing is an invitation ("Add phone number") that opens the form, not a dash. |

### [frontend/common/profile/services/languageSaver.ts](../frontend/common/profile/services/languageSaver.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `registerProfileLanguageSaver` | function | Registers the profile language saver; returns the unregister, for the root's clean-up. |

### [frontend/common/profile/services/profileService.ts](../frontend/common/profile/services/profileService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 12 | `updateProfile` | function | No userId param — always the caller's own profile, derived from the verified session token. The body is the generated contract type (AGENTS.md rule 9), so a field the API does not accept cannot be sent. |
| 19 | `uploadAvatar` | function | Storage-direct, unchanged — owner-scoped RLS on the `avatars` bucket already correctly restricts this; only the resulting `profiles.avatar_url` write goes through FastAPI, via `updateProfile` above, called separately by  |
| 43 | `requestReauthentication` | function | Emails the signed-in user a code to confirm a password change (A3a). The project requires it (supabase/config.toml secure_password_change) for a session older than a day, and checks it only then, so ChangePasswordScreen  |
| 50 | `updatePassword` | function | Supabase Auth SDK directly, per the auth strategy (Auth stays on the client). `nonce` is the emailed code from requestReauthentication(); a password-recovery session (ResetPasswordScreen) is fresh and needs none. |
| 68 | `deleteOwnAccount` | function | P4 (4A.5). Backend order: re-authenticate -> anonymize the profile in place -> delete owned storage objects -> audit-log -> soft-delete the auth user (blocks future sign-in without cascading). The caller (DeleteAccountSc |

### [frontend/common/reference-data/hooks/referenceData.ts](../frontend/common/reference-data/hooks/referenceData.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 20 | `useUnits` | function | Loads the measurement units, cached for a day. |
| 31 | `useUnitLabel` | function | A stored unit code ("bag") as the reader's label ("بوری" in Urdu, "Bag" in English), D21: a unit is a system option, so a listing stores its code and every screen shows the label in the language shown, read from `useUnit |
| 38 | `useRefDataRows` | function | The raw rows of one reference table, for the admin editor. |
| 49 | `useSaveRefDataRow` | function | Creates a new row, or updates it when it has an id. |
| 59 | `useDeleteRefDataRow` | function | Deletes a reference data row. |

### [frontend/common/reference-data/services/referenceDataService.ts](../frontend/common/reference-data/services/referenceDataService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 6 | `fetchCurrencies` | function | Loads the list of currencies. |
| 11 | `fetchUnits` | function | Loads the list of measurement units. |
| 27 | `fetchRefDataRows` | function | Unfiltered read of either table, for `ReferenceDataScreen`'s own list — the `fetch*` functions above are scoped for picker consumption elsewhere and don't fit that use. |
| 33 | `createRefDataRow` | function | No `actorId` param — the backend derives the acting admin from the verified session token (never from a client-supplied value) and writes the audit_logs row itself. |
| 38 | `updateRefDataRow` | function | Updates one row of a reference table (admin only). |
| 47 | `deleteRefDataRow` | function | Deletes one row of a reference table (admin only). |
| 21 | `RefDataTable` | type | The two tables above are small, structurally-similar lookup tables that both already got the same generic `<table>_admin_write` RLS policy from one dynamic policy-generation loop (Module 4/5's migration) — one generic se |

### [frontend/common/reviews/components/RatingStars.tsx](../frontend/common/reviews/components/RatingStars.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 22 | `RatingStars` | function | Five stars. Read-only, it is one image that reads "4 out of 5 stars" (a plain View is flattened away on Android with its label, so it is marked accessible). As a picker it is one adjustable control: TalkBack swipes up an |
| 9 | `RatingStarsProps` | type | Props for RatingStars. |

### [frontend/common/reviews/components/RatingSummary.tsx](../frontend/common/reviews/components/RatingSummary.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 15 | `RatingSummary` | function | Shows the average star rating and the review count. |
| 10 | `RatingSummaryProps` | type | Props for RatingSummary. |

### [frontend/common/reviews/components/ReviewCard.tsx](../frontend/common/reviews/components/ReviewCard.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 15 | `ReviewCard` | function | One review. A hidden one reaches only its author (on their own order) and the admin (SRDS §14), so it says so: the author learns why it is gone from the public pages instead of wondering, and is not offered to write it a |

### [frontend/common/reviews/hooks/reviews.ts](../frontend/common/reviews/hooks/reviews.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 7 | `useListingReviews` | function | Loads the reviews of a listing. |
| 15 | `useSellerReviews` | function | Every review of a seller's orders: their shop rating on the seller page (D20). A public read, like a listing's. |
| 31 | `useCreateReview` | function | Saves an order review, then refreshes the related caches. |

### [frontend/common/reviews/i18n/translations.ts](../frontend/common/reviews/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `useReviewsText` | function | The reviews module's translate function: `t('summary.none')`. |

### [frontend/common/reviews/screens/WriteReviewScreen.tsx](../frontend/common/reviews/screens/WriteReviewScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 16 | `WriteReviewScreen` | function | Rate an order. It starts unrated (a default of five stars made an unconsidered review the easy one) and Submit waits for a rating. The header says what is being reviewed. |

### [frontend/common/reviews/services/reviewsService.ts](../frontend/common/reviews/services/reviewsService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 12 | `createReview` | function | BR-07 (a buyer may only review their own completed order) is enforced server-side. The backend derives `seller_id` from the order itself (never trusts a client-supplied value) and validates `listingId`, if given, actuall |
| 25 | `fetchReviewById` | function | Used by `ReportsScreen` to preview a reported review before deleting it. Public read. |
| 30 | `fetchReviewByOrderId` | function | `reviews_one_per_order` makes this at most one row — used to gate the "Write a Review" action. |
| 35 | `fetchReviewsForListing` | function | Fetches the reviews of a listing. |
| 40 | `fetchReviewsForSeller` | function | Fetches the reviews of a seller. |
| 45 | `fetchReviewsForExpert` | function | Reviews of an expert (`seller_id` reused to mean "the person being reviewed" — see Module 14's migration comment). |
| 50 | `fetchReviewByConsultationId` | function | Fetches the review of a consultation, or null. |
| 58 | `createConsultationReview` | function | BR-07's consultation counterpart. The backend derives `expert_id` from the consultation record itself, not from the client, for the same reason `createReview` derives `seller_id`. |

### [frontend/common/reviews/types/reviews.ts](../frontend/common/reviews/types/reviews.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 3 | `Review` | type | Review types: a review and a review with its reviewer. One review of an order or a consultation. |
| 24 | `ReviewWithBuyer` | type | A review with its reviewer attached. |

### [frontend/common/types/profile.ts](../frontend/common/types/profile.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 8 | `Profile` | type |  |

### [frontend/common/types/referenceData.ts](../frontend/common/types/referenceData.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 2 | `Currency` | type | Types for reference data: currencies, units and the location shape stored with records. |
| 9 | `Unit` | type |  |
| 17 | `GeoLocation` | type | Shape stored in `location jsonb` columns (farms, listings, dealer stores, expert profiles). |

### [frontend/common/validation/email.ts](../frontend/common/validation/email.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 15 | `emailSchema` | const | An email address on every auth form: any valid address (D20), checked as it is typed. The messages are looked up when a value is checked, in the language of that moment. |

### [frontend/common/validation/password.ts](../frontend/common/validation/password.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 24 | `newPasswordSchema` | const | A new password: sign-up, reset and change. Signing in only checks that something was typed. The message is looked up when a value is checked. |

### [frontend/common/validation/personName.ts](../frontend/common/validation/personName.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 23 | `personNameSchema` | const | A person's full name: sign-up and Edit profile. The database keeps at most 120 characters (handle_new_user). The messages are looked up when a value is checked, in the language of that moment. |

### [frontend/config/commonText.ts](../frontend/config/commonText.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 13 | `useCommonText` | function | The shared translate function, for components: `t('button.retry')`. |
| 19 | `commonText` | function | The same text for code outside React (label maps, error messages, the status vocabulary). It reads the language at the moment it is called, so call it when the text is shown, never at import time: the language is not set |
| 26 | `lazyText` | function | A record whose every value is looked up when it is read: `labels.cod` gives the text in the language of that moment. Lets a constant such as `PAYMENT_METHOD_LABELS` keep its `Record<K, string>` shape for its callers whil |

### [frontend/config/env.ts](../frontend/config/env.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 41 | `ENV` | const | The validated settings the rest of the app imports instead of reading process.env. |

### [frontend/config/i18n.ts](../frontend/config/i18n.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 29 | `registerTranslations` | function | Adds one module's English and Urdu text under its namespace. Safe to call more than once. |
| 7 | `Language` | type | The languages the app can show. English is the source; a missing Urdu string falls back to it. |

### [frontend/dealer/components/InventoryAlertsSection.tsx](../frontend/dealer/components/InventoryAlertsSection.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 17 | `InventoryAlertsSection` | function | The inventory system's stock alerts at the top of an approved dealer's notifications (D20): the dealer reads every alert in one list, the shop's notifications below these. Each row opens the inventory system, where the r |

### [frontend/dealer/i18n/translations.ts](../frontend/dealer/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `useDealerText` | function | The dealer module's translate function: `t('dashboard.yourShop')`. |

### [frontend/dealer/screens/AnalyticsScreen.tsx](../frontend/dealer/screens/AnalyticsScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 20 | `DealerAnalyticsScreen` | function | Shows the dealer's sales analytics, refreshed each time the screen opens. |

### [frontend/dealer/screens/BusinessDetailsScreen.tsx](../frontend/dealer/screens/BusinessDetailsScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 9 | `BusinessDetailsScreen` | function | An approved dealer's business details (SRDS §7), the same form as the application's business step. |

### [frontend/dealer/screens/DashboardScreen.tsx](../frontend/dealer/screens/DashboardScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 31 | `DealerDashboardScreen` | function | The dealer's home is their marketplace shop (D20), and only that: the shop's figures and best sellers, and the way to sell. Alerts, from the shop and from the inventory system, are read in Notifications (the bell counts  |

### [frontend/expert/hooks/experts.ts](../frontend/expert/hooks/experts.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 16 | `useExperts` | function | Verified experts, optionally narrowed to one specialization. |
| 24 | `useExpertProfile` | function | An expert's public profile together with their reviews. |
| 35 | `useOwnExpertProfile` | function | The signed-in expert's own profile, or `null` when they have not applied yet. |
| 43 | `useSaveExpertProfile` | function | Saves the expert's professional details: starts the application the first time, updates it after (A3b). Documents and the submission are separate steps of the application. |

### [frontend/expert/i18n/translations.ts](../frontend/expert/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `useExpertText` | function | The expert module's translate function: `t('dashboard.newRequests')`. |

### [frontend/expert/screens/AnalyticsScreen.tsx](../frontend/expert/screens/AnalyticsScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 16 | `ExpertAnalyticsScreen` | function | Shows the signed-in expert's consultation numbers; refreshes when opened. |

### [frontend/expert/screens/DashboardScreen.tsx](../frontend/expert/screens/DashboardScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 23 | `ExpertDashboardScreen` | function | The expert's Requests tab: only the requests nobody has answered yet, the most urgent and longest waiting first, each with what an answer needs (who, which crop, how many photos) and Accept or Decline right on the card.  |

### [frontend/expert/screens/ExpertApplicationScreen.tsx](../frontend/expert/screens/ExpertApplicationScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 12 | `ExpertApplicationScreen` | function | The expert's professional profile: what clients see in the directory. A pending expert fills it in as the first step of their application (ApplicationWizardScreen, A3b); an approved expert keeps it current here, in the s |

### [frontend/expert/services/expertService.ts](../frontend/expert/services/expertService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 49 | `createExpertApplication` | function | Starts the expert's application with their professional details (a draft, `verification_status = 'pending'`). The documents are attached next and the application is submitted for review separately (A3b). No `userId` para |
| 54 | `updateExpertProfile` | function | Updates the caller's own expert profile. |
| 59 | `fetchExpertProfile` | function | Gets the caller's own expert profile, or null if they have not applied. |
| 64 | `fetchExpertById` | function | Public read. |
| 74 | `fetchExperts` | function | Public read; RLS already restricts a non-owner/non-admin caller to `approved` rows only. |
| 109 | `fetchExpertsForAdmin` | function | Admin-facing browse — unlike `fetchExperts()` (public, hardcoded to `approved` only), this omits that filter (or applies the given `status`). Newest `expert_verifications` row first — sorting now happens backend-side (`e |
| 115 | `fetchExpertForAdminById` | function | Same shape as `fetchExpertsForAdmin`, single row — used where a report/action needs an expert's `expert_verifications` history by id (e.g. `ReportsScreen`'s "Suspend Expert" action). |
| 132 | `reviewExpertVerification` | function | An admin's decision on a submitted expert application (A3a, A3b). The account, the verification and its latest record move together with the audit row in one database transaction; a rejection's `notes` is the reason the  |
| 147 | `resolveExpertDocumentUrl` | function | A ten-minute link to one of the expert's documents. The backend finds the file from the document's own row, under this expert, so a caller cannot ask it to sign an arbitrary path. |
| 12 | `ExpertProfileInput` | type | What the expert profile form sends (camelCase, mapped to snake_case below). |
| 69 | `FetchExpertsParams` | type | Filters for the expert directory. |
| 90 | `ExpertWithVerifications` | type | An expert as the admin reviews them (SRDS §12): the account, one verification record per submission, the documents. |
| 120 | `ApplicationDecision` | type | What an admin's decision returns: the move, and whether the applicant's email went out (SRDS §9). |

### [frontend/expert/types/expert.ts](../frontend/expert/types/expert.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 5 | `VerificationStatus` | type | Where an expert's application stands. |
| 8 | `ExpertSpecialization` | type | The fields an expert can specialise in. |
| 19 | `Expert` | type | An expert's professional record. |
| 36 | `ExpertWithProfile` | type | An expert with their name, photo and specialisations joined in. |
| 42 | `ExpertVerification` | type | One admin review of an expert's application. |
| 54 | `ConsultationStatus` | type | The life cycle of a consultation request. |
| 65 | `ConsultationPriority` | type | How urgent the person marked the request. |
| 68 | `Consultation` | type | A request for advice from a farmer or buyer to an expert. |
| 86 | `ConsultationWithRelations` | type | A consultation with the requester, expert and crop joined in. |
| 93 | `ConsultationMessage` | type | One message inside a consultation chat. |
| 104 | `ConsultationMessageWithListing` | type | A message with the product listing the expert recommended, if any. |

### [frontend/expert/utils/months.ts](../frontend/expert/utils/months.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `withEmptyMonths` | function | The analytics API sends only the months that had a consultation. A chart that skips them draws March beside May as if nothing sat between, so this fills every month from the first one with data up to the current month wi |

### [frontend/farmer/components/ChoiceField.tsx](../frontend/farmer/components/ChoiceField.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 23 | `ChoiceField` | function | A label above wrapping chips, in the same label style as TextField and SelectField, for a short fixed list (a unit, a growth stage) that a person should see whole instead of opening a list. |

### [frontend/farmer/components/FarmForm.tsx](../frontend/farmer/components/FarmForm.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 35 | `farmToFormValues` | function | Turns a saved farm from the API into form values for editing. |
| 48 | `farmInputFromValues` | function | The request body for a saved form. The country is always Pakistan (the picker has no country field) and is stored whenever a place is given. |
| 73 | `FarmForm` | function | The farm's fields, for adding a farm and for editing one (FA-22): a province to choose, an area typed as a number with its unit as chips, and the optional ones marked. The Save button is pinned above the keyboard (FA-13) |
| 29 | `FarmFormValues` | type |  |

### [frontend/farmer/constants/forms.ts](../frontend/farmer/constants/forms.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 33 | `isValidArea` | function | True when the area box is empty or holds a positive number like "2.5". |
| 39 | `parseArea` | function | The number to send, or `null` for an empty box. Call after `isValidArea` has passed. |
| 45 | `isValidDate` | function | "2026-03-14" and a real calendar day: "2026-02-30" is refused, not rolled into March. |
| 56 | `growthStageOptions` | function | The stage chips, plus the saved stage when it is not one of them, so editing an old record never drops it. |
| 67 | `areaUnitLabel` | function | A unit of area by its code: acre, kanal and marla in the reader's language (ایکڑ، کنال، مرلہ), any other unit by the label the reference data gives it. |
| 73 | `formatArea` | function | "10 Acre", or just "10" when the unit is not known; `null` when no area is recorded. The figure keeps Western digits (plan-localization §4). |
| 86 | `cropMeta` | function | What a crop row says under its name: "Basmati · Flowering", or nothing yet. |

### [frontend/farmer/hooks/farmer.ts](../frontend/farmer/hooks/farmer.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 32 | `useFarms` | function | Loads the signed-in farmer's farms. |
| 37 | `useFarm` | function | Loads one farm by id. |
| 42 | `useCreateFarm` | function | Creates a farm, then refreshes farmer data. |
| 48 | `useUpdateFarm` | function | Updates one farm, then refreshes farmer data. |
| 54 | `useDeleteFarm` | function | Deletes a farm, then refreshes farmer data. |
| 60 | `useFarmCrops` | function | Loads the crops recorded on one farm. |
| 65 | `useFarmCrop` | function | One recorded crop, for the edit form; `undefined` means a new crop is being added, so nothing is fetched. |
| 74 | `useSaveFarmCrop` | function | Adds a crop to a farm, or updates it when `cropId` is given. |
| 84 | `useDeleteFarmCrop` | function | Removes a crop from a farm, then refreshes farmer data. |

### [frontend/farmer/i18n/translations.ts](../frontend/farmer/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `useFarmerText` | function | The farmer module's translate function: `t('farmList.add')`. |
| 16 | `FarmerText` | type | The translate function's type, for the form schemas and the display helpers in `constants/forms.ts`, which are called at render time with it (never at import, when the language is not set yet). |

### [frontend/farmer/screens/AddCropScreen.tsx](../frontend/farmer/screens/AddCropScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 77 | `AddCropScreen` | function | Adds a crop to a farm, or edits one (FA-22): the crop is required, the rest are marked optional, the stage is chosen from chips and the area is a number. Dates are typed with their format shown, until the native picker i |

### [frontend/farmer/screens/AnalyticsScreen.tsx](../frontend/farmer/screens/AnalyticsScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 16 | `FarmerAnalyticsScreen` | function | The farmer's sales picture (FA-24): the totals as tiles, then the products ranked by what they earned. One list, not a chart and a list saying the same thing. The API sends totals and a product ranking, not a month-by-mo |

### [frontend/farmer/screens/CreateFarmScreen.tsx](../frontend/farmer/screens/CreateFarmScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 11 | `CreateFarmScreen` | function | Creates a new farm from the form, then returns to the farm list. |

### [frontend/farmer/screens/CropListScreen.tsx](../frontend/farmer/screens/CropListScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 14 | `CropListScreen` | function | Every crop on one farm. The farm's own summary lists the same crops; this screen stays for a direct link to them. |

### [frontend/farmer/screens/DashboardScreen.tsx](../frontend/farmer/screens/DashboardScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 24 | `FarmerDashboardScreen` | function | The farmer's home (FA-23): the crop-health check first, then what is waiting for the farmer, one way to sell, the numbers, and the places to go. A failed load says so and shows "—", never zeros (FA-14). |

### [frontend/farmer/screens/FarmDetailScreen.tsx](../frontend/farmer/screens/FarmDetailScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 28 | `FarmDetailScreen` | function | One farm (FA-21): where it is, how big, and the crops growing on it, with the next step ("Add crop") in reach. Editing the farm is a second mode of this screen, so a tap on a farm no longer drops a person into a form. |

### [frontend/farmer/screens/FarmListScreen.tsx](../frontend/farmer/screens/FarmListScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 15 | `FarmListScreen` | function | The farmer's farms (FA-21): each opens a summary with its crops, and "Add farm" is a real button, not a floating one. |

### [frontend/farmer/services/farmService.ts](../frontend/farmer/services/farmService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 30 | `fetchFarms` | function | No ownerId param — always the caller's own farms. |
| 35 | `fetchFarmById` | function | Gets one of the caller's farms. |
| 40 | `createFarm` | function | Creates a farm for the caller. |
| 45 | `updateFarm` | function | Changes some fields of a farm. |
| 50 | `deleteFarm` | function | Deletes a farm and its crops. |
| 79 | `fetchFarmCrops` | function | Lists the crops on one farm. |
| 84 | `fetchFarmCropById` | function | Gets one recorded crop. |
| 89 | `createFarmCrop` | function | Adds a crop to a farm. |
| 94 | `updateFarmCrop` | function | Changes some fields of a recorded crop. |
| 99 | `deleteFarmCrop` | function | Removes a recorded crop. |
| 104 | `fetchFarmerProfile` | function | No userId param — always the caller's own farmer profile. |
| 109 | `upsertFarmerProfile` | function | Creates or updates the caller's farmer profile (experience, farming info). |
| 6 | `FarmInput` | type | What the app sends to create or edit a farm (camelCase, mapped to snake_case below). |
| 55 | `FarmCropInput` | type | What the app sends to add or edit a crop on a farm. |

### [frontend/farmer/types/farmer.ts](../frontend/farmer/types/farmer.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 5 | `Farm` | type | A farm owned by a farmer. |
| 18 | `FarmCrop` | type | A crop recorded on a farm. |
| 33 | `FarmCropWithCrop` | type | A recorded crop with its crop name joined in. |
| 38 | `FarmerProfile` | type | The farmer's extra profile details. |

### [frontend/hooks/invalidation.ts](../frontend/hooks/invalidation.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `useInvalidateOrders` | function | Refreshes everything an order or payment change affects: the order lists and details, payments, and the dashboard figures. Shared by the order and payment hooks; kept outside both so neither feature imports the other's h |

### [frontend/hooks/keys.ts](../frontend/hooks/keys.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 8 | `queryKeys` | const | Every React Query key in the app is built here, so an invalidation can never miss a query because of a typo and the persisted-cache allow-list (queryClient.ts) can name whole domains by their first element. |

### [frontend/hooks/queryClient.ts](../frontend/hooks/queryClient.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 21 | `shouldRetry` | function | An error that repeating cannot fix. `apiFetch` already retried the network/5xx cases for GETs. |
| 44 | `queryClient` | const fn | The one React Query client the whole app shares. |
| 57 | `shouldPersist` | function | True when a query should be saved to disk: only successful public or inventory reads. |
| 69 | `cacheBuster` | function | The buster the cache is written and read under: the version and the language shown (D21). The API answers in the request's language (`Accept-Language`), so a cache written in English must never be restored into an Urdu s |
| 154 | `persistOptions` | const | Settings for saving the query cache to the device (storage, max age, version). |
| 175 | `canReachBackend` | function | Whether the app can reach its backend, by asking it: Supabase Auth's health check, about 1 KB. Any answer below 500 means the network carried the request there and back. |
| 192 | `connectQueryManagers` | function | Connects React Query to the device: it pauses fetching offline and refetches on reconnect and on app resume. |

### [frontend/hooks/realtime/useRealtimeConsultationMessages.ts](../frontend/hooks/realtime/useRealtimeConsultationMessages.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 8 | `useRealtimeConsultationMessages` | function | Mirrors `useRealtimeMessages`. Requires `public.consultation_messages` in the `supabase_realtime` publication (added in Module 14's migration). |

### [frontend/hooks/realtime/useRealtimeMessages.ts](../frontend/hooks/realtime/useRealtimeMessages.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 12 | `useRealtimeMessages` | function | Subscribes to a conversation via Supabase Realtime: new messages (INSERT, handed to `onInsert`) and changes to existing ones (UPDATE, mostly `read_at` when the other person opens the chat), which are merged into the cach |

### [frontend/hooks/realtime/useRealtimeNotifications.ts](../frontend/hooks/realtime/useRealtimeNotifications.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 8 | `useRealtimeNotifications` | function | Subscribes to inserts/updates on the signed-in user's own notifications via Supabase Realtime. Requires `public.notifications` in the `supabase_realtime` publication (Module 13). |

### [frontend/hooks/useComposerInsets.ts](../frontend/hooks/useComposerInsets.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 14 | `useComposerInsets` | function | Insets for a screen with a control fixed to its bottom edge, such as a chat composer. `bottom`: inside a tab, the tab bar already clears the phone's gesture area. Farmers' and buyers' Messages open full screen over the t |

### [frontend/hooks/useInsets.ts](../frontend/hooks/useInsets.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 9 | `useInsets` | function | The safe-area insets, or none when there is no provider above (a component rendered alone in a test or a catalogue section). The app always has one (App.tsx), so on a phone this is `useSafeAreaInsets()`, which throws wit |

### [frontend/hooks/useLanguage.ts](../frontend/hooks/useLanguage.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 23 | `shownLanguage` | function | The language shown, outside React: the persisted query cache tags what it writes with it (queryClient.ts). |
| 34 | `setLanguageSaver` | function | Hook point for the profile module (lane zl-accounts): it registers how the choice reaches the profile, through its own profile service (`PATCH /api/v1/profile` once C2 adds `preferred_language` to the contract). Shared c |
| 96 | `connectLanguageToProfile` | function | Started once at the root, like the cart's connection to auth: brings the device's language and the profile's `preferred_language` together whenever a different profile arrives, and forgets an explicit pick when the accou |
| 121 | `useLanguage` | function | The language the app shows now, whether that runs right to left, and the person's own choice with its setter. |
| 137 | `useApplyLanguage` | function | Mounted once at the root: points i18next at the language shown and, when the layout direction must change, sets it and restarts the app, because React Native reads the direction only at start-up. Waits for the saved choi |

### [frontend/hooks/useNameTitle.ts](../frontend/hooks/useNameTitle.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 12 | `useNameTitle` | function | D20: a dashboard's large app bar carries the signed-in person's name instead of "Overview" or "Dashboard", so the first thing read (and the heading TalkBack lands on) says whose account this is. Without a name yet (the p |

### [frontend/hooks/useReducedMotion.ts](../frontend/hooks/useReducedMotion.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 7 | `useReducedMotion` | function | Whether the phone asks for reduced motion (D15: sheets appear without sliding, skeletons hold still, the confirmation shows its end state). Follows the setting while the app is open. |

### [frontend/hooks/useStatusBarStyle.ts](../frontend/hooks/useStatusBarStyle.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 13 | `useStatusBarStyle` | function | Sets the status bar's icons whenever the screen this runs in comes into focus. D20 made every app bar olive (light icons), while the sign-in pages are the light field (dark icons in the light theme). A `<StatusBar>` elem |

### [frontend/inventory/components/ConfirmSheet.tsx](../frontend/inventory/components/ConfirmSheet.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 30 | `ConfirmSheet` | function | Asks before a change that cannot be taken back (receive a purchase, remove a product), in the app's own bottom sheet rather than the system `Alert` (maintainer decision 2026-10-11; the dispatch confirmation in OrderDetai |
| 9 | `ConfirmSheetProps` | type |  |

### [frontend/inventory/components/ExportButton.tsx](../frontend/inventory/components/ExportButton.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 19 | `ExportButton` | function | "Export CSV": the server writes the report to the dealer's private exports folder and returns a signed link that expires in ten minutes, which the phone opens at once with the system's own handler (maintainer decision: ` |
| 45 | `ExportButtonProps` | type |  |

### [frontend/inventory/components/format.ts](../frontend/inventory/components/format.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 50 | `formatQuantity` | function | A quantity with its unit, such as "12.5 kg". |
| 55 | `formatSigned` | function | A signed quantity for a ledger line: "+12" in, "−3" out. |
| 60 | `formatNet` | function | A net figure that can go either way: "+12", "−3", "0". |
| 66 | `formatMoney` | function | An amount in rupees, with paisa only when there are any. |
| 72 | `formatDateTime` | function | A timestamp as a short date and time in the phone's time zone. |
| 77 | `formatDate` | function | A timestamp's date in the phone's time zone, or a calendar date ("2026-10-19") as it is. |
| 82 | `formatSpokenDay` | function | A calendar date as words for a screen reader: "2 October" (a chart's day, not "2"). |
| 88 | `localIsoDate` | function | The phone's own date today, "YYYY-MM-DD": the day a purchase is entered on, as the dealer sees it. The server would otherwise date it by UTC, and a purchase at 04:50 in Pakistan read as bought the day before (A8 run). |
| 95 | `formatDay` | function | The day of the month of a trend point's date ("2026-10-11"), for the chart's labels. |
| 100 | `formatDayMonth` | function | A short day and month ("11/10") for a report chart's bars: unique across a whole year, unlike the day alone. |
| 106 | `formatReportRange` | function | The inclusive days a report covers: "12 Sept 2026 – 11 Oct 2026 (UTC days)". The API counts reports in whole UTC days, so the label says so: around midnight in Pakistan they differ from the phone's dates (A8 run). |
| 114 | `stockStatus` | function | A product's stock status by the SRDS §24 rule: nothing left is out; at or under its reorder threshold is low. For a product as a whole, pass its default-location quantity (`productStatus`), as the alerts do. |
| 125 | `productStatus` | function | A product's status as the alert centre and the marketplace judge it: by the stock at the default location, the one dispatch draws from (backend/app/inventory/alerts.py, D8), not the total over every location. Judging by  |

### [frontend/inventory/components/formValues.ts](../frontend/inventory/components/formValues.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 16 | `TEXT_LIMITS` | const | The API's length caps on free text (NAME_MAX and the rest in schemas.py). |
| 27 | `optionalNumber` | function | A quantity or an amount, zero or more, up to two decimals; empty is allowed (the field is optional). The rules are built from the translate function at render time, so the messages are in the language shown (D21). |
| 36 | `positiveNumber` | function | A quantity that must be entered and be more than zero. |
| 45 | `cappedText` | function | Free text the API caps at `max` characters; checked after trimming, as the API stores it. |
| 50 | `toNumberOrNull` | function | The typed text as a number, or null for an empty optional field. |
| 56 | `toTextOrNull` | function | An optional text field as the API wants it: null when empty. |

### [frontend/inventory/components/InventoryExit.tsx](../frontend/inventory/components/InventoryExit.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 9 | `InventoryExitProvider` | function | Gives every screen of the inventory system the way back to the marketplace: the root screen's own goBack, so it leaves the whole system rather than stepping back one tab or one screen. |
| 14 | `useExitInventory` | function | "Back to ZaraiLink". Only defined inside the inventory system's navigator. |

### [frontend/inventory/components/InventoryGate.tsx](../frontend/inventory/components/InventoryGate.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 33 | `InventoryGate` | function | The last guard in front of the inventory system. The root stack has the route for dealers only and an unapproved dealer never reaches the dealer shell (RootNavigator), so this shows only if one of those changes or a navi |

### [frontend/inventory/components/InventoryShellHeader.tsx](../frontend/inventory/components/InventoryShellHeader.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 21 | `InventoryShellHeader` | function | The app bar of each inventory tab's first screen (SRDS §16): the system's band, the warehouse mark beside the dealer's business name (D20: no "Inventory system" line), the location switcher, the alert centre and the way  |

### [frontend/inventory/components/MovementHistory.tsx](../frontend/inventory/components/MovementHistory.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 42 | `MovementHistory` | function | The ledger with its filters (SRDS §22, §25): source, product and period. The server filters; nothing is computed from a partial list on the phone. |
| 33 | `MovementHistoryProps` | type |  |

### [frontend/inventory/components/MovementRow.tsx](../frontend/inventory/components/MovementRow.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 20 | `MovementRow` | function | One ledger line: what moved, where from, the signed quantity and the stock after it (SRDS §22). |
| 12 | `MovementRowProps` | type |  |

### [frontend/inventory/components/QuantityStepper.tsx](../frontend/inventory/components/QuantityStepper.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 28 | `QuantityStepper` | function | A quantity field with large − and + buttons either side (48 dp targets), for counting stock on a shop floor. The field stays editable for a large or fractional amount; − never goes below zero. |
| 9 | `QuantityStepperProps` | type |  |

### [frontend/inventory/components/reportRange.ts](../frontend/inventory/components/reportRange.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 8 | `RANGE_PRESETS` | const | The preset choices shown to the dealer, in order; each one's words are `reportRange.<preset>` (D21). |
| 23 | `rangeFor` | function | The inclusive days of a preset. The API counts whole UTC days (backend/app/inventory/reports.py, report_period), so "today" here is the UTC date too: between midnight and 05:00 in Pakistan the local date is a day ahead o |
| 5 | `RangePreset` | type | The periods a dealer picks a report by: rolling days, or a calendar month. |

### [frontend/inventory/components/reportView.ts](../frontend/inventory/components/reportView.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 54 | `REPORT_NAMES` | const | The period reports the dealer can pick, in order; each one's words are `reports.options.<name>` (D21). |
| 370 | `buildReportView` | function | The view of any period report, picked by its name. |
| 12 | `ChartTone` | type | Which theme colour a chart's bars take: the scope's accent, stock coming in, or a warning. |
| 15 | `ReportChart` | type | The shapes the Reports screen draws: charts, totals, rows and sections. |
| 29 | `ReportRow` | type |  |
| 45 | `ReportView` | type |  |

### [frontend/inventory/components/screenStyles.ts](../frontend/inventory/components/screenStyles.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 6 | `makeScreenStyles` | function | The page every inventory screen sits on: the ground colour, the standard gutter and room above the tab bar. |

### [frontend/inventory/components/Section.tsx](../frontend/inventory/components/Section.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 16 | `Section` | function | A titled block of a screen: the heading, an optional link to the full list, and the content. |
| 7 | `SectionProps` | type |  |

### [frontend/inventory/components/SpokenRow.tsx](../frontend/inventory/components/SpokenRow.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 21 | `SpokenRow` | function | A ListRow that TalkBack reads as one stop (A8 accessibility run). A plain ListRow read its title, meta and every trailing badge or figure as separate fragments, and a pressable one left its status badge out of the button |
| 7 | `SpokenRowProps` | type |  |

### [frontend/inventory/hooks/business.ts](../frontend/inventory/hooks/business.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 7 | `useBusinessName` | function | The name the inventory system's app bar shows: the dealer's registered business (SRDS §7), else their own name. |

### [frontend/inventory/hooks/entryKey.ts](../frontend/inventory/hooks/entryKey.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 16 | `useEntryKey` | function | The Idempotency-Key of one form entry (B4 verification F2). It is made when the form opens and kept through every retry, even if the dealer changes a field after a lost response, until the server confirms the save; only  |

### [frontend/inventory/hooks/errors.ts](../frontend/inventory/hooks/errors.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 41 | `inventoryErrorMessage` | function | The text a dealer sees for a failed inventory write. - The stock functions' refusals (`insufficient_stock`, a `validation_failed` with no field) carry a message that says how to correct the entry ("Only 3 in stock at thi |
| 76 | `writeErrorMessage` | function | The text for a failed stock write that carries an Idempotency-Key (Stock In, Stock Out, Adjustment, Transfer and purchase create; B4 verification F2). A dropped connection or a timeout after sending leaves the outcome un |
| 95 | `writeErrorTitle` | function | The banner title for a write's error: "Not saved" would contradict the body when the server may well have saved it (B4 re-verification N1), so the unconfirmed case says so in its title too. |

### [frontend/inventory/hooks/inventory.ts](../frontend/inventory/hooks/inventory.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 66 | `useInventoryDashboard` | function | Reads the inventory dashboard. |
| 71 | `useProducts` | function | Reads the dealer's products. |
| 76 | `useProduct` | function | One product with its stock per location and its linked listings; `undefined` (a new product) fetches nothing. |
| 85 | `useListingOptions` | function | Reads the dealer's own listings for the link picker, when enabled. |
| 90 | `useStock` | function | Reads the stock at one location. |
| 99 | `useLocations` | function | Reads the dealer's locations. |
| 104 | `useMovements` | function | Reads the movement history with the given filters. |
| 109 | `useSuppliers` | function | Reads the dealer's suppliers. |
| 114 | `usePurchases` | function | Reads the dealer's purchases, optionally by status. |
| 119 | `usePurchase` | function | One purchase; `undefined` (a new purchase) fetches nothing. |
| 129 | `useStockAlerts` | function | `enabled`: false outside the inventory system for anyone but an approved dealer (the dealer's bell, D20), since the inventory API refuses everyone else (BR-03/04). |
| 134 | `useAlertSettings` | function | Reads the dealer's alert settings. |
| 140 | `useReport` | function | A period report. While another range of the same report loads, its last figures stay on screen so the chart does not blank; another report's figures are never carried over, since their shape differs. |
| 149 | `useReconciliationReport` | function | Reads the reconciliation report. |
| 154 | `useSyncLog` | function | Reads the marketplace sync log. |
| 163 | `useSaveProduct` | function | Creates a product, or updates one when an id is given. |
| 170 | `useRemoveProduct` | function | Removes a product. |
| 175 | `useLinkListing` | function | Links a marketplace listing to this product. |
| 180 | `useUnlinkListing` | function | Unlinks a marketplace listing from this product. |
| 191 | `useStockIn` | function | Records a Stock In. |
| 196 | `useStockOut` | function | Records a Stock Out. |
| 201 | `useAdjustment` | function | Records a manual adjustment. |
| 206 | `useTransfer` | function | Moves stock between two locations. |
| 213 | `useSaveLocation` | function | Creates a location, or updates one when an id is given. |
| 220 | `useRemoveLocation` | function | Removes (or deactivates) a location. |
| 227 | `useSaveSupplier` | function | Creates a supplier, or updates one when an id is given. |
| 234 | `useRemoveSupplier` | function | Removes a supplier. |
| 243 | `useSavePurchase` | function | A new draft (sent with its entry's key), or an edit of a draft (refused once it is received or cancelled). |
| 252 | `useReceivePurchase` | function | Receives a purchase, adding its lines to stock. |
| 257 | `useCancelPurchase` | function | Cancels a draft purchase. |
| 262 | `useSaveAlertSettings` | function | Saves the dealer's alert settings. |
| 267 | `useRetrySync` | function | Retries the failed marketplace sync entries. |
| 272 | `useCreateExport` | function | An export writes a file, not stock: it refuses offline like every write (no queue) but refreshes nothing. |

### [frontend/inventory/hooks/keys.ts](../frontend/inventory/hooks/keys.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 9 | `inventoryKeys` | const | Every query key of the inventory system. They all start with 'inventory', the root the shared query client writes to the device (PERSISTED_ROOTS in frontend/hooks/queryClient.ts), so the system opens offline from the las |

### [frontend/inventory/hooks/location.ts](../frontend/inventory/hooks/location.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 39 | `useSelectedLocation` | function | The location the shell's switcher has chosen: the Stock tab shows it and new operations start from it. |
| 29 | `SelectedLocation` | type |  |

### [frontend/inventory/hooks/lookups.ts](../frontend/inventory/hooks/lookups.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 7 | `useLookups` | function | Products and locations by id, for screens that show ledger rows, stock levels or alerts (which carry only ids). |

### [frontend/inventory/hooks/mutation.ts](../frontend/inventory/hooks/mutation.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 17 | `isOfflineWrite` | function | True for a write refused on the phone because it is offline (nothing was sent). |
| 31 | `useInventoryMutation` | function | Every inventory write goes through here. The maintainer's rule for the inventory system (2026-10-11): reads come from the device cache when offline, writes fail at once and say so. There is no queue: a stock change repla |

### [frontend/inventory/hooks/utcDay.ts](../frontend/inventory/hooks/utcDay.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 17 | `useUtcDay` | function | Today's UTC date ("YYYY-MM-DD"), the day the API counts reports and filters by. It changes at UTC midnight, so a screen left open overnight asks for the new day instead of keeping yesterday as its "to" (B5 verification). |

### [frontend/inventory/i18n/translations.ts](../frontend/inventory/i18n/translations.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `useInventoryText` | function | The inventory system's translate function: `t('dashboard.lowStock')`. |
| 20 | `inventoryText` | function | For text made outside React (an error mapper, a thrown error): read in the current language when it is called, never at import time, when the language is not set yet. |
| 16 | `InventoryText` | type | The translate function handed to the pure helpers (report views, form rules), which run inside a component that already holds it. Tests pass `i18n.getFixedT('en', 'inventory')`. |

### [frontend/inventory/screens/AlertSettingsScreen.tsx](../frontend/inventory/screens/AlertSettingsScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 47 | `AlertSettingsScreen` | function | SRDS §24: the default reorder level for products without their own, and which events notify the dealer. A product's own threshold is set on its edit screen. |

### [frontend/inventory/screens/AlertsScreen.tsx](../frontend/inventory/screens/AlertsScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 18 | `AlertsScreen` | function | The alert centre (SRDS §24): every product that is out of stock or at or under its reorder level. |

### [frontend/inventory/screens/DashboardScreen.tsx](../frontend/inventory/screens/DashboardScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 41 | `DashboardScreen` | function | SRDS §18: the dealer's stock at a glance — totals, the 30-day trend, recent activity, alerts and marketplace sync. |

### [frontend/inventory/screens/InventoryNavigator.tsx](../frontend/inventory/screens/InventoryNavigator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 138 | `InventoryNavigator` | function | The dealer's Inventory Management System (Plan B, SRDS §15–§18): a separate app inside ZaraiLink with its own tabs, app bar and navigation. The root stack mounts it full-screen for approved dealers only (BR-03/04), and I |

### [frontend/inventory/screens/LocationFormScreen.tsx](../frontend/inventory/screens/LocationFormScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 36 | `LocationFormScreen` | function | Adds a location or edits one. Making a location the default moves the marketplace's stock source to it (D8); the default location itself cannot be removed or deactivated (the server refuses it too). |

### [frontend/inventory/screens/LocationListScreen.tsx](../frontend/inventory/screens/LocationListScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 14 | `LocationListScreen` | function | Where the dealer keeps stock (SRDS §17). The default location is the one the marketplace sells from (D8). |

### [frontend/inventory/screens/MoreScreen.tsx](../frontend/inventory/screens/MoreScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 14 | `MoreScreen` | function | Everything else in the inventory system: buying, locations, settings, history, and the way back to ZaraiLink. |

### [frontend/inventory/screens/MovementsScreen.tsx](../frontend/inventory/screens/MovementsScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `MovementsScreen` | function | The activity history: every stock movement, filtered by source, product and period. |

### [frontend/inventory/screens/OperationScreen.tsx](../frontend/inventory/screens/OperationScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 98 | `OperationScreen` | function | One form for each stock operation. The server applies it in one transaction with one ledger line (two for a transfer) and refuses a quantity that would take a location below zero; that refusal is shown here, as sent. |

### [frontend/inventory/screens/ProductDetailScreen.tsx](../frontend/inventory/screens/ProductDetailScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 42 | `ProductDetailScreen` | function | One product: its stock at each location, its recent movements and the marketplace listings it feeds (D8). |

### [frontend/inventory/screens/ProductFormScreen.tsx](../frontend/inventory/screens/ProductFormScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 35 | `ProductFormScreen` | function | Adds a product or edits one. Stock is never typed here: it changes only through Stock In and the other operations, so every quantity has a ledger line (SRDS §22). The reorder threshold is the product's own low-stock leve |

### [frontend/inventory/screens/ProductListScreen.tsx](../frontend/inventory/screens/ProductListScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 17 | `ProductListScreen` | function | Every product the dealer stocks, searchable by name or SKU, with its total stock and status. |

### [frontend/inventory/screens/PurchaseDetailScreen.tsx](../frontend/inventory/screens/PurchaseDetailScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 24 | `PurchaseDetailScreen` | function | One purchase: its lines, and for a draft, editing it, receiving it into stock (once) or cancelling it. A received or cancelled purchase is final: the server refuses a second receive or an edit (409), and the screen says  |

### [frontend/inventory/screens/PurchaseFormScreen.tsx](../frontend/inventory/screens/PurchaseFormScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 73 | `PurchaseFormScreen` | function | A new purchase saved as a draft, or an edit of a draft: nothing reaches stock until it is received (receive_purchase, one transaction). Saving an edit replaces every line (replace_purchase_items). |

### [frontend/inventory/screens/PurchaseListScreen.tsx](../frontend/inventory/screens/PurchaseListScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 23 | `PurchaseListScreen` | function | Purchases from suppliers (SRDS §23): drafts waiting for the goods, and the ones received into stock. |

### [frontend/inventory/screens/ReconciliationScreen.tsx](../frontend/inventory/screens/ReconciliationScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 35 | `ReconciliationScreen` | function | Reconciliation (SRDS §25): for every product, whether its ledger adds up to the stock on hand, over all time. The server sorts the products that do not add up first, since they are what the dealer has to look into (a mar |

### [frontend/inventory/screens/ReportsScreen.tsx](../frontend/inventory/screens/ReportsScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 46 | `ReportsScreen` | function | Reports (B5, SRDS §17, §18, §25): pick a report and a period, read its chart and table, and export it as CSV. The server computes every figure over whole UTC days; reconciliation, which has no period, has its own screen. |

### [frontend/inventory/screens/StockScreen.tsx](../frontend/inventory/screens/StockScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 22 | `StockScreen` | function | The stock at the location chosen in the app bar, and the four operations that change it (SRDS §22–§23). |

### [frontend/inventory/screens/SupplierFormScreen.tsx](../frontend/inventory/screens/SupplierFormScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 35 | `SupplierFormScreen` | function | Adds a supplier or edits one. |

### [frontend/inventory/screens/SupplierListScreen.tsx](../frontend/inventory/screens/SupplierListScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 14 | `SupplierListScreen` | function | The dealer's suppliers (SRDS §23). |

### [frontend/inventory/screens/SyncLogScreen.tsx](../frontend/inventory/screens/SyncLogScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 32 | `SyncLogScreen` | function | B3: each marketplace dispatch that reached this dealer's inventory, and a way to re-run the ones that failed. Each line names its listing and order (B3 verification N5). "View order" shows the order in a sheet inside the |

### [frontend/inventory/services/inventoryService.ts](../frontend/inventory/services/inventoryService.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 60 | `fetchDashboard` | function | GET the dashboard. |
| 67 | `fetchProducts` | function | GET the products (inactive ones too when asked). |
| 72 | `fetchProduct` | function | GET one product. |
| 77 | `createProduct` | function | POST a new product. |
| 82 | `updateProduct` | function | PATCH a product. |
| 87 | `removeProduct` | function | DELETE a product. |
| 92 | `linkListing` | function | Links a product to one of the dealer's marketplace listings: a dispatch of that listing then takes this stock (D8). |
| 100 | `unlinkListing` | function | DELETE the link between a product and a listing. |
| 108 | `fetchListingOptions` | function | The dealer's own marketplace listings, the choices for a product link. |
| 115 | `fetchStock` | function | GET stock levels, optionally by location or product. |
| 120 | `postTransfer` | function | POST a transfer between locations, with its Idempotency-Key. |
| 125 | `fetchLocations` | function | GET the locations. |
| 130 | `createLocation` | function | POST a new location. |
| 135 | `updateLocation` | function | PATCH a location. |
| 140 | `removeLocation` | function | A location with stock or history is deactivated rather than deleted; the default one is refused. |
| 147 | `fetchMovements` | function | GET the movement history with the given filters. |
| 163 | `postStockIn` | function | POST a Stock In, with its Idempotency-Key. |
| 168 | `postStockOut` | function | POST a Stock Out, with its Idempotency-Key. |
| 173 | `postAdjustment` | function | POST an adjustment, with its Idempotency-Key. |
| 180 | `fetchSuppliers` | function | GET the suppliers. |
| 185 | `createSupplier` | function | POST a new supplier. |
| 190 | `updateSupplier` | function | PATCH a supplier. |
| 195 | `removeSupplier` | function | DELETE a supplier. |
| 200 | `fetchPurchases` | function | GET the purchases, optionally by status. |
| 205 | `fetchPurchase` | function | GET one purchase. |
| 210 | `createPurchase` | function | POST a new draft purchase, with its Idempotency-Key. |
| 215 | `updatePurchase` | function | Edits a draft; `items`, when sent, replaces every line. A received or cancelled purchase is refused (409). |
| 220 | `receivePurchase` | function | Receiving adds every line to stock as a PURCHASE movement, in one transaction (receive_purchase). |
| 225 | `cancelPurchase` | function | POST to cancel a draft purchase. |
| 232 | `fetchAlerts` | function | GET the stock alerts. |
| 237 | `fetchAlertSettings` | function | GET the alert settings. |
| 242 | `saveAlertSettings` | function | PUT the alert settings. |
| 247 | `fetchSyncLog` | function | What happened each time a marketplace dispatch reached the dealer's inventory (B3), newest first. |
| 252 | `retrySync` | function | Re-runs the dealer's failed sync entries; the backend reports how many were applied this time. |
| 259 | `fetchReport` | function | One period report over inclusive UTC days (the API allows at most 366). |
| 264 | `fetchReconciliationReport` | function | SRDS §25 over the whole ledger, each product named, the ones that do not add up first. |
| 269 | `createExport` | function | Writes the report as a CSV to the dealer's private exports folder and returns a short-lived signed link to it. |

### [frontend/inventory/types/inventory.ts](../frontend/inventory/types/inventory.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 103 | `LOCATION_KINDS` | const | Every location kind, in the order the form offers them; each one's words are `locationKind.<kind>` (D21). |
| 106 | `MOVEMENT_SOURCES` | const | Every movement source, in the order the filters list them. |
| 41 | `InventoryLocation` | type | The inventory system's own names for the generated API types (backend/app/inventory/schemas.py). The generator prefixes two of them with their Python module because the dealer module has classes of the same name. |
| 42 | `InventorySupplier` | type |  |
| 43 | `SupplierInput` | type |  |
| 44 | `SupplierUpdateInput` | type |  |
| 75 | `ReportName` | type | Every report the API computes and exports (B5, SRDS §17, §18, §25); its name is also its path segment. |
| 78 | `PeriodReportName` | type | The reports that cover a period; reconciliation is all-time, since the ledger must add up to the stock on hand. |
| 81 | `PeriodReports` | type | Each period report's response, by name (GET /inventory/reports/{name}). |
| 92 | `ReportRange` | type | The inclusive UTC days a report covers, as "YYYY-MM-DD" (the API's `from` and `to`). |
| 98 | `MovementSource` | type | The SRDS §22 movement sources. |
| 99 | `LocationKind` | type |  |
| 100 | `PurchaseStatus` | type |  |
| 119 | `MovementFilters` | type | The movement history's filters; every one is optional and the server applies them (GET /inventory/movements). |
| 130 | `StockOperation` | type | The four stock operations, one form each (SRDS §22–§23). |
| 133 | `ListingOption` | type | One of the dealer's own marketplace listings, offered when linking a product to it (D8). |

### [frontend/inventory/types/navigation.ts](../frontend/inventory/types/navigation.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 6 | `INVENTORY_TABS` | const | The inventory system's tabs (SRDS §16): its own navigation, apart from the marketplace's. |
| 16 | `INVENTORY_ROUTES` | const | Every inventory screen. Each tab's stack starts at its own root and can push any of the others, so they share one param list (as the admin's stacks do). |
| 40 | `InventoryStackParamList` | type | The params each inventory screen takes. |
| 64 | `InventoryTabParamList` | type | The params of each tab. |
| 73 | `InventoryScreenProps` | type | Props type of an inventory screen, by route name. |

### [frontend/navigation/AccountUnavailableScreen.tsx](../frontend/navigation/AccountUnavailableScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 22 | `AccountUnavailableScreen` | function | Shown to a signed-in user whose profile could not be read and is not remembered on this device. The app never guesses a role in its place (B4 verification, F1); Retry reads the profile again, and the auth store also read |

### [frontend/navigation/headerActions.tsx](../frontend/navigation/headerActions.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 166 | `notificationsAction` | const fn | Render functions for the actions above, passed to stackOptionsWithActions. |
| 167 | `profileAction` | const fn |  |
| 176 | `guestProfileAction` | const fn | More render functions: guest profile, home, consultations, cart and browse actions. |
| 177 | `homeActions` | const fn |  |
| 178 | `consultationsActions` | const fn |  |
| 179 | `cartAction` | const fn |  |
| 180 | `browseActions` | const fn |  |

### [frontend/navigation/HomeDashboardScreen.tsx](../frontend/navigation/HomeDashboardScreen.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `HomeDashboardScreen` | function | Admin and Expert render their own dedicated dashboards inside AdminNavigator/ExpertNavigator and never reach this component. |

### [frontend/navigation/linking.ts](../frontend/navigation/linking.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 10 | `linking` | const | The zarailink:// scheme is registered natively from `scheme` in app.config.ts. `config.screens` stays empty deliberately: the one deep link currently in use (zarailink://reset-password) isn't a registered route — it's ha |

### [frontend/navigation/navigateInTab.ts](../frontend/navigation/navigateInTab.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 23 | `navigateInTab` | function | Opens a screen inside ANOTHER tab's own stack, with the tab's first screen kept underneath. `navigation.navigate(tab, { screen })` on a tab that has not been opened yet makes `screen` that tab's FIRST route (React Naviga |

### [frontend/navigation/openMarket.ts](../frontend/navigation/openMarket.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 18 | `openMarket` | function | Back to the market from the cart flow ("Browse the market"). In the market's own stack that is its first screen; in the buyer's Cart tab (D20), whose stack has no Browse, it is the Market tab. |

### [frontend/navigation/stackHeader.tsx](../frontend/navigation/stackHeader.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 61 | `stackOptionsWithActions` | function | Every stack draws the design system's app bar: large on a tab's first screen, with back on the rest. A screen's actions come from here, not from React Navigation's header-right option: native-stack also hands that option |
| 71 | `stackScreenOptions` | const | A stack whose screens have no app-bar actions. |
| 9 | `AppBarActions` | type | A stack's app-bar actions, by route name: each renders the actions for that screen. |
| 13 | `StackSystem` | type | Which system a stack belongs to. The dealer's inventory system (SRDS §15–§17) marks every screen as a separate app, so a dealer always knows which system they are in. |

### [frontend/navigation/stacks/AdminNavigator.tsx](../frontend/navigation/stacks/AdminNavigator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 183 | `AdminNavigator` | function | The admin's shell: Overview · Approvals · Moderation · Audit · Account, in the admin slate. Since D20 the areas have no bottom bar; the Menu bar under each area's app bar (AdminMenu) reaches every admin screen. They stay |
| 67 | `AdminScreenProps` | type |  |
| 170 | `AdminTabParamList` | type |  |

### [frontend/navigation/stacks/AppNavigator.tsx](../frontend/navigation/stacks/AppNavigator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 107 | `AppNavigator` | function | Renders the bottom tabs for the signed-in farmer, buyer or dealer. |
| 24 | `AppTabParamList` | type |  |
| 34 | `MarketRootParamList` | type |  |

### [frontend/navigation/stacks/ApprovalNavigator.tsx](../frontend/navigation/stacks/ApprovalNavigator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 24 | `ApprovalNavigator` | function | Everything a dealer or expert can reach while their application is pending or rejected (A3a, decision D10): its status, the application itself (A3b), and deleting the account. No tabs and no role tools: the API refuses t |
| 13 | `ApprovalStackParamList` | type |  |

### [frontend/navigation/stacks/AuthNavigator.tsx](../frontend/navigation/stacks/AuthNavigator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 30 | `AuthNavigator` | function | Renders the sign-in and registration screens without the app bar. |
| 24 | `AuthScreenProps` | type |  |

### [frontend/navigation/stacks/CartNavigator.tsx](../frontend/navigation/stacks/CartNavigator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 24 | `CartNavigator` | function | The buyer's Cart tab (D20: Dashboard · Market · Cart · Orders · Account): the cart, checkout, and the listings a cart line opens. The buyer's shell opens on this tab after a guest signed in to check out (AppNavigator), s |

### [frontend/navigation/stacks/ConsultationsNavigator.tsx](../frontend/navigation/stacks/ConsultationsNavigator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 34 | `ConsultationsNavigator` | function | Requester-side flow (Buyer/Farmer per §34, mounted from `AppNavigator`'s Consultations tab): browse verified experts, view a profile, request a consultation, and track existing ones. |
| 17 | `ConsultationsStackParamList` | type |  |
| 25 | `ConsultationsScreenProps` | type |  |

### [frontend/navigation/stacks/ExpertNavigator.tsx](../frontend/navigation/stacks/ExpertNavigator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 109 | `ExpertNavigator` | function | The expert's shell (the approved design system's "Role shells"): Requests · Cases · Messages · Account, in the brand olive since D20. No Market or Orders: experts advise, they do not buy or sell. |

### [frontend/navigation/stacks/GuestNavigator.tsx](../frontend/navigation/stacks/GuestNavigator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 28 | `GuestNavigator` | function | No role yet, so the shell draws in the brand accent (RoleScope's default). Browsing reads only public data: the listings, categories, crops and reviews routes accept a request without a token (authorization_policy.json). |

### [frontend/navigation/stacks/HomeNavigator.tsx](../frontend/navigation/stacks/HomeNavigator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 91 | `HomeNavigator` | function | Renders the Home tab's screens with their app-bar actions. |
| 32 | `HomeStackParamList` | type |  |
| 60 | `HomeScreenProps` | type |  |

### [frontend/navigation/stacks/MarketplaceNavigator.tsx](../frontend/navigation/stacks/MarketplaceNavigator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 64 | `MarketplaceNavigator` | function | Renders the Market stack and reopens the cart when a guest's checkout was waiting. |
| 20 | `MarketplaceStackParamList` | type |  |
| 31 | `MarketplaceScreenProps` | type |  |

### [frontend/navigation/stacks/MessagingNavigator.tsx](../frontend/navigation/stacks/MessagingNavigator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 22 | `MessagingNavigator` | function | Renders the conversation list and chat screens. |
| 11 | `MessagingStackParamList` | type |  |
| 16 | `MessagingScreenProps` | type |  |

### [frontend/navigation/stacks/OrdersNavigator.tsx](../frontend/navigation/stacks/OrdersNavigator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 34 | `OrdersNavigator` | function | Renders the Orders tab's screens with their app-bar actions. |
| 16 | `OrdersStackParamList` | type |  |
| 25 | `OrdersScreenProps` | type |  |

### [frontend/navigation/stacks/ProfileNavigator.tsx](../frontend/navigation/stacks/ProfileNavigator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 56 | `profileStackOptions` | function | The Account's app bar (D20): photo and name, no "Account" title, no bell, no menu and no buttons, for every role. |
| 64 | `ProfileNavigator` | function | `screenOptions`: a shell's own app bar for the account screens (the admin's, with Back to the Overview, D20). |
| 22 | `ProfileStackParamList` | type |  |
| 32 | `ProfileScreenProps` | type |  |

### [frontend/navigation/stacks/RootNavigator.tsx](../frontend/navigation/stacks/RootNavigator.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 18 | `RootNavigator` | function | Shows the screen or shell that matches the current auth status and role. |

### [frontend/navigation/stacks/useAppTabNavigation.ts](../frontend/navigation/stacks/useAppTabNavigation.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 11 | `useAppTabNavigation` | function | Screens nested inside a tab's own stack (Marketplace, Orders, Home, ...) get that stack's navigation prop from `useNavigation()`. To jump into a *different* tab's nested stack (e.g. "Message Seller" → Messages tab), go u |

### [frontend/navigation/stacks/useOpenInventorySystem.ts](../frontend/navigation/stacks/useOpenInventorySystem.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 12 | `useOpenInventorySystem` | function | Opens the dealer's inventory system from any screen inside the dealer shell. The route lives on the root stack (over the tabs), and React Navigation hands a `navigate` for a route the current stack does not know up to it |

### [frontend/navigation/tabOptions.tsx](../frontend/navigation/tabOptions.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 11 | `renderTabBar` | function | Every shell draws the design system's tab bar. |
| 16 | `renderLargeTabBar` | function | The farmer's shell (D20): larger icons and words, for literacy-friendly navigation. |
| 21 | `renderNoTabBar` | function | No bottom bar: the guest (D20) moves by the app-bar buttons, the admin by the menu under the app bar. |
| 26 | `tabOptions` | function | A tab's title and Lucide icon; the tab bar supplies the colour (the role accent when selected) and the size. |

### [frontend/navigation/useSignInPrompt.ts](../frontend/navigation/useSignInPrompt.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 17 | `useSignInPrompt` | function | For a guest (D18): opens the sign-in screen with a line saying why an account is needed here ("Sign in to message the seller"). The sign-in screen shows the line once (loginNotice); creating an account starts from the sa |

### [frontend/navigation/useUnreadConversationCount.ts](../frontend/navigation/useUnreadConversationCount.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 8 | `useUnreadConversationCount` | function | How many conversations end with a message from the other person that has not been read: the count on the Messages button in the Home app bar. It shares the conversation list's query, so opening the inbox costs no second  |

### [frontend/services/api/client.ts](../frontend/services/api/client.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 241 | `apiFetch` | function | The seam every domain service (except `authService.ts`, which stays on the Supabase Auth SDK) calls through. Returns the parsed JSON body, or `undefined` for a 204. Any failure is an `ApiError`. |
| 254 | `apiFetchPage` | function | Like `apiFetch` for a paginated list: also reads the `Link` header the backend sets on a full page. |
| 260 | `parseNextLink` | function | Reads the "next page" cursor from a Link response header; null on the last page. |
| 289 | `configureGeneratedClient` | function | Points the generated client (frontend/services/api/generated) at our backend and through our pipeline. Call once at startup. |
| 14 | `ApiFetchOptions` | type |  |
| 247 | `Page` | type |  |

### [frontend/services/api/errors.ts](../frontend/services/api/errors.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 40 | `ApiError` | class | Every failure of a call to our API, from a dropped connection to a validation error, as one class the app can reason about. `status` is 0 when no response arrived. `message` is the server's English title (or a client fal |
| 62 | `isApiError` | function | True when the value is an ApiError. |
| 96 | `apiErrorFromResponse` | function | Builds the error for a non-2xx response. Reads the RFC 9457 body the backend sends; anything else (a proxy's HTML page, an empty body) still yields a usable error from the status alone. |
| 114 | `apiErrorFromNetwork` | function | Builds the error for a request that got no response (offline or timed out). |
| 5 | `ErrorCode` | type | Codes the backend sends (documented in backend/openapi.json), plus the ones only the client can produce. |
| 8 | `ApiErrorKind` | type | What the app does about an error, coarser than the code: screens branch on this, messages use the code. |
| 20 | `FieldError` | type |  |
| 25 | `ApiErrorInit` | type |  |

### [frontend/services/api/idempotency.ts](../frontend/services/api/idempotency.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 34 | `idempotencyKeyFor` | function | Returns the same key for the same action and payload, or a new one; drops expired keys. |
| 48 | `releaseIdempotencyKey` | function | Call once the action has succeeded, so the next identical action (a second order of the same cart) is a new one. |

### [frontend/services/observability/breadcrumbs.ts](../frontend/services/observability/breadcrumbs.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 22 | `setBreadcrumbSink` | function | Sets (or clears) where API breadcrumbs are sent. |
| 27 | `addApiBreadcrumb` | function | Sends one API breadcrumb to the sink, if one is set. |
| 7 | `ApiBreadcrumb` | type | A seam for error tracking. Every API call reports one breadcrumb (method, path, status, request id, duration) here, so that when an error tracker is installed (P7 7E, needs the maintainer's Sentry project) the id in a cr |

### [frontend/services/supabase/client.ts](../frontend/services/supabase/client.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 9 | `supabase` | const fn | ENV is validated at import time (frontend/config/env.ts), so a missing URL or key never reaches here. |

### [frontend/services/supabase/encryptedStorage.ts](../frontend/services/supabase/encryptedStorage.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 36 | `EncryptedStorage` | const | Storage adapter supabase-js uses to save the session encrypted. |

### [frontend/state/authStore.ts](../frontend/state/authStore.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 154 | `selectAccount` | function | The signed-in account's role, application status and suspension: the server profile when there is one, otherwise the copy remembered on the device that an offline start opened the shell from. Use it for any check of appr |
| 159 | `useAuthStore` | const fn | The auth store: session, user, profile, role and status, plus the actions below. |

### [frontend/state/cartStore.ts](../frontend/state/cartStore.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 34 | `useCartStore` | const fn | The cart store: its items, its owner and the add, remove, update and clear actions. |
| 111 | `connectCartToAuth` | function | Keeps the cart with its owner across sign-out, expiry and account switches; call once on app mount. |
| 119 | `cartTotal` | function | Total price of the cart lines (price times quantity). |
| 124 | `cartItemCount` | function | Number of units in the cart, for the cart badge. |
| 7 | `CartItem` | type |  |

### [frontend/state/checkoutIntentStore.ts](../frontend/state/checkoutIntentStore.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 18 | `useCheckoutIntent` | const fn | Store holding the pending checkout flag with request() and take(). |
| 30 | `connectCheckoutIntentToAuth` | function | Only a farmer, buyer or dealer can buy (D9); anyone else signing in, or a sign-out, forgets the wish. |

### [frontend/state/languageStore.ts](../frontend/state/languageStore.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 28 | `useLanguageStore` | const fn | The saved language choice and its setters. |

### [frontend/state/marketplaceStore.ts](../frontend/state/marketplaceStore.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 34 | `useMarketplaceStore` | const fn | The filters store with setFilters (merge) and resetFilters. |
| 42 | `connectMarketplaceToAuth` | function | A search or filter one account typed must not greet the next account on the phone (B3 verifier), as with the cart. |

### [frontend/state/networkStore.ts](../frontend/state/networkStore.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 14 | `useNetworkStore` | const fn | The offline flag and its setter. |

### [frontend/state/profileLoader.ts](../frontend/state/profileLoader.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 15 | `ProfileReadError` | class | Error raised when the profile cannot be read, carrying the reason (offline, refused, failed). |
| 39 | `fetchOwnProfile` | function | Loads the signed-in user's own profile row (its role and account status decide what the app shows). This is the one read that goes to Supabase directly instead of through the API: it runs while the session is being estab |
| 12 | `ProfileReadFailure` | type | Why the profile could not be read: - 'offline': no response at all (no connection, host unreachable). Only this case may fall back to the profile remembered on the device. - 'refused': the server answered 401 or 403, so  |

### [frontend/state/rememberedProfile.ts](../frontend/state/rememberedProfile.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 32 | `rememberProfile` | function | Records the profile the server just returned, replacing whatever was remembered (a suspension replaces at once). |
| 43 | `recallProfile` | function | The remembered profile of this user, or null when there is none or it belongs to someone else. |
| 59 | `forgetRememberedProfile` | function | Forgets the remembered profile. `keepUserId` spares the record of the account that is starting now: on an account switch the new user's profile may already have been written by the time the wipe runs. |
| 15 | `RememberedProfile` | type | The part of the last profile the server returned that decides which shell the app opens: the role, the application status and the suspension. It lets a signed-in user who starts the app offline land in their own shell (a |

### [frontend/state/themeStore.ts](../frontend/state/themeStore.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 14 | `useThemeStore` | const fn | The saved theme mode and its setter. |
| 6 | `ThemeMode` | type |  |

### [frontend/state/wishlistStore.ts](../frontend/state/wishlistStore.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 25 | `useWishlistStore` | const fn | The wishlist store: saved listings per user, with toggle and remove. |
| 52 | `useWishlist` | function | One account's saved listings; an empty list when signed out. |
| 7 | `WishlistItem` | type | What the wishlist screen shows without asking the server: enough to draw the row and open the listing. |

### [frontend/theme/borders.ts](../frontend/theme/borders.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 4 | `borders` | const | Border widths (D15, Rate Board): hairline for card borders and dividers (in `line`), control for inputs and secondary buttons (in `lineStrong`), selected for a chosen card or option (in the scope's accent), focus for the |

### [frontend/theme/colors.ts](../frontend/theme/colors.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 30 | `lightColors` | const | The light-mode colour palette: backgrounds, text, lines, role accents and status tones. |
| 116 | `darkColors` | const | The dark-mode colour palette, with the same keys as the light one. |
| 8 | `Accent` | type | A role or module accent: `mark` for icons, indicators and identity; `fill` for primary buttons (with `onAccent` on it); `ink` for accent text on `surface` and on `soft`; `soft` for tints (selected chips, the active tab p |
| 15 | `AccentKey` | type |  |
| 16 | `ToneKey` | type |  |
| 113 | `ThemeColors` | type |  |

### [frontend/theme/components.ts](../frontend/theme/components.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 7 | `components` | const | Component recipes (D15, Rate Board): the measurements each shared component is built from, in one place, so a component never picks its own number. |

### [frontend/theme/dimensions.ts](../frontend/theme/dimensions.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 2 | `size` | const | Fixed sizes (D15, Rate Board). Everything tappable is at least touchMin; a smaller control gets hitSlop to reach it. |

### [frontend/theme/motion.ts](../frontend/theme/motion.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 21 | `motion` | const | The motion tokens the theme exposes as `theme.motion`. |

### [frontend/theme/RoleScope.tsx](../frontend/theme/RoleScope.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 11 | `RoleScopeProvider` | function | Sets the accent colour (role scope) for everything rendered inside it. |
| 16 | `useRoleAccent` | function | The current shell's accent in the current theme: `mark`, `fill`, `ink`, `soft`. |

### [frontend/theme/shadows.ts](../frontend/theme/shadows.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 20 | `shadows` | const | The elevation levels components use, from none up to floating sheets. |

### [frontend/theme/spacing.ts](../frontend/theme/spacing.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 4 | `space` | const | Space and corners (D15, Rate Board). Space is a 4-point grid named by step, as the design system names it (`space-4` is `space[4]`): the screen side margin is space[4], sections are space[6] apart, a heading sits space[5 |
| 18 | `radius` | const | Corners are crisp, like a painted sign: xs for status badges, sm for buttons, inputs, chips and thumbnails, md for cards, list groups, banners and dialogs, lg for the top corners of bottom sheets only, pill for avatars,  |

### [frontend/theme/ThemeContext.tsx](../frontend/theme/ThemeContext.tsx)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 17 | `useIsDarkMode` | function | Resolves `mode: 'system' \| 'light' \| 'dark'` (from the persisted store) against the OS setting to a single boolean. Exported (not just used internally by `ThemeProvider`) so `App.tsx` can compute the same answer for `N |
| 28 | `ThemeProvider` | function | The provider itself has no UI — it just resolves the active `Theme` object once per render and makes it available to `useTheme()`. Mount this once, near the root (see App.tsx), above anything that calls `useTheme()`. |
| 42 | `useTheme` | function | The dark-mode-aware replacement for `import { lightTheme } from '../../theme'` — returns whichever theme is currently active. Must be called inside a component (not at module scope, the way `lightTheme` used to be destru |

### [frontend/theme/themes.ts](../frontend/theme/themes.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 36 | `lightTheme` | const | The two complete themes; ThemeProvider picks one based on the dark-mode setting. |
| 37 | `darkTheme` | const |  |
| 40 | `themeForLanguage` | function | The same theme with its type scale for the language shown: Urdu swaps in Nastaliq with taller lines (D21). |
| 14 | `Theme` | type |  |

### [frontend/theme/typography.ts](../frontend/theme/typography.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 36 | `typography` | const | Every named text style in the app (display, titles, body, labels, figures). |
| 80 | `urduTypography` | const | The type scale in Urdu (D21): every style that carries words is set in Noto Nastaliq Urdu. Nastaliq's letters sit on a sloping baseline and reach far above and below it, so a line takes the font's full height (URDU_LINE_ |
| 90 | `fontWeight` | const | Weights for the rare line that needs more emphasis than its style gives it. |

### [frontend/utils/bidi.ts](../frontend/utils/bidi.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 6 | `ltrText` | function | A phone number or similar figure group. Without the isolate marks Android orders the space-separated groups right to left, and "0307 2478270" shows as "2478270 0307". Only the display changes: the stored value is untouch |

### [frontend/utils/dates.ts](../frontend/utils/dates.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 31 | `UNKNOWN_DATE` | const | Shown in place of a date the app could not read: never "Invalid Date". |
| 66 | `formatDay` | function | "12 Nov", or "12 Nov 2025" when the year is not this one. |
| 76 | `formatTime` | function | "2:05 pm". |
| 87 | `formatWhen` | function | "Today, 2:05 pm", "Yesterday, 2:05 pm", otherwise the day ("12 Nov", "12 Nov 2025"). For a message, an order step, a notification: anything where the time of day matters while it is recent. |
| 99 | `formatAgo` | function | "Just now", "5 min ago", "2 h ago" within a day; after that the day itself ("12 Nov"). A date in the future (a phone whose clock runs slow) reads as "Just now", never "-3 min ago". |
| 111 | `formatMonth` | function | A month's short name for a chart axis: "Nov". Accepts a date or a "2025-11" month key, as the analytics API sends. |
| 21 | `DateInput` | type | What every formatter accepts: a Date, an ISO string from the API, or epoch milliseconds. |
| 23 | `DateOptions` | type |  |

### [frontend/utils/documentPicker.ts](../frontend/utils/documentPicker.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 20 | `MAX_DOCUMENT_BYTES` | const | Largest document the app accepts (10 MB), the same limit as the Storage bucket. |
| 42 | `pickApplicationDocument` | function | Asks where the document comes from: the camera (a paper certificate photographed on the spot), the gallery, or a file (a PDF the applicant already has). Resolves to null when they back out, so callers need no special cas |
| 8 | `PickedDocument` | type | A file chosen for an application (A3b): a photo of a paper document, or a PDF or image already on the phone. |

### [frontend/utils/errorMessage.ts](../frontend/utils/errorMessage.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 13 | `ERROR_CODE_MESSAGES` | const | One message per stable API error code. Typed by `ErrorCode`, so a code the backend adds to its OpenAPI document (and therefore to the generated types) fails the type check until it has a message here. The voice (D15, "Co |
| 47 | `ERROR_KIND_MESSAGES` | const | Used when a newer backend sends a code this build does not know yet. A network failure, a rejected sign-in, a missing item (404), a clash (409), invalid input (422) and a server fault (5xx) each say something different t |
| 102 | `errorMessage` | function | The text a user sees for a failure. An `ApiError` is mapped from its stable `code`, never from the server's English title; a validation error that names fields says which, in plain words. A connection that never reached  |

### [frontend/utils/haptics.ts](../frontend/utils/haptics.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 17 | `hapticTap` | function | Both use View.performHapticFeedback, which honours the user's "touch feedback" system setting. The vibrator-based impactAsync and notificationAsync do not, and the app has always respected that setting.  Named by intent, |
| 22 | `hapticSuccess` | function | Stronger "done" vibration for completed actions such as a placed order. |

### [frontend/utils/logger.ts](../frontend/utils/logger.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 17 | `logger` | const | The single place the app writes to the console. Everything else calls this, so what reaches a log can be controlled in one spot (the reality gate fails any other `console` call in production code). |

### [frontend/utils/mimeExtension.ts](../frontend/utils/mimeExtension.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 22 | `extensionFromMimeType` | function | Returns the file extension for a MIME type (for example image/png -> png), or the fallback. |

### [frontend/utils/money.ts](../frontend/utils/money.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 7 | `formatAmount` | function | The number alone, grouped the en-PK way: "12,450". For a figure that carries its own unit ("120 bags") or whose "Rs" is drawn separately, as in a price. |
| 13 | `formatRs` | function | Formats an amount as rupees, like "Rs 12,450". A no-break space joins "Rs" to the amount, so a wrapping line never leaves "Rs" behind on its own: in an Urdu button the amount fell to the next line without it (D21 walk). |

### [frontend/utils/photoCompression.ts](../frontend/utils/photoCompression.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 5 | `MAX_PHOTO_EDGE` | const | Longest edge of an uploaded photo. A phone camera's 12 MP original is far beyond what a listing or a leaf diagnosis needs. |
| 7 | `PHOTO_QUALITY` | const | JPEG quality used when re-encoding a photo (0 to 1). |
| 26 | `compressPhoto` | function | Re-encodes a photo as a JPEG no larger than MAX_PHOTO_EDGE on its longest side. Re-encoding is also what removes the EXIF block: the original carries the GPS position of a farm or a home and the device model, and none of |
| 10 | `CompressedPhoto` | type | The photo as it will be uploaded: a JPEG that fits in MAX_PHOTO_EDGE. |

### [frontend/utils/photoPicker.ts](../frontend/utils/photoPicker.ts)

| Line | Export | Kind | Purpose |
|---|---|---|---|
| 67 | `pickFromLibrary` | function | Opens the system photo picker (no storage permission needed). Resolves to an empty array when the user backs out. `selectionLimit` above 1 allows multi-select up to that many photos. |
| 79 | `takePhoto` | function | Opens the camera after asking permission; returns the photo, or an empty list if refused. |
| 105 | `pickPhotos` | function | Offers a camera-or-gallery choice via a native alert, then launches the chosen source. A farmer photographing a diseased leaf in the field, or a dealer photographing new stock, should not have to leave the app to take th |
| 11 | `PickedPhoto` | type | A photo the user picked or took. This is the app's own shape, so screens and services do not depend on the picker library's asset type. |
| 20 | `PickPhotosOptions` | type |  |


---
Backend entries: 1033. App exports: 1140.

