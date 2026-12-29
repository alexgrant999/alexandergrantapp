import { createElement } from 'react'

// The After hours kit (DESIGN.md), scoped to this page so it holds without the homepage's styles.
// The booking flow at the foot is the lit thing; the rest sits in the dark at full reading contrast.
export const LANDING_STYLES = `
  :root:has(.lp), .lp {
    --night: oklch(16.5% .014 55);
    --night-2: oklch(20% .017 58);
    --field: oklch(21.5% .02 65);
    --line: oklch(34% .02 62);
    --cream: oklch(93% .02 82);
    --dim: oklch(77% .028 75);
    --faint: oklch(66% .03 70);
    --lamp: oklch(86% .115 80);
    --lamp-core: oklch(94% .06 86);
    --bloom: oklch(75% .15 62);
    --gutter: clamp(20px, 4vw, 64px);
    --display: 'Imbue', 'Didot', serif;
    --sans: 'Commissioner', 'Helvetica Neue', sans-serif;
    --ease: cubic-bezier(.22, 1, .36, 1);
  }
  html:has(.lp) { background: var(--night); color-scheme: dark; }
  .lp { position: relative; isolation: isolate; overflow-x: clip; display: flex; flex-direction: column; min-height: 100svh; background: var(--night); color: var(--cream); font: 400 1.125rem/1.62 var(--sans); -webkit-font-smoothing: antialiased; }
  /* Film grain over everything, very faint. */
  .lp::after { content: ''; position: absolute; inset: 0; z-index: 50; pointer-events: none; opacity: .07; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
  .lp ::selection { background: var(--lamp); color: var(--night); }
  .lp :where(a) { color: inherit; }
  .lp :focus-visible { outline: 2px solid var(--lamp); outline-offset: 4px; }
  .lp [tabindex="-1"]:focus { outline: none; }
  .lp .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
  .lp-wrap { width: min(1440px, 100%); margin: 0 auto; padding: 0 var(--gutter); }
  .lp a.lp-skip { position: absolute; left: var(--gutter); top: -80px; z-index: 60; padding: 12px 18px; background: var(--lamp); color: var(--night); font-weight: 700; text-decoration: none; }
  .lp a.lp-skip:focus { top: 12px; }
  :is(.lp-h1, .lp-h2, .lp-proof-name) { margin: 0; font-family: var(--display); font-weight: 500; letter-spacing: -.005em; text-wrap: balance; }

  .lp-head-in { display: flex; align-items: center; gap: clamp(20px, 2.6vw, 40px); height: 88px; }
  .lp a.lp-mark { display: inline-flex; align-items: center; min-height: 44px; margin-right: auto; font: 600 1.75rem/1 var(--display); text-decoration: none; }
  .lp a.lp-call { white-space: nowrap; display: inline-flex; align-items: center; min-height: 44px; font-size: 1.0625rem; font-weight: 700; color: var(--lamp); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 6px; }
  .lp a.lp-call-wa { color: var(--cream); }

  .lp-main { flex: 1; }
  .lp-folio { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 24px; margin: 0; padding-top: 12px; border-top: 1px solid var(--line); color: var(--dim); font-size: 1.0625rem; line-height: 1.45; }
  .lp-folio span:first-child { color: var(--cream); }

  .lp-textlink { display: inline-flex; align-items: center; min-height: 44px; font-weight: 700; font-size: 1.0625rem; text-decoration: underline; text-underline-offset: 6px; text-decoration-thickness: 1px; }
  .lp-textlink:hover { text-decoration-thickness: 2px; }

  /* Wide screens: the headline across the top, then the promise and the two ways in stepped onto the body column below. */
  .lp-hero { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); grid-template-rows: auto auto 1fr; grid-template-areas: "h1 h1" "video lead" "video actions"; gap: 0 clamp(40px, 7vw, 120px); padding: clamp(48px, 7vw, 112px) 0 clamp(72px, 9vw, 136px); }
  .lp-hero .lp-h1 { grid-area: h1; }
  .lp-hero .lp-lead { grid-area: lead; margin-top: clamp(24px, 3vw, 40px); }
  .lp-hero .lp-actions { grid-area: actions; align-self: start; }
  /* The presenter takes the empty column beside the promise, with the captions under the picture. Two lines are always held for them, so nothing below moves. */
  .lp-video { grid-area: video; align-self: start; margin-top: clamp(24px, 3vw, 40px); }
  .lp-video-frame { position: relative; aspect-ratio: 16 / 9; background: var(--night-2); }
  .lp-video video { display: block; width: 100%; height: 100%; object-fit: cover; }
  .lp-video-caption { min-height: 2.9em; margin: 12px 0 0; font-size: 1.125rem; line-height: 1.45; text-wrap: balance; }
  .lp-video-tag { position: absolute; top: 10px; left: 10px; padding: 4px 10px; background: oklch(16.5% .014 55 / .82); color: var(--cream); font-size: .875rem; line-height: 1.4; pointer-events: none; }
  .lp-video-play { position: absolute; inset: 0; display: flex; align-items: flex-start; justify-content: flex-end; width: 100%; padding: 10px; border: 0; background: none; cursor: pointer; }
  .lp-video-play span { display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; border: 1px solid oklch(93% .02 82 / .7); border-radius: 2px; background: oklch(16.5% .014 55 / .82); color: var(--cream); font: 700 1.0625rem/1 var(--sans); transition: border-color .3s, background .3s; }
  .lp-video-play:hover span { border-color: var(--cream); background: var(--night); }
  .lp-h1 { max-width: 12.5em; font-size: clamp(2.75rem, 5.1vw, 5.1rem); line-height: .98; }
  .lp-lead { margin: 22px 0 0; max-width: 40ch; font-size: clamp(1.25rem, 1.6vw, 1.5rem); line-height: 1.5; text-wrap: pretty; }
  .lp-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 24px; margin-top: 30px; }
  .lp-actions .lp-textlink { font-weight: 400; }
  .lp a.lp-lit { display: inline-flex; align-items: center; justify-content: center; min-height: 56px; padding: 0 28px; border-radius: 2px; background: var(--lamp); color: var(--night); font-weight: 700; font-size: 1.125rem; text-decoration: none; box-shadow: 0 0 40px -6px oklch(75% .15 62 / .55); transition: background .3s, box-shadow .3s; }
  .lp a.lp-lit:hover { background: var(--lamp-core); box-shadow: 0 0 56px -4px oklch(75% .15 62 / .7); }

  /* The first job box, lifted off the hero so it reads as its own step. */
  .lp-first { padding: clamp(56px, 7vw, 104px) 0; background: var(--night-2); }

  /* Plain sections read as one ruled list: question on the left, answer on the right. */
  .lp-sec-in { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 18px clamp(40px, 7vw, 120px); padding: clamp(36px, 4.4vw, 60px) 0; border-top: 1px solid var(--line); }
  .lp-main > .lp-wrap + .lp-sec .lp-sec-in { border-top-color: oklch(86% .115 80 / .45); }
  :is(.lp-first, .lp-proof-sec) + .lp-sec .lp-sec-in { border-top: 0; padding-top: clamp(64px, 8vw, 112px); }
  .lp-sec:has(+ .lp-proof-sec) .lp-sec-in, .lp-sec:has(+ .lp-book) .lp-sec-in { padding-bottom: clamp(64px, 8vw, 112px); }
  .lp-h2 { max-width: 14ch; font-size: clamp(1.875rem, 2.8vw, 2.75rem); line-height: 1.04; }
  .lp-body > p { margin: 0; max-width: 60ch; text-wrap: pretty; }
  .lp-body > p + p { margin-top: 14px; }
  .lp-bullets, .lp-steps { list-style: none; margin: 0; padding: 0; }
  .lp-body > p + :is(.lp-bullets, .lp-steps) { margin-top: 22px; border-top: 1px solid var(--line); }
  .lp-bullets li { max-width: 60ch; padding: 14px 0; border-bottom: 1px solid var(--line); }
  .lp-bullets li:last-child { border-bottom: 0; padding-bottom: 0; }
  .lp-bullets:first-child li:first-child { padding-top: 4px; }
  /* A job that starts a plan: the whole row is the target, with the action named at the end of it. */
  .lp-bullets li:has(> .lp-job) { padding: 0; }
  .lp a.lp-job { display: flex; align-items: center; justify-content: space-between; gap: 12px 20px; min-height: 56px; padding: 14px 0; line-height: 1.45; text-decoration: none; }
  .lp-job-go { flex: none; font-weight: 700; font-size: 1.0625rem; color: var(--lamp); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 6px; }
  .lp a.lp-job:hover .lp-job-go { text-decoration-thickness: 2px; }
  .lp-steps { counter-reset: step; }
  .lp-steps li { display: grid; grid-template-columns: 2rem minmax(0, 1fr); gap: 0 16px; max-width: 60ch; padding: 20px 0; border-bottom: 1px solid var(--line); }
  .lp-steps li:last-child { border-bottom: 0; padding-bottom: 0; }
  .lp-steps:first-child li:first-child { padding-top: 4px; }
  .lp-steps li::before { counter-increment: step; content: counter(step); font: 400 1.75rem/1.1 var(--display); color: var(--dim); font-variant-numeric: lining-nums tabular-nums; }
  .lp-steps li > span { color: var(--dim); }
  .lp-body > .lp-more { margin: 18px 0 0; }
  .lp-steps b { display: block; margin-bottom: 4px; font: 500 1.5rem/1.15 var(--display); color: var(--cream); }

  /* The clients, lifted under a pool of lamplight: the screen large, the figures beside it. */
  .lp-proof-sec { padding: clamp(80px, 10vw, 150px) 0 clamp(88px, 11vw, 160px); background: radial-gradient(ellipse 56% 380px at 50% 0, oklch(75% .15 62 / .11), transparent 100%), var(--night-2); }
  .lp-proof-sec .lp-h2 { max-width: 16ch; font-size: clamp(2.25rem, 4.4vw, 4.25rem); line-height: 1.02; }
  .lp-proofs { display: grid; gap: clamp(72px, 9vw, 140px); margin-top: clamp(40px, 5vw, 72px); }
  .lp-proof { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); grid-template-rows: repeat(5, auto) 1fr; gap: 0 clamp(32px, 5vw, 96px); align-items: start; }
  .lp-proof-img { grid-column: 1; grid-row: 1 / -1; display: block; width: 100%; height: auto; background: var(--night); filter: brightness(.86) saturate(.92); }
  .lp-proof > :not(.lp-proof-img) { grid-column: 2; }
  .lp-proof-name { font-size: clamp(2rem, 3vw, 2.75rem); line-height: 1.04; }
  .lp-sign { margin: clamp(24px, 3vw, 40px) 0 0; }
  .lp-sign-fig { display: block; font: 400 clamp(5rem, 10vw, 9.5rem)/.8 var(--display); letter-spacing: -.02em; font-variant-numeric: lining-nums; color: var(--lamp-core); text-shadow: 0 0 .03em oklch(90% .1 82 / .85), 0 0 .14em oklch(75% .15 62 / .55), 0 0 .42em oklch(75% .15 62 / .32); }
  .lp-sign-label { display: block; margin-top: 18px; max-width: 22ch; font-weight: 700; font-size: 1.25rem; line-height: 1.35; text-wrap: balance; }
  .lp-proof-summary { margin: 28px 0 0; max-width: 40ch; font-size: 1.25rem; line-height: 1.55; text-wrap: pretty; }
  .lp-quote { margin: 32px 0 0; max-width: 24ch; font: 400 clamp(1.75rem, 2.4vw, 2.375rem)/1.14 var(--display); }
  .lp-quote cite { display: block; margin-top: 14px; font: 400 1.0625rem/1.4 var(--sans); font-style: normal; color: var(--dim); }
  .lp-proof-site { margin: 28px 0 0; padding-top: 10px; border-top: 1px solid var(--line); }
  /* A proof with nothing public to show: the sign stands where the screen would, and larger. */
  .lp-proof-bare .lp-sign { grid-column: 1; grid-row: 1 / -1; margin: 0; }
  .lp-proof-bare .lp-sign-fig { font-size: clamp(5.5rem, 13vw, 12.5rem); }

  /* Questions people search for, answered in the open: the heading across the top, then ruled rows, question left and answer right. */
  .lp-faq-in { padding: clamp(48px, 6vw, 88px) 0 clamp(56px, 7vw, 100px); border-top: 1px solid var(--line); }
  .lp-faq .lp-h2 { max-width: 16ch; font-size: clamp(2.25rem, 4.4vw, 4.25rem); line-height: 1.02; }
  .lp-faq-list { margin-top: clamp(28px, 3.6vw, 52px); }
  .lp-faq-row { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 8px clamp(40px, 7vw, 120px); padding: clamp(20px, 2.4vw, 32px) 0; border-top: 1px solid var(--line); }
  .lp-faq-row:last-child { padding-bottom: 0; }
  .lp-faq-q { margin: 0; max-width: 20ch; font: 500 clamp(1.5rem, 2vw, 1.875rem)/1.14 var(--display); letter-spacing: -.005em; text-wrap: balance; }
  .lp-faq-a { margin: 0; max-width: 60ch; text-wrap: pretty; }

  /* The close: a short promise, the other ways to write and the email form on the left, the booking flow on the right. In one column the calendar comes straight after the promise. */
  .lp-book { scroll-margin-top: 0; padding: clamp(72px, 9vw, 136px) 0 clamp(80px, 10vw, 140px); background: radial-gradient(ellipse 50% 60% at 18% 100%, oklch(75% .15 62 / .09), transparent 100%), var(--night-2); }
  .lp-book-in { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); grid-template-rows: auto auto 1fr; grid-template-areas: "intro flow" "alt flow" "ask flow"; gap: 0 clamp(40px, 7vw, 120px); align-items: start; }
  .lp-book-intro { grid-area: intro; }
  .lp-book-flow { grid-area: flow; min-width: 0; }
  .lp-book .lp-h2 { max-width: 9ch; font-size: clamp(2.5rem, 5vw, 4.75rem); line-height: .96; }
  .lp-book-intro p { margin: 22px 0 0; max-width: 38ch; font-size: 1.25rem; line-height: 1.55; text-wrap: pretty; }
  .lp-book-alt { grid-area: alt; }
  .lp-book-alt p { margin: 14px 0 0; max-width: 38ch; color: var(--dim); line-height: 1.55; text-wrap: pretty; }
  .lp-book-alt p a { padding-block: 12px; color: var(--cream); font-weight: 700; text-decoration: underline; text-underline-offset: 5px; text-decoration-thickness: 1px; }
  .lp-ask { grid-area: ask; scroll-margin-top: 24px; margin-top: 28px; padding-top: 22px; border-top: 1px solid var(--line); max-width: 38ch; }
  .lp-ask-head { margin: 0 0 14px; font: 700 1.125rem/1.4 var(--sans); }

  .lp-related-sec .lp-sec-in { padding-top: clamp(40px, 5vw, 64px); padding-bottom: clamp(48px, 6vw, 80px); border-top: 0; }
  .lp-related-sec .lp-h2 { font: 700 1.0625rem/1.4 var(--sans); letter-spacing: 0; padding-top: 10px; }
  .lp-related { list-style: none; margin: 0; padding: 0; }
  .lp-related li + li { border-top: 1px solid var(--line); }
  .lp-related .lp-textlink { padding-block: 4px; }

  /* Marks inside rich text. The sans has no italic, so emphasis is set upright in the display face, as quotations are. */
  :is(.lp-lead, .lp-body, .lp-faq-a, .lp-proof-summary) strong { font-weight: 700; }
  :is(.lp-lead, .lp-body, .lp-faq-a, .lp-proof-summary) em { font-family: var(--display); font-style: normal; font-size: 1.28em; font-variation-settings: 'opsz' 10; line-height: 1; }
  .lp a.lp-link { padding-block: 12px; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 5px; }
  .lp a.lp-link:hover { text-decoration-thickness: 2px; }

  /* A section's picture sits under its text, graded into the dark like the client screens. Under questions it lines up with the answers. */
  .lp-sec-img { display: block; width: 100%; height: auto; margin-top: 28px; background: var(--night); filter: brightness(.86) saturate(.92); }
  .lp-body > .lp-sec-img:first-child { margin-top: 4px; }
  .lp-faq .lp-sec-img { width: calc((100% - clamp(40px, 7vw, 120px)) * 7 / 12); margin: clamp(28px, 3.6vw, 52px) 0 0 auto; }

  .lp-foot { border-top: 1px solid var(--line); }
  .lp-foot-in { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 24px; padding-top: 22px; padding-bottom: 22px; color: var(--dim); font-size: 1.0625rem; }
  .lp-foot p { margin: 0; }
  .lp-foot a { display: inline-flex; align-items: center; min-height: 44px; color: var(--dim); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 6px; transition: color .3s; }
  .lp-foot a:hover { color: var(--cream); }

  @media (prefers-reduced-motion: reduce) {
    .lp *, .lp *::before, .lp *::after { transition: none !important; }
  }

  @media (max-width: 1080px) {
    .lp-hero { grid-template-columns: minmax(0, 1fr); grid-template-rows: none; grid-template-areas: "h1" "lead" "actions" "video"; }
    .lp-hero .lp-lead { margin-top: 22px; }
    .lp-proof, .lp-book-in { grid-template-columns: minmax(0, 1fr); grid-template-rows: none; }
    .lp-book-in { grid-template-areas: "intro" "flow" "alt" "ask"; }
    .lp-book-flow { margin-top: 32px; }
    .lp-book-alt { margin-top: 26px; }
    .lp-proof-img { grid-row: auto; margin-bottom: 28px; }
    .lp-proof > :not(.lp-proof-img) { grid-column: 1; }
    .lp-proof-bare .lp-sign { grid-row: auto; margin-top: clamp(24px, 3vw, 40px); }
    .lp-proof-summary { max-width: 44ch; }
  }
  @media (max-width: 860px) {
    .lp-sec-in, .lp-faq-row { grid-template-columns: minmax(0, 1fr); }
    .lp-faq-q { max-width: none; }
    .lp-faq .lp-sec-img { width: 100%; }
  }
  @media (max-width: 760px) {
    .lp-head-in { height: 68px; gap: 16px; }
    .lp a.lp-mark { font-size: 1.5rem; }
    .lp-h1 { font-size: clamp(2.6rem, 11.4vw, 3.4rem); line-height: 1; }
    .lp-hero .lp-lead { margin-top: 18px; }
    .lp-hero { padding: 32px 0 44px; }
    .lp-actions { margin-top: 24px; }
    .lp a.lp-lit { flex: 1 1 100%; }
    .lp-video { margin-top: 24px; }
    .lp-book { padding-top: 40px; }
    .lp-book-more { display: none; }
    .lp-book-intro p { margin-top: 12px; }
    .lp-book-flow { margin-top: 20px; }
    .lp-sign-fig { font-size: clamp(5rem, 26vw, 7rem); }
    .lp-book .lp-h2 { max-width: none; font-size: clamp(2.5rem, 12vw, 3.5rem); }
    .lp-foot-in { flex-direction: column; align-items: flex-start; gap: 0; }
  }
  /* On the narrowest phones the sound button would cover the AI label, so it drops to the bottom corner. */
  @media (max-width: 380px) {
    .lp-video-play { align-items: flex-end; }
  }
`

export function LandingStyles() {
  return createElement('style', null, LANDING_STYLES)
}
