import Image from 'next/image'
import Link from 'next/link'
import { ArticleShell, articleMetadata, articleViewport } from '@/components/articles/ArticleShell'
import { getArticle } from '@/components/articles/articles'

const article = getArticle('move-off-wix-without-losing-google-rankings')

export const metadata = articleMetadata(article)
export const viewport = articleViewport

const related = [
  { href: '/wix-booking-alternative', label: 'Outgrown Wix Bookings? What I replace it with' },
  { href: '/custom-booking-software-for-studios', label: 'Booking software built around how your studio runs' },
]

export default function Page() {
  return (
    <ArticleShell article={article} related={related}>
      <h2>Why a move costs rankings</h2>
      <p>Google doesn’t know your business. It knows a list of addresses. Every page it shows for you, every link in an old newsletter and every button on your Google Business Profile points at an address on the Wix site.</p>
      <p>When you move, those addresses either stop answering or all land on the new home page. Google treats both the same way. It drops the old page and starts judging the new one from nothing.</p>
      <p>The fix is plain. Every old address has to answer with a permanent redirect to the page that replaced it. The work is in the word “every”.</p>

      <h2>Where Playday started</h2>
      <p>Playday runs children’s art studios in New York and Hoboken. Six of the studios had their own Wix site on their own domain, and the main site at playday.com was on Wix too. Classes, camps and birthday parties were booked through all of them.</p>
      <p>I built one booking platform to replace the lot, on a single address, www.playday.com, with a section for each studio. Today 8 studios are live on it, 30,844 people have used it since the August launch, and families have added 2,277 children to their accounts.</p>
      <figure className="art-figure">
        <Image src="/videos/playday.jpg" width={1280} height={800} alt="The Playday booking site" sizes="(max-width: 860px) 100vw, 760px" />
        <figcaption>The Playday platform that replaced the Wix sites.</figcaption>
      </figure>

      <h2>What I did, in order</h2>
      <ol className="bk-next">
        <li><span><b>List every old address first.</b> Wix publishes a sitemap for each site. I took every page in each studio’s sitemap, plus the addresses Wix Bookings makes on its own, such as /booknow and /booking-form. Those never appear in a menu, but they’re in years of emails and bookmarks.</span></li>
        <li><span><b>Map each one to its replacement.</b> A class page goes to that class. A studio’s party page goes to that studio’s party page. Sending everything to the home page is the common shortcut, and it’s the one that loses the rankings.</span></li>
        <li><span><b>Redirect permanently, in one hop.</b> Each old studio domain answers with a permanent redirect straight to the matching page on www.playday.com, with the rest of the address kept. One hop, not a chain through two or three addresses.</span></li>
        <li><span><b>Keep one address per page.</b> Only www.playday.com serves pages. The address without www, the old studio subdomains and the old domains all redirect to it, and every page names itself as the original.</span></li>
        <li><span><b>Give Google the new list.</b> The new site has one sitemap, built from the studios that are live. When a studio goes live, its pages join the sitemap that day.</span></li>
        <li><span><b>Fix the links you own.</b> The website button on each Google Business Profile still pointed at an old address and passed through a redirect. I changed each one to the studio’s own page on the new site.</span></li>
        <li><span><b>Move in stages.</b> The platform launched in August with a new studio in Tribeca. Hoboken was the first Wix studio to move, on 7 September. The other studios followed one at a time, the main site moved on 1 October, and the last two studios moved on 16 November. Each move turned up something, and it was fixed for every studio after it.</span></li>
      </ol>

      <h2>What broke on day one</h2>
      <p>On Hoboken’s first day, old booking links landed on “page not found”. They were Wix Bookings addresses like /booknow, /booking-form and /birthday-form. I had mapped the pages in the menu and missed the ones Wix generates.</p>
      <p>That’s when I went back and mapped every page in the Wix sitemap, and the booking, members and store addresses that every Wix site shares. By the next studio it was already in place.</p>
      <p>The lesson is to do the list before the move, not after the first complaint.</p>

      <h2>What I’d do earlier next time</h2>
      <p>Verify every old domain in Google Search Console while the Wix site is still up. Search Console is where Google tells you which searches bring people to which page. You need that history for the old site to know whether the new one has kept it.</p>
      <p>At Playday, four of the old studio domains were never verified before they moved. For those four I can’t read the before, so I can’t prove the after. For the two I could read, the old domains were still getting clicks weeks later, and every one landed on a working redirect.</p>
      <p>So I’ll be straight about the claim. The redirects hold, page for page. I can’t give you a clean before and after number for total search traffic, and that gap is the thing I’d close first on the next move.</p>

      <h2>How to check it worked</h2>
      <ul>
        <li>Type ten old addresses into a browser. Each one should land on the matching new page, not the home page and not an error.</li>
        <li>In Search Console, inspect the new pages a week after the move. A page that is hours old often shows as unknown to Google. That’s normal.</li>
        <li>Add up old and new together. Clicks on the new domain rise as the old ones fall. That is traffic moving house, not growth.</li>
        <li>Search for each location by name and see which page Google shows.</li>
        <li>Leave the redirects in place. Don’t let the old domains lapse.</li>
      </ul>

      <h2>What to bring across</h2>
      <ul>
        <li>Every page in the old sitemap, with its address.</li>
        <li>The booking, member and store addresses Wix makes for you.</li>
        <li>Page titles and descriptions, rewritten so no two pages share one.</li>
        <li>The full text of blog posts that still bring visitors, not only their titles.</li>
        <li>Images, with their descriptions.</li>
        <li>Every profile and directory that links to you, starting with Google Business Profile.</li>
      </ul>

      <h2>When to leave Wix at all</h2>
      <p>Wix is a good answer for a simple site. Moving is worth the trouble when the bookings have outgrown it: payments in one place and bookings in another, staff copying details between tabs, parents emailing to change a date.</p>
      <p>If that’s where you are, I’ve written up <Link href="/wix-booking-alternative">what I replace a Wix booking site with</Link>. If you’re still choosing between a ready-made product and a build, start with <Link href="/custom-booking-software-for-studios">booking software built around how your studio runs</Link>.</p>
    </ArticleShell>
  )
}
