# YugLife OS Pro, Android shell

The APK is a WebView shell around the web app. The web app is not committed here:
`tools/sync_web.py` copies it from the live site into `app/src/main/assets/www` at build
time, so the APK always carries the same build that is live.

- Display name: YugLife OS Pro
- Package: in.yugtools.yuglifepro
- Signing: the keystore arrives as the repository secret `YG_KEYSTORE_B64`, decoded at build
  time. Every future update must be signed with the same keystore, so keep a copy of it.
- Build: the `Build the YugLife OS Pro APK` workflow, which leaves the APK as an artifact.
