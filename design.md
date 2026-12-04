# Design System & UI Specification — AutoJob Apply (JobBot AI)

![AutoJob Apply Visual Color Palette](docs/color-palette.svg)

## 1. Visual Color System (Swatches & Tokens)

### Surfaces & Canvas
| Role | Preview | Hex | Tailwind / CSS Usage |
| --- | --- | --- | --- |
| Primary Canvas | `#050714` | `#050714` | `bg-[#050714]` (`body`, app background with radial pink/blue glow) |
| TopBar Surface | `#090d20` | `#090d20` | `bg-[#090d20]/90 backdrop-blur` |
| Sidebar Surface | `#0b0f24` | `#0b0f24` | `bg-[#0b0f24]/95` |
| Input / Field Fill | `#11152d` | `#11152d` | `bg-[#11152d]` (search bars, form fields) |
| Auth Input Fill | `#061331` | `#061331` | `bg-[#061331]/80` (login/register fields) |
| Card Container | `#020617` | `#020617` | `bg-slate-950/70` (`rounded-3xl border border-slate-800`) |
| Scrollbar Track / Thumb | `#080b16` / `#263044` | `#080b16` / `#263044` | Custom webkit scrollbar in `frontend/src/index.css` |

### Brand Accents & Gradients
- **Ambient Background Glow (`index.css`):** `linear-gradient(135deg, rgba(236, 72, 153, 0.12), transparent 28%)` (`#ec4899`) + `linear-gradient(225deg, rgba(37, 99, 235, 0.12), transparent 30%)` (`#2563eb`).
- **Primary Brand / CTA Gradient:** `bg-gradient-to-r from-fuchsia-500 to-blue-500` (`#d946ef` -> `#3b82f6`) with `shadow-[0_0_32px_rgba(236,72,153,0.35)]`.
- **Auth Logo Gradient:** `from-fuchsia-400 via-violet-500 to-blue-500` (`#e879f9` -> `#8b5cf6` -> `#3b82f6`).
- **Active Nav Highlight:** `border-fuchsia-500/40 bg-fuchsia-500/15 text-fuchsia-200`.

### Semantic Status & Typography Colors
- **Success / Ready:** Emerald (`#10b981` / `#34d399`) — `border-emerald-500/30 bg-emerald-500/10 text-emerald-200`.
- **Warning / Needs User Action:** Amber (`#f59e0b` / `#fbbf24`) — `border-amber-500/30 bg-amber-500/10 text-amber-200`.
- **Info / Ready To Apply:** Blue (`#3b82f6` / `#93c5fd`) — `border-blue-500/30 bg-blue-500/10 text-blue-200`.
- **Error / Blocked:** Rose (`#f43f5e` / `#fb7185`) — `border-rose-500/30 bg-rose-500/10 text-rose-200`.
- **Text Hierarchy:** Primary `#ffffff` / `#e5e7eb` (`text-slate-100`), Secondary `#94a3b8` (`text-slate-400`), Muted `#64748b` (`text-slate-500`).

## 2. Typography & Layout Shell (`App.jsx`)

- **Font Family:** `Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`.
- **Type Scale:** Display headings `font-black` (`text-3xl`), section headers `text-lg font-black`, uppercase micro-labels `text-[11px] font-semibold uppercase tracking-[0.2em]`.
- **Sidebar (`260px` fixed width, full height):**
  - Brand Header: Gradient icon badge + `AutoJob Apply` / `Automation OS` + `AI-powered` pill.
  - Navigation Groups: **Workflow** (`Resume`, `Search Jobs`, `Social Job Posts`, `Auto Apply`) and **Results** (`Resume Library`, `Resume Versions`, `Saved Jobs`, `Applications`, `Cover Letters`, `Follow-ups`, `Dashboard`, `Analytics`, `Settings`).
  - Footer: Search-readiness status box + `Log out` button.
- **Sticky TopBar:** Global search bar container, safety badge button (`ShieldCheck`), and user avatar/name pill.
- **Content Container:** `mx-auto max-w-[1540px] p-4 md:p-5`.

## 3. Interaction & UX Guidelines

- **Human-in-the-Loop Transparency:** Application cards and Selenium live-search controls clearly indicate when manual action (login, CAPTCHA, MFA, or review) is required before proceeding.
- **Dark Form Controls:** `color-scheme: dark` applied globally to `input`, `textarea`, and `select`.
- **Empty States:** Every data page provides a centered empty-state card (`rounded-3xl border border-slate-800 bg-slate-950/70 p-10`) with next-step guidance.
