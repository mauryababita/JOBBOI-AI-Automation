import { useEffect, useState } from 'react';
import { Activity, CheckCircle2, Save, ShieldCheck } from 'lucide-react';
import { getHealthStatus } from '../services/api';

const SETTINGS_KEY = 'jobbot-settings';

const DEFAULT_SETTINGS = {
  defaultLocation: 'Bengaluru, India',
  defaultQuery: 'Python FastAPI Developer',
  preferredPlatforms: ['LinkedIn', 'Naukri', 'Indeed'],
  pauseForCaptchaMfa: true,
  requireReviewBeforeSubmit: true,
};

const ALL_PLATFORMS = [
  'Naukri',
  'LinkedIn',
  'Indeed',
  'Glassdoor',
  'TimesJobs',
  'Shine.com',
  'Foundit',
  'Internshala',
];

export default function SettingsPage() {
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_KEY);
      return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });
  const [health, setHealth] = useState({ status: 'checking', message: '' });
  const [notice, setNotice] = useState('');

  useEffect(() => {
    getHealthStatus()
      .then((res) => setHealth({ status: 'healthy', message: res.message || 'Service healthy' }))
      .catch((err) => setHealth({ status: 'error', message: err.message }));
  }, []);

  const togglePlatform = (platform) => {
    setSettings((prev) => {
      const exists = prev.preferredPlatforms.includes(platform);
      const next = exists
        ? prev.preferredPlatforms.filter((item) => item !== platform)
        : [...prev.preferredPlatforms, platform];
      return { ...prev, preferredPlatforms: next };
    });
  };

  const handleSave = (event) => {
    event.preventDefault();
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    setNotice('Preferences saved locally in browser storage');
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-800 bg-slate-950/70 p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-fuchsia-300">Settings</p>
            <h1 className="mt-2 text-3xl font-black text-white">Safe Automation & Search Preferences</h1>
            <p className="mt-2 text-sm text-slate-400">Configure search defaults and verify backend API connectivity.</p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-bold">
            <Activity size={15} className={health.status === 'healthy' ? 'text-emerald-400' : 'text-amber-400'} />
            <span className="text-slate-200">
              API: {health.status === 'healthy' ? 'Healthy' : health.status === 'checking' ? 'Checking...' : 'Unavailable'}
            </span>
          </div>
        </div>
      </section>

      <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-4 rounded-3xl border border-slate-800 bg-slate-950/70 p-6">
          <h2 className="text-lg font-black text-white">Default Search Profile</h2>
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-400">Default Role Query</label>
            <input
              type="text"
              value={settings.defaultQuery}
              onChange={(event) => setSettings({ ...settings, defaultQuery: event.target.value })}
              className="w-full rounded-xl border border-white/10 bg-[#11152d] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-fuchsia-400"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-400">Default Location</label>
            <input
              type="text"
              value={settings.defaultLocation}
              onChange={(event) => setSettings({ ...settings, defaultLocation: event.target.value })}
              className="w-full rounded-xl border border-white/10 bg-[#11152d] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-fuchsia-400"
            />
          </div>
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Preferred Live Search Platforms</p>
            <div className="flex flex-wrap gap-2">
              {ALL_PLATFORMS.map((platform) => {
                const active = settings.preferredPlatforms.includes(platform);
                return (
                  <button
                    key={platform}
                    type="button"
                    onClick={() => togglePlatform(platform)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? 'border-fuchsia-500/40 bg-fuchsia-500/15 text-fuchsia-200'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {platform}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="flex flex-col justify-between space-y-4 rounded-3xl border border-slate-800 bg-slate-950/70 p-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="text-emerald-400" size={18} />
              <h2 className="text-lg font-black text-white">Human-in-the-Loop Safeguards</h2>
            </div>

            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-sm text-emerald-100">
              <p className="flex items-center gap-2 font-bold">
                <CheckCircle2 size={16} />
                Review Before Submit Enforced
              </p>
              <p className="mt-1 text-xs text-emerald-200/80">
                Backend requires <code className="font-mono">READY_TO_APPLY</code> review confirmation before any application can transition to submitted.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0b0f24]/70 p-4 text-sm text-slate-300">
              <p className="font-bold text-white">Visible Chrome Profile & CAPTCHA Pause</p>
              <p className="mt-1 text-xs text-slate-400">
                Live portal searches open in your local Windows Chrome session under <code className="font-mono">%LOCALAPPDATA%\JobBotAI\SeleniumProfiles</code>. Logins, MFA, and CAPTCHAs are always handled directly by you.
              </p>
            </div>
          </div>

          <div className="pt-2">
            {notice && <p className="mb-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-bold text-emerald-200">{notice}</p>}
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-fuchsia-500 to-blue-500 px-5 py-3 text-sm font-black text-white shadow-[0_0_24px_rgba(236,72,153,0.3)] transition hover:opacity-95"
            >
              <Save size={16} />
              Save Preferences
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}
