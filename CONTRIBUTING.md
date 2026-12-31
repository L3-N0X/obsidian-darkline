# Contributing

Thank you for helping. Reports, ideas and pull requests are all welcome.

## Report a bug

[Open an issue](https://github.com/L3-N0X/obsidian-darkline/issues/new) with:

- what you did, what happened, and what you expected instead,
- the versions of Obsidian (_Settings → General_) and of the plugin,
- the device and its system, and the pen if it is about writing,
- the PDF, if it can be shared. Issues are public, so please no private ones; often a single page is enough.

If it is about more than Obsidian, see whether [Darkline](https://github.com/anomalyco/darkline) itself does the same.
Then it is better reported there.

## Change something

[Development](README.md#development) in the README says how to set everything up and where things are. In short:

```sh
just setup      # once
just dev        # opens the test vault and rebuilds at every change
just check      # what CI checks, in seconds; also runs before each push
just test-app   # the built plugin in hidden Obsidians
```

- **Pull requests**: `main` takes nothing else. For anything larger, please open an issue first.
- **Darkline and Rune**: `darkline/` and `rune/` are clones with our patches, and git ignores them. Run `just patches`
  after a change there, or it is not in your commit. What isn't special to Obsidian is better sent to
  [Darkline](https://github.com/anomalyco/darkline) or [Rune](https://github.com/anomalyco/rune): each patch has to be
  carried along with every new version.
- **The pen**: try changes with a real one on a device. Made-up events miss what browsers do with real ones. If you have
  none, say so in the pull request.
- **Your notes**: only build and test in the vaults the commands above make, never in your own.

Your contribution is under the [MIT licence](LICENSE), like the rest of the plugin.
