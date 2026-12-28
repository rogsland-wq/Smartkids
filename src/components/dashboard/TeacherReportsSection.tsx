import { Download, FileText, Printer, User, Users } from 'lucide-react';
import {
  buildIndividualStudentReport,
  buildWholeClassReport,
  formatIndividualReportCsv,
  formatWholeClassReportCsv,
  type TeacherFilteredDataset,
} from '../../core/dashboardAnalytics';
import { INITIAL_SUBJECTS } from '../../demo/demoData';
import type { LearningDiagnosisRecord, TeacherDashboardFilters } from '../../types/app';
import { GameButton } from '../ui/GameButton';
import { GameCard } from '../ui/GameCard';

interface TeacherReportsSectionProps {
  dataset: TeacherFilteredDataset;
  filters: TeacherDashboardFilters;
  diagnoses: Record<string, LearningDiagnosisRecord>;
  reportMode: 'class' | 'individual';
  selectedStudentId: string;
  onChangeReportMode: (mode: 'class' | 'individual') => void;
  onSelectStudentId: (studentId: string) => void;
}

function downloadCsvFile(filename: string, content: string): void {
  const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function TeacherReportsSection({
  dataset,
  filters,
  diagnoses,
  reportMode,
  selectedStudentId,
  onChangeReportMode,
  onSelectStudentId,
}: TeacherReportsSectionProps) {
  const classReport = buildWholeClassReport({
    dataset,
    filters,
    subjectsCatalog: INITIAL_SUBJECTS,
  });

  const activeStudentRow =
    dataset.studentRows.find((r) => r.student.id === selectedStudentId) ?? dataset.studentRows[0] ?? null;

  const individualReport = activeStudentRow
    ? buildIndividualStudentReport({
        studentRow: activeStudentRow,
        results: dataset.filteredResults,
        diagnosis: diagnoses[activeStudentRow.student.id] ?? null,
        subjectsCatalog: INITIAL_SUBJECTS,
        period: filters.period,
      })
    : null;

  const handleDownloadCsv = () => {
    if (reportMode === 'class') {
      const csv = formatWholeClassReportCsv(classReport);
      downloadCsvFile(`laporan-kelas-${filters.classCode}.csv`, csv);
    } else if (individualReport) {
      const csv = formatIndividualReportCsv(individualReport);
      const safeName = individualReport.studentName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      downloadCsvFile(`laporan-siswa-${safeName}.csv`, csv);
    }
  };

  return (
    <div className="space-y-5">
      {/* Mode Switcher & Actions */}
      <GameCard tint="white" padding="md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Jenis laporan hasil belajar">
            <button
              type="button"
              onClick={() => onChangeReportMode('class')}
              aria-pressed={reportMode === 'class'}
              className={`min-h-[40px] px-4 py-2 rounded-xl font-display font-bold text-sm flex items-center gap-2 transition-colors ${
                reportMode === 'class'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-purple-50'
              }`}
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              Laporan Seluruh Kelas
            </button>
            <button
              type="button"
              onClick={() => onChangeReportMode('individual')}
              aria-pressed={reportMode === 'individual'}
              className={`min-h-[40px] px-4 py-2 rounded-xl font-display font-bold text-sm flex items-center gap-2 transition-colors ${
                reportMode === 'individual'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-purple-50'
              }`}
            >
              <User className="h-4 w-4" aria-hidden="true" />
              Laporan Individual Siswa
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {reportMode === 'individual' && dataset.studentRows.length > 0 && (
              <select
                aria-label="Pilih siswa untuk laporan individual"
                value={activeStudentRow?.student.id ?? ''}
                onChange={(e) => onSelectStudentId(e.target.value)}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-800"
              >
                {dataset.studentRows.map((row) => (
                  <option key={row.student.id} value={row.student.id}>
                    {row.student.name} (Kelas {row.student.classCode})
                  </option>
                ))}
              </select>
            )}

            <GameButton
              variant="secondary"
              size="sm"
              onClick={handleDownloadCsv}
              disabled={reportMode === 'individual' && !individualReport}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Unduh CSV
            </GameButton>
            <GameButton variant="purple" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              Cetak Laporan
            </GameButton>
          </div>
        </div>
      </GameCard>

      {/* LAPORAN SELURUH KELAS */}
      {reportMode === 'class' && (
        <GameCard tint="white" padding="lg" className="space-y-6">
          <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-purple-700 flex items-center gap-1.5">
                <FileText className="h-4 w-4" aria-hidden="true" />
                LAPORAN HASIL BELAJAR SELURUH KELAS
              </p>
              <h3 className="font-display text-2xl font-bold text-slate-900 mt-1">
                {classReport.classScopeLabel}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Cakupan: {classReport.subjectScopeLabel} · Periode: {classReport.periodLabel}
              </p>
            </div>
            <p className="text-xs text-slate-500">Tanggal cetak: {classReport.generatedAtLabel}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">Total Siswa</p>
              <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {classReport.totalStudents}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">Rata-Rata Kelas</p>
              <p className="font-mono text-2xl font-bold text-purple-700 tabular-nums mt-1">
                {classReport.classAverageScore ?? '—'}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">Nilai Tertinggi</p>
              <p className="font-mono text-2xl font-bold text-emerald-700 tabular-nums mt-1">
                {classReport.highestScore ?? '—'}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">Nilai Terendah</p>
              <p className="font-mono text-2xl font-bold text-amber-700 tabular-nums mt-1">
                {classReport.lowestScore ?? '—'}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">Tuntas KKM (75)</p>
              <p className="font-mono text-2xl font-bold text-blue-700 tabular-nums mt-1">
                {classReport.passingRatePercent !== null ? `${classReport.passingRatePercent}%` : '—'}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">Perlu Bimbingan</p>
              <p className="font-mono text-2xl font-bold text-rose-700 tabular-nums mt-1">
                {classReport.needSupportCount}
              </p>
            </div>
          </div>

          {classReport.studentSummaries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-600">
              Belum ada data siswa yang sesuai dengan filter laporan kelas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-bold text-slate-500">
                    <th className="py-2.5 pr-4">Nama Siswa</th>
                    <th className="py-2.5 px-3">Kelas</th>
                    <th className="py-2.5 px-3 text-right">Rata-Rata</th>
                    <th className="py-2.5 px-3 text-right">Penguasaan</th>
                    <th className="py-2.5 px-3 text-right">Evaluasi</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 pl-3">Topik Fokus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classReport.studentSummaries.map((row, idx) => (
                    <tr key={`${row.studentName}-${idx}`} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 font-display font-bold text-slate-900">{row.studentName}</td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-700">{row.classCode}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {row.averageScore ?? '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700 tabular-nums">
                        {row.masteryPercent}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700 tabular-nums">
                        {row.assessmentsCount}
                      </td>
                      <td className="py-3 px-3 text-xs font-bold">
                        <span
                          className={
                            row.status === 'Unggul'
                              ? 'text-emerald-700'
                              : row.status === 'Perlu Bimbingan'
                                ? 'text-amber-700'
                                : row.status === 'Stabil'
                                  ? 'text-blue-700'
                                  : 'text-slate-500'
                          }
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-xs text-slate-600">{row.weakestTopic}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {classReport.hardestTopics.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-slate-200">
              <h4 className="font-display text-base font-bold text-slate-900">
                Ringkasan Materi Paling Sulit di Kelas
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {classReport.hardestTopics.map((t, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-amber-50/60 border border-amber-200/70 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-amber-800">{t.subjectName}</p>
                      <p className="text-xs font-bold text-slate-900 truncate">{t.topic}</p>
                      <p className="text-[11px] text-slate-600">{t.strugglingCount} siswa di bawah KKM</p>
                    </div>
                    <span className="font-mono text-base font-bold text-amber-800 tabular-nums">
                      {t.averageScore}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </GameCard>
      )}

      {/* LAPORAN INDIVIDUAL SISWA */}
      {reportMode === 'individual' && (
        <GameCard tint="white" padding="lg" className="space-y-6">
          {!individualReport ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-600">
              Belum ada siswa yang terdaftar pada kelas tanggung jawab Anda untuk dibuatkan laporan individual.
            </div>
          ) : (
            <>
              <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-purple-700 flex items-center gap-1.5">
                    <User className="h-4 w-4" aria-hidden="true" />
                    LAPORAN INDIVIDUAL HASIL BELAJAR SISWA
                  </p>
                  <h3 className="font-display text-2xl font-bold text-slate-900 mt-1">
                    {individualReport.studentName} — Kelas {individualReport.classCode}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Periode: {individualReport.periodLabel} · Status: <strong>{individualReport.status}</strong>
                  </p>
                </div>
                <p className="text-xs text-slate-500">Tanggal cetak: {individualReport.generatedAtLabel}</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500">Rata-Rata Nilai</p>
                  <p className="font-mono text-2xl font-bold text-purple-700 tabular-nums mt-1">
                    {individualReport.averageScore ?? '—'}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500">Penguasaan</p>
                  <p className="font-mono text-2xl font-bold text-emerald-700 tabular-nums mt-1">
                    {individualReport.masteryPercent}%
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500">Evaluasi Selesai</p>
                  <p className="font-mono text-2xl font-bold text-blue-700 tabular-nums mt-1">
                    {individualReport.totalAssessments}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500">Topik Perlu Ulang</p>
                  <p className="font-mono text-2xl font-bold text-amber-700 tabular-nums mt-1">
                    {individualReport.topicsToReview.length}
                  </p>
                </div>
              </div>

              {/* Nilai per mapel */}
              <div className="space-y-2.5">
                <h4 className="font-display text-base font-bold text-slate-900">
                  Capaian per Mata Pelajaran
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {individualReport.subjectBreakdown.map((sb) => (
                    <div
                      key={sb.subjectName}
                      className="rounded-xl bg-slate-50/80 border border-slate-200/70 p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{sb.subjectName}</p>
                        <p className="text-[11px] text-slate-500">{sb.predicate}</p>
                      </div>
                      <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                        {sb.averageScore ?? '—'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Dikuasai vs Perlu Bimbingan */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-emerald-50/60 border border-emerald-200/70 p-4 space-y-2">
                  <h4 className="font-display text-sm font-bold text-emerald-900">
                    Materi Sudah Dikuasai
                  </h4>
                  {individualReport.masteredTopics.length === 0 ? (
                    <p className="text-xs text-slate-600">Belum ada topik tercatat.</p>
                  ) : (
                    <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                      {individualReport.masteredTopics.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-2xl bg-amber-50/60 border border-amber-200/70 p-4 space-y-2">
                  <h4 className="font-display text-sm font-bold text-amber-900">
                    Materi Perlu Penguatan
                  </h4>
                  {individualReport.topicsToReview.length === 0 ? (
                    <p className="text-xs text-slate-600">Tidak ada topik di bawah target.</p>
                  ) : (
                    <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                      {individualReport.topicsToReview.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Rekomendasi Tindak Lanjut */}
              <div className="rounded-2xl bg-purple-50/70 border border-purple-200/70 p-4">
                <p className="text-xs font-bold text-purple-800">Rekomendasi Tindak Lanjut Guru</p>
                <p className="text-sm text-slate-800 mt-1">{individualReport.teacherRecommendation}</p>
              </div>

              {/* Riwayat Evaluasi Siswa */}
              {individualReport.recentAssessments.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="font-display text-base font-bold text-slate-900">
                    Riwayat Evaluasi & Ujian Terbaru
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-bold text-slate-500">
                          <th className="py-2 pr-3">Tanggal</th>
                          <th className="py-2 px-3">Mata Pelajaran</th>
                          <th className="py-2 px-3">Bab</th>
                          <th className="py-2 px-3">Jenis</th>
                          <th className="py-2 px-3 text-right">Nilai</th>
                          <th className="py-2 pl-3">Predikat</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {individualReport.recentAssessments.map((item, idx) => (
                          <tr key={idx}>
                            <td className="py-2.5 pr-3 text-xs text-slate-600">{item.date}</td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900">{item.subjectName}</td>
                            <td className="py-2.5 px-3 text-xs text-slate-700">{item.chapterTitle}</td>
                            <td className="py-2.5 px-3 text-xs text-slate-600">{item.mode}</td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                              {item.score}
                            </td>
                            <td className="py-2.5 pl-3 text-xs font-semibold text-slate-700">
                              {item.predicate}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </GameCard>
      )}
    </div>
  );
}
