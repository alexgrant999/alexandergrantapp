import Link from 'next/link'
import { ArticleShell, articleMetadata, articleViewport } from '@/components/articles/ArticleShell'
import { getArticle } from '@/components/articles/articles'

const article = getArticle('birthday-party-booking-system-for-studios')

export const metadata = articleMetadata(article)
export const viewport = articleViewport

const related = [
  { href: '/custom-booking-software-for-studios', label: 'Booking software built around how your studio runs' },
  { href: '/custom-software-for-small-business', label: 'One system instead of forms, email and spreadsheets' },
]

export default function Page() {
  return (
    <ArticleShell article={article} related={related}>
      <h2>Why a party isn’t a class booking</h2>
      <p>A parent books a class the way they buy a cinema ticket. Pick a time, pay, done.</p>
      <p>A party is a small sale with stages. The parent asks about a date. Someone at the studio replies. A deposit holds the room. There’s a contract, a headcount, extras to choose, and a final invoice close to the day. It runs over weeks and passes between two or three members of staff.</p>
      <p>Most booking products are built for the cinema ticket. So the party side ends up in a web form, an inbox and a spreadsheet, held together by one person who remembers where each family is up to.</p>

      <h2>Where it goes wrong</h2>
      <ul>
        <li>Two families are offered the same Saturday, because the form can’t see the calendar.</li>
        <li>An enquiry sits unanswered over a weekend, and the parent books somewhere else.</li>
        <li>The deposit is paid by one method and the balance by another, and someone matches them by hand.</li>
        <li>Nobody can say how many enquiries came in last month or how many turned into parties.</li>
        <li>The person who runs parties goes on leave, and the knowledge goes with them.</li>
      </ul>
      <p>None of this is about effort. The tools don’t share what they know.</p>

      <h2>How it works at Playday</h2>
      <p>Playday runs children’s art studios in New York and Hoboken, and parties are a real part of the business. When I built their booking platform, the party side got its own design. Everything below is running today.</p>
      <ol className="bk-next">
        <li><span><b>The enquiry form shows real dates.</b> The parent picks a studio and a date and sees which party times are open. Each studio has set party times in a day. Once a party is booked, that time shows as taken to the next family.</span></li>
        <li><span><b>Staff hear about it straight away.</b> Every enquiry sends an email to the staff set to receive them, person by person, so it doesn’t depend on one inbox.</span></li>
        <li><span><b>Each party moves along a board.</b> The stages are the ones the studio already used: new, contacted, deposit made, contract sent, manager contact, final invoice, invoice paid. Then completed, or lost. Anyone can open the board and see where a family is up to.</span></li>
        <li><span><b>Every stage is dated.</b> The date is stamped when a party first enters a stage. So the studio can see how long enquiries wait for a reply, and how long between a deposit and a contract.</span></li>
        <li><span><b>Deposit and balance are tracked together.</b> The deposit and the final invoice belong to the same party record, from enquiry to paid. Nobody matches payments to parties by hand.</span></li>
        <li><span><b>Extras are chosen from a list.</b> Add-ons and specialty projects are shown with a picture and a description, and there’s a free field for special requests. What the family picked travels with the party.</span></li>
      </ol>
      <p>The point of the board is that the stages were theirs. I didn’t give the studio a new process. I took the one they already ran and put it where everyone could see it.</p>

      <h2>What to ask of any party booking system</h2>
      <p>You may not need anything built. A ready-made product can run parties well. Whatever you’re looking at, these are the questions I’d ask.</p>
      <ul>
        <li>Can a parent see which dates and times are really open, per location, before they enquire?</li>
        <li>Does a booked party block that time for everyone else without a person doing it?</li>
        <li>Can it take a deposit now and a balance later, against the same booking?</li>
        <li>Can more than one member of staff see where each enquiry stands?</li>
        <li>Does it tell you how long enquiries wait, and how many are lost?</li>
        <li>Can you change the stages to match how you already work, or do you have to adopt its stages?</li>
        <li>Do party customers and class customers live in one list, so a party family can be invited to a class afterwards?</li>
        <li>If you have more than one location, can each have its own times, prices and extras?</li>
      </ul>
      <p>If a product answers yes to most of these, use it. It’ll cost less to start and you can be live quickly.</p>

      <h2>When a build makes sense</h2>
      <p>A build starts to make sense when parties are a large share of your takings and the answer to several of those questions is no. It makes more sense again when classes, camps, memberships and parties all need to sit in one place, because that’s where ready-made products tend to split into separate apps.</p>
      <p>At Playday the party board lives in the same system as the class bookings, the payments and the invoicing. A family that comes for a party is already a family in the system.</p>
      <p>I’ve written more about that choice on the page about <Link href="/custom-booking-software-for-studios">booking software built around how your studio runs</Link>. If your whole business runs across forms, email and spreadsheets and parties are only one part of it, <Link href="/custom-software-for-small-business">this page on replacing them with one system</Link> is the better place to start.</p>

      <h2>What I’d do first, whatever you use</h2>
      <p>Write down your stages. From the first message to the thank-you after the party, list each step and who does it. It’s usually the first time anyone has written them out.</p>
      <p>Then count last month. How many enquiries, how many deposits, how many parties. If you can’t count them, that tells you what the next tool has to do.</p>
    </ArticleShell>
  )
}
