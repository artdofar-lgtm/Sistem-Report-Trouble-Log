import { useMemo, useState } from 'react';
import { Download, Edit, Plus, Search } from 'lucide-react';
import {
  Machine,
  MACHINE_STATUS_LABELS,
  PreventiveSchedule,
  RepairCost,
  SEVERITY_LABELS,
  STATUS_LABELS,
  TROUBLE_CATEGORIES,
  TroubleCategory,
  TroubleReport,
  TroubleStatus,
  UserRole,
} from '../types/cmms';
import {
  downloadCsv,
  formatDateOnly,
  formatDateTimeShort,
  formatMinutes,
  formatMonthLabel,
  formatRupiah,
  getCurrentMonthKey,
} from '../lib/formatters';

interface MachineHistoryViewProps {
  machines: Machine[];
  reports: TroubleReport[];
  repairCosts: RepairCost[];
  schedules: PreventiveSchedule[];
  effectiveRole: UserRole;
  realRole: UserRole;
  onEditReport: (report: TroubleReport) => void;
  onQuickReport: (machineId: string) => void;
  onNavigateToCosts?: (reportId: string) => void;
}

type ViewMode = 'all_history' | 'per_machine';
type SortKey = 'trouble_desc' | 'downtime_desc' | 'cost_desc' | 'code_asc';
type DetailTab = 'riwayat' | 'sparepart' | 'pola';

interface MachineSummaryRow {
  machine: Machine;
  totalTroubles: number;
  activeTroubles: number;
  resolvedTroubles: number;
  criticalCount: number;
  totalDowntimeMins: number;
  partReplacementEvents: number;
  totalPartsQty: number;
  totalCost: number;
  sparePartCost: number;
  lastTroubleIso: string;
  topCategory: string;
  evaluationLevel: 'prioritas' | 'pantau' | 'stabil';
}

interface SyncedSparePartEntry {
  id: string;
  reportId: string;
  dateIso: string;
  reportTitle: string;
  category: string;
  partDescription: string;
  techPartNote: string;
  officialPartName: string;
  quantity: number | null;
  sparePartCost: number | null;
  totalRepairCost: number | null;
  invoiceNumber: string;
  technicianName: string;
  sourceLabel: string;
}

export function MachineHistoryView({
  machines,
  reports,
  repairCosts,
  schedules,
  effectiveRole,
  realRole,
  onEditReport,
  onQuickReport,
  onNavigateToCosts,
}: MachineHistoryViewProps) {
  const isManager = effectiveRole === 'manajemen' && realRole === 'manajemen';
  const canEditReport = (r: TroubleReport) =>
    isManager || (effectiveRole === 'teknisi' && r.status !== 'selesai');

  const [viewMode, setViewMode] = useState<ViewMode>('all_history');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [selectedLine, setSelectedLine] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | 'selesai' | 'aktif'>('ALL');
  const [globalSearch, setGlobalSearch] = useState('');
  const [machineSearch, setMachineSearch] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('trouble_desc');
  const [selectedMachineId, setSelectedMachineId] = useState<string>('');
  const [detailTab, setDetailTab] = useState<DetailTab>('riwayat');

  const availableMonths = useMemo(() => {
    const set = new Set<string>([getCurrentMonthKey()]);
    for (const r of reports) {
      if (r.monthKey) set.add(r.monthKey);
    }
    if (isManager) {
      for (const c of repairCosts) {
        if (c.monthKey) set.add(c.monthKey);
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [reports, repairCosts, isManager]);

  const availableLines = useMemo(() => {
    const set = new Set<string>();
    for (const m of machines) {
      if (m.line) set.add(m.line);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [machines]);

  // Index repairCosts by reportId for instant sync (management only)
  const costByReportId = useMemo(() => {
    const map = new Map<string, RepairCost>();
    if (!isManager) return map;
    for (const cost of repairCosts) {
      map.set(cost.reportId, cost);
    }
    return map;
  }, [repairCosts, isManager]);

  // Reports filtered by global period & category
  const scopedReports = useMemo(() => {
    return reports.filter((r) => {
      if (selectedMonth !== 'ALL' && r.monthKey !== selectedMonth) return false;
      if (selectedCategory !== 'ALL' && r.category !== selectedCategory) return false;
      return true;
    });
  }, [reports, selectedMonth, selectedCategory]);

  // Global All-Machines Repair & Service History rows
  const allServiceHistoryRows = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return scopedReports
      .filter((r) => {
        if (selectedLine !== 'ALL' && r.line !== selectedLine) return false;
        if (selectedStatus === 'selesai' && r.status !== 'selesai') return false;
        if (selectedStatus === 'aktif' && r.status === 'selesai') return false;
        if (!q) return true;
        const linkedCost = costByReportId.get(r.id);
        return (
          r.machineCode.toLowerCase().includes(q) ||
          r.machineName.toLowerCase().includes(q) ||
          r.line.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.rootCause.toLowerCase().includes(q) ||
          r.repairAction.toLowerCase().includes(q) ||
          r.replacedPartsNote.toLowerCase().includes(q) ||
          r.assignedTechName.toLowerCase().includes(q) ||
          r.reportedByName.toLowerCase().includes(q) ||
          (linkedCost?.partsReplaced.toLowerCase().includes(q) ?? false) ||
          (linkedCost?.invoiceNumber.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) =>
        (b.resolvedAtIso || b.occurredAtIso).localeCompare(a.resolvedAtIso || a.occurredAtIso)
      );
  }, [scopedReports, selectedLine, selectedStatus, globalSearch, costByReportId]);

  // Build synchronized per-machine evaluation summaries
  const machineSummaries = useMemo<MachineSummaryRow[]>(() => {
    const q = machineSearch.trim().toLowerCase();

    const rows = machines
      .filter((m) => {
        if (selectedLine !== 'ALL' && m.line !== selectedLine) return false;
        if (!q) return true;
        return (
          m.code.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.line.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q)
        );
      })
      .map((machine) => {
        const mReports = scopedReports.filter((r) => r.machineId === machine.id);
        const activeTroubles = mReports.filter((r) => r.status !== 'selesai').length;
        const resolvedTroubles = mReports.filter((r) => r.status === 'selesai').length;
        const criticalCount = mReports.filter(
          (r) => r.severity === 'kritis' || r.severity === 'tinggi'
        ).length;
        const totalDowntimeMins = mReports.reduce(
          (sum, r) => sum + (r.downtimeMinutes || 0),
          0
        );

        let partReplacementEvents = 0;
        let totalPartsQty = 0;
        let totalCost = 0;
        let sparePartCost = 0;

        const linkedCostIds = new Set<string>();
        const categoryCounts = new Map<string, number>();

        for (const r of mReports) {
          categoryCounts.set(r.category, (categoryCounts.get(r.category) || 0) + 1);
          const linkedCost = costByReportId.get(r.id);
          if (linkedCost) {
            linkedCostIds.add(linkedCost.id);
            totalCost += linkedCost.totalCost || 0;
            sparePartCost += linkedCost.sparePartCost || 0;
            if (linkedCost.partsReplaced.trim() || r.replacedPartsNote.trim()) {
              partReplacementEvents += 1;
              totalPartsQty += linkedCost.partsQuantity || 1;
            }
          } else if (r.replacedPartsNote && r.replacedPartsNote.trim().length > 0) {
            partReplacementEvents += 1;
          }
        }

        if (isManager && selectedCategory === 'ALL') {
          for (const c of repairCosts) {
            if (c.machineId !== machine.id) continue;
            if (selectedMonth !== 'ALL' && c.monthKey !== selectedMonth) continue;
            if (linkedCostIds.has(c.id)) continue;
            totalCost += c.totalCost || 0;
            sparePartCost += c.sparePartCost || 0;
            if (c.partsReplaced.trim()) {
              partReplacementEvents += 1;
              totalPartsQty += c.partsQuantity || 1;
            }
          }
        }

        let topCategory = '—';
        let topCount = 0;
        for (const [cat, count] of categoryCounts.entries()) {
          if (count > topCount) {
            topCategory = cat;
            topCount = count;
          }
        }

        const sortedByDate = [...mReports].sort((a, b) =>
          b.occurredAtIso.localeCompare(a.occurredAtIso)
        );
        const lastTroubleIso = sortedByDate[0]?.occurredAtIso || '';

        const evaluationLevel: MachineSummaryRow['evaluationLevel'] =
          mReports.length >= 3 || totalDowntimeMins >= 240
            ? 'prioritas'
            : mReports.length >= 1
            ? 'pantau'
            : 'stabil';

        return {
          machine,
          totalTroubles: mReports.length,
          activeTroubles,
          resolvedTroubles,
          criticalCount,
          totalDowntimeMins,
          partReplacementEvents,
          totalPartsQty,
          totalCost,
          sparePartCost,
          lastTroubleIso,
          topCategory,
          evaluationLevel,
        };
      });

    return rows.sort((a, b) => {
      if (sortBy === 'downtime_desc') {
        return (
          b.totalDowntimeMins - a.totalDowntimeMins ||
          b.totalTroubles - a.totalTroubles ||
          a.machine.code.localeCompare(b.machine.code)
        );
      }
      if (sortBy === 'cost_desc' && isManager) {
        return (
          b.totalCost - a.totalCost ||
          b.totalTroubles - a.totalTroubles ||
          a.machine.code.localeCompare(b.machine.code)
        );
      }
      if (sortBy === 'code_asc') {
        return a.machine.code.localeCompare(b.machine.code);
      }
      return (
        b.totalTroubles - a.totalTroubles ||
        b.totalDowntimeMins - a.totalDowntimeMins ||
        a.machine.code.localeCompare(b.machine.code)
      );
    });
  }, [
    machines,
    scopedReports,
    costByReportId,
    repairCosts,
    isManager,
    selectedLine,
    selectedMonth,
    selectedCategory,
    machineSearch,
    sortBy,
  ]);

  const activeSummary = useMemo(() => {
    if (machineSummaries.length === 0) return null;
    return (
      machineSummaries.find((s) => s.machine.id === selectedMachineId) ||
      machineSummaries[0]
    );
  }, [machineSummaries, selectedMachineId]);

  const maxTroubleCount = useMemo(
    () => Math.max(1, ...machineSummaries.map((s) => s.totalTroubles)),
    [machineSummaries]
  );

  // Global KPI strip across current filter
  const kpiStats = useMemo(() => {
    const mostTroubled =
      [...machineSummaries].sort(
        (a, b) =>
          b.totalTroubles - a.totalTroubles || b.totalDowntimeMins - a.totalDowntimeMins
      )[0] || null;
    const totalTroubles = machineSummaries.reduce((acc, r) => acc + r.totalTroubles, 0);
    const activeTroubles = machineSummaries.reduce((acc, r) => acc + r.activeTroubles, 0);
    const totalDowntimeMins = machineSummaries.reduce((acc, r) => acc + r.totalDowntimeMins, 0);
    const totalPartEvents = machineSummaries.reduce(
      (acc, r) => acc + r.partReplacementEvents,
      0
    );
    const totalPartsQty = machineSummaries.reduce((acc, r) => acc + r.totalPartsQty, 0);
    const totalCost = machineSummaries.reduce((acc, r) => acc + r.totalCost, 0);
    const priorityMachinesCount = machineSummaries.filter(
      (r) => r.evaluationLevel === 'prioritas'
    ).length;

    return {
      mostTroubled,
      totalTroubles,
      activeTroubles,
      totalDowntimeMins,
      totalPartEvents,
      totalPartsQty,
      totalCost,
      priorityMachinesCount,
    };
  }, [machineSummaries]);

  // Selected machine's full chronological trouble reports
  const selectedMachineReports = useMemo(() => {
    if (!activeSummary) return [];
    const q = historySearch.trim().toLowerCase();
    return scopedReports
      .filter((r) => r.machineId === activeSummary.machine.id)
      .filter((r) => {
        if (!q) return true;
        const linkedCost = costByReportId.get(r.id);
        return (
          r.title.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.rootCause.toLowerCase().includes(q) ||
          r.repairAction.toLowerCase().includes(q) ||
          r.replacedPartsNote.toLowerCase().includes(q) ||
          r.assignedTechName.toLowerCase().includes(q) ||
          r.reportedByName.toLowerCase().includes(q) ||
          (linkedCost?.partsReplaced.toLowerCase().includes(q) ?? false) ||
          (linkedCost?.invoiceNumber.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.occurredAtIso.localeCompare(a.occurredAtIso));
  }, [activeSummary, scopedReports, historySearch, costByReportId]);

  // Synchronized spare part replacement log for selected machine
  const selectedMachineSpareParts = useMemo<SyncedSparePartEntry[]>(() => {
    if (!activeSummary) return [];
    const entries: SyncedSparePartEntry[] = [];
    const seenCostIds = new Set<string>();

    for (const r of selectedMachineReports) {
      const linkedCost = costByReportId.get(r.id);
      const techNote = (r.replacedPartsNote || '').trim();
      const officialPart = linkedCost ? (linkedCost.partsReplaced || '').trim() : '';

      if (linkedCost) seenCostIds.add(linkedCost.id);

      if (techNote || officialPart) {
        entries.push({
          id: `sp_${r.id}`,
          reportId: r.id,
          dateIso: r.resolvedAtIso || r.occurredAtIso,
          reportTitle: r.title,
          category: r.category,
          partDescription: officialPart || techNote,
          techPartNote: techNote,
          officialPartName: officialPart,
          quantity: linkedCost ? linkedCost.partsQuantity : null,
          sparePartCost: linkedCost ? linkedCost.sparePartCost : null,
          totalRepairCost: linkedCost ? linkedCost.totalCost : null,
          invoiceNumber: linkedCost?.invoiceNumber || '',
          technicianName: r.assignedTechName || linkedCost?.recordedByName || '—',
          sourceLabel:
            officialPart && techNote
              ? 'Sinkron Teknisi & Biaya'
              : officialPart
              ? 'Buku Besar Biaya'
              : 'Catatan Teknisi',
        });
      }
    }

    if (isManager && selectedCategory === 'ALL') {
      const q = historySearch.trim().toLowerCase();
      for (const c of repairCosts) {
        if (c.machineId !== activeSummary.machine.id) continue;
        if (selectedMonth !== 'ALL' && c.monthKey !== selectedMonth) continue;
        if (seenCostIds.has(c.id)) continue;
        if (!c.partsReplaced.trim()) continue;
        if (
          q &&
          !c.partsReplaced.toLowerCase().includes(q) &&
          !c.invoiceNumber.toLowerCase().includes(q)
        ) {
          continue;
        }
        entries.push({
          id: `cost_${c.id}`,
          reportId: c.reportId,
          dateIso: `${c.monthKey}-01T00:00:00.000Z`,
          reportTitle: c.notes || 'Catatan Penggantian Suku Cadang',
          category: 'Umum',
          partDescription: c.partsReplaced,
          techPartNote: '',
          officialPartName: c.partsReplaced,
          quantity: c.partsQuantity,
          sparePartCost: c.sparePartCost,
          totalRepairCost: c.totalCost,
          invoiceNumber: c.invoiceNumber,
          technicianName: c.recordedByName || 'Manajemen',
          sourceLabel: 'Buku Besar Biaya',
        });
      }
    }

    return entries.sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  }, [
    activeSummary,
    selectedMachineReports,
    costByReportId,
    repairCosts,
    isManager,
    selectedCategory,
    selectedMonth,
    historySearch,
  ]);

  // Pattern analytics for selected machine
  const selectedMachinePatterns = useMemo(() => {
    if (!activeSummary) {
      return {
        byCategory: [] as { label: string; count: number; downtimeMins: number }[],
        byShift: [] as { label: string; count: number }[],
        pmHistory: [] as PreventiveSchedule[],
      };
    }

    const rawReports = scopedReports.filter((r) => r.machineId === activeSummary.machine.id);
    const catMap = new Map<string, { label: string; count: number; downtimeMins: number }>();
    const shiftMap = new Map<string, number>();

    for (const r of rawReports) {
      const c = catMap.get(r.category) || {
        label: r.category,
        count: 0,
        downtimeMins: 0,
      };
      c.count += 1;
      c.downtimeMins += r.downtimeMinutes || 0;
      catMap.set(r.category, c);
      shiftMap.set(r.shift, (shiftMap.get(r.shift) || 0) + 1);
    }

    const byCategory = Array.from(catMap.values()).sort(
      (a, b) => b.count - a.count || b.downtimeMins - a.downtimeMins
    );
    const byShift = ['Shift 1', 'Shift 2', 'Shift 3'].map((shift) => ({
      label: shift,
      count: shiftMap.get(shift) || 0,
    }));
    const pmHistory = schedules
      .filter((pm) => pm.machineId === activeSummary.machine.id)
      .sort((a, b) => b.dueDateIso.localeCompare(a.dueDateIso));

    return { byCategory, byShift, pmHistory };
  }, [activeSummary, scopedReports, schedules]);

  // Export CSV: All Service History Table
  const handleExportAllHistoryCsv = () => {
    const headers = [
      'Waktu Lapor',
      'Waktu Selesai',
      'Kode Mesin',
      'Nama Mesin',
      'Line',
      'Status',
      'Kategori',
      'Urgensi',
      'Ringkasan Trobel',
      'Akar Masalah',
      'Tindakan Perbaikan',
      'Sparepart Diganti',
      'Teknisi',
      'Downtime (Menit)',
      ...(isManager
        ? ['Qty Part', 'Biaya Sparepart (Rp)', 'Jasa Servis (Rp)', 'Biaya Vendor (Rp)', 'Total Biaya (Rp)', 'No Faktur']
        : []),
    ];
    const rows = allServiceHistoryRows.map((r) => {
      const c = costByReportId.get(r.id);
      const partText = c?.partsReplaced || r.replacedPartsNote || '-';
      return [
        formatDateTimeShort(r.occurredAtIso),
        r.resolvedAtIso ? formatDateTimeShort(r.resolvedAtIso) : '-',
        r.machineCode,
        r.machineName,
        r.line,
        STATUS_LABELS[r.status],
        r.category,
        SEVERITY_LABELS[r.severity],
        r.title,
        r.rootCause || '-',
        r.repairAction || '-',
        partText,
        r.assignedTechName || '-',
        r.downtimeMinutes,
        ...(isManager
          ? [
              c?.partsQuantity ?? 0,
              c?.sparePartCost ?? 0,
              c?.technicianFee ?? 0,
              c?.externalVendorFee ?? 0,
              c?.totalCost ?? 0,
              c?.invoiceNumber || '-',
            ]
          : []),
      ];
    });
    downloadCsv(`semua-history-servis-mesin-${selectedMonth}.csv`, headers, rows);
  };

  // Export CSV: Per-Machine Evaluation Summary
  const handleExportSummaryCsv = () => {
    const headers = [
      'Periode',
      'Kode Mesin',
      'Nama Mesin',
      'Line',
      'Status Saat Ini',
      'Total Trobel',
      'Trobel Aktif',
      'Total Downtime (Menit)',
      'Kategori Dominan',
      'Riwayat Ganti Sparepart',
      ...(isManager ? ['Total Biaya Sparepart (IDR)', 'Total Biaya Perbaikan (IDR)'] : []),
      'Status Evaluasi',
    ];
    const rows = machineSummaries.map((s) => [
      formatMonthLabel(selectedMonth),
      s.machine.code,
      s.machine.name,
      s.machine.line,
      MACHINE_STATUS_LABELS[s.machine.status],
      s.totalTroubles,
      s.activeTroubles,
      s.totalDowntimeMins,
      s.topCategory,
      s.partReplacementEvents,
      ...(isManager ? [s.sparePartCost, s.totalCost] : []),
      s.evaluationLevel === 'prioritas'
        ? 'Perlu Evaluasi'
        : s.evaluationLevel === 'pantau'
        ? 'Pantau'
        : 'Stabil',
    ]);
    downloadCsv(`rekap-evaluasi-mesin-${selectedMonth}.csv`, headers, rows);
  };

  const handleExportMachineDetailCsv = () => {
    if (!activeSummary) return;
    const headers = [
      'Kode Mesin',
      'Nama Mesin',
      'Waktu Kejadian',
      'Status',
      'Urgensi',
      'Kategori',
      'Shift',
      'Ringkasan Trobel',
      'Pelapor',
      'Teknisi',
      'Downtime (Menit)',
      'Akar Masalah',
      'Tindakan Perbaikan',
      'Sparepart Diganti',
      ...(isManager
        ? ['Qty', 'No Invoice', 'Biaya Sparepart', 'Jasa Servis', 'Biaya Vendor', 'Total Biaya']
        : []),
    ];
    const rows = selectedMachineReports.map((r) => {
      const c = costByReportId.get(r.id);
      return [
        r.machineCode,
        r.machineName,
        formatDateTimeShort(r.occurredAtIso),
        STATUS_LABELS[r.status],
        SEVERITY_LABELS[r.severity],
        r.category,
        r.shift,
        r.title,
        r.reportedByName,
        r.assignedTechName || '-',
        r.downtimeMinutes,
        r.rootCause || '-',
        r.repairAction || '-',
        c?.partsReplaced || r.replacedPartsNote || '-',
        ...(isManager
          ? [
              c?.partsQuantity ?? 0,
              c?.invoiceNumber || '-',
              c?.sparePartCost ?? 0,
              c?.technicianFee ?? 0,
              c?.externalVendorFee ?? 0,
              c?.totalCost ?? 0,
            ]
          : []),
      ];
    });
    downloadCsv(
      `riwayat-servis-${activeSummary.machine.code}-${selectedMonth}.csv`,
      headers,
      rows
    );
  };

  const statusTextClass = (st: TroubleStatus) => {
    if (st === 'dilaporkan') return 'text-red-700 font-semibold';
    if (st === 'ditangani') return 'text-blue-700 font-semibold';
    if (st === 'menunggu_part') return 'text-amber-700 font-semibold';
    return 'text-emerald-700 font-semibold';
  };

  const severityTextClass = (sev: TroubleReport['severity']) => {
    if (sev === 'kritis') return 'text-red-700 font-semibold';
    if (sev === 'tinggi') return 'text-amber-700 font-semibold';
    if (sev === 'sedang') return 'text-blue-700 font-medium';
    return 'text-slate-600';
  };

  const evalLabel = (level: MachineSummaryRow['evaluationLevel']) => {
    if (level === 'prioritas') {
      return { text: 'Perlu Evaluasi', cls: 'text-red-700 font-semibold' };
    }
    if (level === 'pantau') {
      return { text: 'Dalam Pantauan', cls: 'text-amber-700 font-medium' };
    }
    return { text: 'Stabil', cls: 'text-emerald-700 font-medium' };
  };

  return (
    <div className="space-y-6">
      {/* Header & Global Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold text-slate-900">
              Rekap History Perbaikan &amp; Servis Semua Mesin
            </h2>
            <p className="text-xs text-slate-500">
              Monitoring menyeluruh riwayat perbaikan, penggantian sparepart, dan jasa servis yang otomatis tersinkron dari proses penyelesaian trobel.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md w-fit shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('all_history')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'all_history'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua History Servis ({allServiceHistoryRows.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('per_machine')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'per_machine'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Evaluasi per Mesin ({machineSummaries.length})
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter periode bulan"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="ALL">Semua Periode ({availableMonths.length} Bulan)</option>
              {availableMonths.map((mk) => (
                <option key={mk} value={mk}>
                  {formatMonthLabel(mk)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter line produksi"
              value={selectedLine}
              onChange={(e) => setSelectedLine(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="ALL">Semua Line</option>
              {availableLines.map((line) => (
                <option key={line} value={line}>
                  {line}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter kategori gangguan"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="ALL">Semua Kategori</option>
              {TROUBLE_CATEGORIES.map((cat: TroubleCategory) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            {viewMode === 'all_history' && (
              <select
                aria-label="Filter status perbaikan"
                value={selectedStatus}
                onChange={(e) =>
                  setSelectedStatus(e.target.value as 'ALL' | 'selesai' | 'aktif')
                }
                className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="ALL">Semua Status</option>
                <option value="selesai">Selesai Diperbaiki</option>
                <option value="aktif">Masih Proses / Aktif</option>
              </select>
            )}
          </div>

          <button
            type="button"
            onClick={
              viewMode === 'all_history' ? handleExportAllHistoryCsv : handleExportSummaryCsv
            }
            disabled={
              viewMode === 'all_history'
                ? allServiceHistoryRows.length === 0
                : machineSummaries.length === 0
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {viewMode === 'all_history' ? 'Unduh History Servis CSV' : 'Unduh Rekap Evaluasi CSV'}
          </button>
        </div>
      </div>

      {/* 4-Column Management Evaluation KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Mesin Paling Sering Trobel</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-red-700 truncate">
              {kpiStats.mostTroubled && kpiStats.mostTroubled.totalTroubles > 0
                ? kpiStats.mostTroubled.machine.code
                : '—'}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
              {kpiStats.mostTroubled && kpiStats.mostTroubled.totalTroubles > 0
                ? `${kpiStats.mostTroubled.totalTroubles} kejadian`
                : 'Belum ada trobel'}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 truncate">
            {kpiStats.mostTroubled && kpiStats.mostTroubled.totalTroubles > 0
              ? `${kpiStats.mostTroubled.machine.name} · ${formatMinutes(kpiStats.mostTroubled.totalDowntimeMins)}`
              : 'Seluruh unit terpantau stabil'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Total Rekap Servis &amp; Trobel</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {kpiStats.totalTroubles}
            </span>
            <span className="text-xs text-slate-600 whitespace-nowrap">
              {kpiStats.priorityMachinesCount} mesin prioritas evaluasi
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {kpiStats.activeTroubles > 0
              ? `${kpiStats.activeTroubles} masih aktif · ${kpiStats.totalTroubles - kpiStats.activeTroubles} selesai`
              : `Akumulasi downtime ${formatMinutes(kpiStats.totalDowntimeMins)}`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Riwayat Penggantian Sparepart</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-blue-700">
              {kpiStats.totalPartEvents}
            </span>
            <span className="text-xs text-slate-600 whitespace-nowrap">
              {isManager && kpiStats.totalPartsQty > 0
                ? `${kpiStats.totalPartsQty} unit tercatat`
                : 'Tindakan ganti part'}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Sinkron otomatis dari penyelesaian perbaikan
          </p>
        </div>

        {isManager ? (
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">Total Biaya Part &amp; Jasa Servis</p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 truncate">
                {formatRupiah(kpiStats.totalCost)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Akumulasi downtime {formatMinutes(kpiStats.totalDowntimeMins)}
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">Total Akumulasi Downtime</p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {formatMinutes(kpiStats.totalDowntimeMins)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Rata-rata{' '}
              {kpiStats.totalTroubles > 0
                ? formatMinutes(Math.round(kpiStats.totalDowntimeMins / kpiStats.totalTroubles))
                : '0 mnt'}{' '}
              per kejadian
            </p>
          </div>
        )}
      </div>

      {/* VIEW MODE 1: ALL MACHINES SERVICE & REPAIR HISTORY TABLE */}
      {viewMode === 'all_history' ? (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Daftar Lengkap History Perbaikan &amp; Servis Semua Mesin
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik kode mesin untuk melihat profil evaluasi mendalam mesin tersebut.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Cari mesin, gejala, sparepart, teknisi..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Waktu &amp; Status</th>
                  <th className="py-2.5 px-4">Mesin</th>
                  <th className="py-2.5 px-4">Trobel &amp; Tindakan Perbaikan</th>
                  <th className="py-2.5 px-4">Sparepart Diganti</th>
                  <th className="py-2.5 px-4 text-right">Downtime</th>
                  {isManager && (
                    <>
                      <th className="py-2.5 px-4 text-right">Biaya Part</th>
                      <th className="py-2.5 px-4 text-right">Jasa Servis</th>
                      <th className="py-2.5 px-4 text-right">Total Biaya</th>
                    </>
                  )}
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {allServiceHistoryRows.length === 0 ? (
                  <tr>
                    <td colSpan={isManager ? 9 : 6} className="py-10 text-center text-slate-500">
                      Belum ada riwayat perbaikan servis yang cocok dengan filter saat ini.
                    </td>
                  </tr>
                ) : (
                  allServiceHistoryRows.map((report) => {
                    const cost = costByReportId.get(report.id);
                    const partLabel = cost?.partsReplaced || report.replacedPartsNote || '';
                    const serviceFeeTotal =
                      (cost?.technicianFee || 0) + (cost?.externalVendorFee || 0);

                    return (
                      <tr key={report.id} className="hover:bg-slate-50/70 align-top">
                        <td className="py-3 px-4 whitespace-nowrap space-y-0.5">
                          <div className="font-mono tabular-nums text-slate-900 font-medium">
                            {formatDateTimeShort(report.resolvedAtIso || report.occurredAtIso)}
                          </div>
                          <div className={statusTextClass(report.status)}>
                            {STATUS_LABELS[report.status]}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {report.assignedTechName
                              ? `Teknisi: ${report.assignedTechName}`
                              : `Pelapor: ${report.reportedByName}`}
                          </div>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMachineId(report.machineId);
                              setViewMode('per_machine');
                            }}
                            className="font-mono font-semibold text-blue-700 hover:underline cursor-pointer text-left"
                          >
                            {report.machineCode}
                          </button>
                          <div className="text-[11px] text-slate-700 max-w-[160px] truncate">
                            {report.machineName}
                          </div>
                          <div className="text-[11px] text-slate-400">{report.line}</div>
                        </td>

                        <td className="py-3 px-4 max-w-xs space-y-1">
                          <div className="font-semibold text-slate-900">{report.title}</div>
                          {report.rootCause && (
                            <div className="text-[11px] text-slate-600">
                              <span className="text-slate-400">Penyebab:</span> {report.rootCause}
                            </div>
                          )}
                          {report.repairAction && (
                            <div className="text-[11px] text-slate-700">
                              <span className="text-slate-400">Perbaikan:</span> {report.repairAction}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 max-w-[200px]">
                          {partLabel ? (
                            <div className="space-y-0.5">
                              <div className="font-medium text-slate-900">{partLabel}</div>
                              {isManager && cost && cost.partsQuantity > 0 && (
                                <div className="text-[11px] font-mono text-slate-500">
                                  Qty: {cost.partsQuantity} unit
                                  {cost.invoiceNumber ? ` · ${cost.invoiceNumber}` : ''}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">Tanpa ganti part</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {report.downtimeMinutes > 0 ? formatMinutes(report.downtimeMinutes) : '—'}
                        </td>

                        {isManager && (
                          <>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                              {cost ? formatRupiah(cost.sparePartCost) : '—'}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                              {cost ? formatRupiah(serviceFeeTotal) : '—'}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                              {cost ? formatRupiah(cost.totalCost) : 'Rp0'}
                            </td>
                          </>
                        )}

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {canEditReport(report) && (
                              <button
                                type="button"
                                onClick={() => onEditReport(report)}
                                className="px-2 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 cursor-pointer"
                              >
                                Edit
                              </button>
                            )}
                            {isManager && report.status === 'selesai' && onNavigateToCosts && (
                              <button
                                type="button"
                                onClick={() => onNavigateToCosts(report.id)}
                                className="px-2 py-1 text-[11px] font-medium text-slate-800 bg-amber-50 border border-amber-300 rounded hover:bg-amber-100 cursor-pointer"
                              >
                                {cost ? 'Ubah Biaya' : 'Input Biaya'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : /* VIEW MODE 2: PER-MACHINE EVALUATION MASTER-DETAIL */ machines.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-900">Belum Ada Data Mesin Terdaftar</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Tambahkan unit mesin pada menu Mesin &amp; Jadwal PM atau muat data simulasi pabrik di Dasbor Notifikasi untuk melihat rekap riwayat kerusakan.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Panel (5 cols): Machine Evaluation Ranking List */}
          <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Peringkat Evaluasi Mesin ({machineSummaries.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih mesin untuk meninjau riwayat kerusakan &amp; suku cadang.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={machineSearch}
                    onChange={(e) => setMachineSearch(e.target.value)}
                    placeholder="Cari kode atau nama mesin..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <select
                  aria-label="Urutkan mesin"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                  className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="trouble_desc">Urut: Trobel Terbanyak</option>
                  <option value="downtime_desc">Urut: Downtime Tertinggi</option>
                  {isManager && <option value="cost_desc">Urut: Biaya Tertinggi</option>}
                  <option value="code_asc">Urut: Kode Mesin (A-Z)</option>
                </select>
              </div>
            </div>

            {machineSummaries.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Tidak ada mesin yang cocok dengan pencarian atau filter line.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 max-h-[680px] overflow-y-auto">
                {machineSummaries.map((item) => {
                  const isSelected = activeSummary?.machine.id === item.machine.id;
                  const ev = evalLabel(item.evaluationLevel);
                  const freqPct = Math.round((item.totalTroubles / maxTroubleCount) * 100);

                  return (
                    <button
                      key={item.machine.id}
                      type="button"
                      onClick={() => setSelectedMachineId(item.machine.id)}
                      className={`w-full text-left px-5 py-4 transition-colors cursor-pointer block ${
                        isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 text-xs">
                            <span className="font-mono font-semibold text-slate-900">
                              {item.machine.code}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className={ev.cls}>{ev.text}</span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {item.machine.name}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {item.machine.line} · Dominan: {item.topCategory}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                            {item.totalTroubles}
                            <span className="text-[11px] font-sans font-normal text-slate-500 ml-1">
                              trobel
                            </span>
                          </div>
                          <div className="text-xs font-mono tabular-nums text-slate-600">
                            {formatMinutes(item.totalDowntimeMins)}
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            item.evaluationLevel === 'prioritas'
                              ? 'bg-red-600'
                              : item.evaluationLevel === 'pantau'
                              ? 'bg-amber-500'
                              : 'bg-emerald-600'
                          }`}
                          style={{ width: `${item.totalTroubles > 0 ? Math.max(8, freqPct) : 0}%` }}
                        />
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="font-mono tabular-nums">
                          {item.partReplacementEvents} riwayat ganti part
                        </span>
                        {isManager ? (
                          <span className="font-mono tabular-nums font-medium text-slate-700">
                            Biaya: {formatRupiah(item.totalCost)}
                          </span>
                        ) : (
                          <span className="font-mono tabular-nums">
                            {item.lastTroubleIso
                              ? `Terakhir: ${formatDateOnly(item.lastTroubleIso)}`
                              : 'Belum ada riwayat'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right Panel (7 cols): Detailed Machine History & Synchronized Spare Part Ledger */}
          <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
            {!activeSummary ? (
              <div className="p-10 text-center text-xs text-slate-500">
                Pilih salah satu mesin di daftar sebelah kiri untuk melihat detail riwayatnya.
              </div>
            ) : (
              <>
                <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">
                        {activeSummary.machine.code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeSummary.machine.line}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeSummary.machine.category}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          activeSummary.machine.status === 'normal'
                            ? 'text-emerald-700 font-medium'
                            : activeSummary.machine.status === 'trobel'
                            ? 'text-red-700 font-semibold'
                            : 'text-blue-700 font-semibold'
                        }
                      >
                        {MACHINE_STATUS_LABELS[activeSummary.machine.status]}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {activeSummary.machine.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 font-mono tabular-nums">
                      <span>PM Terakhir: {formatDateOnly(activeSummary.machine.lastMaintenanceDate)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Interval PM: {activeSummary.machine.pmIntervalDays} hari</span>
                      {isManager && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-800 font-semibold">
                            Total Biaya: {formatRupiah(activeSummary.totalCost)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onQuickReport(activeSummary.machine.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Lapor Trobel
                    </button>
                    <button
                      type="button"
                      onClick={handleExportMachineDetailCsv}
                      disabled={selectedMachineReports.length === 0}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Ekspor Riwayat
                    </button>
                  </div>
                </div>

                {/* Sub-Navigation Tabs & Search within Selected Machine */}
                <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md overflow-x-auto">
                    {(
                      [
                        {
                          id: 'riwayat',
                          label: `Riwayat Kerusakan (${selectedMachineReports.length})`,
                        },
                        {
                          id: 'sparepart',
                          label: `Penggantian Sparepart (${selectedMachineSpareParts.length})`,
                        },
                        {
                          id: 'pola',
                          label: 'Pola & Jadwal PM',
                        },
                      ] as { id: DetailTab; label: string }[]
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setDetailTab(tab.id)}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          detailTab === tab.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {detailTab !== 'pola' && (
                    <div className="relative w-full md:w-56">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={historySearch}
                        onChange={(e) => setHistorySearch(e.target.value)}
                        placeholder="Cari gejala, part, teknisi..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  )}
                </div>

                {/* Tab 1: Complete Chronological Repair & Breakdown History */}
                {detailTab === 'riwayat' && (
                  <div className="divide-y divide-slate-200">
                    {selectedMachineReports.length === 0 ? (
                      <div className="p-10 text-center space-y-1.5">
                        <p className="text-sm font-semibold text-slate-900">
                          Belum Ada Riwayat Kerusakan
                        </p>
                        <p className="text-xs text-slate-500">
                          Mesin {activeSummary.machine.code} tidak memiliki catatan trobel pada filter periode dan kategori saat ini.
                        </p>
                      </div>
                    ) : (
                      selectedMachineReports.map((report) => {
                        const linkedCost = costByReportId.get(report.id);
                        return (
                          <div key={report.id} className="p-5 space-y-3 hover:bg-slate-50/50">
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                                  <span className="font-mono tabular-nums text-slate-700 font-medium">
                                    {formatDateTimeShort(report.occurredAtIso)}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className={statusTextClass(report.status)}>
                                    {STATUS_LABELS[report.status]}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className={severityTextClass(report.severity)}>
                                    Urgensi {SEVERITY_LABELS[report.severity]}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{report.category}</span>
                                </div>
                                <h4 className="text-sm font-semibold text-slate-900">
                                  {report.title}
                                </h4>
                                <p className="text-xs text-slate-600 leading-relaxed">
                                  {report.description}
                                </p>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-xs font-mono tabular-nums font-medium text-slate-700 whitespace-nowrap">
                                  {report.downtimeMinutes > 0
                                    ? `Downtime ${formatMinutes(report.downtimeMinutes)}`
                                    : 'Berjalan'}
                                </span>
                                {canEditReport(report) && (
                                  <button
                                    type="button"
                                    onClick={() => onEditReport(report)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 transition-colors whitespace-nowrap cursor-pointer"
                                  >
                                    <Edit className="w-3 h-3" />
                                    Edit
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                              <span>
                                Pelapor:{' '}
                                <strong className="font-medium text-slate-800">
                                  {report.reportedByName}
                                </strong>{' '}
                                ({report.shift})
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                Teknisi:{' '}
                                <strong className="font-medium text-slate-800">
                                  {report.assignedTechName || 'Belum ditugaskan'}
                                </strong>
                              </span>
                              {report.resolvedAtIso && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    Selesai: {formatDateTimeShort(report.resolvedAtIso)}
                                  </span>
                                </>
                              )}
                            </div>

                            {(report.rootCause ||
                              report.repairAction ||
                              report.replacedPartsNote) && (
                              <div className="pt-2.5 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                                <div>
                                  <span className="text-slate-500 block">Akar Masalah</span>
                                  <p className="text-slate-800 mt-0.5 leading-relaxed">
                                    {report.rootCause || '—'}
                                  </p>
                                </div>
                                <div>
                                  <span className="text-slate-500 block">Tindakan Perbaikan</span>
                                  <p className="text-slate-800 mt-0.5 leading-relaxed">
                                    {report.repairAction || '—'}
                                  </p>
                                </div>
                                <div>
                                  <span className="text-slate-500 block">
                                    Sparepart Diganti
                                  </span>
                                  <p className="text-slate-900 font-medium mt-0.5 leading-relaxed">
                                    {report.replacedPartsNote || 'Tidak ada penggantian part'}
                                  </p>
                                </div>
                              </div>
                            )}

                            {isManager && (
                              <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                                {linkedCost ? (
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600">
                                    <span className="font-medium text-slate-900">
                                      Part: {formatRupiah(linkedCost.sparePartCost)}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      Jasa Servis:{' '}
                                      {formatRupiah(
                                        (linkedCost.technicianFee || 0) +
                                          (linkedCost.externalVendorFee || 0)
                                      )}
                                    </span>
                                    {linkedCost.invoiceNumber && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono">
                                          Inv: {linkedCost.invoiceNumber}
                                        </span>
                                      </>
                                    )}
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                                      Total: {formatRupiah(linkedCost.totalCost)}
                                    </span>
                                  </div>
                                ) : report.status === 'selesai' ? (
                                  <div className="flex items-center justify-between w-full gap-2">
                                    <span className="text-slate-500">
                                      Belum ada rincian nominal biaya tercatat (Rp0).
                                    </span>
                                    {onNavigateToCosts && (
                                      <button
                                        type="button"
                                        onClick={() => onNavigateToCosts(report.id)}
                                        className="px-2.5 py-1 text-xs font-semibold text-slate-900 bg-amber-100 border border-amber-300 rounded hover:bg-amber-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                      >
                                        Catat Biaya
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-slate-400">
                                    Input biaya part &amp; jasa servis tersedia saat perbaikan diselesaikan.
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {/* Tab 2: Synchronized Spare Part Replacement Ledger */}
                {detailTab === 'sparepart' && (
                  <div className="overflow-x-auto">
                    {selectedMachineSpareParts.length === 0 ? (
                      <div className="p-10 text-center space-y-1.5">
                        <p className="text-sm font-semibold text-slate-900">
                          Belum Ada Riwayat Penggantian Sparepart
                        </p>
                        <p className="text-xs text-slate-500 max-w-md mx-auto">
                          Catatan penggantian sparepart akan muncul otomatis saat perbaikan diselesaikan dengan mengisi rincian sparepart.
                        </p>
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                            <th className="py-2.5 px-4">Tanggal</th>
                            <th className="py-2.5 px-4">Suku Cadang Diganti &amp; Konteks</th>
                            <th className="py-2.5 px-4">Teknisi / Sumber</th>
                            {isManager && (
                              <>
                                <th className="py-2.5 px-4 text-right">Qty</th>
                                <th className="py-2.5 px-4 text-right">Biaya Part</th>
                              </>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-xs">
                          {selectedMachineSpareParts.map((sp) => (
                            <tr key={sp.id} className="hover:bg-slate-50/70 align-top">
                              <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                {formatDateOnly(sp.dateIso)}
                              </td>
                              <td className="py-3 px-4 space-y-0.5">
                                <div className="font-semibold text-slate-900">
                                  {sp.partDescription}
                                </div>
                                {sp.officialPartName &&
                                  sp.techPartNote &&
                                  sp.officialPartName !== sp.techPartNote && (
                                    <div className="text-[11px] text-slate-500">
                                      Catatan teknisi: {sp.techPartNote}
                                    </div>
                                  )}
                                <div className="text-[11px] text-slate-500">
                                  Kasus: {sp.reportTitle} · {sp.category}
                                </div>
                                {isManager && sp.invoiceNumber && (
                                  <div className="text-[11px] font-mono text-slate-500">
                                    Invoice: {sp.invoiceNumber}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className="font-medium text-slate-800">
                                  {sp.technicianName}
                                </div>
                                <div className="text-[11px] text-slate-500">{sp.sourceLabel}</div>
                              </td>
                              {isManager && (
                                <>
                                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                                    {sp.quantity !== null ? `${sp.quantity} unit` : '—'}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                                    {sp.sparePartCost !== null
                                      ? formatRupiah(sp.sparePartCost)
                                      : 'Belum dicatat'}
                                  </td>
                                </>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}

                {/* Tab 3: Failure Pattern Analysis & PM Correlation */}
                {detailTab === 'pola' && (
                  <div className="p-5 space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-3">
                        <div>
                          <h4 className="text-xs font-semibold text-slate-900">
                            Pola Kategori Kerusakan ({activeSummary.machine.code})
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            Menunjukkan jenis gangguan yang paling berulang pada mesin ini.
                          </p>
                        </div>

                        {selectedMachinePatterns.byCategory.length === 0 ? (
                          <p className="text-xs text-slate-500 py-4">
                            Belum ada data kategori kerusakan pada periode ini.
                          </p>
                        ) : (
                          <div className="space-y-3">
                            {selectedMachinePatterns.byCategory.map((cat) => {
                              const pct =
                                activeSummary.totalTroubles > 0
                                  ? Math.round(
                                      (cat.count / activeSummary.totalTroubles) * 100
                                    )
                                  : 0;
                              return (
                                <div key={cat.label} className="space-y-1">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-medium text-slate-800">
                                      {cat.label}
                                    </span>
                                    <span className="font-mono tabular-nums text-slate-600">
                                      {cat.count}x ({pct}%) · {formatMinutes(cat.downtimeMins)}
                                    </span>
                                  </div>
                                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-slate-800 rounded-full"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="space-y-3">
                        <div>
                          <h4 className="text-xs font-semibold text-slate-900">
                            Distribusi Kejadian per Shift
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            Membantu evaluasi pola operasional antar shift produksi.
                          </p>
                        </div>

                        <div className="divide-y divide-slate-100 border-t border-b border-slate-200">
                          {selectedMachinePatterns.byShift.map((sh) => (
                            <div
                              key={sh.label}
                              className="py-2.5 flex items-center justify-between text-xs"
                            >
                              <span className="text-slate-700 font-medium">{sh.label}</span>
                              <span className="font-mono tabular-nums font-semibold text-slate-900">
                                {sh.count} kejadian
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="pt-5 border-t border-slate-200 space-y-3">
                      <div>
                        <h4 className="text-xs font-semibold text-slate-900">
                          Korelasi Jadwal Preventive Maintenance ({selectedMachinePatterns.pmHistory.length})
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Riwayat dan target perawatan berkala untuk mencegah kerusakan berulang.
                        </p>
                      </div>

                      {selectedMachinePatterns.pmHistory.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          Belum ada jadwal preventive maintenance tercatat untuk mesin ini.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-200 border-t border-slate-200">
                          {selectedMachinePatterns.pmHistory.map((pm) => (
                            <div
                              key={pm.id}
                              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <p className="font-medium text-slate-900">{pm.taskTitle}</p>
                                {pm.checklist && (
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    {pm.checklist}
                                  </p>
                                )}
                              </div>
                              <div className="text-left sm:text-right shrink-0 space-y-0.5">
                                <span
                                  className={
                                    pm.status === 'selesai'
                                      ? 'text-emerald-700 font-semibold'
                                      : 'text-blue-700 font-medium'
                                  }
                                >
                                  {pm.status === 'selesai' ? 'Selesai PM' : 'Terjadwal'}
                                </span>
                                <p className="text-[11px] font-mono tabular-nums text-slate-500">
                                  Target: {formatDateOnly(pm.dueDateIso)}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
