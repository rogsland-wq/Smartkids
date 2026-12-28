import { useState, type FormEvent } from 'react';
import { CheckCircle2, SlidersHorizontal } from 'lucide-react';
import {
  DEFAULT_DIAGNOSIS_THRESHOLDS,
  validateDiagnosisThresholds,
} from '../../core/diagnosisEngine';
import type { DiagnosisThresholdConfig, DiagnosisThresholdValues } from '../../types/app';
import { GameButton } from '../ui/GameButton';
import { GameCard } from '../ui/GameCard';

interface ThresholdConfigCardProps {
  currentConfig: DiagnosisThresholdValues;
  gradeScope: number;
  subjectId?: string;
  onSave: (config: Omit<DiagnosisThresholdConfig, 'updatedAtMs'>) => Promise<{ ok: boolean; message: string }>;
  actorId: string;
}

export function ThresholdConfigCard({
  currentConfig,
  gradeScope,
  subjectId = 'default',
  onSave,
  actorId,
}: ThresholdConfigCardProps) {
  const [masteredMin, setMasteredMin] = useState<number>(currentConfig.masteredMin);
  const [developingMin, setDevelopingMin] = useState<number>(currentConfig.developingMin);
  const [minQuestions, setMinQuestions] = useState<number>(currentConfig.minQuestionsRequired);
  const [minAttempts, setMinAttempts] = useState<number>(currentConfig.minAttemptsRequired);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const handleResetDefault = () => {
    setMasteredMin(DEFAULT_DIAGNOSIS_THRESHOLDS.masteredMin);
    setDevelopingMin(DEFAULT_DIAGNOSIS_THRESHOLDS.developingMin);
    setMinQuestions(DEFAULT_DIAGNOSIS_THRESHOLDS.minQuestionsRequired);
    setMinAttempts(DEFAULT_DIAGNOSIS_THRESHOLDS.minAttemptsRequired);
    setFeedback(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateDiagnosisThresholds({
      masteredMin,
      developingMin,
      minQuestionsRequired: minQuestions,
      minAttemptsRequired: minAttempts,
    });
    if (!check.ok) {
      setFeedback({ ok: false, message: check.errors[0] ?? 'Periksa kembali nilai ambang batas.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    const configId =
      subjectId === 'default' && gradeScope === 0
        ? 'default'
        : `${gradeScope === 0 ? 'all' : `g${gradeScope}`}_${subjectId}`;

    try {
      const res = await onSave({
        configId,
        subjectId,
        grade: gradeScope,
        ...check.values,
        updatedBy: actorId,
      });
      setFeedback(res);
    } finally {
      setSaving(false);
    }
  };

  return (
    <GameCard tint="blue" padding="md" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-blue-600" aria-hidden="true" />
            Atur Ambang Batas Penguasaan Diagnosis
          </h3>
          <p className="text-xs text-slate-600">
            Default: 85–100 Sudah Dikuasai · 60–84 Perlu Ditingkatkan · 0–59 Belum Dikuasai.
          </p>
        </div>
        <button
          type="button"
          onClick={handleResetDefault}
          className="text-xs font-bold text-blue-700 hover:underline self-start sm:self-auto"
        >
          Kembalikan Default
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label
              htmlFor="diag-mastered-min"
              className="block text-[11px] font-bold text-slate-700 mb-1"
            >
              Min. Sudah Dikuasai
            </label>
            <input
              id="diag-mastered-min"
              type="number"
              min={50}
              max={100}
              value={masteredMin}
              onChange={(e) => setMasteredMin(Number(e.target.value))}
              className="w-full min-h-[40px] px-3 rounded-xl border border-blue-200 bg-white font-mono text-sm font-bold text-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="diag-developing-min"
              className="block text-[11px] font-bold text-slate-700 mb-1"
            >
              Min. Perlu Ditingkatkan
            </label>
            <input
              id="diag-developing-min"
              type="number"
              min={10}
              max={95}
              value={developingMin}
              onChange={(e) => setDevelopingMin(Number(e.target.value))}
              className="w-full min-h-[40px] px-3 rounded-xl border border-blue-200 bg-white font-mono text-sm font-bold text-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="diag-min-questions"
              className="block text-[11px] font-bold text-slate-700 mb-1"
            >
              Minimal Soal Analisis
            </label>
            <input
              id="diag-min-questions"
              type="number"
              min={2}
              max={20}
              value={minQuestions}
              onChange={(e) => setMinQuestions(Number(e.target.value))}
              className="w-full min-h-[40px] px-3 rounded-xl border border-blue-200 bg-white font-mono text-sm font-bold text-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="diag-min-attempts"
              className="block text-[11px] font-bold text-slate-700 mb-1"
            >
              Minimal Sesi Latihan
            </label>
            <input
              id="diag-min-attempts"
              type="number"
              min={1}
              max={10}
              value={minAttempts}
              onChange={(e) => setMinAttempts(Number(e.target.value))}
              className="w-full min-h-[40px] px-3 rounded-xl border border-blue-200 bg-white font-mono text-sm font-bold text-slate-900"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 bg-white/80 rounded-xl px-3 py-2 border border-blue-100">
          <span>
            Pratinjau: <strong className="text-emerald-700">Sudah Dikuasai {masteredMin}–100</strong> ·{' '}
            <strong className="text-amber-700">
              Perlu Ditingkatkan {developingMin}–{Math.max(developingMin, masteredMin - 1)}
            </strong>{' '}
            ·{' '}
            <strong className="text-rose-700">
              Belum Dikuasai 0–{Math.max(0, developingMin - 1)}
            </strong>
          </span>
          <GameButton type="submit" variant="primary" size="sm" disabled={saving}>
            {saving ? 'Menyimpan...' : 'Simpan Ambang Batas'}
          </GameButton>
        </div>

        {feedback && (
          <p
            role={feedback.ok ? 'status' : 'alert'}
            className={`text-xs font-semibold flex items-center gap-1.5 ${
              feedback.ok ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            {feedback.ok && <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />}
            <span>{feedback.message}</span>
          </p>
        )}
      </form>
    </GameCard>
  );
}
