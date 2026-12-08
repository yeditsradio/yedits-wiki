# Design rules

The wiki's look is **plain editorial/encyclopedia**: serif headings, a calm sans for text, rules and whitespace instead of cards. Any change to the UI, by a person or an AI, follows these rules. They exist because the stock "vibe-coded" look is easy to spot (see the sources at the end).

## Do

- **Fonts:** Source Serif 4 for headings and the wordmark, IBM Plex Sans for body text. Nothing else.
- **Corners:** 4px for buttons, inputs and tiles; 8px for panels and images. Round ends (`99px`) only on category tags, toggles and toasts, never on buttons. Circles only for avatars and dots.
- **Colour:** off-white paper (`#fbfaf7`), near-black ink, warm greys, plus the user's own colours on pages, infoboxes and yeboxes. Placeholder colours are rust `#8c3b2a` and green `#2d5a3d`, never purple or blue. Grey text must stay at 4.5:1 contrast or better. Links are underlined text; the blue accent appears only when a reader turns on coloured links.
- **Sections:** separate with a 1–2px rule and space. Lists are rows with a rule between them. Don't box every section or item in a rounded, tinted card.
- **Quotes and notes:** indent them. No coloured stripe down the left edge.
- **Shadows:** only on things that float over the page (popovers, hover previews, the player dock, dialogs), using `var(--shadow)`.
- **Hover:** underline or a slight colour change. Nothing moves.
- **Copy:** say what a thing is in plain words ("About the wiki", "1 article so far"). Counts must be grammatical.
- **Images:** real images, or flat placeholders that are obviously placeholders.
- **Effects:** page effects (`{{effect|snow}}` and so on) are opt-in per page and never on the main page.
- **Basics:** a favicon, a real 404 page, unique titles and descriptions, `robots.txt`, and a sitemap and canonical links once `SITE_URL` is set. No errors in the browser console. Inputs are 16px on phones so iOS doesn't zoom in.

## Don't (the tells)

These are the patterns creators point to as signs a site was generated:

- purple, indigo or blue gradients, especially on hero sections, buttons and tiles
- gradient text, glowing blobs, particles, glass blur, radial "light" highlights
- an app-icon logo (a letter in a rounded square), or a sans wordmark with one italic serif word
- a centered hero with an icon or a tiny badge above the title, a big shadowed pill search bar and cute copy ("Late to the party?", "Supercharge…", "Build the future", "Unlock your potential", "powerful yet intuitive")
- an italic serif word dropped into a sans headline ("Move with *intention*")
- grids of identical rounded cards with an icon, a bold title and two lines of text
- eyebrows: small labels above a heading ("INTRODUCING", "PORTAL"), and pointless status pills
- coloured left-stripe callouts, or a selected state shown by a border on one side only
- pill-shaped buttons
- a fake window or terminal title bar around content
- pure white backgrounds, grey text on grey, drop shadows on every card
- emoji used as UI icons or as banner pictures; the default sparkle icon; icons from more than one set; checkmark bullet lists
- ten different corner radii and uneven padding
- cards that lift on hover, fade-in on scroll, scroll-jacking, key actions hidden behind hover
- fake social proof, fake stats, gold/silver/bronze decorations on placeholder data
- em dashes and "it's not X, it's Y" in interface text
- a default favicon, console errors, spinners where a skeleton or plain text would do

## Prompting an AI to change the UI

Paste this, or point it at this file:

> Follow DESIGN.md. Keep the plain editorial style: serif headings, IBM Plex Sans text, rules instead of cards, two corner radii (4px, 8px), no gradients, glows, blur, hover movement, eyebrow labels, pill buttons, left-stripe callouts, emoji icons or em dashes. Reuse the existing CSS variables. Before finishing, screenshot the change at 1280px and 375px and check it against the "Don't" list.

Better still, give it a screenshot of the page you want it to look like, and describe what's wrong in specific terms ("the selected tab has an uneven border", "the padding on the left is bigger than the top") rather than "make it look better".

## Sources

The TikTok list videos had the most specific tells (transcribed December 2026):

- @simon.saysai, "15 reasons your app looks vibe coded": https://www.tiktok.com/@simon.saysai/video/7704899182921829650
- @realleotracey, "20 reasons your site looks vibecoded": https://www.tiktok.com/@realleotracey/video/7714426922469543190
- @mattblr, partial borders, eyebrows, margins: https://www.tiktok.com/@mattblr/video/7663488892250656022
- @yatesvids, what to tell Claude before you build (791K views): https://www.tiktok.com/@yatesvids/video/7681435774058777863
- @yatesvids, "my website still looks vibecoded" (site basics): https://www.tiktok.com/@yatesvids/video/7679703833706089735
- @arshan.adili, "remove…" list: https://www.tiktok.com/@arshan.adili/video/7715264030461414670
- @ai.guy.daily0, stop putting everything in cards: https://www.tiktok.com/@ai.guy.daily0/video/7696973535469767958
- @haydenschmitty, five giveaways (favicon, console errors, copy): https://www.tiktok.com/@haydenschmitty/video/7648006471640206605
- @liam.codez, small details (16px inputs, tabular numbers): https://www.tiktok.com/@liam.codez/video/7712959059497930005
- @janustiu, references and a style guide: https://www.tiktok.com/@janustiu/video/7601157173229522184

And seven YouTube videos (auto-captions, December 2026):

- Y Combinator, "Common Mistakes With Vibe Coded Websites": https://www.youtube.com/watch?v=DNSXlBmukck
- DesignCode, "How to Avoid AI Slop in Vibe-Coded Landing Pages": https://www.youtube.com/watch?v=M4DNgmI7MIM
- Memberstack, "How To Vibe Code Beautiful Front Ends: No More AI Slop": https://www.youtube.com/watch?v=XI8JtpWza74
- StartupSep, "How to make sites that don't look vibecoded": https://www.youtube.com/watch?v=cwCcuENDhUI
- The Taste Gap, "Why Every AI Website Looks the Same (and 5 Fixes)": https://www.youtube.com/watch?v=h0MFIFw-NZc
- Nic Conley, "How to Build Beautiful Websites with Claude (That Don't Look AI-Generated)": https://www.youtube.com/watch?v=hrPKtWVE_bo
- Ansub Khan, "6 Signs Your Website Looks AI-Generated (And How to Fix It)": https://www.youtube.com/watch?v=i9KdbKpj4lI
