import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BriefcaseBusiness, FileUp, GraduationCap, Lightbulb, ShieldCheck, Sparkles } from 'lucide-react';
import { analyzeResume, listResumes, uploadResume } from '../services/api';

const scanSteps = [
  'Reading resume file',
  'Extracting text and profile details',
  'Finding skills and work experience',
  'Checking keywords and ATS formatting',
  'Preparing your ATS score report',
];

const minimumScanDuration = 4500;

function wait(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function ScoreRing({ score, empty = false }) {
  const value = Number(score || 0);
  const label = empty ? 'No resume' : value >= 75 ? 'Strong' : value >= 50 ? 'Improve' : 'Low';
  return (
    <div className="flex h-44 w-44 items-center justify-center rounded-full border-[14px] border-blue-500 bg-slate-950 shadow-[0_0_35px_rgba(59,130,246,0.25)]">
      <div className="text-center">
        <p className="text-5xl font-black text-white">{value}</p>
        <p className="text-sm font-semibold text-slate-500">{label}</p>
      </div>
    </div>
  );
}

function CategoryBar({ label, score, max, status, feedback }) {
  const pct = Math.min(100, Math.round((score / Math.max(1, max)) * 100));
  const color = pct >= 75 ? 'bg-emerald-400' : pct >= 45 ? 'bg-blue-500' : 'bg-rose-500';
  const statusColor = pct >= 75 ? 'text-emerald-300' : pct >= 45 ? 'text-blue-300' : 'text-rose-300';
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-[150px_1fr_52px] items-center gap-3 text-sm">
        <span className="truncate font-semibold text-slate-300">{label}</span>
        <div className="h-2 rounded-full bg-slate-800">
          <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
        </div>
        <span className="text-right text-xs font-bold text-slate-400">{score}/{max}</span>
      </div>
      {(status || feedback) && (
        <p className="pl-[162px] text-xs leading-5 text-slate-500">
          {status && <span className={`font-bold ${statusColor}`}>{status}: </span>}
          {feedback}
        </p>
      )}
    </div>
  );
}

function formatDuration(months) {
  const value = Number(months || 0);
  if (!value) return '';
  const years = Math.floor(value / 12);
  const remainingMonths = value % 12;
  if (years && remainingMonths) return `${years} yr ${remainingMonths} mo`;
  if (years) return `${years} yr`;
  return `${remainingMonths} mo`;
}

function normalizeExperienceItem(item) {
  if (typeof item === 'string') {
    return { title: item, description: '' };
  }
  const legacy = item?.description || '';
  if (!item?.title && legacy.includes('|')) {
    const [titlePart, companyPart] = legacy.split('|').map((part) => part.trim());
    const companyPieces = (companyPart || '').split(',').map((part) => part.trim()).filter(Boolean);
    return {
      ...item,
      title: titlePart,
      company: companyPieces[0],
      location: companyPieces.slice(1).join(', '),
      description: '',
    };
  }
  return {
    title: item?.title || item?.role || legacy || 'Experience',
    company: item?.company,
    location: item?.location,
    start_date: item?.start_date,
    end_date: item?.end_date,
    duration_months: item?.duration_months,
    description: item?.description && item?.description !== item?.title ? item.description : '',
  };
}

function normalizeProjectItem(item) {
  if (typeof item === 'string') {
    return { title: item, description: '', technologies: [] };
  }
  const raw = item?.description || '';
  if (!item?.title && raw) {
    const split = raw.match(/^(.{3,90}?)(?:\s*[:|]\s+|\s+-\s+)(.{8,})$/);
    if (split) {
      return { ...item, title: split[1].trim(), description: split[2].trim(), technologies: item?.technologies || [] };
    }
  }
  return {
    title: item?.title || raw || 'Project',
    description: item?.description && item?.description !== item?.title ? item.description : '',
    technologies: item?.technologies || [],
  };
}

export default function ResumePage({ token }) {
  const scanSectionRef = useRef(null);
  const [resumes, setResumes] = useState([]);
  const [selectedResumeId, setSelectedResumeId] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [scanStep, setScanStep] = useState(0);
  const [error, setError] = useState('');
  const [atsResults, setAtsResults] = useState({});
  const [targetRole, setTargetRole] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [analyzing, setAnalyzing] = useState(false);

  const activeResume = resumes.find((resume) => resume.id === selectedResumeId) || resumes[0];
  const hasResume = Boolean(activeResume);
  const parsed = activeResume?.parsed_data || {};
  const skills = useMemo(() => [
    ...(parsed.technical_skills || []),
    ...(parsed.skills || []),
  ].filter(Boolean).slice(0, 12), [parsed]);

  const loadResumes = async () => {
    if (!token) return;
    try {
      const result = await listResumes(token);
      const items = result.data.resumes || [];
      setResumes(items);
      setSelectedResumeId((current) => current || items[0]?.id || null);
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  useEffect(() => {
    let active = true;
    setResumes([]);
    setSelectedResumeId(null);
    setAtsResults({});
    setError('');

    if (token) {
      listResumes(token).then((result) => {
        if (!active) return;
        const items = result.data.resumes || [];
        setResumes(items);
        setSelectedResumeId(items[0]?.id || null);
      }).catch((requestError) => {
        if (active) setError(requestError.message);
      });
    }

    return () => { active = false; };
  }, [token]);

  const handleUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file || !token) return;

    setLoading(true);
    setScanStep(0);
    setError('');
    setSelectedFile(file.name);

    window.setTimeout(() => {
      scanSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);

    const startedAt = Date.now();
    const scanTimer = window.setInterval(() => {
      setScanStep((current) => Math.min(current + 1, scanSteps.length - 1));
    }, 900);

    try {
      const result = await uploadResume({ file, token });
      const resumeId = result.data.resume.id;
      const analysis = await analyzeResume({ resumeId, token });
      const remainingScanTime = Math.max(0, minimumScanDuration - (Date.now() - startedAt));

      if (remainingScanTime > 0) {
        await wait(remainingScanTime);
      }

      setScanStep(scanSteps.length);
      setAtsResults((current) => ({ ...current, [resumeId]: analysis.data }));
      setSelectedResumeId(resumeId);
      await loadResumes();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      window.clearInterval(scanTimer);
      setLoading(false);
      event.target.value = null;
    }
  };

  const handleRunTargetAts = async () => {
    if (!activeResume || !token) return;
    setAnalyzing(true);
    setError('');
    try {
      const analysis = await analyzeResume({
        resumeId: activeResume.id,
        targetRole: targetRole.trim() || undefined,
        jobDescription: jobDescription.trim() || undefined,
        token,
      });
      setAtsResults((current) => ({ ...current, [activeResume.id]: analysis.data }));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setAnalyzing(false);
    }
  };

  const atsResult = activeResume ? atsResults[activeResume.id] || activeResume.ats_analysis : null;
  const score = atsResult?.score ?? activeResume?.ats_score ?? 0;
  const categories = atsResult?.categories || {};
  const issues = atsResult?.issues || [];
  const improvements = atsResult?.improvements || [];

  const renderList = (title, items, icon) => {
    const Icon = icon;
    return (
      <section className="rounded-3xl border border-slate-800 bg-slate-950/70 p-5">
        <div className="mb-4 flex items-center gap-2">
          <Icon className="text-fuchsia-300" size={18} />
          <h3 className="text-lg font-black text-white">{title}</h3>
        </div>
        {!items?.length ? (
          <p className="text-sm text-slate-500">No {title.toLowerCase()} found in the selected resume.</p>
        ) : title === 'Experience' ? (
          <div className="space-y-3">
            {items.map((item, index) => {
              const experience = normalizeExperienceItem(item);
              const meta = [
                experience.company,
                experience.location,
                [experience.start_date, experience.end_date].filter(Boolean).join(' - '),
                formatDuration(experience.duration_months),
              ].filter(Boolean);
              return (
                <div key={`${title}-${index}`} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-sm text-slate-300">
                  <h4 className="text-base font-black text-white">{experience.title}</h4>
                  {meta.length > 0 && <p className="mt-1 text-xs font-bold uppercase tracking-[0.12em] text-fuchsia-200">{meta.join(' - ')}</p>}
                  {experience.description ? (
                    <p className="mt-3 leading-6 text-slate-300">{experience.description}</p>
                  ) : (
                    <p className="mt-3 text-slate-500">Add 2-4 responsibility or achievement lines in the resume for stronger experience matching.</p>
                  )}
                </div>
              );
            })}
          </div>
        ) : title === 'Projects' ? (
          <div className="space-y-3">
            {items.map((item, index) => {
              const project = normalizeProjectItem(item);
              return (
                <div key={`${title}-${index}`} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-sm text-slate-300">
                  <h4 className="text-base font-black text-white">{project.title}</h4>
                  {project.description ? (
                    <p className="mt-3 leading-6 text-slate-300">{project.description}</p>
                  ) : (
                    <p className="mt-3 text-slate-500">Project description was not found. Add tools, features, and outcomes under this project in the resume.</p>
                  )}
                  {project.technologies?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {project.technologies.map((tech) => (
                        <span key={tech} className="rounded-xl bg-slate-950 px-2.5 py-1 text-xs font-black text-emerald-200">{tech}</span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item, index) => (
              <div key={`${title}-${index}`} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-sm text-slate-300">
                {typeof item === 'string' ? item : (
                  <div className="space-y-1">
                    {Object.entries(item).map(([key, value]) => (
                      value && (!Array.isArray(value) || value.length > 0) ? (
                        <p key={key}><span className="font-bold capitalize text-slate-100">{key.replaceAll('_', ' ')}:</span> {Array.isArray(value) ? value.join(', ') : value}</p>
                      ) : null
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[320px_1fr]">
        <section className="rounded-3xl border border-slate-800 bg-slate-950/70 p-5 shadow-[0_0_40px_rgba(15,23,42,0.35)]">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-fuchsia-300">Upload Resume</p>
          <h1 className="mt-2 text-2xl font-black text-white">Upload your resume</h1>
          <label className="mt-6 flex min-h-48 cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-fuchsia-500/40 bg-fuchsia-500/10 p-6 text-center transition hover:bg-fuchsia-500/15">
            <FileUp className="text-fuchsia-300" size={36} />
            <span className="mt-3 text-sm font-black text-white">{loading ? 'Scanning resume...' : 'Drop or choose PDF, DOCX, RTF, TXT, PNG, or JPG'}</span>
            <span className="mt-2 text-xs text-slate-400">Text extraction and OCR for scanned PDFs or images</span>
            <input type="file" accept=".pdf,.docx,.rtf,.txt,.png,.jpg,.jpeg,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/rtf,text/plain,image/png,image/jpeg" className="hidden" onChange={handleUpload} />
          </label>
          {selectedFile && <p className="mt-4 rounded-xl bg-slate-900 p-3 text-sm text-slate-300">Selected: {selectedFile}</p>}
          {error && <p className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
          <Link
            to="/resume-library"
            className="mt-6 flex w-full items-center justify-center rounded-2xl border border-slate-800 px-4 py-3 text-sm font-black text-slate-200 transition hover:bg-slate-900"
          >
            Manage Uploaded Resumes
          </Link>
        </section>

        <section className="rounded-3xl border border-slate-800 bg-slate-950/70 p-5">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">Candidate Profile</p>
              <h2 className="mt-2 text-3xl font-black text-white">{parsed.name || 'Upload a resume to build your profile'}</h2>
              <p className="mt-2 text-sm text-slate-400">{activeResume?.file_name || 'Contact info, skills, education, projects, and experience will appear here.'}</p>
              {hasResume ? (
                <div className="mt-4 grid gap-2 text-sm text-slate-400 md:grid-cols-2">
                  <p><span className="font-bold text-slate-200">Email:</span> {parsed.email || 'Not found'}</p>
                  <p><span className="font-bold text-slate-200">Phone:</span> {parsed.phone || 'Not found'}</p>
                  <p><span className="font-bold text-slate-200">Location:</span> {parsed.location || 'Not found'}</p>
                  <p><span className="font-bold text-slate-200">LinkedIn:</span> {parsed.links?.linkedin || 'Not detected'}</p>
                  <p><span className="font-bold text-slate-200">GitHub:</span> {parsed.links?.github || 'Not detected'}</p>
                  <p className="md:col-span-2"><span className="font-bold text-slate-200">Summary:</span> {parsed.summary || 'Not found'}</p>
                </div>
              ) : (
                <div className="mt-4 rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-4 text-sm text-slate-500">
                  Profile details will appear after upload.
                </div>
              )}
              <div className="mt-5 flex flex-wrap gap-2">
                {!hasResume ? (
                  <span className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-500">Upload a resume to detect skills</span>
                ) : skills.length === 0 ? (
                  <span className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-500">No skills detected</span>
                ) : skills.map((skill) => (
                  <span key={skill} className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-300">{skill}</span>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm font-bold text-emerald-200">
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} />
                ATS-style estimate
              </div>
            </div>
          </div>
        </section>
      </div>

      <section ref={scanSectionRef} className="rounded-3xl border border-slate-800 bg-slate-950/70 p-6">
        <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <Sparkles className="text-fuchsia-300" size={20} />
            <div>
              <h2 className="text-xl font-black text-white">ATS Score Checking</h2>
              <p className="text-xs text-slate-400">Checks parseability, XYZ impact metrics, unique action verbs, links, and optional JD match.</p>
            </div>
          </div>
          {atsResult?.ats_grade && (
            <span className="self-start rounded-full border border-fuchsia-500/30 bg-fuchsia-500/10 px-3 py-1 text-xs font-black text-fuchsia-200">
              {atsResult.ats_grade}
            </span>
          )}
        </div>
        {hasResume && (
          <div className="mb-6 grid gap-3 rounded-2xl border border-white/10 bg-[#0b0f24]/70 p-4 md:grid-cols-[220px_1fr_auto]">
            <input
              type="text"
              value={targetRole}
              onChange={(event) => setTargetRole(event.target.value)}
              placeholder="Target role (e.g. Backend Engineer)"
              className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-fuchsia-500"
            />
            <input
              type="text"
              value={jobDescription}
              onChange={(event) => setJobDescription(event.target.value)}
              placeholder="Optional: paste target Job Description keywords to check exact ATS match"
              className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-fuchsia-500"
            />
            <button
              type="button"
              onClick={handleRunTargetAts}
              disabled={analyzing}
              className="rounded-xl bg-gradient-to-r from-fuchsia-600 to-blue-600 px-4 py-2 text-xs font-black text-white disabled:opacity-60"
            >
              {analyzing ? 'Checking...' : 'Check ATS Match'}
            </button>
          </div>
        )}
        {loading && (
          <div className="mb-6 rounded-3xl border border-fuchsia-500/30 bg-fuchsia-500/10 p-5">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="flex items-center gap-2 text-sm font-black uppercase tracking-[0.18em] text-fuchsia-300">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-fuchsia-300 shadow-[0_0_12px_rgba(232,121,249,0.8)]" />
                  ATS scan in progress
                </p>
                <p className="mt-2 text-sm text-slate-300">{scanSteps[Math.min(scanStep, scanSteps.length - 1)]}</p>
                <p className="mt-1 text-xs text-slate-500">Reading and matching your resume. This may take a few seconds.</p>
              </div>
              <div className="flex items-center gap-2">
                {scanSteps.map((step, index) => (
                  <span
                    key={step}
                    className={`h-2 w-12 rounded-full transition ${
                      index <= scanStep ? 'bg-fuchsia-300 shadow-[0_0_14px_rgba(217,70,239,0.6)]' : 'bg-slate-800'
                    }`}
                  />
                ))}
              </div>
            </div>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-900">
              <div
                className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 via-blue-500 to-emerald-400 transition-all duration-500"
                style={{ width: `${Math.min(92, ((scanStep + 1) / scanSteps.length) * 92)}%` }}
              />
            </div>
          </div>
        )}
        <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
          <div className="flex flex-col items-center gap-4">
            <ScoreRing score={score} empty={!hasResume} />
            {hasResume && atsResult && (
              <div className="grid w-full grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Words</p>
                  <p className="text-sm font-black text-white">{atsResult.word_count ?? 0}</p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2">
                  <p className="text-[10px] font-bold uppercase text-slate-500">XYZ Metrics</p>
                  <p className="text-sm font-black text-emerald-300">{atsResult.quantified_metrics_count ?? 0}</p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Action Verbs</p>
                  <p className="text-sm font-black text-blue-300">{atsResult.unique_action_verbs_count ?? 0}</p>
                </div>
              </div>
            )}
          </div>
          <div className="space-y-4">
            {!hasResume ? (
              <div className="rounded-3xl border border-dashed border-slate-800 bg-slate-900/40 p-6 text-sm text-slate-500">
                Upload a resume to generate ATS category ratings.
              </div>
            ) : Object.keys(categories).length === 0 ? (
              <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 text-sm text-slate-500">
                ATS category ratings will appear after analysis finishes.
              </div>
            ) : Object.entries(categories).map(([label, value]) => (
              <CategoryBar
                key={label}
                label={label}
                score={value.score}
                max={value.max}
                status={value.status}
                feedback={value.feedback}
              />
            ))}
          </div>
        </div>
        {atsResult?.target_match_note && (
          <p className="mt-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
            {atsResult.target_match_note}
          </p>
        )}
        {atsResult?.target_match && (
          <div className="mt-6 rounded-2xl border border-blue-500/30 bg-blue-500/10 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-black uppercase tracking-wider text-blue-200">Target JD Keyword Alignment</p>
              <span className="rounded-full bg-blue-500/20 px-3 py-0.5 text-xs font-black text-white">{atsResult.target_match.match_score}% Match</span>
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-2 text-xs">
              <div>
                <p className="font-bold text-emerald-300">Matched Keywords</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {(atsResult.target_match.matched_keywords || []).map((kw) => (
                    <span key={kw} className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-200">{kw}</span>
                  ))}
                </div>
              </div>
              {(atsResult.target_match.partial_keywords || []).length > 0 && (
                <div className="md:col-span-2">
                  <p className="font-bold text-amber-300">Partially Matched Keywords (half credit)</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {atsResult.target_match.partial_keywords.map((kw) => (
                      <span key={kw} className="rounded-lg bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-200">{kw}</span>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <p className="font-bold text-rose-300">Missing Exact Keywords</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {(atsResult.target_match.missing_keywords || []).length === 0 ? (
                    <span className="text-slate-400">None missing</span>
                  ) : atsResult.target_match.missing_keywords.map((kw) => (
                    <span key={kw} className="rounded-lg bg-rose-500/15 px-2.5 py-1 font-semibold text-rose-200">{kw}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <div>
            <div className="mb-3 flex items-center gap-2">
              <AlertTriangle className="text-rose-300" size={18} />
              <p className="text-xs font-black uppercase tracking-[0.18em] text-rose-300">Issues Found</p>
            </div>
            <div className="space-y-3 text-sm text-slate-300">
              {!hasResume ? (
                <p className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3">No resume uploaded yet.</p>
              ) : issues.length === 0 ? (
                <p className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3">Run ATS analysis to see exact missing points.</p>
              ) : issues.map((item) => (
                <p key={item} className="rounded-2xl border border-rose-500/20 bg-rose-500/10 p-3 text-rose-100">{item}</p>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-3 flex items-center gap-2">
              <Lightbulb className="text-amber-300" size={18} />
              <p className="text-xs font-black uppercase tracking-[0.18em] text-amber-300">Improvement Plan</p>
            </div>
            <div className="space-y-3 text-sm text-slate-300">
              {!hasResume ? (
                <p className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3">Upload a resume to get prioritized improvement steps.</p>
              ) : improvements.length === 0 ? (
                <p className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3">Upload or select a resume to get prioritized improvement steps.</p>
              ) : improvements.map((item, index) => (
                <div key={`${item.category}-${index}`} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
                  <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">{item.category}</p>
                  <p className="mt-1 font-bold text-white">{item.issue}</p>
                  <p className="mt-1 text-slate-400">{item.action}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <div>
            <p className="mb-3 text-xs font-black uppercase tracking-[0.18em] text-emerald-300">Strengths</p>
            <div className="space-y-3 text-sm text-slate-300">
              {(!hasResume ? ['No resume uploaded yet.'] : atsResult?.strengths?.length ? atsResult.strengths : ['Strengths will appear after resume analysis.']).map((item) => (
                <p key={item} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3">{item}</p>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-3 text-xs font-black uppercase tracking-[0.18em] text-amber-300">Recommendations</p>
            <div className="space-y-3 text-sm text-slate-300">
              {(!hasResume ? ['Upload a resume to see recommendations.'] : atsResult?.recommendations?.length ? atsResult.recommendations : ['Recommendations will appear after resume analysis.']).map((item) => (
                <p key={item} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3">{item}</p>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        {hasResume && renderList('Experience', parsed.experience || [], BriefcaseBusiness)}
        {hasResume && renderList('Education', parsed.education || [], GraduationCap)}
        {hasResume && renderList('Projects', parsed.projects || [], Sparkles)}
        {hasResume && renderList('Certifications', parsed.certifications || [], ShieldCheck)}
        {hasResume && renderList('Achievements', parsed.achievements || [], Sparkles)}
      </div>
    </div>
  );
}
