import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  clampText,
  ReportShift,
  TROUBLE_CATEGORIES,
  TroubleCategory,
  TroubleReport,
  TroubleSeverity,
  TroubleStatus,
  UserRole,
} from '../types/cmms';

interface TroubleEditModalProps {
  report: TroubleReport | null;
  effectiveRole: UserRole;
  realRole: UserRole;
  onClose: () => void;
  onUpdate: (reportId: string, updatedData: Partial<TroubleReport>) => Promise<void>;
}

export function TroubleEditModal({
  report,
  effectiveRole,
  realRole,
  onClose,
  onUpdate,
}: TroubleEditModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TroubleCategory>('Mekanik');
  const [severity, setSeverity] = useState<TroubleSeverity>('tinggi');
  const [shift, setShift] = useState<ReportShift>('Shift 1');
  const [status, setStatus] = useState<TroubleStatus>('dilaporkan');
  const [rootCause, setRootCause] = useState('');
  const [repairAction, setRepairAction] = useState('');
  const [replacedPartsNote, setReplacedPartsNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (report) {
      setTitle(report.title);
      setDescription(report.description);
      setCategory(report.category);
      setSeverity(report.severity);
      setShift(report.shift);
      setStatus(report.status);
      setRootCause(report.rootCause || '');
      setRepairAction(report.repairAction || '');
      setReplacedPartsNote(report.replacedPartsNote || '');
      setErrorMsg(null);
    }
  }, [report]);

  if (!report) return null;

  const isManager = effectiveRole === 'manajemen' && realRole === 'manajemen';
  const canEditTechnicalFields = isManager || effectiveRole === 'teknisi';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanTitle = clampText(title, 140);
    const cleanDesc = clampText(description, 1000);
    if (cleanTitle.length < 3) {
      setErrorMsg('Ringkasan trobel minimal 3 karakter.');
      return;
    }
    if (cleanDesc.length < 5) {
      setErrorMsg('Detail gejala kerusakan minimal 5 karakter.');
      return;
    }

    const payload: Partial<TroubleReport> = {
      title: cleanTitle,
      description: cleanDesc,
      category,
      severity,
      shift,
    };

    if (canEditTechnicalFields) {
      payload.status = isManager ? status : status === 'selesai' ? report.status : status;
      payload.rootCause = clampText(rootCause, 600);
      payload.repairAction = clampText(repairAction, 1000);
      payload.replacedPartsNote = clampText(replacedPartsNote, 600);
    }

    setSubmitting(true);
    try {
      await onUpdate(report.id, payload);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui laporan trobel.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-edit-trobel"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="modal-edit-trobel" className="text-base font-semibold text-slate-900">
              Edit Laporan Trobel — {report.machineCode}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbarui rincian gangguan{canEditTechnicalFields ? ', status, atau catatan perbaikan teknis.' : '.'}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md">
              {errorMsg}
            </div>
          )}

          <div className={`grid grid-cols-1 ${canEditTechnicalFields ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-4`}>
            {canEditTechnicalFields && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Status Laporan</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TroubleStatus)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="dilaporkan">Menunggu Teknisi</option>
                  <option value="ditangani">Sedang Ditangani</option>
                  <option value="menunggu_part">Menunggu Suku Cadang</option>
                  {isManager && <option value="selesai">Perbaikan Selesai</option>}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Tingkat Urgensi</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as TroubleSeverity)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="kritis">Kritis</option>
                <option value="tinggi">Tinggi</option>
                <option value="sedang">Sedang</option>
                <option value="rendah">Rendah</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TroubleCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {TROUBLE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Shift Kerja</label>
            <select
              value={shift}
              onChange={(e) => setShift(e.target.value as ReportShift)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="Shift 1">Shift 1 (07:00 - 15:00)</option>
              <option value="Shift 2">Shift 2 (15:00 - 23:00)</option>
              <option value="Shift 3">Shift 3 (23:00 - 07:00)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Ringkasan Trobel</label>
            <input
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Detail Gejala</label>
            <textarea
              rows={3}
              required
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
            />
          </div>

          {canEditTechnicalFields && (
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <h4 className="text-xs font-semibold text-slate-800">
                Catatan Tindak Lanjut Teknis
              </h4>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">Akar Masalah (Root Cause)</label>
                <input
                  type="text"
                  maxLength={600}
                  value={rootCause}
                  onChange={(e) => setRootCause(e.target.value)}
                  placeholder="Misal: Bearing spindle aus karena kurang pelumasan"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">Tindakan Perbaikan</label>
                <input
                  type="text"
                  maxLength={1000}
                  value={repairAction}
                  onChange={(e) => setRepairAction(e.target.value)}
                  placeholder="Misal: Penggantian bearing baru dan kalibrasi ulang"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">Suku Cadang Diganti</label>
                <input
                  type="text"
                  maxLength={600}
                  value={replacedPartsNote}
                  onChange={(e) => setReplacedPartsNote(e.target.value)}
                  placeholder="Misal: Deep groove ball bearing 6205 (1 pcs)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
