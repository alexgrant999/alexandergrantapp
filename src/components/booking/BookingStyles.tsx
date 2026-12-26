// The After hours kit (DESIGN.md), restated for the booking pages, which do not load the homepage's styles.
// Only what is switched on is lit: the chosen day, the one main button, the field being typed in, a booked time.
// Everything else sits in the dark at full reading contrast. Smallest text is 1.0625rem.
const TOKENS = `--night:oklch(16.5% .014 55); --night-2:oklch(20% .017 58); --field:oklch(21.5% .02 65); --line:oklch(34% .02 62); --cream:oklch(93% .02 82); --dim:oklch(77% .028 75); --faint:oklch(66% .03 70); --lamp:oklch(86% .115 80); --lamp-core:oklch(94% .06 86); --bloom:oklch(75% .15 62); --gutter:clamp(20px,4vw,64px); --display:'Imbue','Didot',serif; --sans:'Commissioner','Helvetica Neue',sans-serif; --ease:cubic-bezier(.22,1,.36,1);`

// Alpha steps of the tokens, for rules and glows.
const LAMP_RULE = 'color-mix(in oklch, var(--lamp) 45%, transparent)'
const CREAM_EDGE = 'color-mix(in oklch, var(--cream) 55%, transparent)'
const CREAM_WASH = 'color-mix(in oklch, var(--cream) 7%, transparent)'
const glow = (pct: number) => `color-mix(in oklch, var(--bloom) ${pct}%, transparent)`

// Everything the day, time and details flow needs, scoped to .bk (a booking page) or .bk-flow (the flow embedded in another page).
const PARTS = `
  .bk-flow { ${TOKENS} color-scheme:dark; color:var(--cream); font:400 1.125rem/1.62 var(--sans); }
  :is(.bk,.bk-flow) a { color:inherit; }
  :is(.bk,.bk-flow) :focus-visible { outline:2px solid var(--lamp); outline-offset:4px; }
  :is(.bk,.bk-flow) [tabindex="-1"]:focus { outline:none; }
  :is(.bk,.bk-flow) .sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }

  .bk-textlink { display:inline-flex; align-items:center; min-height:44px; font-weight:700; font-size:1.0625rem; text-decoration:underline; text-underline-offset:6px; text-decoration-thickness:1px; }
  :is(.bk,.bk-flow) a.bk-textlink { color:var(--cream); }
  .bk-textlink:hover { text-decoration-thickness:2px; }

  .bk-h2 { margin:0; font:500 clamp(1.875rem,2.8vw,2.5rem)/1.04 var(--display); letter-spacing:-.005em; text-wrap:balance; }
  .bk-h3 { margin:0; font:500 clamp(1.5rem,2.2vw,1.875rem)/1.08 var(--display); letter-spacing:-.005em; text-wrap:balance; }
  .bk-copy { margin:16px 0 0; max-width:52ch; text-wrap:pretty; }
  .bk-copy + .bk-copy { margin-top:10px; }

  /* Where the visitor is in the flow, and the one way back. */
  .bk-flow-nav { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:0 20px; min-height:44px; border-bottom:1px solid var(--line); }
  .bk-flow-step { margin:0; font-weight:700; font-size:1.0625rem; color:var(--dim); font-variant-numeric:lining-nums tabular-nums; }
  .bk-flow .bk-flow-nav + * { margin-top:24px; }
  /* The summary opens with its own lamp rule, so the nav drops its line rather than stack two. */
  .bk-flow-nav:has(+ .bk-ledger) { border-bottom:0; }

  /* The choices so far, set like the homepage's figures table: label left in dim, value right in Imbue, lamp coloured but unlit.
     A booked time (the figure row) is the one lit sign on its screen. In the left column the values are context, so cream. */
  .bk-ledger { width:100%; margin-top:28px; border-collapse:collapse; border-top:1px solid ${LAMP_RULE}; border-bottom:1px solid var(--line); font-variant-numeric:lining-nums tabular-nums; }
  .bk-ledger caption { caption-side:top; text-align:left; padding-bottom:12px; color:var(--dim); font-size:1.0625rem; }
  .bk-ledger th { text-align:left; vertical-align:baseline; font-weight:400; padding:14px 20px 14px 0; color:var(--dim); font-size:1.0625rem; }
  .bk-ledger td { width:1%; white-space:nowrap; text-align:right; vertical-align:baseline; padding:12px 0; font:400 1.625rem/1.15 var(--display); color:var(--lamp); }
  .bk-ledger tr + tr > * { border-top:1px solid var(--line); }
  .bk-ledger .bk-figure td { padding:20px 0 16px; font-size:clamp(3.5rem,6.4vw,6rem); line-height:.9; letter-spacing:-.02em; color:var(--lamp-core); text-shadow:0 0 .03em ${glow(70)}, 0 0 .14em ${glow(50)}, 0 0 .42em ${glow(30)}; }
  .bk-intro .bk-ledger td { color:var(--cream); }
  .bk-ledger + .bk-h2 { margin-top:36px; }

  .bk-zone { display:flex; flex-wrap:wrap; align-items:center; gap:0 14px; margin:8px 0 0; color:var(--dim); }
  .bk-linkbutton { min-height:44px; padding:0; background:none; border:0; font:700 1.0625rem var(--sans); color:var(--cream); text-decoration:underline; text-underline-offset:6px; text-decoration-thickness:1px; cursor:pointer; }
  .bk-linkbutton:hover { text-decoration-thickness:2px; }
  .bk-ledger + div .bk-zone { margin-top:14px; }
  /* The place list: an underlined field like the rest, with a drawn arrow so it reads the same in every browser. */
  .bk-zone-pick { position:relative; display:flex; flex-direction:column; gap:4px; max-width:420px; margin-top:6px; }
  .bk-zone-pick::after { content:''; position:absolute; right:6px; bottom:22px; width:9px; height:9px; border-right:2px solid var(--dim); border-bottom:2px solid var(--dim); transform:rotate(45deg); pointer-events:none; }
  .bk-select { width:100%; min-height:48px; padding:10px 32px 12px 0; background:transparent; color:var(--cream); border:0; border-bottom:1px solid var(--dim); border-radius:0; font:400 1.125rem/1.5 var(--sans); -webkit-appearance:none; appearance:none; color-scheme:dark; cursor:pointer; }
  .bk-select option, .bk-select optgroup { background:var(--night-2); color:var(--cream); }

  /* The first open times, above the month. The day sits over the time in each button, so every one reads on its own. */
  .bk-soon { margin-top:24px; }
  .bk-soon .bk-cal-title { font-size:1.5rem; }
  .bk-soon-list { list-style:none; margin:14px 0 0; padding:0; display:grid; grid-template-columns:repeat(auto-fill,minmax(104px,1fr)); gap:8px; }
  .bk-soon .bk-slot { flex-direction:column; gap:6px; min-height:68px; }
  .bk-soon-day { font:400 1.0625rem/1.2 var(--sans); color:var(--dim); }

  /* Day and time together: a month with the open days marked, and the chosen day's times beside it.
     Open days and times are quiet outlined buttons; the chosen day is the lit one. */
  .bk-cal { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,15rem); margin-top:24px; border-top:1px solid ${LAMP_RULE}; border-bottom:1px solid var(--line); }
  .bk-cal-month { padding:18px clamp(20px,3vw,36px) 24px 0; }
  .bk-cal-times { padding:18px 0 24px clamp(20px,3vw,36px); border-left:1px solid var(--line); }
  .bk-cal-head { display:flex; align-items:center; justify-content:space-between; gap:12px; min-height:44px; }
  .bk-cal-title { margin:0; font:500 1.75rem/1.1 var(--display); letter-spacing:-.005em; }
  .bk-cal-times .bk-cal-title { display:flex; align-items:center; min-height:44px; font-size:1.5rem; }
  .bk-cal-nav { display:flex; gap:4px; }
  .bk-cal-arrow { display:inline-flex; align-items:center; justify-content:center; width:44px; height:44px; border-radius:2px; color:var(--cream); transition:background .3s; }
  a.bk-cal-arrow:hover { background:${CREAM_WASH}; }
  .bk-cal-arrow[aria-disabled="true"] { color:var(--line); }
  .bk-cal-grid { width:calc(100% + 8px); margin:8px -4px 0; border-collapse:separate; border-spacing:4px; table-layout:fixed; font-variant-numeric:lining-nums tabular-nums; }
  .bk-cal-grid th { padding:6px 0; font-weight:700; font-size:1.0625rem; color:var(--dim); text-align:center; }
  .bk-cal-grid td { padding:0; }
  .bk-cal-day { position:relative; display:flex; align-items:center; justify-content:center; min-height:48px; border:1px solid transparent; border-radius:2px; color:var(--dim); font:400 1.5rem/1 var(--display); text-decoration:none; transition:background .3s, color .3s, border-color .3s, box-shadow .5s var(--ease); }
  .bk-cal-day.is-out { opacity:.7; }
  .bk-cal-day:focus-visible { outline-offset:2px; }
  :is(.bk,.bk-flow) a.bk-cal-day { opacity:1; font-weight:600; color:var(--cream); border-color:${CREAM_EDGE}; }
  :is(.bk,.bk-flow) a.bk-cal-day:hover { border-color:var(--cream); background:${CREAM_WASH}; }
  :is(.bk,.bk-flow) a.bk-cal-day:has(.bk-pending.is-on) { border-color:var(--lamp); color:var(--lamp-core); box-shadow:0 0 22px -6px ${glow(55)}; }
  :is(.bk,.bk-flow) a.bk-cal-day[aria-current="date"] { background:var(--lamp); border-color:var(--lamp); color:var(--night); box-shadow:0 0 22px 0 ${glow(50)}, 0 0 64px -4px ${glow(32)}; }
  :is(.bk,.bk-flow) a.bk-cal-day[aria-current="date"]:hover { background:var(--lamp-core); border-color:var(--lamp-core); }
  /* Today: a short rule over the number, in the number's own colour. Over, not under, so it never reads as a link. */
  .bk-cal-day.is-today::after { content:''; position:absolute; top:7px; left:50%; width:14px; height:2px; margin-left:-7px; background:currentColor; }
  .bk-cal-count { margin:0; color:var(--dim); font-size:1.0625rem; font-variant-numeric:lining-nums tabular-nums; }
  .bk-cal-slots { list-style:none; margin:14px 0 0; padding:0; display:grid; gap:8px; }
  @media (max-width:620px) {
    .bk-cal { grid-template-columns:minmax(0,1fr); }
    .bk-cal-month { padding-right:0; }
    .bk-cal-times { padding-left:0; border-left:0; border-top:1px solid var(--line); }
    .bk-cal-slots { grid-template-columns:repeat(auto-fill,minmax(108px,1fr)); }
    /* A phone gets a time to tap as near the top of the flow as it will go. Two across, so each row is one day. */
    .bk-flow .bk-flow-nav + .bk-h2 { margin-top:14px; }
    .bk-h2 + div .bk-zone { margin-top:0; }
    .bk-soon { margin-top:4px; }
    .bk-soon-list { grid-template-columns:repeat(2,minmax(0,1fr)); margin-top:10px; }
  }

  .bk-pending { display:none; }
  .bk-slot { display:flex; align-items:center; justify-content:center; min-height:52px; padding:10px 6px; border:1px solid ${CREAM_EDGE}; border-radius:2px; font:500 1.5rem/1 var(--display); text-decoration:none; font-variant-numeric:lining-nums tabular-nums; transition:background .3s, color .3s, border-color .3s, box-shadow .5s var(--ease); }
  .bk-slot:hover { border-color:var(--cream); background:${CREAM_WASH}; }
  :is(.bk,.bk-flow) .bk-slot:has(.bk-pending.is-on) { border-color:var(--lamp); color:var(--lamp-core); box-shadow:0 0 22px -6px ${glow(55)}; }

  /* Details form: underlined fields, as on the homepage. The field being typed in warms to lamp. */
  .bk-form { position:relative; display:flex; flex-direction:column; gap:28px; margin-top:24px; }
  .bk-field { display:flex; flex-direction:column; }
  .bk-label { font-weight:700; }
  .bk-hint { margin:0; color:var(--dim); font-size:1.0625rem; line-height:1.5; }
  .bk-input { width:100%; min-height:48px; margin-top:4px; padding:10px 0 12px; background:transparent; color:var(--cream); caret-color:var(--lamp); border:0; border-bottom:1px solid var(--dim); border-radius:0; font:400 1.125rem/1.5 var(--sans); transition:border-color .3s, box-shadow .5s var(--ease); }
  .bk-input::placeholder { color:var(--faint); opacity:1; }
  textarea.bk-input { min-height:140px; resize:vertical; }
  .bk-input[aria-invalid="true"] { border-bottom:3px double var(--cream); padding-bottom:10px; }
  :is(.bk-input,.bk-select):focus-visible { outline:none; border-bottom:2px solid var(--lamp); padding-bottom:11px; box-shadow:0 16px 22px -18px ${glow(80)}; }
  .bk-input[aria-invalid="true"]:focus-visible { border-bottom:3px double var(--lamp); padding-bottom:10px; }
  /* Browser autofill would paint the field pale blue; keep the dark ground. */
  .bk-input:-webkit-autofill { -webkit-text-fill-color:var(--cream); caret-color:var(--lamp); box-shadow:inset 0 0 0 100px var(--night); }
  .bk-input:-webkit-autofill:focus-visible { box-shadow:inset 0 0 0 100px var(--night), 0 16px 22px -18px ${glow(80)}; }
  .bk-check { display:flex; align-items:center; gap:12px; min-height:44px; font-weight:700; cursor:pointer; }
  .bk-check input { width:22px; height:22px; margin:0; accent-color:var(--lamp); color-scheme:dark; flex:none; }
  .bk-count { margin:6px 0 0; color:var(--dim); font-size:1.0625rem; text-align:right; font-variant-numeric:lining-nums tabular-nums; }
  .bk-error { margin:8px 0 0; font-weight:700; color:var(--cream); }
  .bk-error:empty { margin:0; }
  .bk-trap { position:absolute; left:-9999px; width:1px; height:1px; overflow:hidden; }
  .bk-submit { display:flex; flex-direction:column; align-items:flex-start; gap:12px; }

  /* The lamp button: the one main action on a screen. The quiet button is the outlined one beside or instead of it.
     A screen that already shows a lit booked time keeps its button quiet, so only one thing is lit. */
  .bk-button { display:inline-flex; align-items:center; justify-content:center; min-height:56px; padding:14px 28px; background:var(--lamp); color:var(--night); border:1px solid var(--lamp); border-radius:2px; font:700 1.125rem/1.2 var(--sans); text-align:center; text-decoration:none; cursor:pointer; box-shadow:0 0 40px -6px ${glow(55)}; transition:background .3s, border-color .3s, box-shadow .3s; }
  :is(.bk,.bk-flow) a.bk-button { color:var(--night); }
  .bk-button:hover { background:var(--lamp-core); border-color:var(--lamp-core); box-shadow:0 0 56px -4px ${glow(70)}; }
  .bk-button:disabled { background:var(--line); border-color:var(--line); color:var(--dim); box-shadow:none; cursor:progress; }
  :is(.bk,.bk-flow) :is(.bk-button-quiet, .bk-step:has(.bk-figure) .bk-button) { min-height:52px; padding:12px 24px; background:transparent; border-color:${CREAM_EDGE}; color:var(--cream); font-size:1.0625rem; box-shadow:none; }
  :is(.bk,.bk-flow) :is(.bk-button-quiet, .bk-step:has(.bk-figure) .bk-button):hover { border-color:var(--cream); background:${CREAM_WASH}; }
  :is(.bk,.bk-flow) .bk-button-quiet:disabled { border-color:var(--line); color:var(--dim); background:transparent; }
  .bk-actions { display:flex; flex-wrap:wrap; align-items:center; gap:10px 30px; margin-top:30px; }

  /* A confirmation after the page changed under the visitor (moved, cancelled). */
  .bk-status:focus { outline:none; }
  .bk-status { margin:0 0 28px; max-width:30ch; font:400 clamp(1.5rem,2vw,1.75rem)/1.2 var(--display); text-wrap:pretty; }
  .bk-status:empty { margin:0; }

  /* What happens next: a short ruled list, numbered because the order is real. */
  .bk-next { list-style:none; margin:20px 0 0; padding:0; border-top:1px solid var(--line); counter-reset:step; }
  .bk-next li { display:grid; grid-template-columns:1.75rem minmax(0,1fr); gap:0 14px; padding:18px 0 20px; border-bottom:1px solid var(--line); max-width:60ch; }
  .bk-next li::before { counter-increment:step; content:counter(step); font:500 1.5rem/1.1 var(--display); color:var(--dim); font-variant-numeric:lining-nums tabular-nums; }
  .bk-next li > * { color:var(--dim); }
  .bk-next b { display:block; margin-bottom:6px; font:500 1.5rem/1.12 var(--display); color:var(--cream); }
  .bk-next a { color:var(--cream); }

  @media (max-width:860px) {
    .bk-button { width:100%; }
    .bk-actions .bk-textlink { width:100%; justify-content:center; }
  }
  @media (prefers-reduced-motion:reduce) { :is(.bk,.bk-flow) *, :is(.bk,.bk-flow) *::before, :is(.bk,.bk-flow) *::after { transition:none!important; } }
`

// The page around the flow on /book, /book/thanks and /book/manage: header, folio, two columns, footer.
const PAGE = `
  :root { ${TOKENS} }
  html { background:var(--night); color-scheme:dark; }
  body { margin:0; background:var(--night); color:var(--cream); font:400 1.125rem/1.62 var(--sans); -webkit-font-smoothing:antialiased; }
  ::selection { background:var(--lamp); color:var(--night); }
  .bk { position:relative; isolation:isolate; overflow-x:clip; min-height:100svh; display:flex; flex-direction:column; }
  /* Film grain over everything, very faint, as on the homepage. */
  .bk::after { content:''; position:absolute; inset:0; z-index:50; pointer-events:none; opacity:.07; background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
  .bk-page { width:min(1440px,100%); margin:0 auto; padding:0 var(--gutter); }

  .bk-top { display:flex; align-items:center; justify-content:space-between; gap:20px; height:88px; }
  .bk a.bk-mark { display:inline-flex; align-items:center; min-height:44px; font:600 1.75rem/1 var(--display); text-decoration:none; }
  /* The way back sits quiet in dim. A "Book a call" link in this header is lamp, as on the homepage. */
  .bk .bk-top a.bk-textlink { font-weight:400; color:var(--dim); text-decoration:none; transition:color .3s; }
  .bk .bk-top a.bk-textlink:hover { color:var(--cream); }
  .bk .bk-top a.bk-textlink:is([href="/book"],[href="#book"]) { font-weight:700; color:var(--lamp); text-decoration:underline; }

  .bk-main { flex:1; padding-bottom:clamp(72px,9vw,128px); }
  .bk-folio { display:flex; flex-wrap:wrap; justify-content:space-between; gap:0 20px; margin:0; padding:12px 0; border-top:1px solid ${LAMP_RULE}; border-bottom:1px solid var(--line); font-size:1.0625rem; font-weight:700; font-variant-numeric:lining-nums tabular-nums; }
  .bk-folio span + span { font-weight:400; color:var(--dim); }

  .bk-grid { display:grid; grid-template-columns:minmax(0,5fr) minmax(0,7fr); grid-template-areas:"intro step" "aside step"; grid-template-rows:auto 1fr; gap:0 clamp(40px,7vw,120px); margin-top:clamp(36px,5vw,72px); }
  .bk-intro { grid-area:intro; }
  .bk-step { grid-area:step; max-width:680px; }
  .bk-aside { grid-area:aside; margin-top:clamp(48px,6vw,88px); }
  .bk-step > .bk-ledger:first-child, .bk-step > .bk-status + * { margin-top:0; }

  .bk-h1 { margin:0; max-width:11em; font:500 clamp(2.75rem,4.6vw,4.5rem)/.98 var(--display); letter-spacing:-.005em; text-wrap:balance; }
  .bk-h1-quiet { max-width:13em; font-size:clamp(2.25rem,3.4vw,3.25rem); line-height:1.02; }
  .bk-lead { margin:22px 0 0; max-width:40ch; font-size:clamp(1.125rem,1.35vw,1.25rem); line-height:1.6; text-wrap:pretty; }

  .bk-foot { border-top:1px solid var(--line); }
  .bk-foot-in { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:4px 28px; padding:24px var(--gutter); width:min(1440px,100%); margin:0 auto; color:var(--dim); font-size:1.0625rem; }
  .bk-foot p { margin:0; }
  .bk .bk-foot a { display:inline-flex; align-items:center; min-height:44px; color:var(--cream); font-weight:700; text-decoration:underline; text-decoration-thickness:1px; text-underline-offset:6px; }
  .bk .bk-foot a:hover { text-decoration-thickness:2px; }

  @media (max-width:860px) {
    .bk-grid { grid-template-columns:minmax(0,1fr); grid-template-areas:"intro" "step" "aside"; grid-template-rows:none; }
    .bk-step { margin-top:36px; }
    .bk-aside { margin-top:64px; }
    .bk-h1 { font-size:clamp(2.6rem,11vw,3.4rem); line-height:1; }
    .bk-h1-quiet { font-size:clamp(2.125rem,8.6vw,2.75rem); line-height:1.04; }
  }
  @media (max-width:760px) {
    .bk-top { height:68px; }
    .bk a.bk-mark { font-size:1.5rem; }
    .bk-foot-in { flex-direction:column; align-items:flex-start; padding-top:20px; padding-bottom:20px; }
  }
`

/** Full booking page styles. Rendered once by BookingShell. */
export function BookingStyles() {
  return <style>{PAGE + PARTS}</style>
}

/** Only what the flow needs, with the tokens scoped to .bk-flow, for a page that embeds BookingFlow without BookingShell. The host page must sit on the dark ground. */
export function BookingFlowStyles() {
  return <style>{PARTS}</style>
}
