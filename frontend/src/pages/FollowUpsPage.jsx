import { useEffect, useState } from 'react';
import { BellRing, Calendar, Plus, RefreshCw } from 'lucide-react';
import { createFollowUp, listApplications, listFollowUps } from '../services/api';

function formatDate(value) {
  if (!value) return 'Unscheduled';
  return new Date(value).toLocaleString();
}

export default function FollowUpsPage({ token }) {
  const [followups, setFollowups] = useState([]);
  const [applications, setApplications] = useState([]);
  const [applicationId, setApplicationId] = useState('');
  const [reminderDate, setReminderDate] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const [followupsRes, appsRes] = await Promise.all([
        listFollowUps(token),
        listApplications(token),
      ]);
      const apps = appsRes.data.applications || [];
      setFollowups(followupsRes.data.followups || []);
      setApplications(apps);
      if (!applicationId && apps.length > 0) {
        setApplicationId(String(apps[0].id));
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!applicationId || !reminderDate) {
      setError('Select an application and reminder date/time');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const isoDate = new Date(reminderDate).toISOString();
      const result = await createFollowUp({
        applicationId,
        reminderDate: isoDate,
        notes: notes.trim() || null,
        token,
      });
      setFollowups((current) => [...current, result.data.followup]);
      setNotes('');
      setNotice('Follow-up reminder scheduled');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-800 bg-slate-950/70 p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-fuchsia-300">Follow-ups</p>
            <h1 className="mt-2 text-3xl font-black text-white">Application Follow-up Reminders</h1>
            <p className="mt-2 text-sm text-slate-400">Schedule follow-ups for active applications and track outreach timing.</p>
          </div>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-800 px-4 py-2 text-sm font-black text-slate-200 transition hover:bg-slate-900 disabled:opacity-60"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0b0f24]/70 p-4 md:grid-cols-4">
          <div className="md:col-span-2">
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-400">Application</label>
            <select
              value={applicationId}
              onChange={(event) => setApplicationId(event.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#11152d] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-fuchsia-400"
            >
              {applications.length === 0 ? (
                <option value="">No applications yet</option>
              ) : applications.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.job ? `${app.job.title} — ${app.job.company}` : `Application #${app.id}`} ({app.status})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-400">Reminder Date</label>
            <input
              type="datetime-local"
              value={reminderDate}
              onChange={(event) => setReminderDate(event.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#11152d] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-fuchsia-400"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving || applications.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-fuchsia-500 to-blue-500 px-4 py-2.5 text-sm font-black text-white shadow-[0_0_24px_rgba(236,72,153,0.3)] transition hover:opacity-95 disabled:opacity-50"
            >
              <Plus size={16} />
              {saving ? 'Scheduling...' : 'Add Reminder'}
            </button>
          </div>
          <div className="md:col-span-4">
            <input
              type="text"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Optional notes (e.g., Message recruiter on LinkedIn with portfolio link)"
              className="w-full rounded-xl border border-white/10 bg-[#11152d] px-3 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-fuchsia-400"
            />
          </div>
        </form>

        {notice && <p className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm font-bold text-emerald-200">{notice}</p>}
        {error && <p className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
      </section>

      <section className="space-y-3">
        {followups.length === 0 ? (
          <div className="rounded-3xl border border-slate-800 bg-slate-950/70 p-10 text-center">
            <BellRing className="mx-auto text-slate-500" size={38} />
            <p className="mt-4 text-lg font-black text-white">No follow-ups scheduled</p>
            <p className="mt-2 text-sm text-slate-500">Create an application in Auto Apply first, then schedule reminders above.</p>
          </div>
        ) : followups.map((item) => (
          <article key={item.id} className="rounded-3xl border border-slate-800 bg-slate-950/70 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-black text-white">
                  {item.job ? `${item.job.title} — ${item.job.company}` : `Application #${item.application_id}`}
                </h2>
                <p className="mt-1 inline-flex items-center gap-2 text-xs font-semibold text-slate-400">
                  <Calendar size={14} />
                  {formatDate(item.reminder_date)}
                </p>
                {item.notes && <p className="mt-2 text-sm text-slate-300">{item.notes}</p>}
              </div>
              <span className="self-start rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-black text-blue-200">
                {item.status}
              </span>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
