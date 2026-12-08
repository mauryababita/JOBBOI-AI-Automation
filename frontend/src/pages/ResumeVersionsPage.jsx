import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Files, RefreshCw, ShieldCheck } from 'lucide-react';
import { listResumes } from '../services/api';

function collectSkills(resume) {
  const parsed = resume?.parsed_data || {};
  return new Set(
    [...(parsed.technical_skills || []), ...(parsed.skills || [])]
      .map((item) => String(item).trim())
      .filter(Boolean)
  );
}

export default function ResumeVersionsPage({ token }) {
  const [resumes, setResumes] = useState([]);
  const [baseId, setBaseId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadResumes = async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const result = await listResumes(token);
      const list = result.data.resumes || [];
      setResumes(list);
      if (list.length >= 2) {
        setBaseId((prev) => prev || String(list[1].id));
        setTargetId((prev) => prev || String(list[0].id));
      } else if (list.length === 1) {
        setBaseId(String(list[0].id));
        setTargetId(String(list[0].id));
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    setResumes([]);
    setBaseId('');
    setTargetId('');
    setError('');
    if (token) {
      listResumes(token).then((result) => {
        if (!active) return;
        const list = result.data.resumes || [];
        setResumes(list);
        if (list.length >= 2) {
          setBaseId(String(list[1].id));
          setTargetId(String(list[0].id));
        } else if (list.length === 1) {
          setBaseId(String(list[0].id));
          setTargetId(String(list[0].id));
        }
      }).catch((requestError) => {
        if (active) setError(requestError.message);
      });
    }
    return () => { active = false; };
  }, [token]);

  const baseResume = useMemo(() => resumes.find((item) => String(item.id) === baseId), [resumes, baseId]);
  const targetResume = useMemo(() => resumes.find((item) => String(item.id) === targetId), [resumes, targetId]);

  const comparison = useMemo(() => {
    if (!baseResume || !targetResume) return null;
    const baseScore = baseResume.ats_score ?? 0;
    const targetScore = targetResume.ats_score ?? 0;
    const delta = targetScore - baseScore;

    const baseSkills = collectSkills(baseResume);
    const targetSkills = collectSkills(targetResume);
    const addedSkills = [...targetSkills].filter((skill) => !baseSkills.has(skill));
    const removedSkills = [...baseSkills].filter((skill) => !targetSkills.has(skill));

    const baseCats = baseResume.ats_analysis?.categories || {};
    const targetCats = targetResume.ats_analysis?.categories || {};
    const categoryNames = [...new Set([...Object.keys(baseCats), ...Object.keys(targetCats)])];

    return {
      delta,
      addedSkills,
      removedSkills,
      categories: categoryNames.map((name) => ({
        name,
        base: baseCats[name]?.score ?? 0,
        target: targetCats[name]?.score ?? 0,
        max: targetCats[name]?.max ?? baseCats[name]?.max ?? 0,
      })),
    };
  }, [baseResume, targetResume]);

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-800 bg-slate-950/70 p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-fuchsia-300">Resume Versions</p>
            <h1 className="mt-2 text-3xl font-black text-white">ATS Score & Skill Comparison</h1>
            <p className="mt-2 text-sm text-slate-400">Compare any two uploaded resumes to see ATS score changes and skill coverage differences.</p>
          </div>
          <button
            type="button"
            onClick={loadResumes}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-800 px-4 py-2 text-sm font-black text-slate-200 transition hover:bg-slate-900 disabled:opacity-60"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        {resumes.length > 0 && (
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-400">Baseline Version</label>
              <select
                value={baseId}
                onChange={(event) => setBaseId(event.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#11152d] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-fuchsia-400"
              >
                {resumes.map((resume) => (
                  <option key={resume.id} value={resume.id}>
                    {resume.file_name} (ATS {resume.ats_score ?? 0}/100)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-400">Target Version</label>
              <select
                value={targetId}
                onChange={(event) => setTargetId(event.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#11152d] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-fuchsia-400"
              >
                {resumes.map((resume) => (
                  <option key={resume.id} value={resume.id}>
                    {resume.file_name} (ATS {resume.ats_score ?? 0}/100)
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {error && <p className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
      </section>

      {!comparison ? (
        <div className="rounded-3xl border border-slate-800 bg-slate-950/70 p-10 text-center">
          <Files className="mx-auto text-slate-500" size={38} />
          <p className="mt-4 text-lg font-black text-white">Upload at least one resume to compare versions</p>
          <p className="mt-2 text-sm text-slate-500">Upload updated PDFs from the Resume tab to track ATS improvements over time.</p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="rounded-3xl border border-slate-800 bg-slate-950/70 p-6">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Overall ATS Delta</p>
            <div className="mt-4 flex items-center gap-3 text-2xl font-black text-white">
              <span>{baseResume.ats_score ?? 0}</span>
              <ArrowRight className="text-fuchsia-300" size={20} />
              <span>{targetResume.ats_score ?? 0}</span>
              <span
                className={`ml-auto rounded-full px-3 py-1 text-xs ${
                  comparison.delta > 0
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : comparison.delta < 0
                    ? 'bg-rose-500/15 text-rose-300'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {comparison.delta > 0 ? `+${comparison.delta}` : comparison.delta} pts
              </span>
            </div>

            <div className="mt-6 space-y-4 text-sm">
              <div>
                <p className="font-bold text-emerald-300">Added Skills ({comparison.addedSkills.length})</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {comparison.addedSkills.length === 0 ? (
                    <span className="text-xs text-slate-500">None</span>
                  ) : comparison.addedSkills.map((skill) => (
                    <span key={skill} className="rounded-lg bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-200">{skill}</span>
                  ))}
                </div>
              </div>
              <div>
                <p className="font-bold text-amber-300">Removed Skills ({comparison.removedSkills.length})</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {comparison.removedSkills.length === 0 ? (
                    <span className="text-xs text-slate-500">None</span>
                  ) : comparison.removedSkills.map((skill) => (
                    <span key={skill} className="rounded-lg bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-200">{skill}</span>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-3xl border border-slate-800 bg-slate-950/70 p-6 lg:col-span-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="text-fuchsia-300" size={18} />
              <h2 className="text-lg font-black text-white">Category Breakdown</h2>
            </div>
            <div className="mt-4 space-y-3">
              {comparison.categories.map((cat) => {
                const diff = cat.target - cat.base;
                return (
                  <div key={cat.name} className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0b0f24]/60 px-4 py-3 text-sm">
                    <span className="font-semibold text-slate-200">{cat.name}</span>
                    <div className="flex items-center gap-4">
                      <span className="text-xs text-slate-400">
                        {cat.base}/{cat.max} → <strong className="text-white">{cat.target}/{cat.max}</strong>
                      </span>
                      <span className={`w-12 text-right text-xs font-black ${diff > 0 ? 'text-emerald-300' : diff < 0 ? 'text-rose-300' : 'text-slate-500'}`}>
                        {diff > 0 ? `+${diff}` : diff}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
