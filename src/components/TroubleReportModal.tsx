import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  clampText,
  generateSafeId,
  Machine,
  PLANT_ID,
  ReportShift,
  TROUBLE_CATEGORIES,
  TroubleCategory,
  TroubleSeverity,
  UserProfile,
} from '../types/cmms';
import { getCurrentMonthKey } from '../lib/formatters';

export interface NewTroublePayload {
  id: string;
  plantId: string;
  machineId: string;
  machineCode: string;
  machineName: string;
  line: string;
  title: string;
  description: string;
  category: TroubleCategory;
  severity: TroubleSeverity;
  shift: ReportShift;
  status: 'dilaporkan';
  reportedByUid: string;
  reportedByName: string;
  assignedTechUid: string;
  assignedTechName: string;
  rootCause: string;
  repairAction: string;
  replacedPartsNote: string;
  responseMinutes: number;
  downtimeMinutes: number;
  monthKey: string;
  occurredAtIso: string;
  respondedAtIso: string;
  resolvedAtIso: string;
  hasCostRecord: boolean;
}

interface TroubleReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  machines: Machine[];
  userProfile: UserProfile;
  preselectedMachineId?: string;
  onSubmit: (payload: NewTroublePayload) => Promise<void>;
}

export function TroubleReportModal({
  isOpen,
  onClose,
  machines,
  userProfile,
  preselectedMachineId,
  onSubmit,
}: TroubleReportModalProps) {
  const [machineId, setMachineId] = useState(preselectedMachineId || machines[0]?.id || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TroubleCategory>('Mekanik');
  const [severity, setSeverity] = useState<TroubleSeverity>('tinggi');
  const [shift, setShift] = useState<ReportShift>(
    userProfile.shift === 'Non-Shift' ? 'Shift 1' : userProfile.shift
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMachineId(preselectedMachineId || machines[0]?.id || '');
      setErrorMsg(null);
    }
  }, [isOpen, preselectedMachineId, machines]);

  if (!isOpen) return null;

  const effectiveMachineId = machineId || preselectedMachineId || machines[0]?.id || '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const selectedMachine = machines.find((m) => m.id === effectiveMachineId);
    if (!selectedMachine) {
      setErrorMsg('Pilih mesin yang mengalami trobel terlebih dahulu.');
      return;
    }
    const cleanTitle = clampText(title, 140);
    const cleanDesc = clampText(description, 1000);
    if (cleanTitle.length < 3) {
      setErrorMsg('Ringkasan trobel minimal 3 karakter.');
      return;
    }
    if (cleanDesc.length < 5) {
      setErrorMsg('Jelaskan gejala kerusakan minimal 5 karakter agar teknisi siap membawa alat.');
      return;
    }

    const now = new Date();
    const payload: NewTroublePayload = {
      id: generateSafeId('trb'),
      plantId: PLANT_ID,
      machineId: selectedMachine.id,
      machineCode: clampText(selectedMachine.code, 32),
      machineName: clampText(selectedMachine.name, 120),
      line: clampText(selectedMachine.line, 80),
      title: cleanTitle,
      description: cleanDesc,
      category,
      severity,
      shift,
      status: 'dilaporkan',
      reportedByUid: userProfile.uid,
      reportedByName: clampText(userProfile.displayName, 100),
      assignedTechUid: '',
      assignedTechName: '',
      rootCause: '',
      repairAction: '',
      replacedPartsNote: '',
      responseMinutes: 0,
      downtimeMinutes: 0,
      monthKey: getCurrentMonthKey(now),
      occurredAtIso: now.toISOString(),
      respondedAtIso: '',
      resolvedAtIso: '',
      hasCostRecord: false,
    };

    setSubmitting(true);
    try {
      await onSubmit(payload);
      setTitle('');
      setDescription('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim laporan trobel.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-lapor-trobel"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="modal-lapor-trobel" className="text-base font-semibold text-slate-900">
              Lapor Trobel Mesin Baru
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Laporan langsung terkirim real-time ke dasbor notifikasi tim teknisi.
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

          {machines.length === 0 ? (
            <div className="p-4 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md">
              Belum ada mesin terdaftar di Master Data Mesin. Hubungi Manajemen untuk menambahkan data mesin terlebih dahulu.
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700" htmlFor="trouble-machine">
                  Mesin Bermasalah
                </label>
                <select
                  id="trouble-machine"
                  value={effectiveMachineId}
                  onChange={(e) => setMachineId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                >
                  {machines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} — {m.name} ({m.line})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700" htmlFor="trouble-severity">
                    Tingkat Urgensi
                  </label>
                  <select
                    id="trouble-severity"
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as TroubleSeverity)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="kritis">Kritis (Stop Produksi)</option>
                    <option value="tinggi">Tinggi (Ganggu Target)</option>
                    <option value="sedang">Sedang (Perlu Cek)</option>
                    <option value="rendah">Rendah (Minor)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700" htmlFor="trouble-category">
                    Kategori Gangguan
                  </label>
                  <select
                    id="trouble-category"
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

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700" htmlFor="trouble-shift">
                    Shift Kerja
                  </label>
                  <select
                    id="trouble-shift"
                    value={shift}
                    onChange={(e) => setShift(e.target.value as ReportShift)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="Shift 1">Shift 1 (07:00 - 15:00)</option>
                    <option value="Shift 2">Shift 2 (15:00 - 23:00)</option>
                    <option value="Shift 3">Shift 3 (23:00 - 07:00)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700" htmlFor="trouble-title">
                  Ringkasan Trobel / Kode Alarm
                </label>
                <input
                  id="trouble-title"
                  type="text"
                  required
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Alarm Spindle Overheat E-402 saat roughing"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700" htmlFor="trouble-desc">
                  Detail Gejala &amp; Kondisi Mesin
                </label>
                <textarea
                  id="trouble-desc"
                  rows={4}
                  required
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Tuliskan gejala bunyi, kebocoran, suhu, pesan layar HMI, atau bagian yang macet..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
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
                  className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {submitting ? 'Mengirim Laporan...' : 'Kirim Laporan Trobel'}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
