# Two-Heroes Trial handoff

- Branch `chatgpt/two-account-e2e-20261207`, [draft PR #159](https://github.com/connorrago8/life-ascension/pull/159).
- Branch head before this handoff `720f0d9688c04eac89aba30519b2ea9d7721b9c5`. It includes protected Preview harness updates and the tutorial-seen persistence fix from `2471891`.
- At `da03b1d8da0c4bf9de6e56d6ffd7bd89275cd603`, all 909 unit tests and the full disposable PostgreSQL runner passed. The guarded local build, type check, and five fixture Chromium scripts passed earlier in PR #159. These checks did not use hosted logins.
- Hosted results for the current branch head are unreported here. Earlier runs in Codex stopped at preflight because the immutable TEST Preview URL and disposable account inputs were absent.
- Next: use the [Two-Heroes runbook](../../two-account-qa.md) with the matching TEST Preview and bonded disposable accounts, then run `npm run qa:two-account`. Record the deployed SHA and a result per trial here. Keep credentials, share tokens, private data and debug captures out of Git.
