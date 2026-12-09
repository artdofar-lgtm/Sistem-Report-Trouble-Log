import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Database,
  Edit,
  Plus,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  Machine,
  MACHINE_STATUS_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
  TroubleReport,
  TroubleStatus,
  UserRole,
} from '../types/cmms';
import {
  formatDateTimeShort,
  formatMinutes,
  getCurrentMonthKey,
  getElapsedMinutesFromIso,
} from '../lib/formatters';

interface NotificationDashboardProps {
  reports: TroubleReport[];
  machines: Machine[];
  effectiveRole: UserRole;
  realRole: UserRole;
  currentUserUid: string;
  loading: boolean;
  seeding: boolean;
  onOpenReportModal: (machineId?: string) => void;
  onEditReport: (report: TroubleReport) => void;
  onDeleteReport?: (report: TroubleReport) => Promise<void>;
  onClaimTrouble: (report: TroubleReport) => Promise<void>;
  onMarkWaitingPart: (report: TroubleReport) => Promise<void>;
  onOpenResolveModal: (report: TroubleReport) => void;
  onSeedSampleData: () => Promise<void>;
  onNavigateToCosts?: (reportId: string) => void;
}

type FilterTab = 'aktif' | TroubleStatus | 'semua';

export function NotificationDashboard({
  reports,
  machines,
  effectiveRole,
  realRole,
  currentUserUid,
  loading,
  seeding,
  onOpenReportModal,
  onEditReport,
  onDeleteReport,
  onClaimTrouble,
  onMarkWaitingPart,
  onOpenResolveModal,
  onSeedSampleData,
  onNavigateToCosts,
}: NotificationDashboardProps) {
  const [filterTab, setFilterTab] = useState<FilterTab>('aktif');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Live clock tick every 30s so active waiting / downtime timers update smoothly
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const canHandleRepairs = effectiveRole === 'teknisi' || effectiveRole === 'manajemen';
  const isManager = effectiveRole === 'manajemen' && realRole === 'manajemen';
  const canEditReport = (r: TroubleReport) =>
    isManager ||
    (effectiveRole === 'teknisi' && r.status !== 'selesai') ||
    (r.status === 'dilaporkan' && r.reportedByUid === currentUserUid);
  const currentMonth = getCurrentMonthKey();

  const stats = useMemo(() => {
    const waiting = reports.filter((r) => r.status === 'dilaporkan').length;
    const inProgress = reports.filter(
      (r) => r.status === 'ditangani' || r.status === 'menunggu_part'
    ).length;
    const normalMachines = machines.filter((m) => m.status === 'normal').length;
    const respondedThisMonth = reports.filter(
      (r) => r.monthKey === currentMonth && r.responseMinutes > 0
    );
    const avgResponse =
      respondedThisMonth.length > 0
        ? Math.round(
            respondedThisMonth.reduce((sum, r) => sum + r.responseMinutes, 0) /
              respondedThisMonth.length
          )
        : 0;
    return { waiting, inProgress, normalMachines, totalMachines: machines.length, avgResponse };
  }, [reports, machines, currentMonth]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports
      .filter((r) => {
        if (filterTab === 'aktif') return r.status !== 'selesai';
        if (filterTab !== 'semua') return r.status === filterTab;
        return true;
      })
      .filter((r) => {
        if (!q) return true;
        return (
          r.machineCode.toLowerCase().includes(q) ||
          r.machineName.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.reportedByName.toLowerCase().includes(q) ||
          r.line.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.occurredAtIso.localeCompare(a.occurredAtIso));
  }, [reports, filterTab, searchQuery]);

  const selectedReport = useMemo(
    () => reports.find((r) => r.id === selectedReportId) || null,
    [reports, selectedReportId]
  );

  const handleClaim = async (report: TroubleReport) => {
    setActionBusyId(report.id);
    try {
      await onClaimTrouble(report);
    } finally {
      setActionBusyId(null);
    }
  };

  const handleWaitingPart = async (report: TroubleReport) => {
    setActionBusyId(report.id);
    try {
      await onMarkWaitingPart(report);
    } finally {
      setActionBusyId(null);
    }
  };

  const severityTextClass = (sev: TroubleReport['severity']) => {
    if (sev === 'kritis') return 'text-red-700 font-semibold';
    if (sev === 'tinggi') return 'text-amber-700 font-semibold';
    if (sev === 'sedang') return 'text-blue-700 font-medium';
    return 'text-slate-600';
  };

  const statusTextClass = (st: TroubleStatus) => {
    if (st === 'dilaporkan') return 'text-red-700 font-semibold';
    if (st === 'ditangani') return 'text-blue-700 font-semibold';
    if (st === 'menunggu_part') return 'text-amber-700 font-semibold';
    return 'text-emerald-700 font-semibold';
  };

  const machineStatusClass = (st: Machine['status']) => {
    if (st === 'normal') return 'text-emerald-700';
    if (st === 'trobel') return 'text-red-700 font-semibold';
    if (st === 'perbaikan') return 'text-blue-700 font-semibold';
    return 'text-amber-700 font-semibold';
  };

  return (
    <div className="space-y-6">
      {/* Empty Database Onboarding Banner for Management */}
      {!loading && (machines.length === 0 || reports.length === 0) && realRole === 'manajemen' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              {machines.length === 0 ? 'Database Pabrik Masih Kosong' : 'Data Laporan Trobel Belum Terisi'}
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Muat data simulasi pabrik (6 mesin industri, laporan trobel aktif &amp; riwayat 3 bulan, catatan biaya perbaikan manajemen, dan jadwal preventive maintenance) agar Anda dapat langsung menguji seluruh alur sistem.
            </p>
          </div>
          <button
            type="button"
            onClick={onSeedSampleData}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Database className="w-4 h-4" />
            {seeding ? 'Memuat Data Simulasi...' : 'Muat Data Simulasi Pabrik'}
          </button>
        </div>
      )}

      {/* 4-Column Operational KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Menunggu Tindak Lanjut</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span
              className={`text-3xl font-bold font-mono tabular-nums ${
                stats.waiting > 0 ? 'text-red-600' : 'text-slate-900'
              }`}
            >
              {stats.waiting}
            </span>
            <span className="text-xs text-slate-500">
              {stats.waiting > 0 ? 'Perlu respon teknisi' : 'Antrean bersih'}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Sedang Ditangani Teknisi</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-bold font-mono tabular-nums text-blue-700">
              {stats.inProgress}
            </span>
            <span className="text-xs text-slate-500">Aktif di lantai produksi</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Mesin Beroperasi Normal</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-bold font-mono tabular-nums text-emerald-700">
              {stats.normalMachines}
              <span className="text-base font-normal text-slate-400">
                /{stats.totalMachines}
              </span>
            </span>
            <span className="text-xs text-slate-500">Unit siap produksi</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Rata-rata Respon Bulan Ini</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-bold font-mono tabular-nums text-slate-900">
              {stats.avgResponse > 0 ? formatMinutes(stats.avgResponse) : '—'}
            </span>
            <span className="text-xs text-slate-500">MTTA tim teknisi</span>
          </div>
        </div>
      </div>

      {/* Main Split Grid: Real-Time Notification Feed (8 cols) + Live Floor Status (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Live Trouble Notification Queue */}
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Dasbor Notifikasi &amp; Antrean Trobel Real-Time
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pembaruan otomatis setiap kali operator melapor atau teknisi menindaklanjuti perbaikan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenReportModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-600 rounded-md hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Lapor Trobel Mesin
            </button>
          </div>

          {/* Filter Tabs & Search */}
          <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md overflow-x-auto">
              {(
                [
                  { id: 'aktif', label: 'Trobel Aktif' },
                  { id: 'dilaporkan', label: 'Menunggu Teknisi' },
                  { id: 'ditangani', label: 'Ditangani' },
                  { id: 'menunggu_part', label: 'Tunggu Part' },
                  { id: 'selesai', label: 'Selesai' },
                  { id: 'semua', label: 'Semua' },
                ] as { id: FilterTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filterTab === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari mesin, gejala, pelapor..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Notification Rows */}
          {loading ? (
            <div className="divide-y divide-slate-200">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="p-5 space-y-2 animate-pulse">
                  <div className="h-4 bg-slate-200 rounded w-1/3" />
                  <div className="h-3 bg-slate-100 rounded w-3/4" />
                </div>
              ))}
            </div>
          ) : filteredReports.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-900">
                Tidak ada trobel pada filter ini
              </p>
              <p className="text-xs text-slate-500">
                Semua laporan yang cocok telah ditangani atau gunakan tombol Lapor Trobel Mesin jika terjadi gangguan baru.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredReports.map((report) => {
                const elapsed =
                  report.status === 'selesai'
                    ? report.downtimeMinutes
                    : getElapsedMinutesFromIso(report.occurredAtIso, nowMs);

                return (
                  <div
                    key={report.id}
                    className="p-5 hover:bg-slate-50/80 transition-colors flex flex-col gap-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-slate-900">
                            {report.machineCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{report.line}</span>
                          <span aria-hidden="true">·</span>
                          <span className={severityTextClass(report.severity)}>
                            Urgensi {SEVERITY_LABELS[report.severity]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={statusTextClass(report.status)}>
                            {STATUS_LABELS[report.status]}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedReportId(report.id)}
                          className="text-left text-sm font-semibold text-slate-900 hover:text-blue-700 transition-colors cursor-pointer"
                        >
                          {report.title}
                        </button>

                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                          {report.description}
                        </p>
                      </div>

                      <div className="text-left sm:text-right shrink-0 space-y-0.5">
                        <div className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-slate-700 font-medium">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span>
                            {report.status === 'selesai'
                              ? `Downtime ${formatMinutes(elapsed)}`
                              : `Berjalan ${formatMinutes(elapsed)}`}
                          </span>
                        </div>
                        <p className="text-xs font-mono tabular-nums text-slate-500">
                          {formatDateTimeShort(report.occurredAtIso)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>
                          Pelapor: <strong className="font-medium text-slate-800">{report.reportedByName}</strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{report.shift}</span>
                        {report.assignedTechName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              Teknisi: <strong className="font-medium text-slate-800">{report.assignedTechName}</strong>
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelectedReportId(report.id)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Lihat Detail
                        </button>

                        {canEditReport(report) && (
                          <button
                            type="button"
                            onClick={() => onEditReport(report)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            Edit
                          </button>
                        )}

                        {isManager && onDeleteReport && (
                          <button
                            type="button"
                            onClick={() => onDeleteReport(report)}
                            className="p-1.5 text-slate-400 hover:text-red-700 border border-slate-200 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
                            aria-label="Hapus laporan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {canHandleRepairs &&
                          (report.status === 'dilaporkan' || report.status === 'menunggu_part') && (
                            <button
                              type="button"
                              disabled={actionBusyId === report.id}
                              onClick={() => handleClaim(report)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Wrench className="w-3.5 h-3.5" />
                              {actionBusyId === report.id
                                ? 'Memproses...'
                                : report.status === 'menunggu_part'
                                ? 'Lanjutkan'
                                : 'Proses Perbaikan'}
                            </button>
                          )}

                        {canHandleRepairs && report.status === 'ditangani' && (
                          <button
                            type="button"
                            disabled={actionBusyId === report.id}
                            onClick={() => handleWaitingPart(report)}
                            className="px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-300 rounded-md hover:bg-amber-100 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Tunggu Part
                          </button>
                        )}

                        {canHandleRepairs && report.status !== 'selesai' && (
                          <button
                            type="button"
                            onClick={() => onOpenResolveModal(report)}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-md hover:bg-emerald-700 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Selesai &amp; Input Biaya
                          </button>
                        )}

                        {effectiveRole === 'manajemen' &&
                          realRole === 'manajemen' &&
                          report.status === 'selesai' &&
                          !report.hasCostRecord &&
                          onNavigateToCosts && (
                            <button
                              type="button"
                              onClick={() => onNavigateToCosts(report.id)}
                              className="px-3 py-1.5 text-xs font-semibold text-slate-900 bg-amber-100 border border-amber-300 rounded-md hover:bg-amber-200 transition-colors whitespace-nowrap cursor-pointer"
                            >
                              Catat Biaya
                            </button>
                          )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Real-Time Production Floor Machine Status */}
        <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Status Mesin Lantai Produksi
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik Lapor pada mesin tertentu untuk mengisi laporan trobel secara cepat.
            </p>
          </div>

          {loading ? (
            <div className="p-5 space-y-3 animate-pulse">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-10 bg-slate-100 rounded" />
              ))}
            </div>
          ) : machines.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Belum ada unit mesin terdaftar.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {machines.map((machine) => (
                <div
                  key={machine.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-900">
                        {machine.code}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className={machineStatusClass(machine.status)}>
                        {MACHINE_STATUS_LABELS[machine.status]}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 truncate mt-0.5">{machine.name}</p>
                    <p className="text-[11px] text-slate-400">{machine.line}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenReportModal(machine.id)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Lapor
                  </button>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* Slide-Over Detail Drawer for Selected Report */}
      {selectedReport && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/40 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-trouble-detail"
        >
          <div className="bg-white w-full max-w-lg h-full border-l border-slate-200 flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-xs font-mono text-slate-500">
                  {selectedReport.machineCode} · {selectedReport.line}
                </p>
                <h3 id="drawer-trouble-detail" className="text-base font-semibold text-slate-900">
                  Detail Laporan Trobel
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReportId(null)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100"
                aria-label="Tutup panel detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-5 text-sm">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs">
                  <span className={statusTextClass(selectedReport.status)}>
                    {STATUS_LABELS[selectedReport.status]}
                  </span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span className={severityTextClass(selectedReport.severity)}>
                    Urgensi {SEVERITY_LABELS[selectedReport.severity]}
                  </span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span className="text-slate-600">{selectedReport.category}</span>
                </div>
                <h4 className="text-base font-semibold text-slate-900">{selectedReport.title}</h4>
                <p className="text-slate-600 leading-relaxed">{selectedReport.description}</p>
              </div>

              <dl className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-200 text-xs">
                <div>
                  <dt className="text-slate-500">Mesin</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{selectedReport.machineName}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Pelapor &amp; Shift</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {selectedReport.reportedByName} ({selectedReport.shift})
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Waktu Dilaporkan</dt>
                  <dd className="font-mono tabular-nums text-slate-900 mt-0.5">
                    {formatDateTimeShort(selectedReport.occurredAtIso)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Waktu Respon Teknisi</dt>
                  <dd className="font-mono tabular-nums text-slate-900 mt-0.5">
                    {selectedReport.respondedAtIso
                      ? `${formatDateTimeShort(selectedReport.respondedAtIso)} (${formatMinutes(selectedReport.responseMinutes)})`
                      : 'Belum ditindaklanjuti'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Teknisi Penanggung Jawab</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {selectedReport.assignedTechName || 'Menunggu penugasan'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Total Downtime</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                    {selectedReport.status === 'selesai'
                      ? formatMinutes(selectedReport.downtimeMinutes)
                      : `${formatMinutes(getElapsedMinutesFromIso(selectedReport.occurredAtIso, nowMs))} (berjalan)`}
                  </dd>
                </div>
              </dl>

              {(selectedReport.rootCause ||
                selectedReport.repairAction ||
                selectedReport.replacedPartsNote) && (
                <div className="pt-4 border-t border-slate-200 space-y-3 text-xs">
                  <h5 className="font-semibold text-slate-900">Catatan Tindak Lanjut Teknis</h5>
                  {selectedReport.rootCause && (
                    <div>
                      <span className="text-slate-500 block">Akar Masalah</span>
                      <p className="text-slate-800 mt-0.5 leading-relaxed">
                        {selectedReport.rootCause}
                      </p>
                    </div>
                  )}
                  {selectedReport.repairAction && (
                    <div>
                      <span className="text-slate-500 block">Tindakan Perbaikan</span>
                      <p className="text-slate-800 mt-0.5 leading-relaxed">
                        {selectedReport.repairAction}
                      </p>
                    </div>
                  )}
                  {selectedReport.replacedPartsNote && (
                    <div>
                      <span className="text-slate-500 block">Suku Cadang Diganti (Teknis)</span>
                      <p className="text-slate-800 mt-0.5 leading-relaxed">
                        {selectedReport.replacedPartsNote}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {effectiveRole !== 'manajemen' && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md flex items-start gap-2.5 text-xs text-slate-600">
                  <AlertCircle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <span>
                    Informasi rincian biaya suku cadang dan ongkos teknisi dibatasi hanya untuk akun level Manajemen.
                  </span>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              {canEditReport(selectedReport) ? (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedReport;
                    setSelectedReportId(null);
                    onEditReport(target);
                  }}
                  className="px-3 py-2 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Edit Laporan
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                {canHandleRepairs &&
                  (selectedReport.status === 'dilaporkan' ||
                    selectedReport.status === 'menunggu_part') && (
                    <button
                      type="button"
                      disabled={actionBusyId === selectedReport.id}
                      onClick={() => handleClaim(selectedReport)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Proses Perbaikan
                    </button>
                  )}
                {canHandleRepairs && selectedReport.status !== 'selesai' && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedReport;
                      setSelectedReportId(null);
                      onOpenResolveModal(target);
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-md hover:bg-emerald-700 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Selesai &amp; Input Biaya
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedReportId(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
