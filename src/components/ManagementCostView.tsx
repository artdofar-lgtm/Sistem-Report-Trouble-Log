import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Lock, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  clampText,
  PLANT_ID,
  RepairCost,
  TroubleReport,
  UserProfile,
} from '../types/cmms';
import {
  downloadCsv,
  formatDateTimeShort,
  formatMonthLabel,
  formatRupiah,
  getCurrentMonthKey,
} from '../lib/formatters';

export interface SaveRepairCostPayload {
  id: string;
  plantId: string;
  reportId: string;
  machineId: string;
  machineCode: string;
  machineName: string;
  monthKey: string;
  partsReplaced: string;
  partsQuantity: number;
  sparePartCost: number;
  technicianFee: number;
  externalVendorFee: number;
  totalCost: number;
  invoiceNumber: string;
  notes: string;
  recordedByUid: string;
  recordedByName: string;
}

interface ManagementCostViewProps {
  reports: TroubleReport[];
  repairCosts: RepairCost[];
  userProfile: UserProfile;
  initialReportIdToRecord?: string | null;
  onClearInitialReportId?: () => void;
  onSaveCost: (payload: SaveRepairCostPayload, isEdit: boolean) => Promise<void>;
  onDeleteCost: (cost: RepairCost) => Promise<void>;
}

export function ManagementCostView({
  reports,
  repairCosts,
  userProfile,
  initialReportIdToRecord,
  onClearInitialReportId,
  onSaveCost,
  onDeleteCost,
}: ManagementCostViewProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [activeTab, setActiveTab] = useState<'ledger' | 'pending'>('ledger');
  const [editingReport, setEditingReport] = useState<TroubleReport | null>(null);
  const [editingCost, setEditingCost] = useState<RepairCost | null>(null);

  // Form state
  const [partsReplaced, setPartsReplaced] = useState('');
  const [partsQuantity, setPartsQuantity] = useState(1);
  const [sparePartCost, setSparePartCost] = useState(0);
  const [technicianFee, setTechnicianFee] = useState(0);
  const [externalVendorFee, setExternalVendorFee] = useState(0);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const costByReportId = useMemo(() => {
    const map = new Map<string, RepairCost>();
    for (const c of repairCosts) {
      map.set(c.reportId, c);
    }
    return map;
  }, [repairCosts]);

  const pendingReports = useMemo(() => {
    return reports
      .filter((r) => r.status === 'selesai' && !costByReportId.has(r.id))
      .sort((a, b) => b.occurredAtIso.localeCompare(a.occurredAtIso));
  }, [reports, costByReportId]);

  const openCostModalForReport = (report: TroubleReport, existing?: RepairCost) => {
    setEditingReport(report);
    setEditingCost(existing || null);
    setPartsReplaced(existing?.partsReplaced ?? report.replacedPartsNote ?? '');
    setPartsQuantity(existing?.partsQuantity ?? 1);
    setSparePartCost(existing?.sparePartCost ?? 0);
    setTechnicianFee(existing?.technicianFee ?? 0);
    setExternalVendorFee(existing?.externalVendorFee ?? 0);
    setInvoiceNumber(existing?.invoiceNumber ?? '');
    setNotes(existing?.notes ?? '');
    setFormError(null);
  };

  useEffect(() => {
    if (initialReportIdToRecord) {
      const target = reports.find((r) => r.id === initialReportIdToRecord);
      if (target) {
        openCostModalForReport(target, costByReportId.get(target.id));
      }
      onClearInitialReportId?.();
    }
  }, [initialReportIdToRecord, reports, costByReportId, onClearInitialReportId]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>([getCurrentMonthKey()]);
    for (const c of repairCosts) {
      if (c.monthKey) set.add(c.monthKey);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [repairCosts]);

  const filteredCosts = useMemo(() => {
    const list =
      selectedMonth === 'ALL'
        ? repairCosts
        : repairCosts.filter((c) => c.monthKey === selectedMonth);
    return [...list].sort((a, b) => b.monthKey.localeCompare(a.monthKey) || b.totalCost - a.totalCost);
  }, [repairCosts, selectedMonth]);

  const summary = useMemo(() => {
    const totalParts = filteredCosts.reduce((s, c) => s + (c.sparePartCost || 0), 0);
    const totalTech = filteredCosts.reduce((s, c) => s + (c.technicianFee || 0), 0);
    const totalVendor = filteredCosts.reduce((s, c) => s + (c.externalVendorFee || 0), 0);
    const grandTotal = filteredCosts.reduce((s, c) => s + (c.totalCost || 0), 0);
    return { totalParts, totalTech, totalVendor, grandTotal };
  }, [filteredCosts]);

  const costByMachineChart = useMemo(() => {
    const map = new Map<
      string,
      { machineCode: string; sparePartCost: number; jasaDanVendor: number }
    >();
    for (const c of filteredCosts) {
      const cur = map.get(c.machineCode) || {
        machineCode: c.machineCode,
        sparePartCost: 0,
        jasaDanVendor: 0,
      };
      cur.sparePartCost += c.sparePartCost || 0;
      cur.jasaDanVendor += (c.technicianFee || 0) + (c.externalVendorFee || 0);
      map.set(c.machineCode, cur);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.sparePartCost + b.jasaDanVendor - (a.sparePartCost + a.jasaDanVendor)
    );
  }, [filteredCosts]);

  const computedTotalCost =
    Math.max(0, Math.round(Number(sparePartCost) || 0)) +
    Math.max(0, Math.round(Number(technicianFee) || 0)) +
    Math.max(0, Math.round(Number(externalVendorFee) || 0));

  const handleSubmitCost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReport) return;
    setFormError(null);

    const cleanPartsCost = Math.max(0, Math.round(Number(sparePartCost) || 0));
    const cleanTechFee = Math.max(0, Math.round(Number(technicianFee) || 0));
    const cleanVendorFee = Math.max(0, Math.round(Number(externalVendorFee) || 0));
    const cleanTotal = cleanPartsCost + cleanTechFee + cleanVendorFee;
    const cleanQty = Math.max(0, Math.min(10000, Math.round(Number(partsQuantity) || 0)));

    const payload: SaveRepairCostPayload = {
      id: editingReport.id,
      plantId: PLANT_ID,
      reportId: editingReport.id,
      machineId: editingReport.machineId,
      machineCode: clampText(editingReport.machineCode, 32),
      machineName: clampText(editingReport.machineName, 120),
      monthKey: editingReport.monthKey,
      partsReplaced: clampText(partsReplaced, 800),
      partsQuantity: cleanQty,
      sparePartCost: cleanPartsCost,
      technicianFee: cleanTechFee,
      externalVendorFee: cleanVendorFee,
      totalCost: cleanTotal,
      invoiceNumber: clampText(invoiceNumber, 80),
      notes: clampText(notes, 800),
      recordedByUid: editingCost?.recordedByUid || userProfile.uid,
      recordedByName: clampText(userProfile.displayName, 100),
    };

    setSaving(true);
    try {
      await onSaveCost(payload, Boolean(editingCost));
      setEditingReport(null);
      setEditingCost(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data biaya perbaikan.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Bulan',
      'Kode Mesin',
      'Nama Mesin',
      'No Faktur / SPK',
      'Suku Cadang Diganti',
      'Qty',
      'Biaya Suku Cadang (Rp)',
      'Ongkos Teknisi (Rp)',
      'Biaya Vendor Eksternal (Rp)',
      'Total Biaya (Rp)',
      'Catatan',
    ];
    const rows = filteredCosts.map((c) => [
      c.monthKey,
      c.machineCode,
      c.machineName,
      c.invoiceNumber,
      c.partsReplaced,
      c.partsQuantity,
      c.sparePartCost,
      c.technicianFee,
      c.externalVendorFee,
      c.totalCost,
      c.notes,
    ]);
    downloadCsv(`biaya-perbaikan-manajemen-${selectedMonth}.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      {/* Confidential Management Banner & Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Buku Besar Biaya Perbaikan &amp; Penggantian Suku Cadang
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Area rahasia khusus level Manajemen. Data biaya diisolasi pada koleksi terpisah dan terkunci di tingkat aturan keamanan database dari akun Operator maupun Teknisi.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            aria-label="Filter bulan biaya perbaikan"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="ALL">Semua Periode</option>
            {availableMonths.map((mk) => (
              <option key={mk} value={mk}>
                {formatMonthLabel(mk)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredCosts.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh Buku Besar CSV
          </button>
        </div>
      </div>

      {/* 4-Column Financial KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Total Biaya Perawatan</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatRupiah(summary.grandTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {filteredCosts.length} transaksi tercatat
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Total Biaya Suku Cadang</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-blue-700">
            {formatRupiah(summary.totalParts)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Penggantian komponen &amp; consumable
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Ongkos Teknisi &amp; Vendor</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatRupiah(summary.totalTech + summary.totalVendor)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Internal {formatRupiah(summary.totalTech)} · Vendor {formatRupiah(summary.totalVendor)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Belum Dicatat Biayanya</p>
          <p
            className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
              pendingReports.length > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {pendingReports.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Perbaikan selesai menunggu input biaya
          </p>
        </div>
      </div>

      {/* Cost per Machine Chart */}
      {costByMachineChart.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Komposisi Biaya Perawatan per Mesin (IDR)
            </h3>
            <p className="text-xs text-slate-500">
              Perbandingan belanja suku cadang dengan ongkos teknisi &amp; vendor eksternal.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={costByMachineChart}
                margin={{ top: 8, right: 16, left: 16, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="machineCode" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(val: number) =>
                    val >= 1000000 ? `${(val / 1000000).toFixed(1)}jt` : `${val / 1000}rb`
                  }
                />
                <Tooltip
                  formatter={(value, name) => [
                    formatRupiah(Number(value ?? 0)),
                    name === 'sparePartCost' ? 'Suku Cadang' : 'Ongkos Teknisi & Vendor',
                  ]}
                  contentStyle={{
                    fontSize: '12px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                  }}
                />
                <Legend
                  formatter={(value: string) =>
                    value === 'sparePartCost' ? 'Biaya Suku Cadang' : 'Ongkos Teknisi & Vendor'
                  }
                  wrapperStyle={{ fontSize: '12px' }}
                />
                <Bar dataKey="sparePartCost" stackId="a" fill="#1d4ed8" maxBarSize={44} />
                <Bar
                  dataKey="jasaDanVendor"
                  stackId="a"
                  fill="#d97706"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={44}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Tabs: Ledger vs Pending Cost Entry */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'ledger'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Buku Besar Biaya ({filteredCosts.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'pending'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Perbaikan Belum Dicatat ({pendingReports.length})
            </button>
          </div>
        </div>

        {activeTab === 'pending' ? (
          <div className="divide-y divide-slate-200">
            {pendingReports.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Seluruh perbaikan yang selesai telah memiliki catatan biaya di buku besar manajemen.
              </div>
            ) : (
              pendingReports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">
                        {rep.machineCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{rep.machineName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{formatDateTimeShort(rep.resolvedAtIso || rep.occurredAtIso)}</span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">{rep.title}</p>
                    <p className="text-xs text-slate-600">
                      Catatan teknis suku cadang: {rep.replacedPartsNote || 'Tidak ada catatan suku cadang dari teknisi'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCostModalForReport(rep)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Input Biaya &amp; Suku Cadang
                  </button>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Periode / Faktur</th>
                  <th className="py-2.5 px-4">Mesin</th>
                  <th className="py-2.5 px-4">Penggantian Suku Cadang</th>
                  <th className="py-2.5 px-4 text-right">Suku Cadang</th>
                  <th className="py-2.5 px-4 text-right">Ongkos Teknisi</th>
                  <th className="py-2.5 px-4 text-right">Vendor</th>
                  <th className="py-2.5 px-4 text-right">Total Biaya</th>
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredCosts.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      Belum ada catatan biaya perbaikan pada periode ini.
                    </td>
                  </tr>
                ) : (
                  filteredCosts.map((cost) => {
                    const linkedReport = reports.find((r) => r.id === cost.reportId);
                    return (
                      <tr key={cost.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono font-medium text-slate-900">
                            {formatMonthLabel(cost.monthKey)}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {cost.invoiceNumber || 'Tanpa No. Faktur'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono font-semibold text-slate-900">
                            {cost.machineCode}
                          </div>
                          <div className="text-[11px] text-slate-500 max-w-[180px] truncate">
                            {cost.machineName}
                          </div>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="text-slate-800">{cost.partsReplaced || '—'}</div>
                          {cost.notes && (
                            <div className="text-[11px] text-slate-500 mt-0.5">{cost.notes}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {formatRupiah(cost.sparePartCost)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {formatRupiah(cost.technicianFee)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {formatRupiah(cost.externalVendorFee)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {formatRupiah(cost.totalCost)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {linkedReport && (
                              <button
                                type="button"
                                onClick={() => openCostModalForReport(linkedReport, cost)}
                                className="p-1.5 text-slate-600 hover:text-blue-700 rounded hover:bg-slate-100 cursor-pointer"
                                aria-label="Edit catatan biaya"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteCost(cost)}
                              className="p-1.5 text-slate-500 hover:text-red-700 rounded hover:bg-red-50 cursor-pointer"
                              aria-label="Hapus catatan biaya"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Input / Edit Repair Cost */}
      {editingReport && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-input-biaya"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 id="modal-input-biaya" className="text-base font-semibold text-slate-900">
                  {editingCost ? 'Perbarui Biaya Perbaikan' : 'Catat Biaya Suku Cadang & Ongkos Teknisi'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingReport.machineCode} · {editingReport.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingReport(null);
                  setEditingCost(null);
                }}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100"
                aria-label="Tutup dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitCost} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md">
                  {formError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700" htmlFor="cost-parts">
                  Rincian Suku Cadang Diganti
                </label>
                <textarea
                  id="cost-parts"
                  rows={2}
                  maxLength={800}
                  value={partsReplaced}
                  onChange={(e) => setPartsReplaced(e.target.value)}
                  placeholder="Contoh: Sensor Photoelectric Omron E3Z (1 unit), Conduit 1m"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700" htmlFor="cost-qty">
                    Total Jumlah Item Part
                  </label>
                  <input
                    id="cost-qty"
                    type="number"
                    min={0}
                    max={10000}
                    value={partsQuantity}
                    onChange={(e) => setPartsQuantity(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700" htmlFor="cost-inv">
                    Nomor Faktur / SPK (Opsional)
                  </label>
                  <input
                    id="cost-inv"
                    type="text"
                    maxLength={80}
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="Contoh: INV-MT-2026-109"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700" htmlFor="cost-sparepart">
                    Biaya Suku Cadang (Rp)
                  </label>
                  <input
                    id="cost-sparepart"
                    type="number"
                    min={0}
                    max={10000000000}
                    value={sparePartCost}
                    onChange={(e) => setSparePartCost(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700" htmlFor="cost-tech">
                    Ongkos Teknisi (Rp)
                  </label>
                  <input
                    id="cost-tech"
                    type="number"
                    min={0}
                    max={10000000000}
                    value={technicianFee}
                    onChange={(e) => setTechnicianFee(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700" htmlFor="cost-vendor">
                    Biaya Vendor Luar (Rp)
                  </label>
                  <input
                    id="cost-vendor"
                    type="number"
                    min={0}
                    max={10000000000}
                    value={externalVendorFee}
                    onChange={(e) => setExternalVendorFee(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Total Biaya Perbaikan</span>
                <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                  {formatRupiah(computedTotalCost)}
                </span>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700" htmlFor="cost-notes">
                  Catatan Keuangan / Persetujuan (Opsional)
                </label>
                <textarea
                  id="cost-notes"
                  rows={2}
                  maxLength={800}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Pembelian mendesak via supplier PT Teknik Jaya, termasuk ongkos lembur."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setEditingReport(null);
                    setEditingCost(null);
                  }}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan ke Buku Besar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
