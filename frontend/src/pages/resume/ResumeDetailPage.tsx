import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, Check, Clock3, Download, FileText, LoaderCircle, LockKeyhole, Save, Trash2, X } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { resumesApi } from '../../api/resumes';
import { paymentsApi } from '../../api/services';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ResumeParsedDataEditor } from '../../components/resume/ResumeParsedDataEditor';
import { calculateResumeReadiness } from '../../utils/resumeReadiness';
import type { ResumeAnalysis, ResumeDetail, ResumeParsedData, ResumeSuggestion } from '../../types';

type Tab = 'overview' | 'analysis' | 'enhancement' | 'versions';

declare global {
  interface Window {
    Razorpay?: new (options: {
      key: string; amount: number; currency: string; name: string; description: string; order_id: string;
      handler: (result: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => void;
      modal?: { ondismiss?: () => void };
      theme?: { color: string };
    }) => { open: () => void; on: (event: string, callback: (result: unknown) => void) => void };
  }
}

export function ResumeDetailPage() {
  const { resumeId = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [resume, setResume] = useState<ResumeDetail | null>(null);
  const [analysis, setAnalysis] = useState<ResumeAnalysis | null>(null);
  const [parsedJson, setParsedJson] = useState('');
  const [editedSuggestions, setEditedSuggestions] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [atsAccess, setAtsAccess] = useState<Awaited<ReturnType<typeof paymentsApi.atsAccess>> | null>(null);
  const [checkoutWorking, setCheckoutWorking] = useState(false);
  const [exportWorking, setExportWorking] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeLoading, setMergeLoading] = useState(false);
  const [mergePreview, setMergePreview] = useState<Awaited<ReturnType<typeof resumesApi.getRefinedPreview>> | null>(null);
  const [mergeChoices, setMergeChoices] = useState<Record<string, 'resume' | 'profile' | 'merge'>>({
    contact: 'merge',
    summary: 'merge',
    skills: 'merge',
    experience: 'merge',
    education: 'merge',
    projects: 'merge',
    certifications: 'merge',
  });

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const downloadEnhancedPdf = async (version: string | number = 'latest') => {
    setExportWorking(true);
    setError(null);
    try {
      const { blob, filename, notes } = await resumesApi.exportResume(resumeId, { version, template: 'standard', format: 'pdf' });
      triggerBlobDownload(blob, filename);
      setNotice(notes ? `Enhanced PDF downloaded (${notes})` : 'Enhanced PDF downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enhanced PDF export failed.');
    } finally {
      setExportWorking(false);
    }
  };

  const openExportModal = async (mode: 'enhanced' | 'refined' = 'refined') => {
    setExportMode(mode);
    setMergeOpen(true);
    if (!mergePreview) {
      setMergeLoading(true);
      setError(null);
      try {
        const preview = await resumesApi.getRefinedPreview(resumeId, 'latest');
        setMergePreview(preview);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load export preview.');
      } finally {
        setMergeLoading(false);
      }
    }
  };

  const downloadRefinedPdf = async () => {
    setExportWorking(true);
    setError(null);
    try {
      const { blob, filename } = await resumesApi.exportRefinedResume(resumeId, {
        version: 'latest',
        template: 'standard',
        format: 'pdf',
        choices: mergeChoices,
      });
      triggerBlobDownload(blob, filename);
      setMergeOpen(false);
      setNotice('Refined PDF (upload + profile) downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refined PDF export failed.');
    } finally {
      setExportWorking(false);
    }
  };

  const [exportMode, setExportMode] = useState<'enhanced' | 'refined'>('refined');

  const cleanPointerText = (text: string | null | undefined) =>
    (text ?? '').replace(/[\uE000-\uF8FF`]/g, '').replace(/\s+/g, ' ').trim();

  const renderCrispPointer = (item: string) => {
    const cleaned = cleanPointerText(item);
    const colonIdx = cleaned.indexOf(':');
    if (colonIdx > 2 && colonIdx < 48) {
      return (
        <>
          <strong className="font-semibold">{cleaned.slice(0, colonIdx)}:</strong>
          {cleaned.slice(colonIdx + 1)}
        </>
      );
    }
    return cleaned;
  };

  const tab: Tab = location.pathname.endsWith('/analysis') ? 'analysis'
    : location.pathname.endsWith('/enhancement') ? 'enhancement'
      : location.pathname.endsWith('/versions') ? 'versions' : 'overview';

  const load = useCallback(async (preserveError = false) => {
    setLoading(true);
    if (!preserveError) setError(null);
    try {
      const [resumeData, analysisData] = await Promise.all([
        resumesApi.getResume(resumeId),
        resumesApi.getAnalysis(resumeId),
      ]);
      setResume(resumeData);
      setAnalysis(analysisData);
      setParsedJson(JSON.stringify(resumeData.parsed_data, null, 2));
    } catch (err) {
      if (!preserveError) setError(err instanceof Error ? err.message : 'Could not load this resume.');
    } finally {
      setLoading(false);
    }
  }, [resumeId]);

  useEffect(() => {
    if (!resumeId) return;
    void Promise.all([
      resumesApi.getResume(resumeId),
      resumesApi.getAnalysis(resumeId),
    ])
      .then(([resumeData, analysisData]) => {
        setError(null);
        setResume(resumeData);
        setAnalysis(analysisData);
        setParsedJson(JSON.stringify(resumeData.parsed_data, null, 2));
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load this resume.'))
      .finally(() => setLoading(false));
  }, [resumeId]);
  useEffect(() => { void paymentsApi.atsAccess().then(setAtsAccess).catch(() => setAtsAccess(null)); }, []);

  const run = async (action: () => Promise<unknown>, success: string) => {
    setWorking(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(success);
      await load();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'The request could not be completed.';
      await load(true);
      setError(message);
    } finally {
      setWorking(false);
    }
  };

  const saveExtractedData = async () => {
    let parsed: ResumeParsedData;
    try {
      parsed = JSON.parse(parsedJson) as ResumeParsedData;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('The root value must be an object.');
    } catch (err) {
      setError(`Check the extracted data JSON: ${err instanceof Error ? err.message : 'invalid JSON'}`);
      return;
    }
    await run(() => resumesApi.updateParsedData(resumeId, parsed), 'Your corrections were saved as a new resume version.');
  };

  const reviewSuggestion = async (suggestion: ResumeSuggestion, action: 'accept' | 'reject') => {
    await run(() => resumesApi.handleSuggestionAction(
      suggestion.id,
      action,
      action === 'accept' ? (editedSuggestions[suggestion.id] ?? suggestion.suggested_text) : undefined,
    ), action === 'accept' ? 'Suggestion accepted and saved as a new version.' : 'Suggestion rejected.');
  };

  const deleteResume = async () => {
    if (!window.confirm(`Delete “${resume?.file_name}” and its stored resume data? This cannot be undone.`)) return;
    setWorking(true);
    setError(null);
    try {
      await resumesApi.deleteResume(resumeId);
      navigate('/resume');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Resume deletion failed.');
      setWorking(false);
    }
  };

  const unlockPaidAts = async () => {
    setCheckoutWorking(true);
    setError(null);
    try {
      const order = await paymentsApi.createAtsOrder();
      if (!window.Razorpay) {
        await new Promise<void>((resolve, reject) => {
          // A previously failed script element does not fire onload on retry.
          document.querySelector<HTMLScriptElement>('script[data-razorpay-checkout]')?.remove();
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.async = true;
          script.dataset.razorpayCheckout = 'true';
          script.onload = () => resolve();
          script.onerror = () => {
            script.remove();
            reject(new Error('Razorpay Checkout could not be loaded. Check your network and retry.'));
          };
          document.body.appendChild(script);
        });
      }
      if (!window.Razorpay) throw new Error('Razorpay Checkout is unavailable in this browser.');
      const checkout = new window.Razorpay({
        key: order.key_id,
        amount: order.amount_paise,
        currency: order.currency,
        name: 'AAIRO Education Platform',
        description: 'Paid ATS resume review access',
        order_id: order.order_id,
        theme: { color: '#6D28D9' },
        handler: async (payment) => {
          try {
            await paymentsApi.verifyAtsPayment(payment);
            setAtsAccess(await paymentsApi.atsAccess());
            setNotice('Payment verified. Paid ATS review access is now active.');
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : 'Payment verification is pending. Retry shortly.');
            setAtsAccess(await paymentsApi.atsAccess().catch(() => null));
          } finally {
            setCheckoutWorking(false);
          }
        },
        modal: { ondismiss: () => setCheckoutWorking(false) },
      });
      checkout.on('payment.failed', () => {
        setError('Payment did not complete. No ATS access was granted. You can retry.');
        setCheckoutWorking(false);
      });
      checkout.open();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Paid ATS checkout could not be started.');
      setCheckoutWorking(false);
    }
  };

  if (loading) return <LoadingSpinner size="lg" message="Loading resume details..." />;
  if (error && !resume) return <div role="alert" className="space-y-4 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800"><p>{error}</p><Link to="/resume" className="font-semibold underline">Back to my resumes</Link></div>;
  if (!resume) return null;

  const analysisReady = Boolean(analysis && analysis.status === 'analysis_completed');
  const enhancedDraft = typeof resume.parsed_data.enhanced_text === 'string' ? resume.parsed_data.enhanced_text : '';
  const resumeReadiness = resume.parsing_status === 'extracted'
    ? calculateResumeReadiness(enhancedDraft || resume.raw_text || '', resume.parsed_data)
    : null;
  const sections: { key: Tab; label: string; path: string }[] = [
    { key: 'overview', label: 'Extracted details', path: `/resume/${resumeId}` },
    { key: 'analysis', label: 'Analysis', path: `/resume/${resumeId}/analysis` },
    { key: 'enhancement', label: 'Enhancements', path: `/resume/${resumeId}/enhancement` },
    { key: 'versions', label: 'Version history', path: `/resume/${resumeId}/versions` },
  ];

  return (
    <div className="space-y-6">
      <Link to="/resume" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-violet-700"><ArrowLeft className="h-4 w-4" /> My resumes</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600"><FileText className="h-5 w-5" /></span>
          <div className="min-w-0">
            <h1 className="break-all text-xl font-bold text-slate-900">{resume.file_name}</h1>
            <div className="mt-2 flex flex-wrap gap-2"><StatusBadge status={resume.parsing_status} /><StatusBadge status={resume.analysis_status} /></div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void openExportModal('refined')}
            disabled={exportWorking || resume.parsing_status !== 'extracted'}
            title={resume.parsing_status !== 'extracted' ? 'Extract resume data before exporting' : 'Export enhanced or profile-merged PDF'}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-3.5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Export Resume PDF
          </button>
          <button type="button" onClick={() => void deleteResume()} disabled={working} className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60"><Trash2 className="h-4 w-4" /> Delete resume</button>
        </div>
      </div>

      {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

      <nav aria-label="Resume sections" className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {sections.map((item) => <Link key={item.key} to={item.path} className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium ${tab === item.key ? 'border-violet-600 text-violet-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{item.label}</Link>)}
      </nav>

      {tab === 'overview' && <div className="space-y-5">
        {resume.parsing_status !== 'extracted' && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-purple-200 bg-purple-50 p-4 text-sm text-purple-900">
          <span>{resume.extraction_error || 'Text extraction is not complete.'}</span>
          <button type="button" disabled={working} onClick={() => void run(() => resumesApi.extractResume(resumeId), 'Resume text was extracted.')} className="rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-800 disabled:opacity-60">{working ? 'Retrying…' : 'Retry extraction'}</button>
        </div>}

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="font-semibold text-slate-900">Extracted information</h2><p className="mt-1 text-xs text-slate-500">Edit fields if the parser made a mistake. Your upload stays unchanged.</p></div>
            <span className="text-xs text-slate-500">Extraction confidence indicator: {Math.round(resume.extraction_confidence * 100)}% · rule-based signal, not a probability</span>
          </div>
          {resume.extraction_confidence < 0.5 && (
            <div role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
              Extraction looks incomplete — review the fields before relying on the analysis.
            </div>
          )}
          {resume.parsing_status === 'extracted' ? <>
            <div className="mt-4">
              <ResumeParsedDataEditor value={parsedJson} onChange={setParsedJson} />
            </div>
            <button type="button" onClick={() => void saveExtractedData()} disabled={working || parsedJson === JSON.stringify(resume.parsed_data, null, 2)} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50"><Save className="h-4 w-4" /> Save corrections</button>
          </> : <p className="mt-4 text-sm text-slate-500">Extracted fields will be available here after a successful retry.</p>}
        </div>

        {resume.raw_text && <details className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><summary className="cursor-pointer text-sm font-semibold text-slate-800">Preview extracted text</summary><pre className="mt-4 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-4 text-xs leading-5 text-slate-700">{resume.raw_text}</pre></details>}
      </div>}

      {tab === 'analysis' && <div className="space-y-5">
        {resume.extraction_confidence < 0.5 && (
          <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
            Extraction looks incomplete ({Math.round(resume.extraction_confidence * 100)}% confidence) — analysis is based on low-confidence extracted data. Review the extracted fields first.
          </div>
        )}
        <section className={`rounded-xl border p-5 ${atsAccess?.has_access ? 'border-emerald-200 bg-emerald-50' : 'border-violet-200 bg-violet-50/60'}`}>
          <div className="flex flex-wrap items-center justify-between gap-4"><div><div className="flex items-center gap-2"><LockKeyhole className="h-5 w-5 text-violet-700" /><h2 className="font-semibold text-slate-900">Paid job-specific ATS review</h2></div><p className="mt-1 text-sm text-slate-600">Compare this resume against a job description and get a transparent keyword and section match report. This is an estimate, not an employer ATS score or hiring guarantee.</p>{atsAccess?.has_access ? <p className="mt-2 text-sm font-semibold text-emerald-800">Access active for this account</p> : atsAccess?.checkout_configured ? <p className="mt-2 text-sm font-medium text-slate-700">One-time access: {new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(atsAccess.price_paise / 100)}</p> : <p className="mt-2 text-xs text-slate-600">Checkout is not configured yet. Admin must set a price and Razorpay keys before candidates can purchase.</p>}</div>{!atsAccess?.has_access && <button type="button" onClick={() => void unlockPaidAts()} disabled={checkoutWorking || !atsAccess?.checkout_configured} className="rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{checkoutWorking ? 'Opening checkout…' : 'Unlock ATS review'}</button>}</div>
        </section>
        {resumeReadiness && <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Resume-only assessment · no job description needed</p><h2 className="mt-1 text-lg font-semibold text-slate-900">Resume structure check</h2><p className="mt-1 max-w-2xl text-sm text-slate-600">A repeatable check of contact details, section structure, listed skills, measurable evidence, and extracted-text readability.</p></div><div className="text-right"><p className="text-4xl font-bold text-violet-700">{resumeReadiness.score}<span className="text-base font-semibold text-slate-500">/100</span></p><p className="text-xs text-slate-500">Heuristic checklist</p></div></div>
          <div className="grid gap-3 md:grid-cols-2">{resumeReadiness.checks.map((check) => {
            const pct = Math.round((check.score / (check.maxScore || 1)) * 100);
            return (
              <div key={check.label} className="rounded-lg bg-slate-50 p-3">
                <div className="flex justify-between gap-3 text-sm">
                  <span className="font-medium text-slate-800">{check.label}</span>
                  <span className="font-semibold text-violet-700">{pct}%</span>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-violet-600" style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-1.5 text-xs font-medium text-slate-700">{check.evidence}</p>
                {check.explanation && (
                  <p className={`mt-1 text-xs leading-4 ${pct === 100 ? 'text-emerald-700' : 'text-amber-800'}`}>
                    {check.explanation}
                  </p>
                )}
              </div>
            );
          })}</div>
          <div><h3 className="text-sm font-semibold text-slate-900">Ways to improve</h3>{resumeReadiness.improvements.length ? <ul className="mt-2 list-inside list-disc space-y-1.5 text-sm text-slate-700">{resumeReadiness.improvements.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="mt-2 text-sm text-slate-700">These checks found no immediate structural gaps. Tailor your resume to each role for a job-specific keyword comparison.</p>}</div>
          <p className="border-t border-slate-200 pt-3 text-xs leading-5 text-slate-500">This 100-point checklist is calculated from extracted text. It is not an ATS vendor score, a job-match score, a hiring probability, or a guarantee. Employer systems vary. Recommendations never add unsupported claims.</p>
        </section>}
        {!resumeReadiness && resume.parsing_status === 'extracted' && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">A resume-only readiness estimate is unavailable because no readable extracted resume text is available. Verify the extraction before relying on resume checks.</p>}
        {!analysisReady && <div className="flex justify-end">
          <button type="button" onClick={() => void run(() => resumesApi.analyzeResume(resumeId), 'Role-aware analysis completed.')} disabled={working || resume.parsing_status !== 'extracted'} className="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50">{working && <LoaderCircle className="h-4 w-4 animate-spin" />}{working ? 'Analyzing…' : 'Analyze resume'}</button>
        </div>}
        {analysisReady && analysis && <>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5">
              <h2 className="font-semibold text-emerald-950">Strengths</h2>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-emerald-950">
                {analysis.strengths.map((item, index) => (
                  <li key={`${index}-${item}`} className="flex items-start gap-2">
                    <Check className="mt-1 h-4 w-4 shrink-0 text-emerald-700" />
                    <span>{renderCrispPointer(item)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-purple-200 bg-purple-50/60 p-5">
              <h2 className="font-semibold text-purple-950">Areas to improve</h2>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-purple-950">
                {analysis.weaknesses.map((item, index) => (
                  <li key={`${index}-${item}`} className="flex items-start gap-2">
                    <AlertTriangle className="mt-1 h-4 w-4 shrink-0 text-purple-700" />
                    <span>{renderCrispPointer(item)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold text-slate-900">Scoring explanation</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{cleanPointerText(analysis.summary_analysis)}</p>{analysis.improvement_opportunities.length > 0 && <><h3 className="mt-5 text-sm font-semibold text-slate-900">Suggested next steps</h3><ul className="mt-2 space-y-2 text-sm leading-6 text-slate-700">{analysis.improvement_opportunities.map((item, index) => <li key={`${index}-${item}`} className="flex items-start gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-600" /><span>{renderCrispPointer(item)}</span></li>)}</ul></>}{analysis.missing_keywords.length > 0 && <><h3 className="mt-5 text-sm font-semibold text-slate-900">Role-related terms to review</h3><p className="mt-1 text-xs text-slate-500">These are ideas to check against the job you want. Add a term only when it truthfully reflects your experience.</p><div className="mt-2 flex flex-wrap gap-2">{analysis.missing_keywords.map((word) => <span key={word} className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700">{word}</span>)}</div></>}</div>
        </>}
      </div>}

      {tab === 'enhancement' && <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Resume enhancements</h2>
              <p className="mt-1 max-w-3xl text-sm text-slate-500">Improve clarity and grammar with suggestions grounded in your resume. Review each change; unsupported claims are rejected.</p>
            </div>
            <button type="button" onClick={() => void run(() => resumesApi.enhanceResume(resumeId), 'Source-checked enhancement suggestions generated.')} disabled={working || resume.parsing_status !== 'extracted'} className="rounded-lg bg-violet-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50">{analysisReady ? 'Refresh suggestions' : 'Generate suggestions'}</button>
          </div>
        </div>
        {enhancedDraft && <section className="rounded-xl border border-violet-200 bg-white p-5 shadow-sm"><div><h3 className="font-semibold text-slate-900">Your revised text draft</h3><p className="mt-1 text-xs text-slate-600">Accepted edits are applied automatically and included when you use Export Resume PDF above.</p></div><details className="mt-3"><summary className="cursor-pointer text-sm font-medium text-violet-800">Preview revised resume text</summary><pre className="mt-3 max-h-[32rem] overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm leading-6 text-slate-700">{enhancedDraft}</pre></details></section>}
        {!analysisReady ? <p className="rounded-lg border border-purple-200 bg-purple-50 p-4 text-sm text-purple-900">Suggestions are unavailable. Try again later.</p> : analysis?.suggestions.length ? analysis.suggestions.map((suggestion) => <SuggestionCard key={suggestion.id} suggestion={suggestion} working={working} editedText={editedSuggestions[suggestion.id] ?? suggestion.suggested_text} onEdit={(text) => setEditedSuggestions((previous) => ({ ...previous, [suggestion.id]: text }))} onReview={reviewSuggestion} />) : <p className="rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-500">No suggestions for this resume.</p>}
      </div>}

      {tab === 'versions' && <div className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Saved versions</h2>
        {[...resume.versions].sort((a, b) => b.version_number - a.version_number).map((version) => <article key={version.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-violet-700" /><h3 className="font-semibold text-slate-900">Version {version.version_number}</h3></div><div className="flex items-center gap-3"><button type="button" onClick={() => void downloadEnhancedPdf(version.version_number)} disabled={exportWorking || resume.parsing_status !== 'extracted'} className="text-xs font-semibold text-violet-700 hover:underline disabled:opacity-50">Export v{version.version_number}</button><time className="text-xs text-slate-500">{new Date(version.created_at).toLocaleString()}</time></div></div><p className="mt-1 text-sm text-slate-600">{version.change_summary || 'Saved resume version'}</p><details className="mt-3"><summary className="cursor-pointer text-xs font-semibold text-violet-700">View saved content</summary><div className="mt-3"><ResumeParsedDataEditor value={JSON.stringify(version.content, null, 2)} readOnly /></div></details></article>)}
      </div>}

      {mergeOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="merge-dialog-title" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="merge-dialog-title" className="text-lg font-bold text-slate-900">Export Resume PDF</h2>
                <p className="mt-1 text-xs text-slate-600">Download your enhanced upload directly or merge it with your saved AAIRO profile.</p>
              </div>
              <button type="button" onClick={() => setMergeOpen(false)} aria-label="Close export dialog" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setExportMode('refined')}
                className={`rounded-lg px-3 py-2 transition ${exportMode === 'refined' ? 'bg-white text-violet-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
              >
                Refined (Upload + Profile)
              </button>
              <button
                type="button"
                onClick={() => setExportMode('enhanced')}
                className={`rounded-lg px-3 py-2 transition ${exportMode === 'enhanced' ? 'bg-white text-violet-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
              >
                Enhanced Upload Only
              </button>
            </div>
            {exportMode === 'enhanced' ? (
              <div className="mt-4 space-y-4">
                {resume.extraction_confidence < 0.5 && (
                  <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                    Extraction looks incomplete — review the fields before relying on the exported resume.
                  </div>
                )}
                <p className="rounded-lg bg-violet-50 px-3 py-2.5 text-xs text-violet-900">
                  Exports the latest version of <strong>{resume.file_name}</strong> with all accepted enhancements applied.
                </p>
                <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                  <button type="button" onClick={() => setMergeOpen(false)} className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
                  <button type="button" onClick={() => void downloadEnhancedPdf('latest').then(() => setMergeOpen(false))} disabled={exportWorking} className="inline-flex items-center gap-1.5 rounded-lg bg-violet-700 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50">
                    {exportWorking ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                    {exportWorking ? 'Preparing PDF…' : 'Download enhanced PDF'}
                  </button>
                </div>
              </div>
            ) : mergeLoading ? (
              <div className="py-10 text-center text-sm text-slate-500">Generating merge preview…</div>
            ) : mergePreview && (
              <div className="mt-4 space-y-4">
                {resume.extraction_confidence < 0.5 && (
                  <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                    Extraction looks incomplete — review the fields before relying on the exported resume.
                  </div>
                )}
                <p className="rounded-lg bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-900">
                  {mergePreview.accepted_enhancements_count} accepted enhancement(s) applied
                </p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {(['contact', 'summary', 'skills', 'experience', 'education', 'projects', 'certifications'] as const).map((sec) => (
                    <label key={sec} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs">
                      <span className="font-semibold capitalize text-slate-800">{sec}</span>
                      <select
                        aria-label={`Source for ${sec}`}
                        value={mergeChoices[sec]}
                        onChange={(e) => setMergeChoices((prev) => ({ ...prev, [sec]: e.target.value as 'resume' | 'profile' | 'merge' }))}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
                      >
                        <option value="merge">Merge (Profile priority)</option>
                        <option value="profile">Profile only</option>
                        <option value="resume">Uploaded resume only</option>
                      </select>
                    </label>
                  ))}
                </div>
                {mergePreview.conflicts.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-900">Detected field differences ({mergePreview.conflicts.length})</h3>
                    <ul className="mt-2 space-y-2 text-xs">
                      {mergePreview.conflicts.map((conflict, idx) => (
                        <li key={idx} className="rounded-lg border border-amber-200/80 bg-white p-2.5">
                          <p className="font-semibold text-slate-900">{conflict.section} · {conflict.field}</p>
                          <p className="mt-1 text-emerald-800 font-medium">Profile (chosen): {conflict.profile_value}</p>
                          <p className="text-slate-500">Resume: {conflict.resume_value}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                  <button type="button" onClick={() => setMergeOpen(false)} className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
                  <button type="button" onClick={() => void downloadRefinedPdf()} disabled={exportWorking} className="inline-flex items-center gap-1.5 rounded-lg bg-violet-700 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50">
                    {exportWorking ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                    {exportWorking ? 'Preparing PDF…' : 'Download refined PDF'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function SuggestionCard({ suggestion, working, editedText, onEdit, onReview }: {
  suggestion: ResumeSuggestion;
  working: boolean;
  editedText: string;
  onEdit: (text: string) => void;
  onReview: (suggestion: ResumeSuggestion, action: 'accept' | 'reject') => Promise<void>;
}) {
  return <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-slate-900">{suggestion.category}</h3><StatusBadge status={suggestion.status} /></div>
    {suggestion.original_text && <div className="mt-4 grid gap-3 md:grid-cols-2"><div className="rounded-lg bg-slate-50 p-3"><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Original from resume</p><p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{suggestion.original_text}</p></div><div className="rounded-lg bg-violet-50 p-3"><label htmlFor={`suggestion-${suggestion.id}`} className="text-[11px] font-semibold uppercase tracking-wide text-violet-800">Proposed wording — edit before accepting</label><textarea id={`suggestion-${suggestion.id}`} disabled={suggestion.status !== 'pending'} value={editedText} onChange={(event) => onEdit(event.target.value)} className="mt-2 min-h-20 w-full resize-y bg-transparent text-sm leading-5 text-slate-800 focus:outline-none disabled:opacity-70" /></div></div>}
    {suggestion.supporting_context && <p className="mt-3 text-xs text-slate-500">Source context: “{suggestion.supporting_context}”</p>}
    {suggestion.reason && <p className="mt-3 text-sm leading-5 text-slate-600">{suggestion.reason}</p>}
    {suggestion.status === 'pending' && <div className="mt-4 flex gap-2"><button type="button" disabled={working} onClick={() => void onReview(suggestion, 'accept')} className="inline-flex items-center gap-1.5 rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50"><Check className="h-3.5 w-3.5" /> Accept and save version</button><button type="button" disabled={working} onClick={() => void onReview(suggestion, 'reject')} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><X className="h-3.5 w-3.5" /> Reject</button></div>}
  </article>;
}
