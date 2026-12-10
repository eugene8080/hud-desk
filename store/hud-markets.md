# HUD Markets — draft Even Hub listing

Updated: 2026-12-10 UTC

## Description

Keep a short stock watchlist on your Even G2. Swipe to move between symbols and see the latest available quote, change from the previous close, source and quote time. Edit your watchlist from the phone.

Open HUD Markets to try Demo data immediately. It uses invented companies and prices and works offline. To see market quotes, choose Twelve Data on the phone and enter an API key from your own Twelve Data account. Symbol coverage and request limits depend on your plan.

## What's new

First release. Open a watchlist on the glasses, try Demo data without setup, or connect your own Twelve Data key for stock quotes directly from your phone.

## Finance track

HUD Markets makes a daily watchlist easy to check without opening a finance dashboard. Swipe through the symbols on your glasses and see the provider and quote time beside each price. In Demo data, three fictional companies give reviewers the full first-run experience without an account, internet connection or PC.

## Permissions

- **Network.** Fetches stock quotes directly from Twelve Data using your own API key. No request is sent in Demo data.
- **Bridge-enabled local builds only.** The network permission also allows a connection to the HUD Desk bridge on your PC for Bloomberg when you pair that bridge.

## Data source, timestamp and delay

Source: Twelve Data. The app displays the provider's last quote time in UTC, when supplied. Market coverage and delay vary by instrument, venue and plan. The app marks an unspecified delay explicitly. Phone quotes include price and change from the previous close. Forward estimates are outside the Twelve Data Basic mode.

Demo data uses a fixed, simulated timestamp. Every demo page on the phone and glasses says “Demo data.” Use only the invented fixtures in screenshots and video.

## Third-party account, API key and backend

Demo data needs no third-party account, API key, backend, internet connection or pairing.

For market quotes, create your own Twelve Data account and enter its API key in Data source. HUD Markets keeps the key in the Even app's local storage on the phone. It sends the key in the authorization header directly to Twelve Data along with the selected symbol. The key can be removed from the phone form. HUD Markets uses no hosted backend for this mode. Twelve Data Basic gives 8 API credits per minute and 800 per day.

## Reviewer steps

1. Open HUD Markets. The first quote is labeled “Demo data.”
2. Swipe on the glasses or choose another ticker on the phone to see the next quote.
3. Check the source, simulated UTC quote time and change from the previous close.

Demo screenshots: [phone](screenshots/markets/demo-phone.png) and [glasses](screenshots/markets/demo-glasses.png).

## Internal release notes

- On 2026-12-10 Eugene chose Twelve Data with each user's own free key for phone-only quotes, with invented data for judges. The public listing above is for that package. Bloomberg belongs to local builds with their own whitelisted bridge origin, pairing and eligible Bloomberg access.
- Twelve Data §2.2(b) permits displaying data to authorized users and allows third-party display only as expressly permitted. The individual pricing page says “Basic is not licensed for commercial use” and requires a business plan if “the data is shown to customers, clients, users of your app or website or the public.” The public terms do not expressly address an independently distributed client in which each user supplies their own key, fetches directly and sees only their own data. Confirm this particular BYOK arrangement with Twelve Data before public submission. [Terms of Use](https://twelvedata.com/terms) · [Individual plans](https://twelvedata.com/pricing) · [Usage guidance](https://support.twelvedata.com/en/articles/5332349-commercial-and-personal-usage)
- The provider's compact attribution is “Source: Twelve Data.” Its guidance calls for attribution by the data and a link to Twelve Data on surfaces that support links. The phone quote links the source. The glasses show the compact text. [Attribution rules](https://support.twelvedata.com/en/articles/12647398-attribution-rules)
