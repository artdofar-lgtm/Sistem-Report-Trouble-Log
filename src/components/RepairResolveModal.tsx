import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { clampText, TroubleReport } from '../types/cmms';
import { getElapsedMinutesFromIso } from '../lib/formatters';

export interface ResolveRepairData {
  rootCause: string;
  repairAction: string;
  replacedPartsNote: string;
  downtimeMinutes: number;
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
  const [replacedPartsNote, setReplacedPartsNote] = useState('');
  const [downtimeMinutes, setDowntimeMinutes] = useState(30);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (report) {
      setRootCause(report.rootCause || '');
      setRepairAction(report.repairAction || '');
      setReplacedPartsNote(report.replacedPartsNote || '');
      const computed = Math.max(1, getElapsedMinutesFromIso(report.occurredAtIso));
      setDowntimeMinutes(report.downtimeMinutes > 0 ? report.downtimeMinutes : Math.min(computed, 1440));
      setErrorMsg(null);
    }
  }, [report]);

  if (!report) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanRoot = clampText(rootCause, 600);
    const cleanAction = clampText(repairAction, 1000);
    const cleanParts = clampText(replacedPartsNote, 600);
    const cleanDowntime = Math.max(0, Math.min(100000, Math.round(Number(downtimeMinutes) || 0)));

    if (cleanRoot.length < 3) {
      setErrorMsg('Tuliskan akar penyebab kerusakan minimal 3 karakter.');
      return;
    }
    if (cleanAction.length < 3) {
      setErrorMsg('Tuliskan tindakan perbaikan yang dilakukan minimal 3 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      await onConfirmResolve(report, {
        rootCause: cleanRoot,
        repairAction: cleanAction,
        replacedPartsNote: cleanParts,
        downtimeMinutes: cleanDowntime,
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
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="modal-resolve-repair" className="text-base font-semibold text-slate-900">
              Selesaikan Perbaikan Mesin
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {report.machineCode} · {report.machineName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md">
              {errorMsg}
            </div>
          )}

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 space-y-1">
            <div className="font-semibold text-slate-900">{report.title}</div>
            <div>{report.description}</div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700" htmlFor="resolve-rootcause">
              Akar Penyebab (Root Cause)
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
              Tindakan Perbaikan
            </label>
            <textarea
              id="resolve-action"
              rows={3}
              required
              maxLength={1000}
              value={repairAction}
              onChange={(e) => setRepairAction(e.target.value)}
              placeholder="Contoh: Bongkar silinder, ganti seal kit baru, isi ulang oli, dan uji beban 100%."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700" htmlFor="resolve-parts">
              Catatan Teknis Suku Cadang Diganti (Opsional, tanpa nominal harga)
            </label>
            <input
              id="resolve-parts"
              type="text"
              maxLength={600}
              value={replacedPartsNote}
              onChange={(e) => setReplacedPartsNote(e.target.value)}
              placeholder="Contoh: Bearing SKF 6205 (2 pcs), V-Belt B42 (1 pcs)"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <p className="text-xs text-slate-500">
              Rincian biaya suku cadang dan ongkos teknisi dicatat terpisah pada menu khusus Manajemen.
            </p>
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
              className="w-40 px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-md hover:bg-emerald-700 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              {submitting ? 'Menyimpan...' : 'Tandai Perbaikan Selesai'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
