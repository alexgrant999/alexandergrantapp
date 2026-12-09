# DESIGN.md

The design kit for alexandergrant.app. PRODUCT.md says what the site is for and how it talks. This file says what it looks like. Anything not written here is a decision to make deliberately and write back into this file, not a gap for a default to fill.

## Where this kit applies

The homepage (`src/app/page.tsx`), the free site report (`src/app/site-report`, `src/components/site-report`), `/book` (`src/components/booking`), the landing pages (`src/components/landing`) and `/articles` (`src/components/articles`) use the After hours kit below. `/privacy` still uses the earlier paper kit until it is ported. The earlier kit is kept at the end of this file so that page stays documented. Do not mix the two on one page.

## Direction: After hours

The shop is shut, the lights are low, and the work is still getting done. A bakery window at night with the cabinet light left on.

Light carries meaning. Only what is switched on is lit: the ask box, a client's figure, the booking button in the close, and the agents line in the services list. Everything else sits in the dark at full reading contrast. One lit thing per view.

Reference objects: a lit shop window after closing, a cabinet light.

## Colour

Defined once on `:root` in the page's own style block. These names and values are a contract shared by every page on this kit: do not rename them or change a value on one page only. Use the variable, never the literal.

| Token | Value | Use |
|---|---|---|
| `--night` | `oklch(16.5% .014 55)` | Page background. Warm brown-black, never neutral black. |
| `--night-2` | `oklch(20% .017 58)` | Lifted sections: the site report line. |
| `--field` | `oklch(21.5% .02 65)` | Inside the ask field. |
| `--line` | `oklch(34% .02 62)` | Rules between rows, the disabled button. |
| `--cream` | `oklch(93% .02 82)` | Text, headings, outline buttons. |
| `--dim` | `oklch(77% .028 75)` | Secondary text: labels, captions, "for" columns, notes. |
| `--faint` | `oklch(66% .03 70)` | Placeholders only. |
| `--lamp` | `oklch(86% .115 80)` | Lit things: the booking button, figures in tables, the ask field border, focus rings, links that are switched on. |
| `--lamp-core` | `oklch(94% .06 86)` | The hottest point: sign figures, hover on lit buttons, the lit offer heading. |
| `--bloom` | `oklch(75% .15 62)` | The glow around lit things. Only ever as a shadow or a soft radial light, never as a fill or text colour. |

Other shared tokens: `--gutter: clamp(20px, 4vw, 64px)`, `--display: 'Imbue', 'Didot', serif`, `--sans: 'Commissioner', 'Helvetica Neue', sans-serif`, `--ease: cubic-bezier(.22, 1, .36, 1)`.

Measured contrast on `--night`: cream 15.7, dim 9.3, faint 6.2, lamp 12.5. Night on lamp 12.5. Dim on `--line` 5.7. Over the hero photo, text was measured against the brightest pixel behind it; nothing is under 6.6.

Light comes from radial glows and box shadows in `--bloom`. A warm radial pool at the top of a lifted section is allowed. No gradient on a surface otherwise, and never gradient text.

## Type

Two families, loaded from Google Fonts in `src/app/layout.tsx`.

- **Imbue** (display): headings, client figures, figures in tables, quotations, the wordmark. Weight 500 for headings, 400 for figures and quotes, 600 for the wordmark. Optical size follows the font size.
- **Commissioner** (sans): body, labels, navigation, form controls, buttons. Weight 400 and 700 only. No italics: it has no italic files and the browser would fake them.

Nothing on the page is smaller than 1.0625rem (17px).

| Step | Size | Where |
|---|---|---|
| small | 1.0625rem | captions, labels, notes, nav, footer, buttons |
| body | 1.125rem / 1.62 | paragraphs, form fields, replies |
| lead | clamp(1.125rem, 1.35vw, 1.25rem) | hero lead, contact copy (1.25rem) |
| h3 | clamp(1.5rem, 2.4vw, 2.25rem) | story headings, offers, builds |
| h2 | clamp(2.25rem, 4.4vw, 4.25rem) | section headings |
| h1 | clamp(3rem, 6.2vw, 6.25rem), 2.6rem floor on phones | the one H1 |
| close | clamp(3.25rem, 8vw, 8rem) | "Tell me about your business." only |
| sign | clamp(5.5rem, 24vw, 22rem) | a client's headline figure |

Headings: line-height .92 to 1.1, `text-wrap: balance`. Figures: `font-variant-numeric: lining-nums tabular-nums`.

## Space and shape

- Page width `min(1440px, 100%)` with `--gutter` each side.
- Section padding varies on purpose: the client signs are the most generous, `clamp(96px, 12vw, 190px)`; the builds index and services are tighter. Equal padding everywhere is the tell of an averaged layout.
- Lists are separated by rules, not gaps or cards.
- Radius: 2px on buttons, 3px on the ask field. 0 everywhere else. No cards, no pills.
- Shadows: none for elevation. The only shadows are glows on lit things.
- Icons: none. Controls are worded ("Play", "Pause", "Ask").

## Components

- **Header**: over the hero, wordmark left, three section links in dim, "Book a call" in lamp, underlined. On phones the section links go.
- **Hero**: the bakery window photo (`band`), graded warm and masked so only the cabinet stays lit, with a warm light over it. The H1 is a feeling, not a list of services ("Lock up and go home. The work carries on."). Then the lead, the ask box, a quiet outline "Book a 15 minute call" and an underlined "Or send me a message". The photo layer keeps one screen's height so a long conversation grows the hero without moving the window.
- **Ask box**: one lit field. Bold label above ("What do you sell, and what isn't working?", then "Write back"), the field with a lamp border and a bloom glow, the Ask button inside it on the right. The button is lamp when there is something to send and goes to `--line` with dim text while the box is empty or writing back (the `aria-disabled` pattern, so focus is never lost). The note under it says who answers and that questions are saved. Each question sits above its reply in dim; the reply is body text, each word arriving lamp-core and cooling to cream. Replies are plain text, never parsed or linked. Errors show the server's sentence plus one booking link. No bubbles, avatars, typing dots or icons.
- **Client sign**: one figure or one word ("+69%", "Full") in Imbue 400, lamp-core, glowing, with a bold label beside or under it. One per client, and the loudest thing in its view. On the homepage it is the only number a client gets: the story under it is two short paragraphs about how it felt before and after, then the client's own words set large. No figures tables or feature lists there.
- **Figures table**: label left in dim, figure right in Imbue lamp, unlit. Opens with a lamp rule, `--line` between rows. Used on the booking pages, not on the homepage.
- **Screen video**: 16 by 10, muted, loop, plays only while 40% in view, never under reduced motion. A worded Play or Pause button in the corner on `--night` with a cream border, 44px tall.
- **Builds index**: name (link, new tab) and site in the left column, one sentence on the right. No figures. Ruled rows.
- **Offers**: ruled list, name left in Imbue, description right in dim. The agents line is the lit one: lamp-core heading with a soft glow, cream description.
- **Landing pages** (`src/components/landing`): the same gut level rule as the homepage. The H1 keeps the words people search for, the lead says how it feels today. Each proof is a screenshot, the client's name, one lit sign (a figure or a word), two sentences and the client's words where there are any. No figures tables. Lists stay to five lines or fewer. A proof with nothing public to show (Alex's own back office holds client data) drops the screenshot and the link, and its sign stands larger in the screenshot's column; put it after a proof with a screenshot so two signs never share a view. Questions people search for (cost, timing, moving over) go in a question section: the heading across the top at the proof heading size, then ruled rows with the question in Imbue on the left and the answer open on the right, no accordions. Its rows are also published as FAQPage structured data. It sits between two plain sections, so it differs from both in headline size and density. The markup lives in `LandingView.tsx`, which the page editor draws too; the styles are in `landing-styles.ts`.
  - **Marks in rich text** (the lead, paragraphs, list lines, the text of a step, an answer, a proof's summary): bold is Commissioner 700. Commissioner has no italic and a faked one is banned, so emphasis is set upright in Imbue, as quotations are, at 1.28em and its text optical size (opsz 10) so its x-height meets Commissioner's. A link keeps the text's own colour, underlined 1px at a 5px offset with the 12px tap padding; a link to another site opens in a new tab and says so to screen readers. Nothing else in a field is markup.
  - **Section picture**: any section can carry one picture under its text, graded into the dark like the client screens (brightness .86, saturate .92), the full width of the text column, before the section's article link. Under a question section it lines up with the answers. Use it for a screen that proves the section's point, not for decoration.
- **Site report line**: on `--night-2`, one large sentence whose second half is the link, underlined in lamp.
- **Close**: the largest heading on the page, the photo of Alex graded warm, the copy, the one lamp button ("Book a 15 minute call") with a bloom, the email, then the WhatsApp form with underlined fields and an outline button.
- **Booking pages** (`/book`, thanks, manage, and the flow embedded in landing pages; `src/components/booking/BookingStyles.tsx`): a ruled folio under a faint lamp rule, then the heading and what has been chosen on the left, the one decision on the right. In the calendar, open days and times are quiet outlined buttons (cream border at 55%), dates and times in Imbue; closed days sit in dim with no box; today is a short rule above its number, never a dot. The chosen day is the lit thing: lamp fill, night text, bloom. Fields are underlined in dim; the one being typed in gets a 2px lamp underline and a soft glow beneath it. An invalid field gets a cream double rule and a bold cream message under it. The summary of choices is a figures table (lamp values, unlit; cream in the left column, where it is context). A booked time is the one lit sign on its screen, and any button beside it goes to the outline. The lamp button is the main action ("Book Monday at 10:00 am", "Move to ..."); cancelling is always the outline button, never lit. A confirmation after a move or cancel is one line of Imbue, no box.
- **Links**: underlined, 1px, offset 5 to 6px. Set `text-decoration: underline` explicitly: Tailwind's base layer removes it. Links inside a sentence get `padding-block: 12px` so they are 44px to tap without changing the line height.
- **Buttons**: the lamp button (one per page, in the close), the quiet outline button (cream border at 70%), and the textlink. All at least 44px tall, the main ones 52 to 56px.

## What is allowed to be loud

A client's sign figure, and the ask field while it is lit. Headlines are the next step down. If two lit things compete in one view, one of them is wrong.

## Rhythm

Consecutive sections differ in at least two of density, column count, background and headline size. Hero (photo, full screen), signs (airy, huge figures), builds (ruled two-column index), services (two columns, sticky heading), site report (lifted background, one sentence), close (largest heading, two columns).

## Motion

One arrival, then only what the reader does.

- On arrival the lights come up once: a night layer over the hero fades out over 2.8s, the photo settles from a slight zoom over 22s, and the ask field's glow comes on at 1.1s.
- Client signs warm from dark to lit as they scroll into view, through native `animation-timeline: view()` behind `@supports`.
- Each word of a reply arrives warm and cools to cream over 1.4s.
- Product videos play while on screen.
- Hover and focus transitions at .3 to .5s.
- Under `prefers-reduced-motion: reduce` none of it runs: no arrival, no warming, no cooling words, no autoplay, no smooth scroll.

No fade-up or stagger on sections, no parallax, nothing on a timer.

## Accessibility floors

Text contrast 4.5 to 1 measured against the real background, including over the photo. UI marks 3 to 1. Nothing under 17px. Every tap target at least 44px. One H1. Status that changes after an action sits in `aria-live`. Works from 320 to 1920 wide with no sideways scroll.

## Banned

Named so they cannot be averaged back in.

- Developer and hacker styling: monospace, terminal windows, green on black, status dots, version tags, neon grids, code-like labels.
- A record dressed up as a live feed: no "live", no pulsing, no ticking clocks.
- Purple or blue gradients, any gradient on a surface beyond the lamp glows above, gradient text.
- Inter, Geist, system fonts, or any third family.
- A centered hero with two buttons. A three-column grid of equal cards, with or without icons. Rounded cards with soft shadows. Glass panels.
- Coloured eyebrow labels above headlines. All-caps labels.
- Lucide, Heroicons, emoji, or any icon as decoration.
- Fade-up or stagger animations on page load.
- Copy words: seamless, unlock, elevate, empower, leverage, streamline, journey, transform. Em dashes and en dashes anywhere.
- Navy and white consultant templates.

## The tells pass

Before any page ships, review it as a senior designer hunting for AI tells. List every spot that looks templated, rank by how obvious it is, fix the top five, leave anything intentional alone. Then check it against the rhythm rule and the loud rule. Screenshot at 1440 and 390 wide and look at both.

## Earlier kit (paper)

Still used by `/privacy` until it is ported, which defines the tokens in its own style block. The four landing pages (`src/components/landing/LandingPage.tsx`) and `/articles` with its articles (`src/components/articles/ArticleShell.tsx`) moved to After hours on 2026-12-06; each restates the After hours tokens in its own style block, scoped to `.lp` and `.art`. `/book` and the pages built on `BookingShell` (thanks, manage, move, cancel) moved to After hours on 2026-12-06; `src/components/booking/BookingStyles.tsx` now holds the After hours tokens.

Direction: an account book kept by a careful shopkeeper. Ruled lines, tabular figures, paper, ink, one red rule reserved for money.

| Token | Value | Use |
|---|---|---|
| `--paper` | `#f3f0e8` | Page background. Matches the background baked into the product videos. |
| `--ink` | `oklch(23% .02 155)` | Text, hard rules, footer background. |
| `--muted` | `oklch(45% .02 150)` | Secondary text. |
| `--green` | `oklch(38% .075 160)` | Links, the button, focus rings. The only interactive colour. |
| `--green-deep` | `oklch(31% .06 160)` | Dark section background. |
| `--red` | `oklch(52% .17 27)` | The double rule beside a figure. Nothing else. |
| `--rule` | `oklch(80% .045 235)` | Ledger row lines. |
| `--line` | `oklch(86% .015 120)` | Soft dividers. |

Type: Besley (headings, figures, quotes; 600, 700 for the H1, italic 400 for captions) and Libre Franklin (body and controls; 400 and 600). Both stay loaded in `src/app/layout.tsx`. Buttons are green with paper text, 2px radius. Ledgers are tables: label left in muted sans, figure right in Besley with a red double rule, closing with a double ink rule. Inputs are underlined only. No icons, no cards, no shadows.

**Editor chrome (blue pencil)**: the page editor at /edit draws its tools over the page in cool graphite surfaces (#13131a, #16161f, #1e1e2e, the dashboard's) with marks in the paper kit's blue `oklch(80% .045 235)`, which never appears on the page, so nothing can be mistaken for content. Commissioner only. Icons allowed in the chrome, each with an aria-label. 3px radius; hard shadows only on floating panels. One loud element: Publish. Measured contrast: text 14.7, secondary 10.9, pencil 9.7, warn 6.2.
