# Inter, Turkish letters

`InterTurkish.woff2` holds six characters of Inter 4.001 (variable, weight
100–900): Ğ ğ İ Ş ş ₺. Google's `latin` file of Inter has every other letter
Turkish uses (ı ç ö ü included), and its `latin-ext` file, which has these
six, is 85 KB. This one is 3.4 KB, so it can be preloaded on every page.

Made with fontTools from the `latin-ext` file that `next/font` downloads:

    pyftsubset <latin-ext>.woff2 --flavor=woff2 \
      --unicodes=U+011E,U+011F,U+0130,U+015E,U+015F,U+20BA

Inter is licensed under the SIL Open Font License 1.1 (`OFL.txt`); it allows
subsets and has no reserved font name. Do not do the same with Clash Display
(`../clash-display`): its licence forbids changing the files.
