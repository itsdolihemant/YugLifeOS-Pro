# APK assets

Artwork cut from the two logo images Hemant sent. Nothing in the web app links to this
folder; it exists so the Android build has the pieces ready.

## Launcher icons
Cut from the square logo (the Y mark only, wordmark and tagline removed), on its dark
background, square PNG. Put each in the matching `res/mipmap-<density>/` folder as
`ic_launcher.png`:

| file | Android folder | size |
| --- | --- | --- |
| ic_launcher-mdpi-48.png | res/mipmap-mdpi | 48x48 |
| ic_launcher-hdpi-72.png | res/mipmap-hdpi | 72x72 |
| ic_launcher-xhdpi-96.png | res/mipmap-xhdpi | 96x96 |
| ic_launcher-xxhdpi-144.png | res/mipmap-xxhdpi | 144x144 |
| ic_launcher-xxxhdpi-192.png | res/mipmap-xxxhdpi | 192x192 |
| ic_launcher-playstore-512.png | Play Store listing | 512x512 |

For an adaptive icon (Android 8+), use the same mark on a `#05080f` background layer.

## Splash screen
The portrait loading screen, exactly as he sent it, at two sizes:

- splash-portrait-864x1821.jpg (his original size)
- splash-portrait-1080x2276.jpg (xxhdpi)

Use it as the launch screen image, scaled to fill, no cropping of the mark or the wordmark.
