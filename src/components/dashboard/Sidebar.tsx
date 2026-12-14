'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { LayoutDashboard, Users, FolderOpen, FileText, Clock, Receipt, BarChart3, LogOut, RefreshCw, PartyPopper, PhoneIncoming, CalendarCheck, UsersRound, Inbox, PanelsTopLeft, Megaphone, Menu, X } from 'lucide-react'
import { cn } from '@/lib/utils'

const nav = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/dashboard/clients', label: 'Clients', icon: Users },
  { href: '/dashboard/projects', label: 'Projects', icon: FolderOpen },
  { href: '/dashboard/invoices', label: 'Invoices', icon: FileText },
  { href: '/dashboard/time', label: 'Time', icon: Clock },
  { href: '/dashboard/expenses', label: 'Expenses', icon: Receipt },
  { href: '/dashboard/subscriptions', label: 'Subscriptions', icon: RefreshCw },
  { href: '/dashboard/reports', label: 'Reports', icon: BarChart3 },
  { href: '/dashboard/leads', label: 'Leads', icon: Inbox },
  { href: '/dashboard/ads', label: 'Ads', icon: Megaphone },
  { href: '/dashboard/pages', label: 'Pages', icon: PanelsTopLeft },
  { href: '/dashboard/bookings', label: 'Bookings', icon: CalendarCheck },
  { href: '/dashboard/meetups', label: 'Meetups', icon: UsersRound },
  { href: '/dashboard/calls', label: 'Calls', icon: PhoneIncoming },
  { href: '/dashboard/rsvps', label: 'RSVPs', icon: PartyPopper },
]

export function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const isActive = (href: string) => pathname === href || (href !== '/dashboard' && pathname.startsWith(href))
  const current = nav.find(item => item.href !== '/dashboard' && isActive(item.href)) ?? nav[0]

  async function signOut() {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/auth/login')
  }

  return (
    <>
    {/* Below md the menu is a drawer, so a phone gets the full width for the page. */}
    <header className="md:hidden sticky top-0 z-30 flex items-center gap-3 border-b border-[#1e1e2e] bg-[#13131a] px-4 py-2">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="dashboard-menu"
        className="flex h-11 w-11 items-center justify-center rounded-lg text-[#e8e8f0] hover:bg-[#1e1e2e]"
      >
        <Menu size={20} aria-hidden />
        <span className="sr-only">Open menu</span>
      </button>
      <p className="text-sm font-semibold text-[#e8e8f0]">{current.label}</p>
    </header>
    {open && <div className="md:hidden fixed inset-0 z-30 bg-black/60" onClick={() => setOpen(false)} aria-hidden />}
    <aside
      id="dashboard-menu"
      className={cn(
        'w-60 bg-[#13131a] border-r border-[#1e1e2e] flex flex-col shrink-0 overflow-y-auto',
        'fixed inset-y-0 left-0 z-40 transition-transform md:static md:min-h-screen md:translate-x-0 md:visible',
        open ? 'translate-x-0 visible' : '-translate-x-full invisible'
      )}
    >
      <div className="p-6 border-b border-[#1e1e2e] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#6c63ff] to-[#ff6584] flex items-center justify-center text-white font-bold text-sm shrink-0">
            AG
          </div>
          <div>
            <p className="text-sm font-semibold text-[#e8e8f0]">Alexander Grant</p>
            <p className="text-xs text-[#6b6b8a]">Business</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="md:hidden flex h-11 w-11 items-center justify-center rounded-lg text-[#e8e8f0] hover:bg-[#1e1e2e]"
        >
          <X size={20} aria-hidden />
          <span className="sr-only">Close menu</span>
        </button>
      </div>

      <nav className="flex-1 p-4 flex flex-col gap-1">
        {nav.map(({ href, label, icon: Icon }) => {
          const active = isActive(href)
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors',
                active
                  ? 'bg-[#6c63ff]/10 text-[#6c63ff] font-medium'
                  : 'text-[#6b6b8a] hover:text-[#e8e8f0] hover:bg-[#1e1e2e]'
              )}
            >
              <Icon size={16} />
              {label}
            </Link>
          )
        })}
      </nav>

      <div className="p-4 border-t border-[#1e1e2e]">
        <button
          onClick={signOut}
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#6b6b8a] hover:text-[#e8e8f0] hover:bg-[#1e1e2e] transition-colors w-full"
        >
          <LogOut size={16} />
          Sign out
        </button>
      </div>
    </aside>
    </>
  )
}
