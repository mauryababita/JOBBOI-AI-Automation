import { useEffect, useRef, useState } from 'react';
import { Routes, Route, Link, Navigate, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Bookmark,
  Briefcase,
  MessagesSquare,
  FileText,
  Files,
  LogOut,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

import AutoJobLoginPage from './pages/AutoJobLoginPage';
import ResumePage from './pages/ResumePage';
import ResumeLibraryPage from './pages/ResumeLibraryPage';
import JobsPage from './pages/JobsPage';
import SocialJobPostsPage from './pages/SocialJobPostsPage';
import SavedJobsPage from './pages/SavedJobsPage';
import SkillGapPage from './pages/SkillGapPage';
import AutoApplyPage from './pages/AutoApplyPage';
import AnalyticsPage from './pages/AnalyticsPage';

const workflowItems = [
  { label: 'Resume', icon: FileText, to: '/resume' },
  { label: 'Search Jobs', icon: Search, to: '/jobs' },
  { label: 'Social Job Posts', icon: MessagesSquare, to: '/social-posts' },
  { label: 'Auto Apply', icon: Rocket, to: '/auto-apply' },
];

const resultItems = [
  { label: 'Resume Library', icon: Files, to: '/resume-library' },
  { label: 'Saved Jobs', icon: Bookmark, to: '/saved-jobs' },
  { label: 'Applications', icon: Briefcase, to: '/applications' },
  { label: 'Analytics', icon: BarChart3, to: '/analytics' },
];

function NavGroup({ title, items }) {
  const location = useLocation();

  return (
    <div>
      <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">{title}</p>
      <nav className="space-y-1">
        {items.map(({ label, icon: Icon, to }) => {
          const active = location.pathname === to;
          return (
            <Link
              key={label}
              to={to}
              className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                active
                  ? 'border-violet-400/40 bg-violet-500/15 text-violet-100 shadow-[0_0_24px_rgba(139,92,246,0.2)]'
                  : 'border-transparent text-slate-400 hover:border-slate-800 hover:bg-slate-900/70 hover:text-slate-100'
              }`}
            >
              <Icon size={17} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

function Sidebar({ user, onLogout }) {
  return (
    <aside className="sticky top-0 flex h-screen max-h-screen w-[260px] shrink-0 self-start flex-col border-r border-white/10 bg-[#0b1024]/90 shadow-[12px_0_40px_rgba(3,7,18,0.2)] backdrop-blur-xl">
      <div className="border-b border-white/10 p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-blue-500 to-cyan-400 text-white shadow-[0_0_32px_rgba(99,102,241,0.35)]">
            <Briefcase size={22} />
          </div>
          <div>
            <p className="text-sm font-black leading-none text-white">AutoJob Apply</p>
            <p className="mt-1 text-[10px] font-semibold uppercase text-cyan-200">Automation OS</p>
          </div>
        </div>
        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-400/10 px-3 py-1 text-xs font-semibold text-violet-100">
          <Sparkles size={13} />
          AI-powered
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-7 overflow-y-auto p-4">
        <NavGroup title="Workflow" items={workflowItems} />
        <NavGroup title="Results" items={resultItems} />
      </div>

      <div className="shrink-0 border-t border-white/10 p-4">
        <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-xs">
          <div className="flex items-center gap-2 text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>Search filters ready</span>
          </div>
          <div className="text-slate-500">
            Jobs filter selected platforms only.
          </div>
        </div>
        <button
          onClick={onLogout}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-800 px-3 py-2 text-sm font-semibold text-slate-300 transition hover:bg-slate-900"
        >
          <LogOut size={16} />
          Log out
        </button>
      </div>
    </aside>
  );
}

function TopBar({ user }) {
  return (
    <header className="sticky top-0 z-20 border-b border-white/[0.08] bg-[#080d20]/80 px-5 py-4 shadow-[0_8px_28px_rgba(3,7,18,0.2)] backdrop-blur-xl">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
          <div className="flex min-w-[260px] flex-1 items-center gap-2 rounded-2xl border border-white/10 bg-[#11152d] px-4 py-2.5 text-sm text-slate-500 shadow-inner">
            <Search size={16} />
            <span>Search jobs, skills, companies...</span>
          </div>
          <button className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 text-slate-300">
            <ShieldCheck size={17} />
          </button>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden text-right md:block">
            <p className="text-sm font-black text-white">{user?.name || 'Ayush Kumar'}</p>
            <p className="text-xs font-semibold text-slate-500">Premium Plan</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-cyan-400 text-sm font-black text-white shadow-[0_0_22px_rgba(99,102,241,0.25)]">
            {(user?.name || 'D').charAt(0).toUpperCase()}
          </div>
        </div>
      </div>
    </header>
  );
}

function CursorConfetti() {
  const layerRef = useRef(null);

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
    const layer = layerRef.current;
    if (reduceMotion || coarsePointer || !layer) return undefined;

    const colors = ['#8be9fd', '#a78bfa', '#f9a8d4', '#fde68a', '#5eead4', '#c4b5fd'];
    const particles = [];
    let previousX = 0;
    let previousY = 0;
    let lastBurstAt = 0;
    const maxParticles = 260;

    const removeParticle = (particle) => {
      particle.remove();
      const index = particles.indexOf(particle);
      if (index >= 0) particles.splice(index, 1);
    };

    const onPointerMove = (event) => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
      const now = performance.now();
      const dx = event.clientX - previousX;
      const dy = event.clientY - previousY;
      const distance = Math.hypot(dx, dy);
      previousX = event.clientX;
      previousY = event.clientY;
      if (distance < 5 || now - lastBurstAt < 12) return;
      lastBurstAt = now;

      const count = Math.min(14, Math.max(7, Math.ceil(distance / 8)));
      for (let index = 0; index < count; index += 1) {
        const paper = document.createElement('span');
        const width = 2 + Math.random() * 2.5;
        const height = 3 + Math.random() * 4;
        paper.className = 'cursor-paper';
        paper.style.left = `${event.clientX + (Math.random() - 0.5) * 16}px`;
        paper.style.top = `${event.clientY + (Math.random() - 0.5) * 16}px`;
        paper.style.width = `${width}px`;
        paper.style.height = `${height}px`;
        paper.style.background = colors[Math.floor(Math.random() * colors.length)];
        paper.style.setProperty('--paper-x', `${(Math.random() - 0.5) * 90}px`);
        paper.style.setProperty('--paper-y', `${12 + Math.random() * 75}px`);
        paper.style.setProperty('--paper-turn', `${(Math.random() - 0.5) * 900}deg`);
        paper.style.setProperty('--paper-duration', `${420 + Math.random() * 440}ms`);
        paper.addEventListener('animationend', () => removeParticle(paper), { once: true });
        layer.appendChild(paper);
        particles.push(paper);
      }

      while (particles.length > maxParticles) removeParticle(particles[0]);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      particles.forEach((particle) => particle.remove());
      particles.length = 0;
    };
  }, []);

  return <div ref={layerRef} className="cursor-confetti-layer" aria-hidden="true" />;
}

function AppLayout({ user, token, onLogout }) {
  return (
    <div className="app-layout-shell relative flex min-h-screen text-slate-100">
      <Sidebar user={user} onLogout={onLogout} />
      <div className="min-w-0 flex-1">
        <TopBar user={user} />
        <main className="mx-auto max-w-[1540px] p-4 md:p-5">
          <Routes>
            <Route path="/" element={<Navigate to="/jobs" replace />} />
            <Route path="/resume" element={<ResumePage token={token} />} />
            <Route path="/resume-library" element={<ResumeLibraryPage token={token} />} />
            <Route path="/ats" element={<ResumePage token={token} />} />
            <Route path="/jobs" element={<JobsPage token={token} />} />
            <Route path="/social-posts" element={<SocialJobPostsPage token={token} />} />
            <Route path="/skill-gap" element={<SkillGapPage token={token} />} />
            <Route path="/auto-apply" element={<AutoApplyPage token={token} user={user} />} />
            <Route path="/saved-jobs" element={<SavedJobsPage token={token} />} />
            <Route path="/applications" element={<AutoApplyPage token={token} user={user} />} />
            <Route path="/analytics" element={<AnalyticsPage token={token} />} />
            <Route path="/cover-letters" element={<Navigate to="/jobs" replace />} />
            <Route path="/follow-ups" element={<Navigate to="/jobs" replace />} />
            <Route path="/versions" element={<Navigate to="/jobs" replace />} />
            <Route path="/settings" element={<Navigate to="/jobs" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      <CursorConfetti />
    </div>
  );
}

export default function App() {
  const [authState, setAuthState] = useState(() => {
    const search = new URLSearchParams(window.location.search);
    if (search.has('reset_code') || search.has('reset_token')) return null;
    const stored = localStorage.getItem('jobbot-auth');
    if (!stored) return null;

    try {
      const parsed = JSON.parse(stored);
      return parsed?.token ? parsed : null;
    } catch {
      localStorage.removeItem('jobbot-auth');
      return null;
    }
  });

  useEffect(() => {
    if (authState) {
      localStorage.setItem('jobbot-auth', JSON.stringify(authState));
    } else {
      localStorage.removeItem('jobbot-auth');
    }
  }, [authState]);

  useEffect(() => {
    const handleUnauthorized = () => setAuthState(null);
    window.addEventListener('jobbot:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('jobbot:unauthorized', handleUnauthorized);
  }, []);

  const handleAuth = (data) => {
    setAuthState({ token: data.token, user: data.user });
  };

  const handleLogout = () => {
    setAuthState(null);
  };

  if (!authState) {
    return <AutoJobLoginPage onAuth={handleAuth} />;
  }

  return <AppLayout user={authState.user} token={authState.token} onLogout={handleLogout} />;
}
