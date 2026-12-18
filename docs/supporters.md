# HUD Desk+ supporter beta

Updated 2026-12-17 UTC.

HUD Desk+ is a separate Even Hub app with package ID `com.eugene8080.huddeskplus`. It shares HUD Desk's code and version number. Premium HUD styles and their phone extras are available in Plus as soon as it opens. Access comes from the Even Hub tester roster. All active testers can install each version when the coordinator assigns it to the single Plus beta channel.

**Before accepting payment for this perk**, ask Even whether a never-published beta app can be used to distribute features to paying Buy Me a Coffee supporters. Even documents private builds on the beta channel and app-specific tester access. Confirm whether it will support this use of the beta channel and what happens to an installed build after removal from the roster. [Even Hub beta workflow](https://hub.evenrealities.com/docs/cli/testers)

## Set up membership and tester sync

1. Create a recurring HUD Desk+ membership tier in Buy Me a Coffee. Ask **Your Even Realities account email** and explain that the address will be shared with Even to send and manage the beta invitation. Ask members to copy the account email from the Even app with its original spelling and case. [Buy Me a Coffee membership setup](https://help.buymeacoffee.com/en/articles/9969554-a-simple-guide-to-get-started-with-memberships)
2. Confirm with a pilot membership that the creator can collect the answer privately and that the API returns it. The public BMC reference documents `subscription_message` for memberships and checkout questions for Shop purchases. If membership checkout provides a dedicated answer field, set `BMC_EVEN_EMAIL_ANSWER_FIELD` to its confirmed top-level API field name. The sync accepts an answer string or a map keyed by the exact question above. If checkout provides a **private** membership message, ask members to enter one line in the format `Your Even Realities account email: tester@example.com`. The default reads this labelled line from `subscription_message`. Verify visibility before collecting any address there. If private collection through either API field is unavailable, keep onboarding manual. [BMC API reference](https://developers.buymeacoffee.com/#/apireference) · [BMC Shop questions](https://help.buymeacoffee.com/en/articles/9905719-a-complete-guide-on-buy-me-a-coffee-shop)
3. This sync reads all active memberships for the creator account. Use the designated question or labelled message exclusively for the eligible tier. If the account has other active memberships without the answer, those rows hold removals for manual review.
4. Keep the owner and any manually managed testers in `%LOCALAPPDATA%\HudDesk\plus\allowlist.txt`, with one Even account email per line. Keep this file on the coordinator's machine. The sync records only keyed fingerprints of the invitations it submitted in the local `testers.json` ledger. An invitation must still match that record to qualify for automatic removal. Back up the ledger privately if moving the sync to a different PC. Testers predating the ledger remain manually managed.
5. Create a personal access token in the [Buy Me a Coffee developer dashboard](https://developers.buymeacoffee.com/). Supply it to this PowerShell session without typing the token into a command:

   ```powershell
   $env:BMC_API_TOKEN = Read-Host 'Buy Me a Coffee API token' -MaskInput
   npm run plus:testers
   # Review the counts and masked addresses before applying.
   npm run plus:testers -- --apply
   Remove-Item Env:BMC_API_TOKEN
   ```

Run the sync after new memberships and when memberships end. When BMC drops a cancelled membership from its active list, the next apply can remove the matching invitation it issued. For a declined or expired invitation, confirm the address with the supporter and handle the invitation through Even Hub. A missing or invalid answer on any active membership holds automatic removals. Correct the answer or manage the affected removal directly in Even Hub. A removal takes HUD Desk+ away completely: from the next day the removed account cannot open the installed build (tested 2026-12-18), and the supporter falls back to the free HUD Desk. This is the intended model: HUD Desk+ works while the membership is active. On returning, a supporter can accept a new invitation. [Even Hub invitation states](https://hub.evenrealities.com/docs/cli/testers)

The apply run uses `sync.lock` in the local state directory. If a process is interrupted and the lock remains, verify that no apply run is still active before deleting that one file. If Even accepted an invitation before the sync could record ownership, treat that invitation as manually managed. Run one apply at a time and avoid editing the roster in Even Hub during the sync.

## Create and release the Plus app

Link the gitignored private library into `app/src/hud-home/styles/private/` using the private library's README. Install the root and app dependencies. The Plus pack requires installed private style entries and refuses `HUD_PRIVATE_STYLES=0`. The generated manifest, build and package go under `.local/plus/`.

For the first version:

1. Run `npm run plus:pack` from the HUD Desk root.
2. Run `npm run plus:create`, then execute the printed `evenhub create` command from that same directory after signing into the developer account. The create command uploads the first build as Private.
3. Assign that existing first build to beta with `evenhub promote <version> --to beta --package-id com.eugene8080.huddeskplus`. Use the version from `app/app.json`. Verify it with `evenhub ls com.eugene8080.huddeskplus`. [Even Hub create and pack](https://hub.evenrealities.com/docs/cli/apps)

After each regular HUD Desk beta, run `npm run plus:update -- "<changelog>"` at the same version. The command checks the changelog and account, packs the Plus build, uploads it to the Plus package ID, then assigns the version to Plus beta. If the upload succeeded and promotion failed, verify the intended version with `evenhub ls com.eugene8080.huddeskplus` and repeat the promote command with that version. Use the beta channel for each release. [Even Hub build channels](https://hub.evenrealities.com/docs/cli/builds)

## Install on the phone

1. Join the supporter tier and provide the email used to sign in to the Even Realities app.
2. Open the Even Hub invitation email and accept it. Invitations expire after seven days.
3. In the Even Realities app, go to **Me → Beta tester**, select **HUD Desk+** and install the beta. Check that the phone header and About section say **HUD Desk+**. [Even beta installation](https://hub.evenrealities.com/docs/cli)

HUD Desk+ has its own phone storage. Paste your PC pairing code in Plus again if you use a bridge. Reapply your phone preferences, including language and appearance, HUD style and complication layout, HUD brightness and behavior, and any phone-only API keys, watchlist or favorites you use. The same PC bridge and its existing accounts, files and provider credentials can be used after pairing. The original HUD Desk app keeps its own settings.
