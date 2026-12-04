import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileCheck2, RefreshCw, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { listCoverLetters } from '../services/api';

function formatDate(value) {
  if (!value) return 'Unknown date';
  return new Date(value).toLocaleString();
}

export default function CoverLettersPage({ token }) {
  const [letters, setLetters] = useState([]);
  const [filter, setFilter] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadLetters = async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const result = await listCoverLetters(token);
      setLetters(result.data.cover_letters || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLetters();
  }, [token]);

  const filteredLetters = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return letters;
    return letters.filter((item) => {
      const haystack = `${item.job?.title || ''} ${item.job?.company || ''} ${item.content || ''}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [letters, filter]);

  const handleCopy = async (letter) => {
    try {
      await navigator.clipboard.writeText(letter.content || '');
      setCopiedId(letter.id);
      setTimeout(() => setCopiedId((current) => (current === letter.id ? null : current)), 2000);
    } catch {
      setError('Clipboard copy was blocked by the browser');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-800 bg-slate-950/70 p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-fuchsia-300">Cover Letters</p>
            <h1 className="mt-2 text-3xl font-black text-white">Generated Cover Letter Drafts</h1>
            <p className="mt-2 text-sm text-slate-400">Review, filter, and copy tailored drafts before attaching them to applications.</p>
          </div>
          <button
            type="button"
            onClick={loadLetters}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-800 px-4 py-2 text-sm font-black text-slate-200 transition hover:bg-slate-900 disabled:opacity-60"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        <label className="mt-5 flex items-center gap-2 rounded-2xl border border-white/10 bg-[#11152d] px-4 py-2.5 text-sm text-slate-200">
          <Search size={16} className="text-slate-400" />
          <input
            type="text"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Filter drafts by job title, company, or text..."
            className="w-full bg-transparent text-sm text-slate-100 placeholder-slate-500 outline-none"
          />
        </label>

        {error && <p className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
      </section>

      <section className="space-y-3">
        {filteredLetters.length === 0 ? (
          <div className="rounded-3xl border border-slate-800 bg-slate-950/70 p-10 text-center">
            <FileCheck2 className="mx-auto text-slate-500" size={38} />
            <p className="mt-4 text-lg font-black text-white">
              {letters.length === 0 ? 'No cover letters generated yet' : 'No drafts match your filter'}
            </p>
            <p className="mt-2 text-sm text-slate-500">
              Generate a cover letter from{' '}
              <Link to="/jobs" className="font-semibold text-fuchsia-300 underline">Search Jobs</Link>{' '}
              or{' '}
              <Link to="/social-posts" className="font-semibold text-fuchsia-300 underline">Social Job Posts</Link>.
            </p>
          </div>
        ) : filteredLetters.map((letter) => (
          <article key={letter.id} className="rounded-3xl border border-slate-800 bg-slate-950/70 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-lg font-black text-white">
                  {letter.job ? `${letter.job.title} — ${letter.job.company}` : `Job #${letter.job_id}`}
                </h2>
                <p className="mt-1 text-xs font-semibold text-slate-400">
                  {letter.job?.location ? `${letter.job.location} • ` : ''}Created {formatDate(letter.created_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(letter)}
                className="inline-flex items-center gap-2 rounded-2xl border border-fuchsia-500/30 bg-fuchsia-500/10 px-4 py-2 text-xs font-black text-fuchsia-200 transition hover:bg-fuchsia-500/20"
              >
                {copiedId === letter.id ? <Check size={14} /> : <Copy size={14} />}
                {copiedId === letter.id ? 'Copied' : 'Copy Draft'}
              </button>
            </div>
            <pre className="mt-4 whitespace-pre-wrap rounded-2xl border border-white/10 bg-[#0b0f24]/80 p-4 font-sans text-sm leading-relaxed text-slate-200">
              {letter.content}
            </pre>
          </article>
        ))}
      </section>
    </div>
  );
}
