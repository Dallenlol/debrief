# Signing the Windows builds (free, through SignPath)

Unsigned Windows installers work, but SmartScreen warns "Windows protected your PC" and some antivirus tools are suspicious of them. The [SignPath Foundation](https://signpath.org/) signs open-source projects for free. The certificate is issued to the Foundation, so Windows shows **SignPath Foundation** as the publisher, not your name. A signed installer can still trigger SmartScreen for a while: Windows builds reputation per certificate as people download, so the warning fades instead of staying forever.

The release workflow does not sign Windows builds yet. This page covers how to get accepted, then what to change in `.github/workflows/release.yml`.

Source for the rules below: [signpath.org/terms](https://signpath.org/terms) and the [GitHub integration docs](https://docs.signpath.io/trusted-build-systems/github), read December 2026. They change, so check them before applying.

## Does Debrief qualify?

| SignPath requirement | Debrief |
|---|---|
| OSI-approved license, with no commercial dual licensing | Yes, MIT |
| No proprietary components | Yes. Bundled ffmpeg, whisper.cpp and llama.cpp are open source; the models are downloaded data, not shipped code |
| Actively maintained, and already released in the form to be signed | Yes, v0.6.0 ships `.exe` and `.msi` installers |
| What it does is described on the download page | Yes, see the website's download page |
| The signing team also owns the repo and the build scripts | Yes |
| Multi-factor authentication for everyone on the team, on GitHub and SignPath | **Check this.** Turn on GitHub 2FA (Settings > Password and authentication) before applying |
| Builds run on GitHub-hosted runners | Yes (`windows-latest` and `windows-2022`) |
| Installers can be uninstalled | Yes, both installer types register an uninstaller |
| "A certain verifiable reputation" | No number is given. A young project can be asked to come back later, and SignPath doesn't have to accept anyone |

## 1. Before applying

1. Turn on two-factor authentication on GitHub.
2. Have the code signing policy text ready (below). SignPath wants it published on the project's home page and linked from the download and release pages. Publish it once you're accepted, since it credits SignPath.

## 2. Apply

Go to **[signpath.org/apply](https://signpath.org/apply)** ("Apply for a free SignPath.io subscription"). The form's fields weren't readable when this page was written, so have these ready:

- Repository: https://github.com/Dallenlol/debrief
- Website and download page: https://dallenlol.github.io/debrief/ and https://dallenlol.github.io/debrief/download/
- License: MIT
- What it does: a free, open-source meeting recorder and note-taker that runs locally (transcription, speaker labels and summaries on your own computer)
- What gets signed: the Windows `.exe` (NSIS) and `.msi` installers, built by GitHub Actions on every `v*` tag
- Team: you as author, reviewer and approver

## 3. After you're accepted: set up SignPath

In the SignPath web app:

1. Add the predefined **GitHub.com** trusted build system to the organization and link it to the Debrief project.
2. Install the **SignPath GitHub App** on the `Dallenlol/debrief` repo; SignPath uses it to check the build's audit trail.
3. Create an **artifact configuration**. GitHub uploads artifacts as a ZIP, so its root element is `<zip-file>`, containing the `.exe` and `.msi`.
4. Create a **signing policy** (for example `release-signing`). Every release signing request needs manual approval, done by you in the SignPath web app.
5. Create a CI user with **submitter** permission and generate an API token.
6. Note the organization ID, project slug, signing policy slug and artifact configuration slug.

In GitHub > Settings > Secrets and variables > Actions:

| Name | Kind | Value |
|---|---|---|
| `SIGNPATH_API_TOKEN` | secret | the CI user's API token |
| `SIGNPATH_ORGANIZATION_ID` | variable | the organization ID |
| `SIGNPATH_PROJECT_SLUG` | variable | e.g. `debrief` |
| `SIGNPATH_SIGNING_POLICY_SLUG` | variable | e.g. `release-signing` |

`SIGNPATH_API_TOKEN` is the name SignPath's docs use. The other three names are ours.

## 4. Wire it into the release workflow

In the `build` job, for the two Windows matrix entries, after `tauri-action` and before the "Collect" step:

```yaml
- name: Upload unsigned Windows installers
  if: startsWith(matrix.os, 'windows') && vars.SIGNPATH_ORGANIZATION_ID != ''
  id: unsigned
  uses: actions/upload-artifact@v4
  with:
    name: unsigned-${{ matrix.name }}
    path: |
      target/release/bundle/nsis/*.exe
      target/release/bundle/msi/*.msi
- name: Sign with SignPath
  if: steps.unsigned.outcome == 'success'
  uses: signpath/github-action-submit-signing-request@v3
  with:
    api-token: ${{ secrets.SIGNPATH_API_TOKEN }}
    organization-id: ${{ vars.SIGNPATH_ORGANIZATION_ID }}
    project-slug: ${{ vars.SIGNPATH_PROJECT_SLUG }}
    signing-policy-slug: ${{ vars.SIGNPATH_SIGNING_POLICY_SLUG }}
    github-artifact-id: ${{ steps.unsigned.outputs.artifact-id }}
    wait-for-completion: true
    wait-for-completion-timeout-in-seconds: 3600  # you approve by hand; the default is 10 minutes
    output-artifact-directory: signed
```

Then copy the files from `signed/` over the unsigned ones.

**Re-sign the updater file afterwards.** The `.exe.sig` next to each installer is the in-app updater's signature (made with `TAURI_SIGNING_PRIVATE_KEY`). It's computed over the unsigned `.exe`, and Windows signing changes the file's bytes. If you skip this, auto-updates on Windows fail verification. After copying the signed files in:

```bash
pnpm tauri signer sign --private-key "$TAURI_SIGNING_PRIVATE_KEY" target/release/bundle/nsis/*.exe
```

**One open question to settle with SignPath:** the terms allow unsigned *upstream* open-source binaries (such as ffmpeg) inside a signed installer, but Debrief's own `debrief.exe` inside the installer would still be unsigned with the setup above. An artifact configuration can describe files nested inside an `.msi`. Whether that also works for the NSIS `.exe`, or whether to sign `debrief.exe` before bundling, is worth asking SignPath support when setting up.

Test this on a throwaway tag (for example `v0.6.1-rc1`) before a real release.

## Code signing policy to publish

Publish this, filled in, in the README (or as a website page) once you're accepted. Link it from the download page and the release notes.

> ## Code signing policy
>
> Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).
>
> Team roles:
> - Committers and reviewers: [repository members](https://github.com/Dallenlol/debrief/graphs/contributors)
> - Approvers: [owners](https://github.com/Dallenlol)
>
> Privacy: see [docs/privacy.md](docs/privacy.md). Debrief only connects to the network to download models, check for updates, and anything else listed there.

SignPath also offers a ready-made privacy sentence: "This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it". Don't use it for Debrief: the app checks for updates on its own, so the sentence wouldn't be accurate. Link the privacy page instead.

SignPath also requires the product name and version in each signed file to match the project. Tauri already sets them from `tauri.conf.json`.
