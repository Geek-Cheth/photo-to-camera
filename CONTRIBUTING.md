# Contributing

Use a feature branch from public main. Describe the change, its impact on site permissions or data handling, and how you tested it. Contributions are submitted under GPL-3.0-only. Include only code and artwork you have permission to distribute under those terms.

## Run locally

Use Node.js 22 or newer. Run `npm ci` and `npx playwright install chromium --no-shell`. On Linux, install missing browser dependencies with `npx playwright install-deps chromium`. Load the `extension` directory unpacked to try the extension. Reload it and any test pages after edits.

- Run `npm test` and `npm run build` before submitting. Test both themes, image replacement and permission denial after UI changes.
- Tests and screenshot generation use a disposable extension copy with the fixture host pre-granted. The popup test records the permission removal call because Chrome cannot remove a required fixture grant. The shipping manifest never includes that grant. Test Chrome's own permission prompt manually using the [review checklist](store/README.md).
- Run `node scripts/icons.js` for toolbar icons, `node scripts/artwork.js` for listing graphics and `node scripts/screenshots.js` for store screenshots. Inspect generated images before committing.
- Keep the extension free of runtime dependencies, remote code and tracking. Use synthetic test images. Keep secrets, user profiles, private URLs and recordings out of commits and reports.

Use [private reporting](SECURITY.md) for security concerns. For other bugs, [open an issue](https://github.com/Geek-Cheth/photo-to-camera/issues) with a minimal reproduction.
