import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Briefcase, CheckCircle2, FileText, RefreshCw, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getAnalytics, listApplications, listResumes } from '../services/api';

const CHART_COLORS = ['#d946ef', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];

export default function AnalyticsPage({ token }) {
  const [analytics, setAnalytics] = useState(null);
  const [applications, setApplications] = useState([]);
  const [resumes, setResumes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadAll = async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const [analyticsRes, appsRes, resumesRes] = await Promise.all([
        getAnalytics(token),
        listApplications(token),
        listResumes(token),
      ]);
      setAnalytics(analyticsRes.data || {});
      setApplications(appsRes.data.applications || []);
      setResumes(resumesRes.data.resumes || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [token]);

  const funnelData = useMemo(() => {
    const discovered = applications.filter((a) => a.status === 'DISCOVERED').length;
    const started = applications.filter((a) => a.status === 'APPLICATION_STARTED').length;
    const ready = applications.filter((a) => a.status === 'READY_TO_APPLY').length;
    const submitted = applications.filter((a) => a.status === 'SUBMITTED').length;
    return [
      { stage: 'Saved', count: analytics?.saved_jobs || 0 },
      { stage: 'Queued', count: discovered },
      { stage: 'Started', count: started },
      { stage: 'Reviewed', count: ready },
      { stage: 'Submitted', count: submitted },
    ];
  }, [analytics, applications]);

  const resumeScoreData = useMemo(
    () =>
      resumes.map((resume, idx) => ({
        name: resume.file_name?.slice(0, 18) || `Resume ${idx + 1}`,
        score: resume.ats_score || 0,
      })),
    [resumes],
  );

  const platformData = analytics?.applications_by_platform || [];
  const statusData = analytics?.applications_by_status || [];

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-800 bg-slate-950/70 p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-fuchsia-300">Analytics</p>
            <h1 className="mt-2 text-3xl font-black text-white">Pipeline &amp; ATS Performance</h1>
            <p className="mt-2 text-sm text-slate-400">Live breakdown of application funnel, platform distribution, and resume ATS readiness.</p>
          </div>
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-800 px-4 py-2 text-sm font-black text-slate-200 transition hover:bg-slate-900 disabled:opacity-60"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
        {error && <p className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Total Jobs Indexed', value: analytics?.total_jobs_found ?? 0, icon: Briefcase, tone: 'text-fuchsia-300' },
          { label: 'Active Applications', value: analytics?.applications ?? 0, icon: BarChart3, tone: 'text-blue-300' },
          { label: 'Uploaded Resumes', value: resumes.length, icon: FileText, tone: 'text-emerald-300' },
          { label: 'Response Rate', value: `${analytics?.response_rate ?? 0}%`, icon: TrendingUp, tone: 'text-amber-300' },
        ].map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="rounded-3xl border border-slate-800 bg-slate-950/70 p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">{label}</p>
              <Icon size={18} className={tone} />
            </div>
            <p className="mt-3 text-3xl font-black text-white">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-slate-800 bg-slate-950/70 p-6">
          <h2 className="text-lg font-black text-white">Application Funnel</h2>
          <p className="mt-1 text-xs text-slate-400">Progression from saved roles to reviewed and submitted applications</p>
          <div className="mt-5 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnelData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="stage" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0b0f24', borderColor: '#334155', borderRadius: 12, color: '#fff' }} />
                <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                  {funnelData.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-3xl border border-slate-800 bg-slate-950/70 p-6">
          <h2 className="text-lg font-black text-white">Applications by Platform</h2>
          <p className="mt-1 text-xs text-slate-400">Distribution across job portals in your application queue</p>
          {platformData.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-500">
              Add applications from Search Jobs or Saved Jobs to see platform distribution.
            </div>
          ) : (
            <div className="mt-5 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={platformData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} label>
                    {platformData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#0b0f24', borderColor: '#334155', borderRadius: 12, color: '#fff' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-slate-800 bg-slate-950/70 p-6">
          <h2 className="text-lg font-black text-white">Resume ATS Scores</h2>
          <p className="mt-1 text-xs text-slate-400">Comparison of ATS readiness across your uploaded resumes</p>
          {resumeScoreData.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-sm text-slate-500">
              Upload a PDF resume to track ATS score trends.
            </div>
          ) : (
            <div className="mt-5 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={resumeScoreData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                  <YAxis stroke="#94a3b8" fontSize={12} domain={[0, 100]} />
                  <Tooltip contentStyle={{ backgroundColor: '#0b0f24', borderColor: '#334155', borderRadius: 12, color: '#fff' }} />
                  <Bar dataKey="score" fill="#3b82f6" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-slate-800 bg-slate-950/70 p-6">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={18} className="text-emerald-400" />
            <h2 className="text-lg font-black text-white">Status Breakdown</h2>
          </div>
          <div className="mt-4 space-y-3">
            {statusData.length === 0 ? (
              <p className="text-sm text-slate-500">No application status records yet.</p>
            ) : statusData.map((item) => (
              <div key={item.name} className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0b0f24]/70 px-4 py-3 text-sm">
                <span className="font-semibold text-slate-200">{item.name.replaceAll('_', ' ')}</span>
                <span className="rounded-full bg-fuchsia-500/15 px-3 py-0.5 text-xs font-black text-fuchsia-200">{item.value}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
