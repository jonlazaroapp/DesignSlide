# DesignSlide branding

Everything that makes DesignSlide look and sound like itself, in one place. Start with
[`designslide-brand-sheet.png`](designslide-brand-sheet.png) for a one-page overview.
[`designslide-brand-kit.zip`](designslide-brand-kit.zip) holds the whole kit in one file (everything below but `source/`
and `support/`).

![DesignSlide brand sheet](designslide-brand-sheet.png)

## What's in this folder

| Folder | What it holds |
| --- | --- |
| [`logo/`](logo) | The logo and the fish mark as SVG (scales to any size), with PNG copies in [`logo/png/`](logo/png) on a transparent background. The letters are outlines, so no font is needed to open them. |
| [`app-icons/`](app-icons) | The app's icons as used on phones, browsers and the installed app (192, 512, maskable 512, Apple touch). |
| [`social/`](social) | A profile picture (1080×1080), an X header (1500×500), a Facebook cover (1640×624) and the link preview picture (1200×630) the website shows when its link is shared. |
| [`colors/`](colors) | The palette as a picture, as CSS variables and as JSON. |
| [`fonts/`](fonts) | Archivo Black, the logo and headline font, with its licence (SIL Open Font License). |
| [`support/`](support) | The "buy me a coffee" InstaPay QR card. |
| [`source/`](source) | The scripts that made the logo files and pictures, to make them again after a change. |

## The logo

The mark is the **ichthys**, the fish early Christians drew as a sign of faith. Its eye is shaped like
a play button. The name is set in **Archivo Black**.

| File | Use it on |
| --- | --- |
| `designslide-logo-for-dark-backgrounds` | Navy or dark photos: gold fish, white name. The first choice. |
| `designslide-logo-for-light-backgrounds` | White, linen or light photos: gold fish, navy name. |
| `designslide-logo-navy` / `designslide-logo-white` | One colour only, such as a stamp, embroidery or a busy photo. |
| `designslide-logo-stacked-…` | Square spaces: the fish above the name. |
| `designslide-mark-gold` / `-navy` / `-white` | The fish alone, when the name is nearby or space is small. |
| `designslide-app-icon` | The gold fish on a navy rounded square: app stores, favicons, profile pictures. |

[`logo/previews/`](logo/previews) shows the two main logos on their own navy and linen backgrounds, for pages that are
white or dark whatever the logo needs, such as this README on GitHub.

- **Clear space:** keep empty space around the logo at least as tall as the fish's tail.
- **Smallest size:** about 24 px tall on screens (the fish alone: 16 px), 8 mm in print.
- **Don't** stretch it, rotate it, recolour the fish (it is gold, navy or white), add shadows or outlines, put it on a
  busy part of a photo, or set the name in another font.
- The fish's eye is a cut-out, so the background shows through it.

## Colour

![DesignSlide colours](colors/palette.png)

| Name | Hex | Use |
| --- | --- | --- |
| Night navy | `#121226` | Backgrounds, the app bar, text on gold |
| Glory gold | `#f2b33d` | The logo, main buttons, highlights |
| Royal violet | `#a49cff` | Links and accents on dark |
| Deep royal | `#3b2bd9` | Links and accents on light |
| Glow violet | `#5b46e6` | The soft glow in backgrounds |
| Ember | `#ff6b4a` | Rare warm accents |
| Linen | `#efe9de` | Light backgrounds |
| Mist | `#eeedf6` | Text on navy |
| Slate | `#a4a3bb` | Quiet text on navy |

Navy and gold lead; violet supports; ember is rare. The signature background is night navy with a gold glow at the top
left, a violet glow at the bottom right and a fine grain, as in the app and on the coffee card
(`--ds-background` in [`colors/colors.css`](colors/colors.css)).

## Type

- **Archivo Black** for the logo and panel headlines only. It is not the default for slides.
- **Inter** for everything else: buttons, menus and body text. Both are free (SIL Open Font License); Inter comes
  from [Google Fonts](https://fonts.google.com/specimen/Inter).
- Write in sentence case: "Share a verse", not "Share A Verse".

## Voice

- Warm, plain and humble, like a friend in ministry. Short sentences, everyday words.
- Say **Message**, never "sermon".
- Invite, never pressure. Support is "only if you feel led to"; it's never expected.
- Name: **DesignSlide**, one word, capital D and S.
- Tagline: **Bible passage in, beautiful slides out.**
- Purpose: DesignSlide exists to make sharing the gospel easier.
- Made by Jon Lazaro.

## Making the files again

The logo SVGs come from [`source/make_logos.py`](source/make_logos.py) (needs `fonttools`), and the PNGs, social
pictures, palette and brand sheet from [`source/render_pictures.js`](source/render_pictures.js) (needs Playwright):

```bash
python3 source/make_logos.py fonts/ArchivoBlack-Regular.ttf logo
```

```bash
node source/render_pictures.js . fonts/ArchivoBlack-Regular.ttf
```

After changing any file, make the zip again from this folder:

```bash
zip -qr -X designslide-brand-kit.zip README.md designslide-brand-sheet.png logo app-icons social colors fonts
```
