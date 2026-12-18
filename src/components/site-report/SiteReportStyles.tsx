// The After hours kit (the shop seen from the street at night), scoped to this page so it holds whether or not
// the homepage's styles are loaded. Only what is switched on is lit: the address field, the booking button and
// "Do this first". Everything else sits in the dark at full reading contrast.
const STYLES = `
  :root:has(.rp), .rp {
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
  html:has(.rp) { background: var(--night); color-scheme: dark; }
  .rp { position: relative; isolation: isolate; overflow-x: clip; display: flex; flex-direction: column; min-height: 100svh; background: var(--night); color: var(--cream); font: 400 1.125rem/1.62 var(--sans); -webkit-font-smoothing: antialiased; }
  /* Film grain over everything, very faint. */
  .rp::after { content: ''; position: absolute; inset: 0; z-index: 50; pointer-events: none; opacity: .07; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
  .rp ::selection { background: var(--lamp); color: var(--night); }
  .rp :where(a) { color: inherit; }
  .rp :focus-visible { outline: 2px solid var(--lamp); outline-offset: 4px; }
  .rp [tabindex="-1"]:focus { outline: none; }
  .rp :where(h1, h2, h3, h4) { margin: 0; font-family: var(--display); font-weight: 500; letter-spacing: -.005em; text-wrap: balance; }
  .rp :where(p) { margin: 0; text-wrap: pretty; }
  .rp .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
  .rp-wrap { width: min(1440px, 100%); margin: 0 auto; padding: 0 var(--gutter); }
  .rp a.rp-skip { position: absolute; left: var(--gutter); top: -80px; z-index: 60; padding: 12px 18px; background: var(--lamp); color: var(--night); font-weight: 700; text-decoration: none; }
  .rp a.rp-skip:focus { top: 12px; }

  .rp-head-in { display: flex; align-items: center; gap: clamp(20px, 2.6vw, 40px); height: 88px; }
  .rp a.rp-mark { display: inline-flex; align-items: center; min-height: 44px; margin-right: auto; font: 600 1.75rem/1 var(--display); text-decoration: none; }
  .rp a.rp-nav-link { display: inline-flex; align-items: center; min-height: 44px; font-size: 1.0625rem; color: var(--dim); text-decoration: none; transition: color .3s; }
  .rp a.rp-nav-link:hover { color: var(--cream); }
  .rp a.rp-call { white-space: nowrap; display: inline-flex; align-items: center; min-height: 44px; font-size: 1.0625rem; font-weight: 700; color: var(--lamp); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 6px; }
  .rp a.rp-call-wa { color: var(--cream); }

  .rp-main { flex: 1; }
  .rp-page { padding-bottom: clamp(72px, 9vw, 128px); }

  /* The address on the left, what it looks at on the right. Stacks below 1080px, form first. */
  .rp-hero { display: grid; grid-template-columns: minmax(0, 6fr) minmax(0, 5fr); gap: 56px clamp(40px, 7vw, 120px); align-items: start; padding-top: clamp(28px, 5vw, 80px); }
  .rp-h1 { max-width: 11em; font-size: clamp(2.75rem, 5vw, 4.75rem); line-height: .98; }
  .rp-intro { margin-top: 22px; max-width: 46ch; font-size: clamp(1.125rem, 1.35vw, 1.25rem); line-height: 1.6; }

  /* The one lit pane in the dark: the address and the button share it. */
  .rp-form { max-width: 640px; margin-top: 34px; }
  .rp-label { display: block; margin-bottom: 12px; font-weight: 700; font-size: 1.1875rem; line-height: 1.35; }
  .rp-field { position: relative; display: flex; align-items: center; gap: 10px; padding: 6px 6px 6px 18px; background: var(--field); border: 1px solid oklch(86% .115 80 / .8); border-radius: 3px; transition: border-color .5s var(--ease); }
  .rp-field::before { content: ''; position: absolute; inset: -1px; z-index: -1; border-radius: inherit; pointer-events: none; box-shadow: 0 0 22px -2px oklch(75% .15 62 / .42), 0 0 80px -6px oklch(75% .15 62 / .3), 0 18px 120px -10px oklch(75% .15 62 / .22), inset 0 0 28px oklch(75% .15 62 / .08); }
  .rp-field::after { content: ''; position: absolute; inset: -1px; border-radius: inherit; pointer-events: none; box-shadow: 0 0 34px 0 oklch(80% .14 70 / .5), 0 0 120px 0 oklch(75% .15 62 / .32); opacity: 0; transition: opacity .5s var(--ease); }
  .rp-field:focus-within { border-color: var(--lamp-core); }
  .rp-field:focus-within::after { opacity: 1; }
  .rp-input { flex: 1; min-width: 0; min-height: 52px; margin: 0; padding: 12px 0; background: transparent; border: 0; color: var(--cream); caret-color: var(--lamp); font: 400 1.125rem/1.5 var(--sans); }
  .rp-input::placeholder { color: var(--faint); opacity: 1; }
  .rp-input:focus-visible { outline: none; }
  .rp-go { flex: none; min-height: 52px; padding: 0 22px; border: 0; border-radius: 2px; background: var(--lamp); color: var(--night); font: 700 1.0625rem/1.2 var(--sans); cursor: pointer; transition: background .3s; }
  .rp-go:hover { background: var(--lamp-core); }
  .rp-go:focus-visible { outline-offset: 3px; }
  .rp-go[aria-disabled="true"], .rp-go[aria-disabled="true"]:hover { background: var(--line); color: var(--dim); cursor: progress; }
  .rp-note { max-width: 58ch; margin-top: 12px; color: var(--dim); font-size: 1.0625rem; line-height: 1.5; }
  .rp-note a { color: var(--cream); font-weight: 700; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 4px; }

  /* What is happening now, under the field where the visitor is looking. The live region stays in the page so every change is read out. */
  .rp-status { max-width: 46ch; }
  .rp-status:not(:empty) { margin-top: 22px; }
  .rp-status.is-wait { font: 400 clamp(1.5rem, 2vw, 1.75rem)/1.2 var(--display); }
  .rp-status.is-error { font-weight: 700; }
  .rp-status.is-done { color: var(--dim); }
  .rp-status a { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 4px; }
  .rp-offer { display: block; margin-top: 4px; font-weight: 400; }
  .rp-offer a { font-weight: 700; }
  .rp-wait-note { margin-top: 8px; color: var(--dim); font-size: 1.0625rem; font-variant-numeric: lining-nums tabular-nums; }
  /* The way out of the wait: an email field under the status, as quiet as the form after the report. */
  .rp-wait { max-width: 640px; margin-top: 32px; border-top: 1px solid var(--line); }
  .rp-wait .rp-sent { max-width: 30ch; }

  .rp-aside { padding-top: clamp(4px, 1vw, 16px); }
  .rp-aside-h { font-size: clamp(1.75rem, 2.4vw, 2.25rem); line-height: 1.08; }
  .rp-areas { margin: 20px 0 0; border-top: 1px solid var(--line); }
  .rp-areas > div { padding: 18px 0; border-bottom: 1px solid var(--line); }
  .rp-areas dt { font-weight: 700; }
  .rp-areas dd { margin: 4px 0 0; max-width: 52ch; color: var(--dim); }

  /* The report: whose page and when, the gist, the one lit instruction, then the notes. */
  .rp-report { margin-top: clamp(72px, 9vw, 136px); }
  .rp-report-h { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 24px; padding-top: 18px; border-top: 1px solid oklch(86% .115 80 / .4); scroll-margin-top: 16px; }
  .rp-host { font: 500 clamp(1.75rem, 2.8vw, 2.5rem)/1.04 var(--display); overflow-wrap: anywhere; }
  .rp-date { color: var(--dim); font: 400 1.0625rem/1.4 var(--sans); font-variant-numeric: lining-nums tabular-nums; }

  .rp-top { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 40px clamp(40px, 7vw, 120px); align-items: start; padding: clamp(28px, 3.4vw, 48px) 0 clamp(64px, 8vw, 112px); }
  .rp-summary { max-width: 44ch; font-size: clamp(1.125rem, 1.35vw, 1.25rem); line-height: 1.6; }
  .rp-read { margin-top: 16px; color: var(--dim); font-size: 1.0625rem; overflow-wrap: anywhere; }
  .rp-copy { margin-top: 6px; }
  @media print { .rp-copy { display: none; } }
  .rp-shot { margin: 28px 0 0; }
  .rp-shot img { display: block; width: min(100%, 240px); height: auto; border: 1px solid var(--line); border-radius: 18px; }
  .rp-shot figcaption { margin-top: 10px; color: var(--dim); font-size: 1.0625rem; }
  .rp-impression { margin-top: 28px; max-width: 44ch; }
  .rp-impression h3 { color: var(--dim); font: 700 1.0625rem/1.4 var(--sans); letter-spacing: 0; }
  .rp-impression p { margin-top: 6px; }
  .rp-first { position: relative; padding-top: 18px; border-top: 1px solid oklch(86% .115 80 / .45); }
  /* A pool of lamplight under the one lit instruction. */
  .rp-first::before { content: ''; position: absolute; inset: -40px -60px -60px -40px; z-index: -1; pointer-events: none; background: radial-gradient(ellipse 60% 60% at 35% 45%, oklch(75% .15 62 / .1), transparent 72%); }
  .rp-first-label { color: var(--lamp); font: 700 1.0625rem/1.4 var(--sans); letter-spacing: 0; }
  .rp-first-text { max-width: 22ch; margin-top: 14px; color: var(--lamp-core); font: 500 clamp(2rem, 3.6vw, 3.25rem)/1.04 var(--display); letter-spacing: -.005em; text-wrap: balance; text-shadow: 0 0 18px oklch(75% .15 62 / .45); }

  .rp-found-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 24px; padding: 14px 0; border-top: 1px solid oklch(86% .115 80 / .45); border-bottom: 1px solid var(--line); }
  .rp-found-head h3 { font: 700 1.0625rem/1.4 var(--sans); letter-spacing: 0; }
  .rp-found-head p { color: var(--dim); font-size: 1.0625rem; font-variant-numeric: lining-nums tabular-nums; }
  .rp-findings { margin: 0; padding: 0; list-style: none; }

  /* What the page is running, then where I could help. Only a tag that was found is lit. */
  .rp-setup, .rp-help { margin-top: clamp(48px, 6vw, 88px); }
  .rp-checks, .rp-helps { margin: 0; padding: 0; list-style: none; }
  .rp-checks li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 24px; padding: 14px 0; border-bottom: 1px solid var(--line); color: var(--dim); }
  .rp-checks li.is-found { color: var(--cream); }
  .rp-checks li.is-found .rp-check-state { color: var(--lamp); font-weight: 700; }
  .rp-setup-note { max-width: 60ch; margin-top: 14px; color: var(--dim); font-size: 1.0625rem; }
  .rp-helpitem { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 8px clamp(20px, 3vw, 48px); padding: clamp(20px, 2.2vw, 28px) 0; border-bottom: 1px solid var(--line); }
  .rp-help-title { font-size: clamp(1.5rem, 2vw, 1.875rem); line-height: 1.08; }
  .rp-help-detail { max-width: 60ch; }
  .rp-help-link { margin-top: 6px; }
  .rp-help-link a { display: inline-block; padding-block: 12px; color: var(--lamp); font-weight: 700; text-decoration: underline; text-underline-offset: 5px; text-decoration-thickness: 1px; }
  @media (max-width: 760px) { .rp-helpitem { grid-template-columns: minmax(0, 1fr); } }
  @media print { .rp-checks li, .rp-checks li.is-found .rp-check-state, .rp-help-link a { color: inherit; } .rp-helpitem { break-inside: avoid; } }
  .rp-finding { display: grid; grid-template-columns: minmax(0, 11rem) minmax(0, 5fr) minmax(0, 7fr); grid-template-areas: "tag title detail"; gap: 8px clamp(20px, 3vw, 48px); padding: clamp(20px, 2.2vw, 28px) 0; border-bottom: 1px solid var(--line); }
  .rp-finding-title { grid-area: title; font-size: clamp(1.5rem, 2vw, 1.875rem); line-height: 1.08; }
  .rp-tag { grid-area: tag; display: flex; flex-direction: column; padding-top: .3em; font-size: 1.0625rem; line-height: 1.45; }
  .rp-sev.is-high { font-weight: 700; }
  .rp-sev.is-low, .rp-area { color: var(--dim); }
  .rp-finding-detail { grid-area: detail; max-width: 60ch; }
  .rp-fix { margin-top: 12px; }
  .rp-fix strong { color: var(--lamp); }
  .rp-working { margin: 0; padding: 0; list-style: none; }
  .rp-working li { max-width: 70ch; padding: 14px 0; border-bottom: 1px solid var(--line); }

  .rp-tools { display: flex; flex-wrap: wrap; gap: 0 30px; margin-top: 14px; }
  .rp-textbutton { display: inline-flex; align-items: center; min-height: 44px; padding: 0; background: none; border: 0; color: var(--cream); font: 700 1.0625rem/1.2 var(--sans); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 6px; cursor: pointer; }
  .rp-textbutton:hover { text-decoration-thickness: 2px; }
  .rp-print { display: none; }

  /* The next step: the biggest words on the page and the one lit button, like the homepage's close. */
  .rp-next { padding: clamp(80px, 10vw, 156px) 0 clamp(80px, 10vw, 140px); background: radial-gradient(ellipse 50% 60% at 18% 100%, oklch(75% .15 62 / .09), transparent 100%), var(--night-2); }
  .rp-next-in { display: grid; grid-template-columns: minmax(0, 6fr) minmax(0, 5fr); gap: 40px clamp(40px, 7vw, 130px); align-items: start; }
  .rp-next-h { max-width: 9ch; font-size: clamp(3.25rem, 7vw, 7rem); line-height: .92; }
  .rp-next-copy { max-width: 40ch; font-size: 1.25rem; line-height: 1.55; }
  .rp a.rp-button { display: inline-flex; align-items: center; justify-content: center; min-height: 56px; padding: 0 28px; border-radius: 2px; background: var(--lamp); color: var(--night); font-weight: 700; font-size: 1.125rem; text-decoration: none; box-shadow: 0 0 40px -6px oklch(75% .15 62 / .55); transition: background .3s, box-shadow .3s; }
  .rp-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; margin-top: 28px; }
  .rp a.rp-quiet { display: inline-flex; align-items: center; justify-content: center; min-height: 56px; padding: 0 28px; border: 1px solid oklch(93% .02 82 / .7); border-radius: 2px; color: var(--cream); font-weight: 700; font-size: 1.125rem; text-decoration: none; transition: border-color .3s, background .3s; }
  .rp a.rp-quiet:hover { border-color: var(--cream); background: oklch(93% .02 82 / .06); }
  .rp a.rp-button:hover { background: var(--lamp-core); box-shadow: 0 0 56px -4px oklch(75% .15 62 / .7); }
  .rp-lead { margin-top: 44px; border-top: 1px solid var(--line); }
  .rp-lead-h { padding-top: 20px; font: 700 1.125rem/1.4 var(--sans); letter-spacing: 0; }
  .rp-lead-hint { margin-top: 4px; color: var(--dim); font-size: 1.0625rem; line-height: 1.5; }
  .rp-lead-form { position: relative; display: flex; flex-direction: column; align-items: flex-start; }
  .rp-lead-form label { display: block; margin-top: 18px; color: var(--dim); font-size: 1.0625rem; }
  .rp-lead-input { display: block; width: 100%; min-height: 48px; margin: 0; padding: 10px 0 12px; background: transparent; border: 0; border-bottom: 1px solid var(--dim); border-radius: 0; color: var(--cream); font: 400 1.125rem/1.5 var(--sans); }
  .rp-lead-input:focus-visible { outline: none; border-bottom: 2px solid var(--lamp); padding-bottom: 11px; }
  .rp-lead-input[aria-invalid="true"] { border-bottom: 2px solid var(--cream); padding-bottom: 11px; }
  .rp-send { min-height: 52px; margin-top: 24px; padding: 0 24px; background: transparent; border: 1px solid oklch(93% .02 82 / .7); border-radius: 2px; color: var(--cream); font: 700 1.0625rem/1.2 var(--sans); cursor: pointer; transition: border-color .3s, background .3s; }
  .rp-send:hover { border-color: var(--cream); background: oklch(93% .02 82 / .06); }
  .rp-send[aria-disabled="true"] { border-color: var(--line); color: var(--dim); cursor: progress; }
  .rp-lead-status { font-weight: 700; }
  .rp-lead-status:not(:empty) { margin-top: 14px; }
  .rp-sent { margin-top: 18px; max-width: 24ch; font: 400 clamp(1.5rem, 2vw, 1.75rem)/1.25 var(--display); overflow-wrap: anywhere; }
  .rp-trap { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }

  .rp-foot { border-top: 1px solid var(--line); }
  .rp-foot-in { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 24px; padding-top: 28px; padding-bottom: 28px; color: var(--dim); font-size: 1.0625rem; }
  .rp a.rp-foot-email { display: inline-flex; align-items: center; min-height: 44px; color: var(--dim); overflow-wrap: anywhere; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 6px; }
  .rp a.rp-foot-email:hover { color: var(--cream); }

  /* Motion: the field's light comes up once, each waiting line arrives warm and cools, and the instruction warms on when the report lands. */
  @keyframes rp-glow-on { from { opacity: 0; } to { opacity: 1; } }
  @keyframes rp-cool { from { color: var(--lamp-core); text-shadow: 0 0 10px oklch(75% .15 62 / .9); } to { color: var(--cream); text-shadow: 0 0 10px oklch(75% .15 62 / 0); } }
  @keyframes rp-sign-on { from { color: oklch(48% .06 66); text-shadow: 0 0 18px oklch(75% .15 62 / 0); } to { color: var(--lamp-core); text-shadow: 0 0 18px oklch(75% .15 62 / .45); } }
  @media (prefers-reduced-motion: no-preference) {
    .rp-field::before { animation: rp-glow-on 2.4s var(--ease) .3s both; }
    .rp-warm { animation: rp-cool 1.4s var(--ease) both; }
    .rp-first-text { animation: rp-sign-on 1.8s var(--ease) .15s both; }
  }
  @media (prefers-reduced-motion: reduce) {
    .rp *, .rp *::before, .rp *::after { transition: none !important; }
  }

  @media (max-width: 1080px) {
    .rp-hero, .rp-top, .rp-next-in { grid-template-columns: minmax(0, 1fr); }
    .rp-hero.is-done .rp-aside { display: none; }
    .rp-finding { grid-template-columns: minmax(0, 10rem) minmax(0, 1fr); grid-template-areas: "tag title" "tag detail"; }
  }
  @media (max-width: 760px) {
    .rp-head-in { height: 68px; gap: 16px; }
    .rp a.rp-mark { font-size: 1.5rem; }
    .rp-nav { display: none; }
    .rp-h1 { font-size: clamp(2.6rem, 11.4vw, 3.4rem); line-height: 1; }
    .rp-intro { margin-top: 18px; }
    .rp-form { margin-top: 28px; }
    .rp-finding { grid-template-columns: minmax(0, 1fr); grid-template-areas: "tag" "title" "detail"; gap: 6px; }
    .rp-tag { flex-direction: row; flex-wrap: wrap; gap: 0 14px; padding-top: 0; }
    .rp-next-h { font-size: clamp(3rem, 14vw, 4.5rem); }
    .rp a:is(.rp-button, .rp-quiet) { width: 100%; }
    .rp-foot-in { flex-direction: column; align-items: flex-start; gap: 4px; }
  }
  /* Too narrow for the address and the button on one line: the button drops below, still inside the lit pane. */
  @media (max-width: 560px) {
    .rp-field { flex-wrap: wrap; padding: 6px; }
    .rp-input { flex-basis: 100%; padding: 12px; }
    .rp-go { width: 100%; }
  }

  /* Printed or saved as PDF: the report alone, dark on white, with where it came from. */
  @media print {
    @page { margin: 16mm 14mm; }
    html:has(.rp) { background: none; color-scheme: light; }
    .rp { --cream: oklch(22% .015 60); --dim: oklch(40% .02 60); --faint: oklch(40% .02 60); --lamp: oklch(22% .015 60); --lamp-core: oklch(22% .015 60); --line: oklch(80% .01 60); display: block; min-height: 0; background: none; font-size: 1rem; }
    .rp::after, .rp-first::before { display: none; }
    .rp-skip, .rp-head, .rp-hero, .rp-tools, .rp-next, .rp-foot { display: none !important; }
    .rp-page { padding: 0; }
    .rp-report { margin-top: 0; }
    .rp-print { display: block; margin: 0 0 10px; font: 600 1.25rem/1.2 var(--display); }
    .rp-print-foot { margin-top: 14px; color: var(--dim); font: 400 1rem/1.4 var(--sans); }
    .rp-report-h, .rp-first, .rp-found-head { border-top-color: var(--cream); }
    .rp-top { grid-template-columns: minmax(0, 1fr); gap: 20px; padding: 18px 0 26px; }
    .rp-summary, .rp-read, .rp-finding-detail { max-width: none; }
    .rp-shot { break-inside: avoid; }
    .rp-impression { max-width: none; }
    .rp-fix strong { color: inherit; }
    .rp-shot img { width: 150px; }
    .rp-first { break-inside: avoid; }
    .rp-first-text { max-width: none; font-size: 1.75rem; text-shadow: none; animation: none; }
    .rp-found-head { break-after: avoid; }
    .rp-finding { grid-template-columns: 9rem minmax(0, 1fr); grid-template-areas: "tag title" "tag detail"; padding: 12px 0; break-inside: avoid; }
    .rp-tag { flex-direction: column; }
  }
`

export function SiteReportStyles() {
  return <style>{STYLES}</style>
}
