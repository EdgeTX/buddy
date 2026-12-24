# Building on our own Mac

GitHub is often short of Mac runners. The `pick-mac` job in
[pipeline.yml](workflows/pipeline.yml) sends the Mac build to our own machine
when it is online and idle, and to GitHub's Macs otherwise. Nothing breaks while
the machine is off or not set up yet.

| Build                          | Runs on                            |
| ------------------------------ | ---------------------------------- |
| `main`, version tags           | our Mac if it is free, or GitHub's |
| PRs from branches in this repo | our Mac if it is free, or GitHub's |
| PRs from forks, Dependabot's   | always GitHub's                    |

## Before connecting a machine

In the repo's Settings → Actions → General, choose **Require approval for all
external contributors**. A PR from a fork can edit the workflow and ask for our
machine directly, so the rules above don't stop it. Before approving a run, check
the PR for changes under `.github`, to `package.json` scripts and to
dependencies: anything in the PR can run on the machine.

## Set up the machine

1. As an admin, install the tools:

   ```sh
   xcode-select --install
   brew install yarn
   ```

2. Add a separate macOS user without admin rights, and do the rest as that user.
   Don't add personal accounts or files to it. A VM is safer still.
3. In System Settings, stop the machine from sleeping. The user has to stay
   logged in, because the tests open real windows. Switching to another user is
   fine.
4. In the repo's Settings → Actions → Runners → New self-hosted runner, follow
   the download steps for macOS on ARM64. When you get to `config.sh`, add the
   label that the workflow looks for. The runner remembers its `PATH` from this
   step, so check first that `which yarn` finds yarn:

   ```sh
   ./config.sh --url https://github.com/EdgeTX/buddy --token <from that page> \
     --no-default-labels --labels buddy-mac
   ```

5. Instead of `./run.sh`, run it as a service, so it starts when the user logs
   in. Don't use `sudo`:

   ```sh
   ./svc.sh install
   /usr/libexec/PlistBuddy -c "Delete :SessionCreate" "$(cat .service)"
   ./svc.sh start
   ```

   The middle line matters. With `SessionCreate`, the runner gets a session of
   its own, and macOS won't let the app open a window unless this user is the one
   on screen. The desktop tests then fail with a timeout in `firstWindow`.
   `./svc.sh install` puts the setting back, so repeat the line after every
   install.

## Go easy on the internet connection

Each build uploads several hundred megabytes. To slow that down, set how many
parts are uploaded at once in the runner's `.env` file:

```sh
ACTIONS_ARTIFACT_UPLOAD_CONCURRENCY=2
```

The runner only reads the file when it starts, so run `./svc.sh stop` and
`./svc.sh start` afterwards, while no build is running.

## Let the workflow see it

The workflow's own token can't list runners. Create a fine-grained token for this
repo only, with EdgeTX as the resource owner and the repository permission **Administration: read-only**, and save
it as the Actions secret `RUNNER_STATUS_TOKEN`. When it expires, builds go back
to GitHub's Macs, and the `pick-mac` job shows a warning.

## If a Mac build doesn't start

If the machine goes offline just after it was picked, the build waits for it.
Cancel the run and choose **Re-run all jobs**. **Re-run failed jobs** keeps the
same choice of Mac.
