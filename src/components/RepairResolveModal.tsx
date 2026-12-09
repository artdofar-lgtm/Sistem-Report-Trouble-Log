import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { clampText, TroubleReport } from '../types/cmms';
import { formatRupiah, getElapsedMinutesFromIso } from '../lib/formatters';

export interface ResolveRepairData {
  rootCause: string;
  repairAction: string;
  replacedPartsNote: string;
  downtimeMinutes: number;
  // Optional spare part & service fee inputs captured right upon repair completion
  includeCostRecord: boolean;
  partsReplaced: string;
  partsQuantity: number;
  sparePartCost: number;
  technicianFee: number;
  externalVendorFee: number;
  invoiceNumber: string;
  costNotes: string;
}

interface RepairResolveModalProps {
  report: TroubleReport | null;
  onClose: () => void;
  onConfirmResolve: (report: TroubleReport, data: ResolveRepairData) => Promise<void>;
}

export function RepairResolveModal({
  report,
  onClose,
  onConfirmResolve,
}: RepairResolveModalProps) {
  const [rootCause, setRootCause] = useState('');
  const [repairAction, setRepairAction] = useState('');
  const [downtimeMinutes, setDowntimeMinutes] = useState(30);

  // Sparepart & Service Fee inputs (optional — filled when applicable)
  const [partsReplaced, setPartsReplaced] = useState('');
  const [partsQuantity, setPartsQuantity] = useState(0);
  const [sparePartCost, setSparePartCost] = useState(0);
  const [technicianFee, setTechnicianFee] = useState(0);
  const [externalVendorFee, setExternalVendorFee] = useState(0);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [costNotes, setCostNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (report) {
      setRootCause(report.rootCause || '');
      setRepairAction(report.repairAction || '');
      setPartsReplaced(report.replacedPartsNote || '');
      setPartsQuantity(report.replacedPartsNote ? 1 : 0);
      setSparePartCost(0);
      setTechnicianFee(0);
      setExternalVendorFee(0);
      setInvoiceNumber('');
      setCostNotes('');
      const computed = Math.max(1, getElapsedMinutesFromIso(report.occurredAtIso));
      setDowntimeMinutes(
        report.downtimeMinutes > 0 ? report.downtimeMinutes : Math.min(computed, 1440)
      );
      setErrorMsg(null);
    }
  }, [report]);

  if (!report) return null;

  const cleanSparePartCost = Math.max(0, Math.min(10000000000, Math.round(Number(sparePartCost) || 0)));
  const cleanTechFee = Math.max(0, Math.min(10000000000, Math.round(Number(technicianFee) || 0)));
  const cleanVendorFee = Math.max(0, Math.min(10000000000, Math.round(Number(externalVendorFee) || 0)));
  const totalCostPreview = cleanSparePartCost + cleanTechFee + cleanVendorFee;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanRoot = clampText(rootCause, 600);
    const cleanAction = clampText(repairAction, 1000);
    const cleanPartsFull = clampText(partsReplaced, 800);
    const cleanPartsShort = clampText(partsReplaced, 600);
    const cleanDowntime = Math.max(0, Math.min(100000, Math.round(Number(downtimeMinutes) || 0)));
    const cleanInvoice = clampText(invoiceNumber, 80);
    const cleanCostNotes = clampText(costNotes, 800);
    const rawQty = Math.max(0, Math.min(10000, Math.round(Number(partsQuantity) || 0)));
    const cleanQty = cleanPartsFull.length > 0 && rawQty === 0 ? 1 : rawQty;

    if (cleanRoot.length < 3) {
      setErrorMsg('Tuliskan akar penyebab kerusakan minimal 3 karakter.');
      return;
    }
    if (cleanAction.length < 3) {
      setErrorMsg('Tuliskan tindakan perbaikan yang dilakukan minimal 3 karakter.');
      return;
    }

    const hasAnyCostOrPartInput =
      cleanPartsFull.length > 0 ||
      cleanSparePartCost > 0 ||
      cleanTechFee > 0 ||
      cleanVendorFee > 0 ||
      cleanInvoice.length > 0 ||
      cleanCostNotes.length > 0;

    setSubmitting(true);
    try {
      await onConfirmResolve(report, {
        rootCause: cleanRoot,
        repairAction: cleanAction,
        replacedPartsNote: cleanPartsShort,
        downtimeMinutes: cleanDowntime,
        includeCostRecord: hasAnyCostOrPartInput,
        partsReplaced: cleanPartsFull,
        partsQuantity: cleanQty,
        sparePartCost: cleanSparePartCost,
        technicianFee: cleanTechFee,
        externalVendorFee: cleanVendorFee,
        invoiceNumber: cleanInvoice,
        costNotes: cleanCostNotes,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyelesaikan laporan perbaikan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-resolve-repair"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
          <div>
            <h2 id="modal-resolve-repair" className="text-base font-semibold text-slate-900">
              Selesaikan Perbaikan &amp; Input Biaya Servis
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {report.machineCode} · {report.machineName} ({report.line})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md">
              {errorMsg}
            </div>
          )}

          {/* Trouble Summary Context */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 space-y-1">
            <div className="font-semibold text-slate-900">{report.title}</div>
            <div className="leading-relaxed">{report.description}</div>
          </div>

          {/* Section 1: Technical Resolution */}
          <div className="space-y-4">
            <div className="border-b border-slate-200 pb-1.5">
              <h3 className="text-xs font-semibold text-slate-900">
                1. Hasil Pemeriksaan &amp; Tindakan Perbaikan
              </h3>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700" htmlFor="resolve-rootcause">
                Akar Penyebab Kerusakan (Root Cause)
              </label>
              <textarea
                id="resolve-rootcause"
                rows={2}
                required
                maxLength={600}
                value={rootCause}
                onChange={(e) => setRootCause(e.target.value)}
                placeholder="Contoh: Seal piston utama aus karena umur pakai melewati 4.000 jam."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700" htmlFor="resolve-action">
                Tindakan Perbaikan / Servis
              </label>
              <textarea
                id="resolve-action"
                rows={2}
                required
                maxLength={1000}
                value={repairAction}
                onChange={(e) => setRepairAction(e.target.value)}
                placeholder="Contoh: Bongkar silinder, ganti seal kit baru, isi ulang oli, dan uji beban 100%."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700" htmlFor="resolve-downtime">
                Total Downtime Mesin (Menit)
              </label>
              <input
                id="resolve-downtime"
                type="number"
                min={0}
                max={100000}
                required
                value={downtimeMinutes}
                onChange={(e) => setDowntimeMinutes(Number(e.target.value))}
                className="w-44 px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Section 2: Spare Part Replacement & Service Fees (Optional) */}
          <div className="pt-2 space-y-4">
            <div className="border-b border-slate-200 pb-1.5">
              <h3 className="text-xs font-semibold text-slate-900">
                2. Penggantian Sparepart &amp; Nominal Jasa Servis (Opsional — Isi Jika Ada)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Data sparepart dan nominal biaya langsung tersinkronisasi ke menu Riwayat Servis &amp; Buku Besar Biaya Manajemen.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="sm:col-span-3 space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700" htmlFor="resolve-parts">
                  Nama / Rincian Sparepart Diganti (Jika Ada)
                </label>
                <input
                  id="resolve-parts"
                  type="text"
                  maxLength={600}
                  value={partsReplaced}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPartsReplaced(val);
                    if (val.trim().length > 0 && partsQuantity === 0) {
                      setPartsQuantity(1);
                    }
                  }}
                  placeholder="Contoh: Bearing SKF 6205, V-Belt B42 (kosongkan jika tidak ganti part)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700" htmlFor="resolve-qty">
                  Qty Part
                </label>
                <input
                  id="resolve-qty"
                  type="number"
                  min={0}
                  max={10000}
                  value={partsQuantity}
                  onChange={(e) => setPartsQuantity(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700" htmlFor="resolve-part-cost">
                  Nominal Biaya Sparepart (Rp)
                </label>
                <input
                  id="resolve-part-cost"
                  type="number"
                  min={0}
                  max={10000000000}
                  value={sparePartCost}
                  onChange={(e) => setSparePartCost(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700" htmlFor="resolve-tech-fee">
                  Nominal Jasa Servis / Teknisi (Rp)
                </label>
                <input
                  id="resolve-tech-fee"
                  type="number"
                  min={0}
                  max={10000000000}
                  value={technicianFee}
                  onChange={(e) => setTechnicianFee(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700" htmlFor="resolve-vendor-fee">
                  Biaya Vendor / Servis Luar (Rp)
                </label>
                <input
                  id="resolve-vendor-fee"
                  type="number"
                  min={0}
                  max={10000000000}
                  value={externalVendorFee}
                  onChange={(e) => setExternalVendorFee(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700" htmlFor="resolve-invoice">
                  No. Nota / Faktur / SPK (Opsional)
                </label>
                <input
                  id="resolve-invoice"
                  type="text"
                  maxLength={80}
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="Contoh: INV-SRV-2026-014"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700" htmlFor="resolve-cost-notes">
                  Catatan Tambahan Biaya (Opsional)
                </label>
                <input
                  id="resolve-cost-notes"
                  type="text"
                  maxLength={800}
                  value={costNotes}
                  onChange={(e) => setCostNotes(e.target.value)}
                  placeholder="Contoh: Pembelian part darurat di supplier lokal"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-slate-800 block">
                  Total Nominal Biaya Perbaikan
                </span>
                <span className="text-[11px] text-slate-500">
                  Biarkan 0 jika perbaikan internal tanpa biaya tambahan.
                </span>
              </div>
              <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                {formatRupiah(totalCostPreview)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-md hover:bg-emerald-700 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              {submitting ? 'Menyimpan Hasil Perbaikan...' : 'Simpan & Selesaikan Perbaikan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
