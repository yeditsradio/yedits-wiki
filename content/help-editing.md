---
title: Help:Editing
description: How to write and change pages
color: #111111
cover_text: Help
categories: [Help, Yedits Wiki]
related: [Yedits Wiki:Manual of Style]
aliases: [Help, Editing]
created: 2026-11-21
updated: 2026-12-08
authors: [Eyad]
summary: Templates list
---
Press **Edit** on any page (or **edit** next to a section heading) to open the editor. To start a page, follow a red link, or use **Create a page** in the menu.

**Page types:** a new page starts with a **Page type**: Article, **Comp**, **Editor** or **Era**. Comp, Editor and Era pages come with their quick facts box and sections already laid out, following how [yedits.xyz](https://yedits.xyz) sorts things. A page whose title ends in "era" starts as an Era page. For the words comps and edits use (Rework, Overhaul, Pre-Leak and so on) see [[Help:Glossary]]; link a comp to yedits.xyz with `{{Listen|path}}`.

The editor has a toolbar, a live preview that renders exactly like the published page, and **+ Widget**, which lets you fill in any widget with a form and see it before inserting. Drafts save in your browser as you type. **Show changes** lists what you changed, and the preview warns you about anything that would break the page, like a misspelt widget or missing image.

**Simple editing:** tick **Simple editing** at the left of the toolbar to edit the page as it looks instead of its code. Click any paragraph, heading or list and type into it; press Enter for a new paragraph. Click a banner or widget to change it with its form. Click the title, picture or quick facts box for **Page details**. Anything else (a tab box, a paragraph with widgets in it) opens its text right where it sits. The bar under what you're editing moves it up or down or deletes it, and **Undo** steps back. The editor remembers your choice.

**Changing a widget:** in simple editing, click it. In the code view, put the cursor inside it and press **Edit widget**. Every banner and preset can be reworded this way: its form shows the standard text greyed out, and anything you type replaces it on this page only.

**Saving:** anyone can read, and members of the Yedits Discord can edit. Press the account button (top right) and **Sign in with Discord**, then **Save** in the editor. Your edit goes live for everyone in about a minute and is credited to your Discord name. If someone saved the same page while you were editing, the editor shows both versions so you don't wipe their work. Each page is a Markdown file in `content/`.

## Page header

```
---
title: Graduation era
description: 2007 album cycle
color: #8c3b2a
categories: [Eras]
related: [808s & Heartbreak era]
aliases: [Graduation]
infobox_type: Era
infobox:
  Album: Graduation
  Released: 11 September 2007
dyk: ... that ...?
onthisday: 09-11 | 2007: *Graduation* is released.
---
```

## Links

- `[[Page]]` links to a page; `[[Page|text]]` changes the text.
- `[[Page#Section]]` links to a section.
- A link to a page that doesn't exist shows red and is listed on Special:WantedPages.

## Widgets and templates

Every widget, with its code and a live example, is on [[Special:Templates]]. The editor's **+ Widget** button fills them in for you. A few you'll use a lot:

| Code | Does |
|---|---|
| `{{stub}}` / `{{gigastub}}` | Stub banners |
| `{{yebox|goated}}` | Image banner from a preset in `content/_yeboxes.json` |
| `{{audio|audio/x.mp3|Label}}` | Looping music square for one song. For a theme song picked at random, give a yebox `song=audio/a.mp3, audio/b.mp3`: one is picked on each page load. |
| `{{youtube|URL}}` / `{{tiktok|URL}}` | Video embeds |
| `{{pagelist|Eras|style=cards}}` | Automatic list of a category's pages |
| `{{createbox}}` | Box for starting a new page |

**Make your own:** create a page called `Template:Name`. Its text is the template; `{{{1}}}`, `{{{2}}}` are the values people pass in, `{{{date|fallback}}}` is a named value with a default, and `{{#if:{{{date|}}}|shown if set|shown if not}}` checks one. Add `usage: {{Name|example}}` to the header and the template page shows a live example. See [[Template:Edit credit]].

## Footnotes

Put the source right after the claim: `Released in 2007.<ref>Link to the post or article.</ref>`. The numbered list appears under **References** at the end, or wherever you put `{{reflist}}`.

## Blocks

```
:::timeline
2007 | Graduation comes out
2026 | The era comp drops
:::

:::faq
Question? | Answer.
:::

:::poll Best era?
Graduation
Yeezus
:::

:::poem
Line breaks
are kept
:::

:::random
Shown on some visits
---
Shown on others
:::
```

Poll votes stay on the voter's device until the wiki has accounts.

## Talk pages

Every page has a **Talk** tab for discussing changes. It shows red until someone starts it. Add a `## Heading` per topic and sign with `~~~~`: when you save, it turns into your name and the date.

## Images and galleries

**Uploading:** in the editor, press **Image**, then **Upload images**. PNG, JPG, GIF and WebP up to 3 MB each; they land in `static/images/uploads/`. Every image gets a file page, and all of them are listed on Special:Files.

**Infobox image:** add `image: images/your-file.jpg` to the page header. Without one, the page gets a coloured cover.

**Gallery:** one image per line, then `|` and a caption. Captions can use links and templates. Click any image to open it full size; arrow keys move through the gallery.

```
:::gallery
images/your-file.jpg | Caption with a [[link]]
images/another.png | Another caption
:::
```

A typo in a file name stops the build, so a broken image never goes live.

## Tabs and quote rotators

```
:::tabs
::tab Edits
Anything, including lists and templates.
::tab Comps
More content.
:::

:::quotes
> First quote — who said it
> Second quote — someone else
:::
```

Yebox presets live in `content/_yeboxes.json`; add one there and every page can use it.

## Page history

The **History** tab lists every saved edit to the page: when, who, and the summary. **Recent changes** in the menu does the same for the whole wiki.

{{navbox|Yedits}}
