import Image from 'next/image'
import Link from 'next/link'
import type { Metadata, Viewport } from 'next'
import { WhatsAppForm } from '@/components/WhatsAppForm'
import { AskBox } from '@/components/home/AskBox'
import { NightShift, NightShiftLatest, hasNightShift } from '@/components/home/NightShift'
import { ScreenVideo } from '@/components/home/ScreenVideo'
import photos from '../../public/images/home/images.json'

// Set here and not in the layout: metadata merges shallowly, so a canonical in the layout would be inherited by every page without its own.
export const metadata: Metadata = {
  title: 'Alexander Grant | AI, Software and Marketing for Studios and Stores',
  description: 'I run ads, search and email and build booking software for independent shops and studios, with AI agents doing the routine work. One plain report a month.',
  alternates: { canonical: 'https://alexandergrant.app/' },
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#130d09',
}

const photo = (slot: string) => photos.find(p => p.slot === slot)

const services = [
  { title: 'Ads and search', body: 'Google and Meta ads, SEO and email. I judge them by what shows up in your sales each month, and you get the same report I read.' },
  { title: 'Agents that answer, follow up and report', body: 'AI agents reply to enquiries, chase the follow-ups, watch the ad accounts and write the first draft of your monthly report. They keep going after you close. Anything that needs a person is passed to one.', lit: true },
  { title: 'Software made to measure', body: 'You already have a way of working. It just lives in a Wix or Squarespace site, Google Docs, Mailchimp and a few spreadsheets. I replace them with one system built around it from the ground up: bookings, store, invoicing and customer portal. Your staff keep working the way they do, without the copying between tabs.' },
  { title: 'Email and text follow-up', body: 'Welcome emails, review requests, cart reminders and text messages that go out on their own, including after you close for the day.' },
]

type Build = { name: string; href: string; site: string; desc: string; figs?: [string, string][] }

// Client-approved figures only, exactly as reported.
const builds: Build[] = [
  { name: 'Find Yoga Australia', href: 'https://www.findyoga.com.au', site: 'findyoga.com.au', desc: 'Rebuilt Australia’s yoga directory from a legacy site into a fast, searchable one, with every studio, class and event in one place.', figs: [['Listings', '6,478'], ['Events published', '15,727'], ['Google impressions, August to October', '400,000']] },
  { name: 'Bali Spirit Festival', href: 'https://schedule.balispiritfestival.com', site: 'balispiritfestival.com', desc: 'A festival schedule that works offline on the field, replacing scheduling software that cost the festival more than $7,000 a year.', figs: [['People using it during festival week', '4,941'], ['Sessions scheduled', '450+'], ['Average time in the app per visit', '8 min']] },
  { name: 'TRNZK Sewing Classes', href: 'https://trnzk.org', site: 'trnzk.org', desc: 'Term bookings with deposits, payment plans and class caps for a sewing school in Lennox Head. The owner now changes dates each term and little else.', figs: [['Terms booked through it', '3'], ['Weekly class slots', '7']] },
  { name: 'Teddy', href: 'https://www.teddycalls.com', site: 'teddycalls.com', desc: 'Check-in calls between coaching sessions.' },
  { name: 'AcuApp', href: 'https://www.acuapp.io', site: 'acuapp.io', desc: 'Board exam prep for acupuncturists.' },
  { name: 'iEmerge', href: 'https://apps.apple.com/pl/app/iemerge-app/id6503445578', site: 'App Store', desc: 'A wellness app on the iOS App Store.' },
]

const playdayParts = [
  ['Bookings', 'Classes, camps, birthday parties, class packs and memberships, with waitlists when a session fills'],
  ['Payments', 'Square checkout, gift cards, promo codes, sibling discounts and recurring membership billing'],
  ['Invoicing', 'Party deposits and final invoices, partner invoices, all tracked from enquiry to paid'],
  ['Scheduling', 'One calendar across every studio, with teachers, capacity and check-in per session'],
]

const opensNewTab = <span className="sr-only"> (opens in a new tab)</span>

export default function HomePage() {
  const band = photo('band')
  const seated = photo('alex-seated')
  return (
    <>
      <style>{`
        /* After hours. The shop is shut, the lights are low, and the work is still getting done.
           Light carries meaning: only what is switched on (the ask box, a client's figure, the booking button) is lit. */
        :root {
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
        * { box-sizing: border-box; }
        html { scroll-behavior: smooth; background: var(--night); }
        body { position: relative; margin: 0; background: var(--night); color: var(--cream); font: 400 1.125rem/1.62 var(--sans); -webkit-font-smoothing: antialiased; }
        /* Film grain over everything, very faint. */
        body::after { content: ''; position: absolute; inset: 0; z-index: 50; pointer-events: none; opacity: .07; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
        ::selection { background: var(--lamp); color: var(--night); }
        a { color: inherit; }
        :focus-visible { outline: 2px solid var(--lamp); outline-offset: 4px; }
        h1, h2, h3 { margin: 0; font-family: var(--display); font-weight: 500; letter-spacing: -.005em; text-wrap: balance; }
        p { margin: 0; text-wrap: pretty; }
        .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
        .wrap { width: min(1440px, 100%); margin: 0 auto; padding: 0 var(--gutter); }
        .skip { position: absolute; left: var(--gutter); top: -80px; z-index: 60; padding: 12px 18px; background: var(--lamp); color: var(--night); font-weight: 700; text-decoration: none; }
        .skip:focus { top: 12px; }
        .textlink { display: inline-flex; align-items: center; min-height: 44px; font-weight: 700; font-size: 1.0625rem; text-decoration: underline; text-underline-offset: 6px; text-decoration-thickness: 1px; }
        /* Links inside a sentence keep the sentence's line height but get a full height to tap. */
        .more a, .ask-error a { padding-block: 12px; font-weight: 700; text-decoration: underline; text-underline-offset: 5px; text-decoration-thickness: 1px; }
        .more { margin-top: 18px; color: var(--dim); }
        .more a { color: var(--cream); }

        /* Header, over the hero. */
        .top { position: absolute; top: 0; left: 0; right: 0; z-index: 5; }
        .top-inner { height: 88px; display: flex; align-items: center; gap: clamp(20px, 2.6vw, 40px); }
        .mark { margin-right: auto; font: 600 1.75rem/1 var(--display); }
        .top nav { display: flex; gap: clamp(20px, 2.6vw, 40px); }
        .top nav a, .top-call { display: inline-flex; align-items: center; min-height: 44px; font-size: 1.0625rem; text-decoration: none; }
        .top nav a { color: var(--dim); transition: color .3s; }
        .top nav a:hover { color: var(--cream); }
        .top-call { font-weight: 700; color: var(--lamp); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 6px; }

        /* The hero: a bakery window, shut for the night, with the cabinet light still on. */
        .hero { position: relative; isolation: isolate; overflow: hidden; min-height: 100svh; display: flex; }
        /* The scene keeps one screen's height, so the window stays put while a conversation grows the hero. */
        .hero-scene { position: absolute; top: 0; left: 0; right: 0; height: 100svh; z-index: -1; }
        .hero-photo { object-fit: cover; object-position: 16% 42%; filter: brightness(.7) contrast(1.32) saturate(1.3) sepia(.4) hue-rotate(-7deg);
          /* Only the cabinet stays lit. The room around it falls away to night. */
          -webkit-mask-image: radial-gradient(ellipse 42% 56% at 73% 36%, #000 30%, rgb(0 0 0 / .4) 66%, transparent 100%);
          mask-image: radial-gradient(ellipse 42% 56% at 73% 36%, #000 30%, rgb(0 0 0 / .4) 66%, transparent 100%); }
        .hero-grade { position: absolute; inset: 0; background:
          linear-gradient(90deg, oklch(16.5% .014 55 / .92) 0%, oklch(16.5% .014 55 / .72) 36%, oklch(16.5% .014 55 / 0) 60%),
          linear-gradient(0deg, oklch(16.5% .014 55) 0%, oklch(16.5% .014 55 / .9) 20%, oklch(16.5% .014 55 / 0) 50%),
          linear-gradient(180deg, oklch(16.5% .014 55 / .7) 0%, oklch(16.5% .014 55 / 0) 20%); }
        .hero-light { position: absolute; inset: 0; mix-blend-mode: screen; background: radial-gradient(ellipse 40% 24% at 72% 14%, oklch(80% .15 70 / .24), transparent 70%), radial-gradient(ellipse 32% 40% at 74% 40%, oklch(76% .15 64 / .15), transparent 72%); }
        .hero-dark { position: absolute; inset: 0; background: var(--night); opacity: 0; }
        .hero-inner { position: relative; width: 100%; display: flex; flex-direction: column; justify-content: flex-end; padding-top: 128px; padding-bottom: clamp(28px, 3vw, 44px); }
        .hero-text { max-width: 760px; }
        h1 { font-size: clamp(2.75rem, 5.1vw, 5.1rem); line-height: .98; max-width: 12.5em; }
        .lead { margin-top: 22px; max-width: 46ch; font-size: clamp(1.125rem, 1.35vw, 1.25rem); line-height: 1.6; }

        /* The ask box: the one lit field in the dark. */
        .ask { margin-top: 34px; max-width: 640px; }
        .ask-label { display: block; margin-bottom: 12px; font-weight: 700; font-size: 1.1875rem; line-height: 1.35; }
        .ask-field { position: relative; display: flex; align-items: flex-end; gap: 10px; padding: 6px 6px 6px 18px; background: var(--field); border: 1px solid oklch(86% .115 80 / .8); border-radius: 3px; transition: border-color .5s var(--ease); }
        .ask-field::before { content: ''; position: absolute; inset: -1px; z-index: -1; border-radius: inherit; pointer-events: none; box-shadow: 0 0 22px -2px oklch(75% .15 62 / .42), 0 0 80px -6px oklch(75% .15 62 / .3), 0 18px 120px -10px oklch(75% .15 62 / .22), inset 0 0 28px oklch(75% .15 62 / .08); }
        .ask-field::after { content: ''; position: absolute; inset: -1px; border-radius: inherit; pointer-events: none; box-shadow: 0 0 34px 0 oklch(80% .14 70 / .5), 0 0 120px 0 oklch(75% .15 62 / .32); opacity: 0; transition: opacity .5s var(--ease); }
        .ask-field:focus-within { border-color: var(--lamp-core); }
        .ask-field:focus-within::after { opacity: 1; }
        .ask-input { flex: 1; min-width: 0; min-height: 52px; max-height: 9.5em; field-sizing: content; resize: none; margin: 0; padding: 12px 0; background: transparent; border: 0; color: var(--cream); caret-color: var(--lamp); font: 400 1.125rem/1.5 var(--sans); }
        .ask-input::placeholder { color: var(--faint); opacity: 1; }
        .ask-input:focus-visible { outline: none; }
        .ask-send { flex: none; min-height: 52px; min-width: 76px; padding: 0 22px; border: 0; border-radius: 2px; background: var(--lamp); color: var(--night); font: 700 1.0625rem/1 var(--sans); white-space: nowrap; cursor: pointer; transition: background .3s; }
        .ask-send:hover { background: var(--lamp-core); }
        .ask-send[aria-disabled="true"] { background: var(--line); color: var(--dim); cursor: default; }
        .ask-send:focus-visible { outline-offset: 3px; }
        .ask-note { margin-top: 10px; color: var(--dim); font-size: 1.0625rem; line-height: 1.5; }
        .ask-notes:not(:empty) { margin-bottom: 22px; }
        .ask-q { color: var(--dim); font-size: 1.0625rem; line-height: 1.5; overflow-wrap: anywhere; }
        .ask-a { margin: 8px 0 18px; padding-bottom: 18px; border-bottom: 1px solid var(--line); font-size: 1.125rem; line-height: 1.62; white-space: pre-wrap; overflow-wrap: anywhere; }
        .ask-wait { color: var(--dim); }
        .ask-error, .ask-full { margin-top: 14px; font-weight: 700; }
        .ask-error a { color: var(--lamp); }
        .ask-read { margin: -6px 0 18px; }
        .ask-read button { padding-block: 12px; color: var(--lamp); font: inherit; font-weight: 700; text-align: left; text-decoration: underline; text-underline-offset: 5px; text-decoration-thickness: 1px; cursor: pointer; }
        /* Each word arrives warm and cools to the reading colour, like a filament settling. */
        .w { animation: cool 1.4s var(--ease) both; }
        @keyframes cool { from { color: var(--lamp-core); text-shadow: 0 0 10px oklch(75% .15 62 / .9); } to { color: var(--cream); text-shadow: 0 0 10px oklch(75% .15 62 / 0); } }

        .hero-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 30px; margin-top: 30px; }
        .button-quiet { display: inline-flex; align-items: center; min-height: 52px; padding: 0 24px; border: 1px solid oklch(93% .02 82 / .7); border-radius: 2px; color: var(--cream); font-weight: 700; font-size: 1.0625rem; text-decoration: none; transition: border-color .3s, background .3s; }
        .button-quiet:hover { border-color: var(--cream); background: oklch(93% .02 82 / .06); }

        /* A few dated lines from the day book along the foot of the window, like the counter. A record, not a feed. */
        .log { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 13fr); gap: 0 clamp(24px, 3vw, 48px); margin-top: clamp(36px, 4.4vw, 60px); padding-top: 18px; border-top: 1px solid oklch(86% .115 80 / .4); }
        .log h2 { font: 700 1.0625rem/1.4 var(--sans); }
        .log-sub { margin-top: 2px; color: var(--dim); font-size: 1.0625rem; line-height: 1.45; }
        .log .textlink { margin-top: 4px; }
        .log ol { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 clamp(24px, 3vw, 48px); list-style: none; margin: 0; padding: 0; }
        .log li { padding-left: clamp(24px, 3vw, 48px); border-left: 1px solid var(--line); }
        .log-when { display: flex; flex-wrap: wrap; gap: 0 12px; align-items: baseline; font-size: 1.0625rem; }
        .log-when time { font-weight: 700; }
        .log-when > span { color: var(--dim); }
        .log-did { margin-top: 4px; font-size: 1.0625rem; line-height: 1.5; }
        .log-for { margin-top: 2px; color: var(--dim); font-size: 1.0625rem; line-height: 1.45; }

        /* Client figures are lit like signs in a window. */
        .signs { padding: clamp(96px, 12vw, 190px) 0 clamp(80px, 10vw, 160px); }
        .client + .client { margin-top: clamp(120px, 15vw, 240px); }
        .client h2 { font-size: clamp(2.5rem, 4.4vw, 4.25rem); line-height: 1; }
        .client-where { margin-top: 10px; color: var(--dim); font-size: 1.125rem; }
        .client-where a { display: inline-flex; align-items: center; min-height: 44px; color: var(--cream); font-weight: 700; text-decoration: underline; text-underline-offset: 6px; text-decoration-thickness: 1px; }
        .sign { margin: 0; }
        .sign-fig { display: block; font-family: var(--display); font-weight: 400; line-height: .8; letter-spacing: -.02em; font-variant-numeric: lining-nums; color: var(--lamp-core); text-shadow: 0 0 .03em oklch(90% .1 82 / .85), 0 0 .14em oklch(75% .15 62 / .55), 0 0 .42em oklch(75% .15 62 / .32); }
        .sign-label { display: block; font-weight: 700; font-size: 1.25rem; line-height: 1.35; }
        .client-story h3 { font-size: clamp(1.75rem, 2.4vw, 2.25rem); line-height: 1.08; max-width: 18ch; }
        .client-story > p:not(.more) { margin-top: 16px; max-width: 54ch; }
        .figs { width: 100%; margin-top: 30px; border-collapse: collapse; border-top: 1px solid oklch(86% .115 80 / .45); font-variant-numeric: lining-nums tabular-nums; }
        .figs th { padding: 14px 20px 14px 0; text-align: left; font-weight: 400; color: var(--dim); }
        .figs td { width: 1%; padding: 10px 0; white-space: nowrap; text-align: right; font: 400 2.125rem/1 var(--display); color: var(--lamp); }
        .figs tr + tr > * { border-top: 1px solid var(--line); }
        .parts { margin: 28px 0 0; padding: 0; list-style: none; border-top: 1px solid var(--line); }
        .parts li { display: grid; grid-template-columns: minmax(0, 7.5em) minmax(0, 1fr); gap: 4px 20px; padding: 12px 0; border-bottom: 1px solid var(--line); font-size: 1.0625rem; line-height: 1.5; }
        .parts b { font-weight: 700; }
        .parts span { color: var(--dim); }
        .quote { margin: 34px 0 0; max-width: 32ch; font: 400 clamp(1.5rem, 2vw, 1.875rem)/1.2 var(--display); }
        .quote cite { display: block; margin-top: 14px; font: 400 1.0625rem/1.4 var(--sans); font-style: normal; color: var(--dim); }
        .screen { position: relative; }
        .screen video { display: block; width: 100%; height: auto; aspect-ratio: 16 / 10; object-fit: cover; background: var(--night-2); filter: brightness(.86) saturate(.92); }
        .screen-toggle { position: absolute; right: 10px; bottom: 10px; min-width: 64px; min-height: 44px; padding: 0 14px; border: 1px solid var(--cream); border-radius: 2px; background: var(--night); color: var(--cream); font: 700 1.0625rem/1 var(--sans); cursor: pointer; }

        /* Adventureline: the sign spans the page, the story and the screen sit under it. */
        .client-a .sign { display: grid; grid-template-columns: auto minmax(0, 16ch); justify-content: start; align-items: end; gap: 0 clamp(20px, 3vw, 48px); margin-top: clamp(24px, 3vw, 44px); }
        .client-a .sign-fig { font-size: clamp(8rem, 24vw, 22rem); }
        .client-a .sign-label { padding-bottom: .9em; }
        .client-a .client-body { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: clamp(32px, 6vw, 110px); margin-top: clamp(40px, 5vw, 80px); align-items: start; }

        /* Playday: screen first and large, the sign inside the narrower column. */
        .client-b { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); gap: clamp(32px, 5vw, 96px); align-items: start; }
        .client-b .screen { position: sticky; top: 40px; }
        .client-b .sign { margin-top: clamp(28px, 3.4vw, 48px); }
        .client-b .sign-fig { font-size: clamp(5.5rem, 11vw, 10.5rem); }
        .client-b .sign-label { margin-top: 18px; max-width: 22ch; }
        .client-b .client-story { margin-top: 40px; }

        /* More builds: a dense ruled index after the two big stories. Figures stay lamp coloured but unlit. */
        .builds { padding: 0 0 clamp(80px, 9vw, 140px); }
        .builds h2 { font-size: clamp(2rem, 3vw, 2.75rem); line-height: 1.04; }
        .build-list { margin: clamp(24px, 3vw, 40px) 0 0; padding: 0; list-style: none; border-top: 1px solid oklch(86% .115 80 / .45); }
        .build { display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 5fr) minmax(0, 5fr); gap: 6px clamp(20px, 3vw, 48px); align-items: start; padding: 18px 0; border-bottom: 1px solid var(--line); }
        .build h3 { font-size: clamp(1.5rem, 2vw, 1.875rem); line-height: 1.1; }
        .build h3 a { display: inline-block; min-width: 44px; padding-block: 9px; text-decoration: none; }
        .build h3 a:hover { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 6px; }
        .build-site { color: var(--dim); font-size: 1.0625rem; }
        .build-desc { padding-top: 8px; color: var(--dim); max-width: 46ch; }
        .build-figs { margin: 0; padding-top: 4px; font-variant-numeric: lining-nums tabular-nums; }
        .build-figs div { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; padding: 4px 0; }
        .build-figs div + div { border-top: 1px solid var(--line); }
        .build-figs dt { color: var(--dim); font-size: 1.0625rem; line-height: 1.4; }
        .build-figs dd { margin: 0; white-space: nowrap; font: 400 1.5rem/1.2 var(--display); color: var(--lamp); }

        /* The day book, under a pool of lamplight. Dense and plain. */
        .daybook-sec { padding: clamp(64px, 8vw, 116px) 0 clamp(72px, 9vw, 128px); background: radial-gradient(ellipse 56% 380px at 50% 0, oklch(75% .15 62 / .11), transparent 100%), var(--night-2); }
        .daybook-head { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px clamp(32px, 6vw, 110px); align-items: end; margin-bottom: clamp(28px, 3.4vw, 48px); }
        .daybook-head h2 { font-size: clamp(2.25rem, 3.8vw, 3.5rem); line-height: 1.02; max-width: 15ch; }
        .daybook-head p { max-width: 50ch; }
        .daybook { width: 100%; border-collapse: collapse; font-variant-numeric: lining-nums tabular-nums; }
        .daybook caption { caption-side: top; padding-bottom: 12px; text-align: left; color: var(--dim); font-size: 1.0625rem; }
        .daybook th, .daybook td { padding: 16px 28px 16px 0; text-align: left; vertical-align: top; }
        .daybook th:last-child, .daybook td:last-child { padding-right: 0; }
        .daybook thead th { padding-top: 12px; padding-bottom: 12px; border-top: 1px solid oklch(86% .115 80 / .45); border-bottom: 1px solid var(--line); color: var(--dim); font-size: 1.0625rem; font-weight: 700; }
        .daybook tbody tr + tr > td { border-top: 1px solid var(--line); }
        .daybook tbody tr:last-child > td { border-bottom: 1px solid var(--line); }
        .db-date { width: 12em; white-space: nowrap; }
        .db-date time { font: 600 1.5rem/1.1 var(--display); }
        .db-time { display: block; margin-top: 2px; color: var(--dim); font-size: 1.0625rem; }
        .db-for { width: 26%; color: var(--dim); }

        /* What I do: a tight ruled list. The agents line is the one that stays lit after closing. */
        .services { padding: clamp(64px, 8vw, 120px) 0 clamp(56px, 7vw, 96px); }
        .services-grid { display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 7fr); gap: clamp(32px, 6vw, 110px); align-items: start; }
        .services h2 { font-size: clamp(2.25rem, 3.8vw, 3.5rem); line-height: 1.02; max-width: 12ch; }
        .services-text { position: sticky; top: 48px; }
        .services-text > p:not(.more) { margin-top: 22px; max-width: 38ch; }
        .services-text .more { max-width: 38ch; }
        .offers { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
        .offer { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 8px clamp(20px, 3vw, 48px); padding: 26px 0; border-bottom: 1px solid var(--line); }
        .offer h3 { font-size: clamp(1.625rem, 2.2vw, 2.125rem); line-height: 1.06; }
        .offer p { max-width: 52ch; color: var(--dim); }
        .offer-lit h3 { color: var(--lamp-core); text-shadow: 0 0 18px oklch(75% .15 62 / .45); }
        .offer-lit p { color: var(--cream); }

        /* The free site report: a smaller way in, said in one sentence. */
        .report { padding: clamp(56px, 7vw, 104px) 0; background: radial-gradient(ellipse 40% 90% at 100% 50%, oklch(75% .15 62 / .07), transparent 100%), var(--night-2); }
        .report h2 { font-size: clamp(2.25rem, 4.6vw, 4.25rem); line-height: 1.04; max-width: 25ch; }
        .report h2 a { text-decoration-line: underline; text-decoration-color: var(--lamp); text-decoration-thickness: 2px; text-underline-offset: .14em; transition: color .3s; }
        .report h2 a:hover { color: var(--lamp-core); }
        .report p { margin-top: 22px; max-width: 54ch; color: var(--dim); }

        /* Close: the biggest words on the page, and the one lit button. */
        .contact { padding: clamp(80px, 10vw, 156px) 0 clamp(80px, 10vw, 140px); background: radial-gradient(ellipse 50% 60% at 18% 100%, oklch(75% .15 62 / .09), transparent 100%), var(--night); }
        .contact h2 { font-size: clamp(3.25rem, 8vw, 8rem); line-height: .92; max-width: 11ch; }
        .contact-grid { display: grid; grid-template-columns: minmax(0, 6fr) minmax(0, 5fr); gap: clamp(40px, 7vw, 130px); margin-top: clamp(40px, 5vw, 72px); align-items: start; }
        .me { display: grid; grid-template-columns: clamp(150px, 15vw, 230px) minmax(0, 1fr); gap: clamp(20px, 3vw, 40px); align-items: end; }
        .me-photo { position: relative; }
        .me-photo img { display: block; width: 100%; height: auto; background: var(--night-2); filter: sepia(.32) saturate(.88) brightness(.82) contrast(1.06); }
        .me-photo::after { content: ''; position: absolute; inset: 0; background: linear-gradient(200deg, oklch(78% .14 66 / .14), transparent 45%), linear-gradient(0deg, oklch(16.5% .014 55 / .7), transparent 40%); }
        .me p + p { margin-top: 14px; }
        .contact-copy { font-size: 1.25rem; line-height: 1.55; max-width: 40ch; }
        .contact-ways { display: flex; flex-direction: column; align-items: flex-start; gap: 16px; margin-top: 28px; }
        .button { display: inline-flex; align-items: center; min-height: 56px; padding: 0 28px; border-radius: 2px; background: var(--lamp); color: var(--night); font-weight: 700; font-size: 1.125rem; text-decoration: none; box-shadow: 0 0 40px -6px oklch(75% .15 62 / .55); transition: background .3s, box-shadow .3s; }
        .button:hover { background: var(--lamp-core); box-shadow: 0 0 56px -4px oklch(75% .15 62 / .7); }
        .email { display: inline-flex; align-items: center; min-height: 44px; font-weight: 700; text-decoration: underline; text-underline-offset: 6px; text-decoration-thickness: 1px; overflow-wrap: anywhere; }
        .wa { margin-top: 44px; border-top: 1px solid var(--line); }
        .wa-title { padding-top: 20px; font-weight: 700; }
        .wa-label { display: block; margin-top: 18px; color: var(--dim); font-size: 1.0625rem; }
        .wa-input { display: block; width: 100%; min-height: 48px; margin: 0; padding: 10px 0 12px; background: transparent; border: 0; border-bottom: 1px solid var(--dim); border-radius: 0; color: var(--cream); font: 400 1.125rem/1.5 var(--sans); resize: vertical; }
        .wa-input:focus-visible { outline: none; border-bottom: 2px solid var(--lamp); padding-bottom: 11px; }
        .wa-input::placeholder { color: var(--faint); opacity: 1; }
        .wa-button { min-height: 52px; margin-top: 24px; padding: 0 24px; background: transparent; border: 1px solid oklch(93% .02 82 / .7); border-radius: 2px; color: var(--cream); font: 700 1.0625rem/1 var(--sans); cursor: pointer; }
        .wa-button:hover { border-color: var(--cream); }

        footer { border-top: 1px solid var(--line); }
        .footer { display: flex; justify-content: space-between; gap: 12px 24px; flex-wrap: wrap; padding-top: 28px; padding-bottom: 28px; color: var(--dim); font-size: 1.0625rem; }

        /* Motion: the lights come up once on arrival, the signs warm as they come into view, and nothing else moves on its own. */
        @keyframes lightsOn { from { opacity: 1; } to { opacity: 0; } }
        @keyframes settle { from { transform: scale(1.07); } to { transform: none; } }
        @keyframes glowOn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes signOn {
          from { color: oklch(48% .06 66); text-shadow: 0 0 .03em oklch(90% .1 82 / 0), 0 0 .14em oklch(75% .15 62 / 0), 0 0 .42em oklch(75% .15 62 / 0); }
          to { color: var(--lamp-core); text-shadow: 0 0 .03em oklch(90% .1 82 / .85), 0 0 .14em oklch(75% .15 62 / .55), 0 0 .42em oklch(75% .15 62 / .32); }
        }
        @media (prefers-reduced-motion: no-preference) {
          .hero-dark { animation: lightsOn 2.8s var(--ease) .15s both; }
          .hero-photo { animation: settle 22s var(--ease) both; }
          .ask-field::before { animation: glowOn 2.4s var(--ease) 1.1s both; }
          @supports (animation-timeline: view()) {
            .sign-fig { animation: signOn linear both; animation-timeline: view(); animation-range: entry 30% cover 45%; }
          }
        }
        @media (prefers-reduced-motion: reduce) {
          html { scroll-behavior: auto; }
          .w { animation: none; }
          * { transition: none !important; }
        }

        /* Below 1081px the text column covers the cabinet, so the window sits above the words as a band, as on phones. */
        @media (max-width: 1080px) {
          .hero { display: block; min-height: 0; }
          .hero-scene { bottom: auto; height: 46svh; }
          .hero-photo { object-position: 90% 46%; filter: brightness(.6) contrast(1.42) saturate(1.3) sepia(.42) hue-rotate(-7deg); -webkit-mask-image: radial-gradient(ellipse 80% 72% at 62% 36%, #000 38%, rgb(0 0 0 / .35) 72%, transparent 100%); mask-image: radial-gradient(ellipse 80% 72% at 62% 36%, #000 38%, rgb(0 0 0 / .35) 72%, transparent 100%); }
          .hero-grade { background:
            linear-gradient(0deg, oklch(16.5% .014 55) 0%, oklch(16.5% .014 55 / .55) 34%, oklch(16.5% .014 55 / 0) 70%),
            linear-gradient(180deg, oklch(16.5% .014 55 / .85) 0%, oklch(16.5% .014 55 / 0) 30%); }
          .hero-light { background: radial-gradient(ellipse 70% 50% at 60% 40%, oklch(78% .15 66 / .18), transparent 72%); }
          .hero-inner { padding-top: calc(46svh - 96px); padding-bottom: 56px; }
          .log { grid-template-columns: 1fr; gap: 14px; max-width: 640px; margin-top: 48px; }
          .log ol { grid-template-columns: 1fr; }
          .log li { padding: 14px 0 0; border-left: 0; border-top: 1px solid var(--line); }
          .log li + li { margin-top: 14px; }
          .client-a .client-body, .client-b, .services-grid, .contact-grid { grid-template-columns: 1fr; }
          .client-b .screen { position: relative; top: auto; }
          .services-text { position: static; }
          .daybook-head { grid-template-columns: 1fr; }
          .build { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
          .build-desc { grid-column: 1; }
          .build-figs { grid-column: 2; grid-row: 1 / span 2; }
        }

        /* Tablets: a wide, short band shows the whole photo, so the figure at its left edge fades out. */
        @media (min-width: 761px) and (max-width: 1080px) {
          .hero-photo { -webkit-mask-image: radial-gradient(ellipse 58% 78% at 68% 36%, #000 40%, rgb(0 0 0 / .35) 72%, transparent 100%); mask-image: radial-gradient(ellipse 58% 78% at 68% 36%, #000 40%, rgb(0 0 0 / .35) 72%, transparent 100%); }
        }

        /* Small laptops: the conversation and the note under the ask box stay in the dark left of the window. */
        @media (min-width: 1081px) and (max-width: 1279px) {
          .ask-notes { max-width: 500px; }
          .ask-note { max-width: 44ch; }
        }

        /* Phone */
        @media (max-width: 760px) {
          .top-inner { height: 68px; }
          .mark { font-size: 1.5rem; }
          .top nav { display: none; }
          h1 { font-size: clamp(2.6rem, 11.4vw, 3.4rem); line-height: 1; }
          .lead { margin-top: 18px; }
          .ask { margin-top: 28px; }
          .ask-field { padding-left: 14px; }
          .ask-send { padding: 0 18px; min-width: 64px; }
          .hero-actions { margin-top: 26px; gap: 6px 24px; }
          .client-a .sign { grid-template-columns: 1fr; }
          .client-a .sign-fig { font-size: clamp(7.5rem, 38vw, 10rem); }
          .client-a .sign-label { padding: 10px 0 0; }
          .client-b .sign-fig { font-size: clamp(5rem, 26vw, 7rem); }
          .figs td { font-size: 1.75rem; }
          .parts li { grid-template-columns: 1fr; }
          .build { grid-template-columns: 1fr; padding: 20px 0; }
          .build-desc, .build-figs { grid-column: 1; grid-row: auto; }
          .daybook thead { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); }
          .daybook, .daybook tbody, .daybook tr, .daybook td { display: block; width: auto; }
          .daybook caption { display: block; }
          .daybook tbody { border-top: 1px solid oklch(86% .115 80 / .45); }
          .daybook tr { padding: 16px 0; }
          .daybook tbody tr + tr { border-top: 1px solid var(--line); }
          .daybook td, .daybook tbody tr + tr > td, .daybook tbody tr:last-child > td { padding: 0; border: 0; }
          .db-date { display: flex !important; flex-wrap: wrap; align-items: baseline; gap: 0 12px; white-space: normal; }
          .db-time { display: inline; margin: 0; }
          .db-for { margin-top: 6px; }
          .daybook td:last-child { margin-top: 2px; }
          .offer { grid-template-columns: 1fr; padding: 22px 0; }
          .me { grid-template-columns: 1fr; }
          .me-photo { width: 180px; }
          .contact h2 { font-size: clamp(3.25rem, 15vw, 4.5rem); }
          .footer { flex-direction: column; }
        }
      `}</style>

      <a className="skip" href="#content">Skip to the page</a>

      <header className="top">
        <div className="wrap top-inner">
          <p className="mark">Alexander Grant</p>
          <nav aria-label="Main navigation">
            <a href="#work">Client work</a>
            {hasNightShift && <a href="#daybook">The day book</a>}
            <a href="#services">How I work</a>
          </nav>
          <a className="top-call" href="/book">Book a call</a>
        </div>
      </header>

      <main id="content">
        <section className="hero">
          <div className="hero-scene">
            {band && <Image className="hero-photo" src={band.src} alt={band.alt} fill sizes="(max-width: 1080px) max(100vw, 108vh), max(100vw, 233vh)" loading="eager" fetchPriority="high" />}
            <div className="hero-grade" aria-hidden="true" />
            <div className="hero-light" aria-hidden="true" />
            <div className="hero-dark" aria-hidden="true" />
          </div>

          <div className="wrap hero-inner">
            <div className="hero-text">
              <h1>I put AI to work for independent shops and studios.</h1>
              <p className="lead">I run your ads, search and email and build your software, with AI agents doing the routine work around the clock. You get what used to take a team, and a plain report each month on what it did to your sales.</p>
              <AskBox />
              <div className="hero-actions">
                <a className="button-quiet" href="/book">Book a 15 minute call</a>
                <a className="textlink" href="#contact">Or send me a message</a>
              </div>
            </div>

            {hasNightShift && (
              <aside className="log" aria-labelledby="log-title">
                <div>
                  <h2 id="log-title">From my day book</h2>
                  <p className="log-sub">Dated jobs done by my agents and scheduled runs.</p>
                  <a className="textlink" href="#daybook">Read the day book</a>
                </div>
                <NightShiftLatest />
              </aside>
            )}
          </div>
        </section>

        <section className="signs" id="work" aria-label="Client work">
          <article className="wrap client client-a" aria-labelledby="adventureline">
            <h2 id="adventureline">Adventureline</h2>
            <p className="client-where">Outdoor apparel on Shopify, Australia. <a href="https://adventureline.com.au" target="_blank" rel="noopener noreferrer">adventureline.com.au{opensNewTab}</a></p>
            <p className="sign"><span className="sign-fig">+69%</span><span className="sign-label">July sales, year on year</span></p>
            <div className="client-body">
              <div className="client-story">
                <h3>The biggest month in the brand’s history.</h3>
                <p>A well-loved outdoor brand was spending on Google and Meta every month without a clear line from the spend to the orders. I took over the accounts, rebuilt the campaigns around the products that actually sell, rewrote 22 collections and 57 products for search, and fixed the email automations that had been promising a discount code that didn’t exist.</p>
                <p>June set a record. When the owners asked to spend less, I cut Google ad spend by 29% from June to July and each dollar of ads brought in more sales than before. Once a month they get a one-page report in plain words: what we spent, what it brought in, what changes next.</p>
                <p className="more">More on <Link href="/shopify-marketing-for-independent-stores">Shopify SEO, ads and email for independent stores</Link>.</p>
                <table className="figs">
                  <caption className="sr-only">Adventureline, more figures</caption>
                  <tbody>
                    <tr><th scope="row">July orders, year on year</th><td>+84%</td></tr>
                    <tr><th scope="row">Winter season sales</th><td>+34%</td></tr>
                    <tr><th scope="row">Search position, July, year on year</th><td>31 to 17</td></tr>
                  </tbody>
                </table>
              </div>
              <div>
                <ScreenVideo slug="adventureline" label="Adventureline" />
                <blockquote className="quote">“Numbers are moving in the right direction which is great. Thanks again for steering us in the right direction!”<cite>Matt Browne, Owner</cite></blockquote>
              </div>
            </div>
          </article>

          <article className="wrap client client-b" aria-labelledby="playday">
            <ScreenVideo slug="playday" label="Playday" />
            <div>
              <h2 id="playday">Playday</h2>
              <p className="client-where">Children’s art studios, New York and Hoboken. <a href="https://www.playday.com" target="_blank" rel="noopener noreferrer">playday.com{opensNewTab}</a></p>
              <p className="sign"><span className="sign-fig">30,844</span><span className="sign-label">People using it since the August launch</span></p>
              <div className="client-story">
                <h3>One booking system, written for how the studios actually work.</h3>
                <p>Six studios each had a Wix site, and staff tracked classes, camps and parties in spreadsheets. I replaced them with one platform. Families book and pay online, staff run every studio from one admin, and the confirmations, reminders and review requests go out on their own.</p>
                <p>The new Tribeca studio opened on it and was full for its first weekend.</p>
                <p className="more">More on <Link href="/wix-booking-alternative">moving off Wix Bookings</Link> and <Link href="/custom-booking-software-for-studios">booking software for art and class studios</Link>.</p>
                <ul className="parts">
                  {playdayParts.map(([name, what]) => <li key={name}><b>{name}</b><span>{what}</span></li>)}
                </ul>
                <table className="figs">
                  <caption className="sr-only">Playday, more figures</caption>
                  <tbody>
                    <tr><th scope="row">Studios live on it</th><td>8</td></tr>
                    <tr><th scope="row">Families booked, Tribeca opening weekend</th><td>35</td></tr>
                    <tr><th scope="row">Children added by their families</th><td>2,277</td></tr>
                  </tbody>
                </table>
                <blockquote className="quote">“Thanks so much for the incredible work you are putting into this.”<cite>Megan Smith, Director of Family Relations</cite></blockquote>
              </div>
            </div>
          </article>
        </section>

        <section className="builds" id="builds" aria-labelledby="builds-title">
          <div className="wrap">
            <h2 id="builds-title">Other sites and apps I’ve built.</h2>
            <ul className="build-list">
              {builds.map(b => (
                <li className="build" key={b.name}>
                  <div>
                    <h3><a href={b.href} target="_blank" rel="noopener noreferrer">{b.name}{opensNewTab}</a></h3>
                    <p className="build-site" aria-hidden="true">{b.site}</p>
                  </div>
                  <p className="build-desc">{b.desc}</p>
                  {b.figs && (
                    <dl className="build-figs">
                      {b.figs.map(([label, figure]) => <div key={label}><dt>{label}</dt><dd>{figure}</dd></div>)}
                    </dl>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {hasNightShift && (
          <section className="daybook-sec" id="daybook" aria-labelledby="daybook-title">
            <div className="wrap">
              <div className="daybook-head">
                <h2 id="daybook-title">The day book</h2>
                <p>What the agents did, line by line. Each line is a job an AI agent did under my direction, or a scheduled run did on its own, on the date shown. It is the steady work behind the numbers above.</p>
              </div>
              <NightShift />
            </div>
          </section>
        )}

        <section className="services" id="services" aria-labelledby="services-title">
          <div className="wrap services-grid">
            <div className="services-text">
              <h2 id="services-title">What you can hire me for.</h2>
              <p>Everything I do for a client is measured in what shows up in the till. If a service doesn’t move that number, I’ll tell you, and we stop doing it.</p>
              <p className="more">More on <Link href="/custom-software-for-small-business">custom software for small business</Link>, or read the <Link href="/articles">articles</Link> on how the work goes.</p>
            </div>
            <ul className="offers">
              {services.map(s => (
                <li className={s.lit ? 'offer offer-lit' : 'offer'} key={s.title}>
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="report" aria-labelledby="report-title">
          <div className="wrap">
            <h2 id="report-title">Not ready to talk yet? <Link href="/site-report">Get a free report on your website.</Link></h2>
            <p>Type in your website’s address and in about half a minute read a short report in plain English: how it shows up on Google, how easy it is to book or buy, speed and trust. Free.</p>
          </div>
        </section>

        <section className="contact" id="contact" aria-labelledby="contact-title">
          <div className="wrap">
            <h2 id="contact-title">Tell me about your business.</h2>
            <div className="contact-grid">
              <div className="me">
                {seated && <div className="me-photo"><Image src={seated.src} width={seated.width} height={seated.height} alt={seated.alt} sizes="(max-width: 760px) 180px, 230px" /></div>}
                <div>
                  <p>I’m Alex. I work from New York with a small number of independent businesses at a time: shops, studios and services that are too big for off-the-shelf tools and too small for an agency.</p>
                  <p>I run the ads, search and email that bring customers in, and I build the booking, store and back-office software that keeps them. AI agents do the routine part of both: the checking, the chasing, the first drafts, the reminders. That is how one person covers what used to take a team, and why the work carries on after you close.</p>
                </div>
              </div>
              <div>
                <p className="contact-copy">Book a free 15 minute call, or send me a message about what you sell and what isn’t working. I’ll tell you honestly whether I can help.</p>
                <div className="contact-ways">
                  <a className="button" href="/book">Book a 15 minute call</a>
                  <a className="email" href="mailto:alexandergrantapp@gmail.com">alexandergrantapp@gmail.com</a>
                </div>
                <div className="wa">
                  <p className="wa-title">Or send me a message on WhatsApp</p>
                  <WhatsAppForm />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer><div className="wrap footer"><span>Alexander Grant</span><span>New York, working internationally</span><span>© 2026</span></div></footer>
    </>
  )
}
