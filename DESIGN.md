# Design rules

The wiki's look is **plain editorial/encyclopedia**: serif headings, a calm sans for text, rules and whitespace instead of cards. Any change to the UI, by a person or an AI, follows these rules. They exist because the stock "vibe-coded" look is easy to spot (see the sources at the end).

## Do

- **Fonts:** Source Serif 4 for headings and the wordmark, IBM Plex Sans for body text. Nothing else.
- **Corners:** 4px for small things (chips, tiles, inputs), 8px for panels and images. Round pills (`99px`) only for small chips and buttons. Circles only for avatars and dots.
- **Colour:** black, white and greys, plus the user's own colours on pages, infoboxes and yeboxes. Links are underlined text; the blue accent appears only when a reader turns on coloured links.
- **Sections:** separate with a 1–2px rule and space. Don't box every section in a rounded, tinted card.
- **Shadows:** only on things that float over the page (popovers, hover previews, the player dock, dialogs), using `var(--shadow)`.
- **Hover:** underline or a slight colour change. Nothing moves.
- **Copy:** say what a thing is in plain words ("About the wiki", "1 article so far"). Counts must be grammatical.
- **Images:** real images, or flat placeholders that are obviously placeholders.
- **Effects:** page effects (`{{effect|snow}}` and so on) are opt-in per page and never on the main page.

## Don't (the tells)

These are the patterns creators point to as signs a site was generated:

- purple, indigo or blue gradients, especially on hero sections, buttons and tiles
- gradient text, glowing blobs, particles, glass blur, radial "light" highlights
- an app-icon logo (a letter in a rounded square), or a sans wordmark with one italic serif word
- a centered hero with an icon above the title, a big shadowed pill search bar and cute copy ("Late to the party?", "Supercharge…", "Build the future")
- grids of identical rounded cards with an icon, a bold title and two lines of text
- ALL-CAPS letter-spaced eyebrow labels and pointless status pills
- emoji used as UI icons; the default sparkle icon
- ten different corner radii and uneven padding
- cards that lift on hover, fade-in on scroll, scroll-jacking, key actions hidden behind hover
- fake social proof, fake stats, gold/silver/bronze decorations on placeholder data

## Prompting an AI to change the UI

Paste this, or point it at this file:

> Follow DESIGN.md. Keep the plain editorial style: serif headings, IBM Plex Sans text, rules instead of cards, two corner radii (4px, 8px), no gradients, glows, blur, hover movement or all-caps labels. Reuse the existing CSS variables. Before finishing, screenshot the change at 1280px and 375px and check it against the "Don't" list.

Better still, give it a screenshot of the page you want it to look like, and describe what's wrong in specific terms ("the selected tab has an uneven border", "the padding on the left is bigger than the top") rather than "make it look better".

## Sources

From seven YouTube videos on vibe-coded sites (auto-captions, December 2026):

- Y Combinator, "Common Mistakes With Vibe Coded Websites": https://www.youtube.com/watch?v=DNSXlBmukck
- DesignCode, "How to Avoid AI Slop in Vibe-Coded Landing Pages": https://www.youtube.com/watch?v=M4DNgmI7MIM
- Memberstack, "How To Vibe Code Beautiful Front Ends: No More AI Slop": https://www.youtube.com/watch?v=XI8JtpWza74
- StartupSep, "How to make sites that don't look vibecoded": https://www.youtube.com/watch?v=cwCcuENDhUI
- The Taste Gap, "Why Every AI Website Looks the Same (and 5 Fixes)": https://www.youtube.com/watch?v=h0MFIFw-NZc
- Nic Conley, "How to Build Beautiful Websites with Claude (That Don't Look AI-Generated)": https://www.youtube.com/watch?v=hrPKtWVE_bo
- Ansub Khan, "6 Signs Your Website Looks AI-Generated (And How to Fix It)": https://www.youtube.com/watch?v=i9KdbKpj4lI
