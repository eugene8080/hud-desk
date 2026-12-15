# Selling HUD Desk styles and deciding what stays public

Generated: 2026-12-15 UTC

## Executive summary

Keep HUD Desk's existing GitHub fork public and MIT. If Even's review team confirms the proposed flow, pilot one **new** HUD pack with its source in a standalone private repository and its compiled code in the reviewed Even Hub build. Keep the currently published styles available. This preserves the self-host install and lets users inspect how the bridge and public app handle their data. The paid product is the official pack and the convenience of unlocking it. Even says anyone can extract a published `.ehpk`, so private source raises the effort to copy the pack but cannot make a client-side style exclusive. [Even Hub packaging and review guidance](https://hub.evenrealities.com/docs/ship/app-submission)

Even's official FAQ says there is no paid store distribution yet. Navigaze documents a particularly close precedent: a free Even Hub install, Pro in phone settings, PayPal checkout, and an emailed licence key that can be pasted into the app. HUD Desk still needs its own review decision for a one-time cosmetic sale, including the wording and placement of purchase links. [Even Hub FAQ](https://hub.evenrealities.com/docs/reference/faq) · [Navigaze Pro](https://navigaze.org/pro)

The audit found **2,080 of 254,724 text lines (0.82%)** attributed to the eight commits through the fork point, across 35 files, plus one byte-identical upstream image. The style directory had **0 of 11,838 lines** attributed to those commits. A rewrite is feasible but unnecessary for selling a pack. Retain the upstream MIT notice with inherited material and keep the README credit. The upstream code can already be included in a paid or closed-source product under MIT's terms. [Project licence](../LICENSE) · [OSI text of MIT](https://opensource.org/license/mit)

## A. Even Hub distribution and review

| Question | What the public record supports |
| --- | --- |
| Can we charge for the install? | Even's FAQ says native paid distribution is still unavailable. The public terms and review docs examined specify no Even commission or revenue share for off-store sales. That leaves future commercial rules and any portal-only conditions open. |
| Can we sell optional styles off-store and accept an emailed key? | The public terms contain no express authorization or prohibition for the proposed one-time cosmetic entitlement. Navigaze and IRIS document paid features and licence redemption in settings. **Inference:** a free, usable app with an optional pack and a reviewer-visible redemption flow is plausible. Those apps establish precedent, and Even still decides whether HUD Desk's build passes. |
| Can we show a buy, unlock or support link? | Navigaze documents starting checkout from the phone app and a backup checkout on the web. I found no published rule specifically authorizing or banning a checkout link in an Even Hub listing, a glasses purchase prompt, or an in-app donation CTA. The public evidence supports a phone Settings redemption field more directly than those placements. Confirm the app button, listing link and any support copy with Even before publishing them. A payment required to unlock a style is a sale even if the price is flexible. A voluntary tip should carry no unlock condition. |
| Can we require a key? | Gate the optional pack only. A required key at first launch has no precedent established by this research. The checklist tests understandable first run, operation on glasses with the phone locked, metadata, and privacy. Describe the free baseline, provide reviewers a working test entitlement and steps, and disclose the payment provider and any backend domain. Give buyers a way to recover their key. |

The terms' §3.3 allows broad review and says rejection grounds can extend beyond published examples. §6.1 allows Even to ask for integration source for compliance or security review. §5.2 grants Even a broad platform-related licence to the submitted plugin, including rights to distribute and audit it. A private build repository can serve the normal package workflow, and source may still need to be supplied confidentially to Even. Review every public build containing new purchase or redemption behaviour. [Developer terms](https://support.evenrealities.com/hc/en-us/articles/15606676690703-Even-Hub-Developer-Platform-Terms-of-Service) · [App Submission & QA Guidelines](https://hub.evenrealities.com/docs/ship/app-submission)

§4.2 calls for data minimization and prohibits collecting or processing PCI-covered information and access credentials/authentication keys, with API keys, OTPs and passwords among the examples. §6.2 separately restricts requesting end-user credentials in the API context, with language specific to plugin identity authentication. The QA first-run examples even mention API keys, so those examples cannot settle how the terms apply. An app-issued token that only proves purchase has a narrower purpose than a third-party credential, but Even has not publicly classified this design under §4.2. Ask explicitly about an app-only signed entitlement, local storage, and any SDK account-ID binding. Use provider-hosted checkout so the plugin receives no card details, provider password, Even password or OTP. Document where purchase email and entitlement data are processed under §§4.1–4.4 and check the DPA question under §4.8 if using Even API data. [Developer terms, §§4 and 6](https://support.evenrealities.com/hc/en-us/articles/15606676690703-Even-Hub-Developer-Platform-Terms-of-Service) · [QA checklist](https://hub.evenrealities.com/docs/ship/app-submission)

The four examples in [the existing cloud plan](cloud-plan.md) involve different offers:

| App | Public evidence |
| --- | --- |
| IRIS | Independent checkout via PayPal, three-day trial, $14.99/mo or $149.99/yr, licence emailed and pasted into IRIS Pro settings. [IRIS checkout](https://eveniris.com/start) |
| Navigaze | Free basic navigation, PayPal Pro at $4.99/mo or $49.99/yr, purchase starts from phone Settings or the web, emailed key available as a fallback. It lists voluntary development support separately. [Navigaze Pro](https://navigaze.org/pro) |
| Hinty | Free tier, one-time $9.99 time pass, and web subscriptions from $9.99/mo. Its pricing is evidence for a paid service used with G2, with no finding here on what Hinty shows in the Even Hub listing. [Hinty pricing](https://www.hinty.eu/assistant/pricing) |
| OcuClaw | Own-agent app with an optional $14/mo supporter membership. The public offer describes community, priority support and early access perks. [OcuClaw supporter page](https://buymeacoffee.com/ocuclaw) |

## B. Checkout, fulfilment and refunds

Fees below are published USD reference rates where stated. Merchant of record (MoR) means the provider handles applicable buyer-side sales tax, VAT and GST on its sales. The developer still accounts for earnings and any applicable business or income tax. Local payout eligibility, actual checkout fees and consumer refund rights can vary.

| Provider | Fees and tax | Price, key delivery and refunds |
| --- | --- | --- |
| **Gumroad** | MoR for digital sales. Direct 10% + $0.50 **plus processing** per the detailed fee help, e.g. card 2.9% + $0.30. Discover 30% including processing. | Fixed or pay what you want with a floor and optional suggested amount, including a free floor if desired. Generates unique keys in emailed receipts and provides a verify API using `product_id`, including refund and dispute fields. Full or partial dashboard refunds. Processing fees generally stay charged, with different rules for connected accounts. [Fees](https://gumroad.com/help/article/66-gumroads-fees) · [Tax](https://gumroad.com/help/article/121-sales-tax-on-gumroad) · [Flexible price](https://gumroad.com/help/article/133-pay-what-you-want-pricing) · [Keys](https://gumroad.com/help/article/76-license-keys) · [Refunds](https://gumroad.com/help/article/47-how-to-refund-a-customer) |
| **Ko-fi** | Standard one-time tips can have 0% platform fee, Shop takes 5% plus Stripe or PayPal processing. Creator is responsible for indirect tax. | Shop supports pay what you want above a minimum and digital downloads. A receipt or download is available, with unique per-buyer key issuance and email left to manual fulfilment or an integration. The creator handles full refunds through Ko-fi or uses the processor where needed. [Fees](https://help.ko-fi.com/hc/en-us/articles/360002506494-Does-Ko-fi-take-a-fee) · [Shop and pricing](https://help.ko-fi.com/hc/en-us/articles/360009712917-Ko-fi-Shop-Sell-digital-physical-products) · [Tax and VAT](https://help.ko-fi.com/hc/en-us/articles/10792069957661-How-tax-works-on-Ko-fi) · [Refund guidance](https://help.ko-fi.com/hc/en-us/articles/7733731935773-How-to-issue-a-refund) |
| **Lemon Squeezy** | Legacy MoR with published base 5% + $0.50 and possible extras. | Had built-in key delivery and licensing, flexible pricing with a minimum and suggested price, and MoR refunds. Closed new store sign-ups 2026-11-16 and says processing stops 2027-03-31. Exclude it from the shortlist. [Wind-down announcement](https://www.lemonsqueezy.com/blog/saying-goodbye-to-lemon-squeezy) · [Migration details](https://docs.lemonsqueezy.com/migration) · [Legacy flexible pricing](https://docs.lemonsqueezy.com/help/products/pay-what-you-want) |
| **Paddle** | MoR, standard 5% + $0.50. Paddle lists separate pricing for sales under $10. | Supports fixed one-time digital sales. A simple buyer-entered minimum checkout was not verified. Issue keys and email through your own fulfilment after `transaction.completed`. Paddle handles buyer billing support and refunds through adjustments, which can require approval. [Pricing](https://www.paddle.com/paddle-101) · [Digital products](https://developer.paddle.com/get-started/how-paddle-works/digital-products/) · [Fulfilment event](https://developer.paddle.com/webhooks/transactions/transaction-completed/) · [Refunds](https://developer.paddle.com/build/transactions/create-transaction-adjustments/) |
| **Stripe Payment Links** | Standard Stripe is a processor, e.g. 2.9% + $0.30 for US domestic cards. Stripe Tax tooling can assist with collection. The seller retains applicable registration, filing and remittance duties under the standard processor service. Managed Payments is a separate MoR offering. | Fixed or customer-chosen one-time price with optional suggested price and minimum/maximum, subject to Stripe limits. Sends receipts and supports dashboard refunds. Issue and email keys yourself after confirmed payment, manually or with fulfilment tooling. [US pricing](https://stripe.com/us/pricing) · [Create a link](https://docs.stripe.com/payment-links/create) · [After payment](https://docs.stripe.com/payment-links/post-payment) · [Managed Payments](https://docs.stripe.com/payments/managed-payments) |

**Pick Gumroad for the pilot.** One direct listing with a one-time pack price and optional extra payment gives us MoR handling and built-in receipt keys without a billing integration. At $9 before tax, the published direct fee plus example card processing totals about $1.96, roughly 22%. The same fee schedule would consume about $0.93 of a $1 sale, before taxes or FX. One pack avoids that per-style fee drag. For a small offline pilot, verify the order in Gumroad and email a HUD Desk-signed entitlement manually. If manual fulfilment becomes burdensome, use Gumroad's built-in key as the purchase proof in an online activation step that exchanges it for the signed entitlement, subject to Even's decision on key handling. A Gumroad key on its own requires online verification. [Gumroad's fee, key and refund mechanics](https://gumroad.com/help/article/66-gumroads-fees) · [Verification API](https://gumroad.com/help/article/76-license-keys)

## C. Entitlement sketch

1. Sign a versioned payload with Ed25519. Use a product or pack ID, random entitlement ID, UTC issue date, optional expiry, and key ID for rotation. A human-readable licence could include a normalized buyer email, but the signature leaves the payload readable and an email alone does little to deter sharing. Prefer an opaque ID with the receipt-to-email mapping held by the seller. Keep the private signing key on the seller side and include only the public verification key in the build.
2. On the phone, verify the signature, purpose, product and any expiry against trusted build configuration. Store only the minimum needed for restore, omit the token from logs, and allow the free app to work on any licensing failure. Verify Ed25519 availability on the oldest supported iOS and Android WebViews or use an audited implementation. Keep the free/public build and its registry independent of the pack. [Ed25519 specification](https://www.rfc-editor.org/rfc/rfc8032.html) · [Web Crypto implementation guidance](https://developer.chrome.com/docs/modern-web-guidance/guides/security/digital-signatures)
3. The pinned SDK 0.0.16 declarations expose `getUserInfo(): Promise<UserInfo>` and numeric `uid`, plus `name`, `avatar` and `country`. They expose no email and make no documented guarantee here about UID stability, non-default values or scope. The type was checked in the published npm tarball at `package/dist/index.d.ts`. Treat `uid` as a candidate only after Even confirms its permitted use and tests on both phone platforms confirm persistence across reinstall and account changes. For the pilot, omit account binding. If binding later, bind to an approved app-scoped identifier where available, avoid retrieving or retaining the profile fields beyond what the SDK call returns, and publish a transfer/recovery process. [Exact SDK version](https://www.npmjs.com/package/@evenrealities/even_hub_sdk/v/0.0.16) · [Developer terms, §§4.2 and 4.8](https://support.evenrealities.com/hc/en-us/articles/15606676690703-Even-Hub-Developer-Platform-Terms-of-Service)
4. A perpetual offline token cannot learn about a refund or revocation. A later online check can consult a revocation list or periodically issue a short-lived signed entitlement. That adds a backend, network dependence, a grace period decision and a support burden. An official client can enforce such checks, while an offline client in a user's control ultimately cannot be made tamper-proof. An opaque token without binding can be shared. With binding, signatures can deter casual sharing but do not prove that a modified client followed the checks.

## D. Upstream attribution and relicensing

The snapshot is public `main` at `d7fa22e08ab341dd85f5ede00e319bd7972d4fcb` (beta 1.0.356 in the source tree). The GitHub API returned `fork: true`, `private: false`, zero downstream forks, and three stars. The Git merge base of the snapshot and local `upstream/main` is `6315d7f`, the eighth upstream commit. The root is `5323bb0` (Orca Glass 1.0.0) and `f28f836` is the first HUD Desk-side commit. The public source registry at that same SHA has **nine selectable styles**, despite the brief's count of ten. It also has style helper and variant source, including Frosted Iris used by other styles. Source visible on GitHub and styles installed in a particular Even Hub version are separate release facts. [GitHub repository metadata](https://api.github.com/repos/eugene8080/hud-desk) · [Pinned style registry](https://github.com/eugene8080/hud-desk/blob/d7fa22e08ab341dd85f5ede00e319bd7972d4fcb/app/src/hud-home/styles/index.ts) · [Upstream fork point](https://github.com/2ero20ne/orca-glass/commit/6315d7fa2df472d85e4329672ee41b4cb873d119)

**Method.** Enumerate the snapshot with `git ls-tree -r -z HEAD` from a clean checkout. Classify blobs with a NUL in the first 8,000 bytes as binary. For each text file run `git blame --incremental --root -w -M -C HEAD -- <path>` at the pinned snapshot, summing each porcelain block's line count. Classify a line as upstream if its blame SHA is in `git rev-list 6315d7f` (the eight commits `5323bb0`, `5236a78`, `8b0baae`, `349ee05`, `79d89c7`, `cec5375`, `99fe54c`, `6315d7f`, all authored by 2ero20ne). Verify each sum against that file's physical lines. Include comments, blanks, lockfiles, test fixtures and docs in the denominator. Separately compare HEAD's binary blob IDs to all eight upstream trees.

| Area | Tracked files | Text lines | Upstream lines | Share | Affected text files |
| --- | ---: | ---: | ---: | ---: | ---: |
| `app/` | 180 | 78,593 | 1,415 | 1.80% | 13 |
| `bridge/` | 101 | 28,298 | 399 | 1.41% | 9 |
| `scripts/` | 103 | 19,682 | 28 | 0.14% | 4 |
| `docs/` | 92 | 37,695 | 0 | 0.00% | 0 |
| Other paths | 543 | 90,456 | 238 | 0.26% | 9 |
| **Total** | **1,019** | **254,724** | **2,080** | **0.82%** | **35** |

The total comprises 724 text and 295 binary files. Of the 2,080 lines, 894 are in the app lockfile. With that file omitted, the count is 1,186 of 253,732 (0.47%). The app's `app/src/` files account for 450 lines, and executable `bridge/*.mjs` files for 349. The original `app/src/hmac.ts` and `tunnel/watch.mjs` are gone at HEAD. The only byte-identical upstream binary found is `store/works-eyecatch.png`. Modified or re-encoded art may still retain upstream material.

<details>
<summary>All 35 files with upstream-attributed text</summary>

| Path | Upstream | Total |
| --- | ---: | ---: |
| `app/app.json` | 16 | 34 |
| `app/index.html` | 18 | 1,774 |
| `app/package-lock.json` | 894 | 992 |
| `app/package.json` | 22 | 24 |
| `app/src/api.ts` | 60 | 660 |
| `app/src/demo.ts` | 61 | 554 |
| `app/src/i18n.ts` | 23 | 142 |
| `app/src/i18n/en.ts` | 34 | 1,617 |
| `app/src/main.ts` | 221 | 13,795 |
| `app/src/pairing.ts` | 6 | 37 |
| `app/src/text.ts` | 45 | 302 |
| `app/tsconfig.json` | 12 | 12 |
| `app/vite.config.ts` | 3 | 78 |
| `bridge/config.json` | 50 | 80 |
| `bridge/local-cloud-dispatch.mjs` | 14 | 273 |
| `bridge/orca.mjs` | 161 | 615 |
| `bridge/secrets.mjs` | 16 | 91 |
| `bridge/server.mjs` | 129 | 1,196 |
| `bridge/usage.mjs` | 2 | 138 |
| `bridge/watch.mjs` | 5 | 795 |
| `bridge/whisper.mjs` | 21 | 218 |
| `bridge/widget.mjs` | 1 | 425 |
| `scripts/doctor.sh` | 12 | 12 |
| `scripts/get-model.sh` | 9 | 9 |
| `scripts/pair.mjs` | 5 | 62 |
| `scripts/start.mjs` | 2 | 414 |
| `.claude-plugin/marketplace.json` | 14 | 14 |
| `.claude-plugin/plugin.json` | 7 | 7 |
| `.gitignore` | 16 | 28 |
| `LICENSE` | 21 | 21 |
| `README.ja.md` | 61 | 63 |
| `README.md` | 20 | 143 |
| `package.json` | 12 | 46 |
| `skills/orca-glass-setup/SKILL.md` | 78 | 78 |
| `store/listing.md` | 9 | 583 |

</details>

These are exact counts for the stated blame settings. Git can miss content whose expression has been substantially edited, relocated outside the chosen copy detection, independently reintroduced or regenerated. Some attributed lines are generic syntax, configuration, lockfile entries, whitespace or notices. Count and percentage are neither a legal substantiality test nor a measure of how important inherited code is to runtime. In particular, `bridge/orca.mjs` implements the Orca connection. Rewriting the client can remove inherited implementation while keeping the product's intentional runtime integration with Orca's interface.

MIT permits selling, modifying and distributing copies, with its copyright and permission notice included in all copies or substantial portions of the covered software. That includes relevant distributed binaries as well as source. Carry the full MIT text in the shipped notices where upstream code is bundled, and keep it in any public bridge distribution that ships inherited code. There is no fixed percentage threshold. A standalone future tree built from genuinely independent replacements can omit the old notice once a review confirms that it ships no upstream material that requires it. A repository that still publishes its inherited history, an old release, a copied screenshot, and third-party dependencies each retain their applicable obligations. Other contributors' rights, font/asset licences, and Even's SDK and store terms also require checking before relicensing. If future closed-source work retains MIT code, keep its terms attached to those parts and use new terms only where HUD Desk has the rights. The old MIT copies remain usable under their original grant. [Project licence](../LICENSE) · [OSI MIT text](https://opensource.org/license/mit) · [Even developer terms §5.3](https://support.evenrealities.com/hc/en-us/articles/15606676690703-Even-Hub-Developer-Platform-Terms-of-Service)

**Effort estimate, as an inference.** Budget half a day to a day to classify the remnants and check release artefacts, two to four days to replace legacy setup, prose and ancillary material and review/regenerate configs and the lockfile, and five to ten days for behaviour-driven app/bridge replacements and compatibility testing. Roughly **1½–3 engineer-weeks** total assumes current interfaces and tests stay usable. Review the busiest inherited flows first: Orca sessions and writes, pairing and bridge server requests, and voice startup/cleanup. For a defensible independent rewrite, specify behaviour and interfaces, implement from those specifications, compare for residual copying, replace inherited art, and verify test and store artefacts. Keep historical credit to 2ero20ne even if a future standalone build can lawfully omit the notice. The rewrite has little commercial upside for a newly authored pack.

## E. Repository choices

| Model | Self-host, privacy, contributions and releases | Commercial effect |
| --- | --- | --- |
| **1. Public baseline plus a standalone private pack repository** | Keep the clone/setup flow, public issues, Pages and ordinary CI. Pin the public base at a commit in private pack CI, build both configurations, and store the reviewable premium `.ehpk` in a private release pipeline. Test the public build without access to the private module. Public contributors can work on core and the documented style API. Users can audit the bridge and public app. Premium store code remains reviewable by Even and inspectable as a compiled package. | Keeps new pack source out of GitHub's public history. Extraction or a modified client can still expose a compiled style. Existing public release policy attaches the uploaded `.ehpk` to GitHub releases, so the coordinator would need to change that policy for premium builds and decide which freely buildable artefact, if any, belongs on GitHub. |
| **2. Public bridge, private app** | Keep a standalone public bridge distribution with Windows setup, updater, relevant dependencies/lockfile, extension, share target, self-host docs and bridge-focused tests. Move `app/`, store packaging, phone assets, and app tests into a standalone private source repo. Keep public issues/docs and Pages available. Publish compatible bridge tags and point the updater and instructions to the supported remote. A private CI integration test should run the private app against a pinned public bridge commit. Users can still inspect what the bridge can access. Phone-side network behaviour and private changes become harder for the community to audit or contribute to. | Hides all future phone source rather than just the paid styles, with more migration and coordination work. The distributed app remains extractable and Even can ask to review source. |
| **3. Whole future source private** | Use a standalone private successor. Today's anonymous clone/update path would require a supported downloadable bridge release, installer or selected source distribution. Plan public issue/support and Pages hosting separately and restrict CI, repo collaboration and store credentials. This is the largest change to independent verification and public contributions. | Future source is restricted, but past source and released packages can survive elsewhere. A private bridge alone does little to protect assets extracted from the app. |
| **4. Public source and honour-system keys** | Keep one repo, the existing build and easy public contributions. The official Even Hub build can still offer a paid key flow if Even approves. | Anyone with MIT source can reuse the style and build a client without the gate, subject to MIT's terms. This can fund development through convenience and voluntary support. It offers the weakest exclusivity. |

**A real split has a few concrete dependencies.** Bridge modules currently import `chat-article.mjs`, `chat-lang.mjs`, `text-match.mjs`, `relay-wire.mjs` and the Markets synthetic fixture helpers from `app/src/`. Where they belong in both products, move them into a versioned shared source package in the public bridge tree, with public contract/capabilities fixtures and a pinned consumption path in the private app. `bridge/server.mjs` serves `app/dist` for browser clients and `scripts/update-bridge.mjs` can rebuild it. Keep that mode through a documented public browser build or a compatible distributable, and update the bridge updater so it can operate from a bridge-only checkout. Even Hub installs carry their own app. Test browser/demo, extension and phone-to-bridge pairing/update paths from a clean clone before migrating users. [Self-host instructions](self-host.md) · [Bridge updater](../scripts/update-bridge.mjs) · [Bridge HTTP server](../bridge/server.mjs) · [Current CI](../.github/workflows/test.yml) · [Pages deployment](../.github/workflows/pages.yml)

**GitHub constraint.** HUD Desk is a GitHub-managed fork, so it cannot be switched private independently of its public upstream. A standalone private successor is the simplest route for any private code. GitHub documents a leave-network flow for eligible forks and a detach-by-recreate path that can lose issue, PR and metadata history. Removing the `upstream` remote locally does not alter the GitHub fork relationship. For a bridge/app split, preserving the current fork as an archive or as the ongoing public bridge-facing repo gives old links somewhere to land, provided the migration instructions and update flow are published. [GitHub forks and visibility](https://docs.github.com/en/pull-requests/reference/forks#visibility-of-forks) · [Detaching a fork](https://docs.github.com/en/pull-requests/how-tos/work-with-forks/detaching-a-fork) · [Visibility consequences](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)

**Recommendation and smallest first step.** Choose model 1. Send Even a short description or mock showing the free app, one new paid cosmetic pack, off-store one-time checkout, and an emailed app-only entitlement pasted in phone Settings. Ask separately whether the phone can link to checkout, whether the store listing can link to the pack page, and whether local verification and storage of the licence are accepted under §4.2. Include the phone-only, no-account design and disclose the processor. If Even confirms it, implement one pack with manual signed fulfilment before investing in any backend or repository split. Use a private repo with explicit proprietary rights for new material, a pinned public source commit, record build provenance for both trees, and keep signing and store credentials outside the bundle. The pack approach leaves the public app as a meaningful audit target, though users should be told that the store build contains additional code. No repository or checkout changes are necessary to ask Even.

## G. Even Hub Terms of Service (user terms) and billing, reviewed 2026-12-15

Source: [Even Hub Terms of Service](https://support.evenrealities.com/hc/en-us/articles/15606749676175-Even-Hub-Terms-of-Service), "Last Updated: March 24th, 2026" (article updated
2026-12-14; the web page answers automated fetches with 403, the text was read through the help centre's public
article API). These are the user-facing terms; the developer terms reviewed in section A are a separate document.

- **3.4 Fees.** Even Hub is free to users and developers today. Developer fees are expressly outside Even: any fees
  a developer charges for its plug-in are "solely between you and the Developer". Even may introduce fees for Even
  Hub later with reasonable prior notice (section 10: at least 30 days for a material change, including new fees).
- **2.6 Third party links.** The Hub may link to developers' websites, which carry their own terms and privacy
  practices; links are not an endorsement. A link to our own sales page fits this.
- **2.1 Accounts.** Developers may run account systems independent of the Even account; users must review those
  terms before registering. A purchase account or key with us is therefore expected, not exceptional.
- **3.1 Required documents.** Developers must provide their own terms of service, privacy policy and support policy
  for each plug-in. HUD Desk has a privacy policy (store/privacy-and-terms.md); a paid pack needs sales terms
  (price, what is unlocked, refunds, key recovery) and a support contact.
- **3.2 / 4 Personal data.** Data that reaches a developer is governed by the developer's terms; Even transfers
  personal data to a developer only with the user's explicit consent. A buyer's email for the key belongs in our
  privacy policy.
- **2.4 / 7.1.** Even may suspend or remove plug-ins at any time without notice.
- **Silent:** in-app purchase rules, external checkout links inside the plug-in, pricing, refunds, revenue share,
  advertising and affiliate links. Observed practice (2026-12-15): IRIS opens a PayPal checkout from inside the
  Even app and activated itself after payment; OcuClaw shows an affiliate link (Cloudways). Neither is prohibited
  by these terms; the developer terms' section 4.2 (credentials and keys) is still the one open question for a
  stored licence key.
## F. Removing already-published styles from Git history

Use `git filter-repo` in a fresh isolated clone if there is ever a reason to remove styles from normal GitHub browse and clone paths. Inventory paths and content across all published branches and tags: old names, copies, variants, imports, fixtures, tests, assets, screenshots, demo pages, docs and generated outputs. Apply path filtering for wholly dedicated files and content filtering for mixed files. Verify all rewritten refs and that the new checkout works. GitHub release assets, Actions artifacts, Packages, Pages and Even Hub packages are separate from the Git object history and require separate inventory and disposition. GitHub's current latest release includes `hud-desk-1.0.233.ehpk`; inventory its contents before deciding whether any historic package is relevant. [Latest GitHub release](https://github.com/eugene8080/hud-desk/releases/latest) · [GitHub history-removal guide](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)

Replacing remote refs would change commit IDs, disrupt old links/worktrees and require contributor coordination, branch protection handling and explicit approval from Eugene for any force push. Re-clone or carefully rebase active work so a stale clone cannot reintroduce the old history. GitHub can retain PR refs, cached commit views and objects reachable through the fork network, including at upstream URLs. GitHub Support says it does not purge ordinary non-sensitive content. The zero count is for visible downstream GitHub forks, with no count established for clones, ZIPs, mirrors, private copies or previously installed versions. Even Hub's review docs say published builds are immutable and replaced by higher versions. [GitHub history-removal guide](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) · [GitHub fork network](https://docs.github.com/en/pull-requests/reference/forks) · [Even Hub fix-forward policy](https://hub.evenrealities.com/docs/ship/app-submission#fix-forward-versioning)

A rewrite can reduce casual discovery through history you control. It cannot retrieve distributed copies or cancel the MIT permissions covering them. A prior scrub can coexist with this finding, and the current audit cannot establish what independently retained copies exist or what an earlier rewrite removed. For the already-public styles, leave the historical option alone and use genuinely new material for the first pack.

Scope of verification was public policies, publicly documented checkout examples, GitHub metadata, the SDK tarball and local Git objects. The reviewer decision, live-device account-ID behaviour and seller account eligibility remain open. This work did not change code, licences, releases, repository settings or history, and made no sign-ups or external submissions.
