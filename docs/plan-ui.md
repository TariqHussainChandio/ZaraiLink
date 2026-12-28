# Plan U: UI and UX redesign

Status: **U1 built and checked locally, not committed** (2026-12-27). Logo A, "Furrow Z", and the look of the
[mockups](https://claude.ai/artifact/J89hLwzqNS3LsdRGA6tz8j) were approved. Emulator release build walked;
`zl-verifier`: VERIFIED WITH FINDINGS, fixed the same day. Open: TalkBack, reduced motion, large text and a real phone.
**U2 built** (2026-12-27): Jest, type check, lint and reality gate passed; pgTAP and API tests passed except one
pgTAP count upset by demo data. Only the guest market and the sort sheet were seen on the phone. Device testing and
verification of U2 onward are deferred to the end of all phases (maintainer, 2026-12-27). **U4 to U8 built** the same way. **U3 built**: migration
applied locally, type check, lint and reality gate passed; its pgTAP file is written and not yet run. Goal: ZaraiLink looks and feels like a modern shopping app with its own
identity, and not like a generated template.

## Gaps to close after all phases

Maintainer decision (2026-12-27): finish every phase first, then close these. Add to the list as phases go.

| From | Gap |
|---|---|
| U1 | TalkBack, reduced motion and large text not checked on a device |
| U1 | Urdu market filter panel squeezes the type dropdown to nothing behind its footer button (cause not checked; U2 rebuilds this panel, so re-check it there) |
| U1 | Account screen has no bell (D20 decision); revisit |
| U1 | `ui-ux-designer` skill still describes the Rate Board design |
| U1 | No tests for sheet drag, header bells or the tab-less keyboard inset |
| U1 | Verifier did not re-check the fixes to its own findings |
| U1 | `npm audit`: 10 findings (7 high) through direct dependencies the app already had |
| U2 | Phone walk stopped: after sorting worked, no press registered on any control, the native search box included, and injected swipes then stopped working too. Cause unknown; try by hand first |
| U2 | Listing page, quick add, wishlist, review photos, Urdu and dark not seen on a device; no independent verifier |
| U2 | The fix that returns the market to the top after a sort or filter change was not confirmed with a card press |
| U2 | pgTAP `ai_advisory` test 112 counts demo data (3 rows, expects 0) |
| U3 | No Jest or API tests yet for home rows, banners, category pictures, the storefront or recently viewed; older dashboard and admin tests not re-run |
| U3 | Item 52: the search box stays pinned under the app bar, but the header does not collapse |
| U3 | No banners or category pictures exist until an admin adds them; add some on the local demo stack before the walk |
| U2 | Landscape layout and photo pinch zoom not checked; a saved listing that goes inactive just leaves the wishlist |
| U4 | Payment options show plain icons, not the JazzCash, Easypaisa and card logos: the official assets are not in the project |
| U4 | Checkout Jest tests still expect one page and need rewriting; no tests yet for saved addresses, cart swipe, receipt sharing or the badge bounce; the address pgTAP file has not been run |
| U4 | expo-print and expo-sharing are new native modules: run `npm run prebuild` before the next build. Sharing and PDF have not run on a device |
| U4 | Saved addresses are managed only inside checkout (pick, save, make default, remove); they cannot be edited in place |
| U4 | Cart swipe direction in Urdu (right to left) has not been looked at |
| U5 | No Jest or API tests yet for order photos, tab counts, the chat context card or quick replies; older order and chat tests not re-run; the photo pgTAP file has not been run |
| U5 | A seller who deletes a photo from storage leaves older order lines with a missing picture |
| U5 | The chat card shows only what the conversation was first started from; a listing no longer for sale shows no card |
| U6 | No Jest tests yet for the date field, the three-step listing, or the dealer home; older crop, listing, profile and inventory form tests not re-run |
| U6 | The date picker is a new native module: `npm run prebuild` before the next build |
| U6 | Item 66: steppers and wrapped buttons were not changed; check them on the device and fix what is seen |
| U6 | Item 62 needed no change: toast and snackbar already draw one bar |
| U6 | The sales trend counts the same page of orders as the other dealer figures, so a very busy dealer's figures are partial |
| U7 | No Jest tests yet for queue photos, the case screen's new action position, the leaf guide, the scan line, the axis chart or the restock buttons; older tests of these screens not re-run |
| U7 | The camera guide is shown before the photo is taken; there is no overlay inside the camera (that needs expo-camera in place of the phone's camera app) |
| U8 | The drawer, queue cards and list pictures are unseen on a device; the admin shell tests (`shells.test.tsx` and screen tests) not re-run, and the rewritten `AdminMenu.test.tsx` not run |
| U8 | Drawer opening from the screen edge and its direction in Urdu not checked; `@react-navigation/drawer` added |
| U8 | The Moderation hub still lists the same screens as the drawer |
| U9 | Not started: the whole phase is checking on a device (dark mode, Urdu, TalkBack, large text, speed, release build, screenshots), so it runs with the deferred testing |
| All | Four new migrations (U2, U3, U4, U5) are on the local database only; they need the maintainer's OK before `npx supabase db push` |

### Testing round (2026-12-27 and 28)

- Passing on the local stack: Jest 2475 (18 skipped), type check, lint, both reality gates, pgTAP 2247, backend unit
  tests 1305, real-stack API tests 674 (1 skipped: no sample leaf photo). The fuzz test (`test_smoke_schemathesis.py`)
  was not run. The backend and database results are from 2026-12-27; only app code changed after them.
- This closes the "not run" and "not re-run" parts of the U2 to U8 rows above. New tests still missing are still listed.
- Phone: finger taps work (maintainer). Only touches injected over USB do not press React Native buttons there
  (they scroll and type), so it is not an app bug. The phone is checked by hand.
- Emulator walk, release build on the local stack, every role: guest and buyer (market, product page, cart, checkout,
  simulated JazzCash, order, chat, review with a photo, receipt and PDF share, wishlist, dark mode, Urdu on the
  dashboard and orders); farmer (dashboard, three-step listing published, add crop, scan refusing a non-leaf, start
  preparing a sale); dealer (home, inventory dashboard, stock in, products, reports screen); expert (accept a request,
  case screen); admin (dashboard, drawer, add a banner, approvals queue; the banner reached the buyer's home).

Fixed during the round:

- No buyer could post a review (`reviews.photos` had no insert grant; `20261229080000_market_product.sql`).
- Product page: the buy bar hid the price and its buttons touched.
- Payment code screen: the number pad stayed open over the result screen.
- Log in and sign up: with the keyboard open, an empty band hid the password field (`ScreenScaffold`, screens with no
  app bar).
- New listing: a corrected field stayed marked wrong until Continue was pressed again.
- Urdu: a sentence opening with a Latin name was laid out left to right; "Equipment" broke mid-word on a category tile;
  initials sat off centre; the first letter of the home search box was cut off.

Open, found in the walk (close after the phases, none blocks a flow):

- Urdu: a first letter can still be cut off on other lines (seen on the order screen's "پیش رفت" heading).
- The saved receipt PDF is named with a random id, not the order number.
- The banner list in the admin console has no picture.
- The date picker is in Android's default teal, not the app's colours.
- A chat opened from an order shows the listing the conversation started from, which can be a different product.
- Inventory product rows say "at default" for the default location.
- One `GET /orders` hit the database statement timeout while the test suite and a build were running (0.1 s otherwise).

Not walked: sign-up and email codes, dealer and expert applications, admin queues beyond the above, TalkBack, large
text, tablet width, the camera. The independent verifier has not run.

Phone walk (2026-12-28, release build on the local stack; resumed after a PC restart). Every role's main screens and
forms were walked in English; the admin dashboard and menu in Urdu. Fixed: popups now open where tapped instead of
sliding from the bottom; an owner sees "Edit listing" only from My listings; dealers and experts can view and add
documents from Account (migration `20261229120000`, local only); and overlaps, clipping or squeezed rows on the admin
application, Reports, Listings, Consultations, Required documents and Disease knowledge screens, the listing card,
chat quick replies and filter chips.

Still open from the walk: the first tap after launch or sign-in is sometimes dropped under injected touches (cause not
found; check by finger); counts read "2 unit" and "20 Bag"; no sign-up, email code, dealer or expert application,
camera capture, TalkBack, large text or dark-mode pass on the phone.

Testing order (maintainer, 2026-12-27): build all the phases first, then test them together on the emulator and the
maintainer's phone, with the verifier. Until then each phase is type-checked and its migration applied locally, nothing
more, and no new capability is recorded as `Works`.

## Decision D29 (maintainer, 2026-12-27)

- The Rate Board **visual** rules of D15 and D20 (corners, borders, shadows, motion, screen composition) are replaced by
  the direction approved at the end of U0.
- The admin screens are unfrozen for this redesign.
- Still in force: every style value comes from `frontend/theme/` (the `raw-style` gate), contrast tests, 48 dp targets,
  screen reader labels, reduced motion, the status vocabulary and `StatusBadge`, SRDS §44 role colours, English and Urdu,
  and business rules BR-09, BR-10, BR-11 and BR-13.
- Brand olive and earth brown (D20) stay unless the maintainer changes them at U0.

## Look rules (checked on every screen)

1. One focal point per screen. A box only where content needs grouping.
2. Real crop and product photography and original illustrations. No emoji as icons, no purple gradients, no glass effects.
3. Short, human wording. Say a disclaimer once, where the decision is made. BR-13 stays visible.
4. Motion answers an action or shows a change. Nothing moves only for decoration.
5. No invented content: no fake ratings, discounts, sales counts or countdowns.

## Phases

Item numbers refer to the 80-item suggestion list (appendix). Size is relative: S, M or L.

| Phase | Scope | Items | Database and API | Size |
|---|---|---|---|---|
| U0 Direction | Mockups, logo and icon options, illustration style | 1–6 | none | S |
| U1 Foundation | Theme, shared components, motion, identity, quick fixes | 7–13, 51, 53, 54, 56–59, 62, 73–77 | none | L |
| U2 Market and product | Cards, product page, search, sort, filters, wishlist | 22–36, 49, 50, 79 | yes | L |
| U3 Home and discovery | Buyer and farmer home, categories, product rows, banners | 14, 16–21, 52, 60 | yes | L |
| U4 Buying | Cart, checkout steps, addresses, payment, receipt | 37–42, 48 | yes | L |
| U5 Orders and chat | Order cards, tracker, order detail, chat | 43–47, 55 | yes | M |
| U6 Selling and forms | Listing form, date picker, seller and dealer screens | 61, 63–67 | small | M |
| U7 Expert, scan, inventory | Expert queue, case screen, crop scan, inventory charts | 68–71 | small | M |
| U8 Admin | Drawer, queues, lists | 72 | none expected | M |
| U9 Polish and release | Dark mode, Urdu, TalkBack, speed, release build | 15, 80 | push | M |

Order: U0, U1, then U2 → U5 in sequence. U6, U7 and U8 may run in parallel after U1. U9 is last. Wording (78) is
rewritten in each phase for its own screens, in both languages.

### U0 Direction (no app code)

- Before it: Plan O (`plan-orders.md`) is tested and committed by the maintainer, so the redesign does not mix with it.
- Deliver: clickable mockups of buyer home, product card and page, checkout, order detail and farmer home; three logo
  and icon options; one illustration sample; colour, type, corner and depth samples in light and dark, with one Urdu screen.
- Exit: the maintainer picks the direction and logo. It is recorded under D29.

### U1 Foundation

- Theme tokens (colour, type, radius, depth, motion), then `Button`, `Card`, `ListRow`, `TopAppBar`, `TabBar`, `Sheet`,
  `Skeleton`, `EmptyState`, `TextField`, chips and badges.
- Add `react-native-reanimated` (with `react-native-worklets`) and `expo-image` with `npx expo install`. Choose a bottom
  sheet after a trial in a release build.
- Icon, adaptive icon and splash in `app.config.ts`; illustrations for empty, error and success states.
- Quick fixes: status bar overlap, gesture handle overlap, wrapped button, date format and order numbers, one feedback
  system, header placement, tab names and icons.
- Exit: every existing screen renders with the new components, none broken, in English, Urdu, light and dark.

### U2 Market and product

- Database: per-listing and per-seller rating summary from `reviews`; a `wishlist` table; optional listing
  specifications and delivery days; review photos (private upload policy).
- API: sort and result count on listing search; rating, city and seller facts on listing responses; related and
  same-seller listings; wishlist routes, moving the phone's saved list to the account at first sign-in.
- App: new card and placeholder, gallery, seller block, share, buy now, filter sheet, search history, heart animation.
- Item 50 (photo expands into the page) is tried first; if it is unreliable on Android it becomes a fade and zoom.

### U3 Home and discovery

- Database: category pictures; a `banners` table managed by the admin.
- API: newest, popular (from `listing_views`) and nearby rows. Plain queries, no recommendation engine.
- App: buyer storefront, farmer home, category browsing, recently viewed, buy again, collapsing header, admin banner and
  category picture screens.

### U4 Buying

- Database: an `addresses` table, readable and writable by its owner only.
- App: cart with swipe and undo, three-step checkout, payment logos (official assets only, with the test payment label),
  success and failure screens, receipt share and download, add-to-cart motion.
- The Plan O stock, price and payment checks stay exactly as they are.

### U5 Orders and chat

- Database: photo snapshot on `order_items`.
- API: order tab counts; photos on order responses.
- App: product photos, tracker at the top, grouped actions, order or product card in chat, quick replies.

### U6 Selling and forms

Date picker, listing form in steps with preview, one form style, fixed steppers and wrapped buttons, dealer home led by
orders that need action and a sales trend.

### U7 Expert, scan, inventory

Request queue with leaf photos, one bottom bar on the case screen, camera guide and scan animation, readable inventory
charts (axes and values), quick stock actions.

### U8 Admin

Drawer navigation, queue cards, cleaner moderation lists and tables.

### U9 Polish and release

Dark mode pass, Urdu pass, TalkBack and large text, startup and scrolling speed on a real phone, release build, report
screenshots. Migrations reach the hosted project only with the maintainer's OK.

## Exit check for every phase

- Walked on the emulator with the real API and local Supabase, in English and Urdu, light and dark.
- Jest, type check, lint and the reality gate pass; new tables have pgTAP two-user proofs.
- A separate verifier re-runs the checks (rule 5).
- Feature register and this plan are updated. Nothing is committed until the maintainer has tested it.

## Risks

- A theme change touches every screen: U1 ends with a full screen walk before U2 starts.
- Longer Urdu text and right-to-left layout can break new designs: each mockup and phase includes Urdu.
- Animation libraries can behave differently in release builds: test release in U1, not only in U9.
- Sellers without photos will still look plain: the placeholder and the photo-first listing form reduce this.
- Demo catalogue photos go in the local stack only, never the hosted project.

## Appendix: the suggestion list

**Generated look:** 1 repeated bordered boxes; 2 identical stat grids; 3 stock-icon empty states; 4 too much
explanation; 5 developer wording; 6 template icon and splash.

**Brand:** 7 logo, icon, splash; 8 illustrations; 9 lighter header; 10 fewer borders, gentle depth; 11 softer corners;
12 stronger type scale; 13 fewer competing colours; 14 category icons; 15 dark mode.

**Home:** 16 buyer storefront; 17 farmer home; 18 categories with pictures; 19 new, popular, nearby rows; 20 recently
viewed, buy again; 21 admin banners; 22 search suggestions and history; 23 sorting; 24 filter sheet with count.

**Product:** 25 larger equal photos; 26 category placeholder; 27 stock only when low or out; 28 rating and city on
cards; 29 quick add and wishlist; 30 swipe gallery and zoom; 31 seller block; 32 specifications, delivery estimate;
33 related products; 34 share, buy now; 35 rating breakdown, review photos; 36 wishlist on the account.

**Buying:** 37 cart thumbnails, swipe, summary; 38 checkout steps; 39 saved addresses; 40 payment logos; 41 success and
failure screens; 42 share or download receipt.

**Orders:** 43 product photos; 44 tracker on top; 45 grouped actions; 46 tab counts; 47 chat context and quick replies.

**Motion:** 48 add to cart; 49 heart; 50 photo transition; 51 tab indicator; 52 collapsing header; 53 list entrance,
image fade, shimmer; 54 press feedback; 55 tracker, stepper, totals; 56 draggable sheets; 57 haptics, reduced motion.

**Navigation and forms:** 58 same place for messages and bell; 59 one icon per idea; 60 clearer "AI" tab name;
61 duplicate "New listing"; 62 one feedback system; 63 date picker; 64 stepped listing form, preview; 65 one form
container; 66 steppers and wrapped buttons.

**Role screens:** 67 dealer home; 68 expert queue; 69 case screen bars; 70 crop scan; 71 inventory charts and actions;
72 admin.

**Fixes and quality:** 73 status bar overlap; 74 gesture handle overlap; 75 wrapped "Add to cart"; 76 dates and order
numbers; 77 Urdu crowding and clipping; 78 wording; 79 demo photos and data; 80 accessibility and release checks.
