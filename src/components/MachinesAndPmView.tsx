import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Edit, Plus, Trash2, X } from 'lucide-react';
import {
  clampText,
  generateSafeId,
  Machine,
  MACHINE_STATUS_LABELS,
  MachineStatus,
  PLANT_ID,
  PreventiveSchedule,
  UserProfile,
  UserRole,
} from '../types/cmms';
import { formatDateOnly } from '../lib/formatters';

export interface CreateMachinePayload {
  id: string;
  plantId: string;
  code: string;
  name: string;
  line: string;
  category: string;
  status: MachineStatus;
  monthlyOperatingHours: number;
  pmIntervalDays: number;
  lastMaintenanceDate: string;
  createdByUid: string;
}

export interface CreatePmPayload {
  id: string;
  plantId: string;
  machineId: string;
  machineCode: string;
  machineName: string;
  taskTitle: string;
  checklist: string;
  dueDateIso: string;
  status: 'terjadwal';
  completedByName: string;
  completedAtIso: string;
  createdByUid: string;
}

interface MachinesAndPmViewProps {
  machines: Machine[];
  schedules: PreventiveSchedule[];
  effectiveRole: UserRole;
  realRole: UserRole;
  userProfile: UserProfile;
  onCreateMachine: (payload: CreateMachinePayload) => Promise<void>;
  onEditMachine: (machine: Machine) => void;
  onDeleteMachine: (machine: Machine) => Promise<void>;
  onCreatePm: (payload: CreatePmPayload) => Promise<void>;
  onCompletePm: (schedule: PreventiveSchedule) => Promise<void>;
  onDeletePm: (schedule: PreventiveSchedule) => Promise<void>;
  onQuickReport: (machineId: string) => void;
}

export function MachinesAndPmView({
  machines,
  schedules,
  effectiveRole,
  realRole,
  userProfile,
  onCreateMachine,
  onEditMachine,
  onDeleteMachine,
  onCreatePm,
  onCompletePm,
  onDeletePm,
  onQuickReport,
}: MachinesAndPmViewProps) {
  const [activeTab, setActiveTab] = useState<'machines' | 'pm'>('machines');
  const [showMachineModal, setShowMachineModal] = useState(false);
  const [showPmModal, setShowPmModal] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // New machine form
  const [mCode, setMCode] = useState('');
  const [mName, setMName] = useState('');
  const [mLine, setMLine] = useState('Line Produksi A');
  const [mCategory, setMCategory] = useState('CNC Machining');
  const [mHours, setMHours] = useState(480);
  const [mPmDays, setMPmDays] = useState(30);
  const [mSaving, setMSaving] = useState(false);
  const [mError, setMError] = useState<string | null>(null);

  // New PM form
  const [pmMachineId, setPmMachineId] = useState('');
  const [pmTitle, setPmTitle] = useState('');
  const [pmChecklist, setPmChecklist] = useState('');
  const [pmDueDate, setPmDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pmSaving, setPmSaving] = useState(false);
  const [pmError, setPmError] = useState<string | null>(null);

  const isManager = effectiveRole === 'manajemen' && realRole === 'manajemen';
  const canCompletePm = effectiveRole === 'teknisi' || effectiveRole === 'manajemen';

  const sortedSchedules = useMemo(() => {
    return [...schedules].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'terjadwal' ? -1 : 1;
      return a.dueDateIso.localeCompare(b.dueDateIso);
    });
  }, [schedules]);

  const handleAddMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    setMError(null);
    const code = clampText(mCode.toUpperCase(), 32);
    const name = clampText(mName, 120);
    if (code.length < 2 || name.length < 2) {
      setMError('Kode dan nama mesin minimal 2 karakter.');
      return;
    }

    setMSaving(true);
    try {
      await onCreateMachine({
        id: generateSafeId('msn'),
        plantId: PLANT_ID,
        code,
        name,
        line: clampText(mLine, 80) || 'Line Utama',
        category: clampText(mCategory, 60) || 'Umum',
        status: 'normal',
        monthlyOperatingHours: Math.max(1, Math.min(744, Math.round(Number(mHours) || 480))),
        pmIntervalDays: Math.max(1, Math.min(365, Math.round(Number(mPmDays) || 30))),
        lastMaintenanceDate: new Date().toISOString().slice(0, 10),
        createdByUid: userProfile.uid,
      });
      setMCode('');
      setMName('');
      setShowMachineModal(false);
    } catch (err) {
      setMError(err instanceof Error ? err.message : 'Gagal menambahkan mesin.');
    } finally {
      setMSaving(false);
    }
  };

  const handleAddPm = async (e: React.FormEvent) => {
    e.preventDefault();
    setPmError(null);
    const targetMachine = machines.find((m) => m.id === (pmMachineId || machines[0]?.id));
    if (!targetMachine) {
      setPmError('Pilih mesin terlebih dahulu.');
      return;
    }
    const cleanTitle = clampText(pmTitle, 140);
    if (cleanTitle.length < 3) {
      setPmError('Judul tugas PM minimal 3 karakter.');
      return;
    }

    setPmSaving(true);
    try {
      await onCreatePm({
        id: generateSafeId('pm'),
        plantId: PLANT_ID,
        machineId: targetMachine.id,
        machineCode: clampText(targetMachine.code, 32),
        machineName: clampText(targetMachine.name, 120),
        taskTitle: cleanTitle,
        checklist: clampText(pmChecklist, 800),
        dueDateIso: pmDueDate,
        status: 'terjadwal',
        completedByName: '',
        completedAtIso: '',
        createdByUid: userProfile.uid,
      });
      setPmTitle('');
      setPmChecklist('');
      setShowPmModal(false);
    } catch (err) {
      setPmError(err instanceof Error ? err.message : 'Gagal membuat jadwal PM.');
    } finally {
      setPmSaving(false);
    }
  };

  const handleComplete = async (schedule: PreventiveSchedule) => {
    setBusyId(schedule.id);
    try {
      await onCompletePm(schedule);
    } finally {
      setBusyId(null);
    }
  };

  const statusColor = (st: MachineStatus) => {
    if (st === 'normal') return 'text-emerald-700 font-medium';
    if (st === 'trobel') return 'text-red-700 font-semibold';
    if (st === 'perbaikan') return 'text-blue-700 font-semibold';
    return 'text-amber-700 font-semibold';
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('machines')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'machines'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Master Data Mesin ({machines.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pm')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'pm'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Jadwal Preventive Maintenance ({schedules.filter((s) => s.status === 'terjadwal').length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {isManager && activeTab === 'machines' && (
            <button
              type="button"
              onClick={() => setShowMachineModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Mesin Baru
            </button>
          )}
          {isManager && activeTab === 'pm' && (
            <button
              type="button"
              disabled={machines.length === 0}
              onClick={() => {
                setPmMachineId(machines[0]?.id || '');
                setShowPmModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              Buat Jadwal PM
            </button>
          )}
        </div>
      </div>

      {activeTab === 'machines' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Kode</th>
                  <th className="py-2.5 px-4">Nama Mesin &amp; Kategori</th>
                  <th className="py-2.5 px-4">Line / Area</th>
                  <th className="py-2.5 px-4">Status Saat Ini</th>
                  <th className="py-2.5 px-4 text-right">Jam Operasi / Bln</th>
                  <th className="py-2.5 px-4 text-right">Interval PM</th>
                  <th className="py-2.5 px-4">PM Terakhir</th>
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {machines.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500">
                      Belum ada mesin terdaftar di Master Data Mesin.
                    </td>
                  </tr>
                ) : (
                  machines.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {m.code}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{m.name}</div>
                        <div className="text-[11px] text-slate-500">{m.category}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{m.line}</td>
                      <td className={`py-3 px-4 whitespace-nowrap ${statusColor(m.status)}`}>
                        {MACHINE_STATUS_LABELS[m.status]}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {m.monthlyOperatingHours} jam
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        Tiap {m.pmIntervalDays} hari
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDateOnly(m.lastMaintenanceDate)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onQuickReport(m.id)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
                          >
                            Lapor Trobel
                          </button>
                          {isManager && (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditMachine(m)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 cursor-pointer"
                                aria-label={`Edit mesin ${m.code}`}
                              >
                                <Edit className="w-3.5 h-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteMachine(m)}
                                className="p-1.5 text-slate-400 hover:text-red-700 border border-slate-200 rounded hover:bg-red-50 cursor-pointer"
                                aria-label={`Hapus mesin ${m.code}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {sortedSchedules.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Belum ada jadwal preventive maintenance. Manajemen dapat menambahkan jadwal perawatan berkala untuk menurunkan frekuensi trobel.
            </div>
          ) : (
            sortedSchedules.map((pm) => {
              const isOverdue =
                pm.status === 'terjadwal' && pm.dueDateIso < new Date().toISOString().slice(0, 10);
              return (
                <div
                  key={pm.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">
                        {pm.machineCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{pm.machineName}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          pm.status === 'selesai'
                            ? 'text-emerald-700 font-semibold'
                            : isOverdue
                            ? 'text-red-700 font-semibold'
                            : 'text-blue-700 font-medium'
                        }
                      >
                        {pm.status === 'selesai'
                          ? 'Selesai Dikerjakan'
                          : isOverdue
                          ? 'Lewat Jadwal'
                          : 'Terjadwal'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Target: {formatDateOnly(pm.dueDateIso)}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900">{pm.taskTitle}</h3>
                    {pm.checklist && (
                      <p className="text-xs text-slate-600 leading-relaxed">{pm.checklist}</p>
                    )}
                    {pm.status === 'selesai' && pm.completedByName && (
                      <p className="text-xs text-emerald-700">
                        Diselesaikan oleh {pm.completedByName}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {canCompletePm && pm.status === 'terjadwal' && (
                      <button
                        type="button"
                        disabled={busyId === pm.id}
                        onClick={() => handleComplete(pm)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-md hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {busyId === pm.id ? 'Menyimpan...' : 'Tandai Selesai PM'}
                      </button>
                    )}
                    {isManager && (
                      <button
                        type="button"
                        onClick={() => onDeletePm(pm)}
                        className="p-2 text-slate-400 hover:text-red-700 rounded hover:bg-red-50 cursor-pointer"
                        aria-label="Hapus jadwal PM"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Modal Tambah Mesin */}
      {showMachineModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Tambah Mesin Baru</h3>
              <button
                type="button"
                onClick={() => setShowMachineModal(false)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddMachine} className="p-6 space-y-4">
              {mError && (
                <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md">
                  {mError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Kode Mesin</label>
                  <input
                    type="text"
                    required
                    maxLength={32}
                    value={mCode}
                    onChange={(e) => setMCode(e.target.value)}
                    placeholder="CNC-07"
                    className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Nama Mesin</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={mName}
                    onChange={(e) => setMName(e.target.value)}
                    placeholder="CNC Lathe Okuma LB3000"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Line / Area</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={mLine}
                    onChange={(e) => setMLine(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Kategori</label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={mCategory}
                    onChange={(e) => setMCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Jam Operasi / Bulan (1–744)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={744}
                    value={mHours}
                    onChange={(e) => setMHours(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Interval PM (Hari)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={mPmDays}
                    onChange={(e) => setMPmDays(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowMachineModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={mSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
                >
                  {mSaving ? 'Menyimpan...' : 'Simpan Mesin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah Jadwal PM */}
      {showPmModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Buat Jadwal Preventive Maintenance
              </h3>
              <button
                type="button"
                onClick={() => setShowPmModal(false)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddPm} className="p-6 space-y-4">
              {pmError && (
                <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md">
                  {pmError}
                </div>
              )}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Unit Mesin</label>
                <select
                  value={pmMachineId || machines[0]?.id || ''}
                  onChange={(e) => setPmMachineId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  {machines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} — {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Judul Tugas PM</label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={pmTitle}
                  onChange={(e) => setPmTitle(e.target.value)}
                  placeholder="Contoh: Inspeksi Bearing, Pelumasan & Cek Kelistrikan Panel"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Checklist Pemeriksaan
                </label>
                <textarea
                  rows={3}
                  maxLength={800}
                  value={pmChecklist}
                  onChange={(e) => setPmChecklist(e.target.value)}
                  placeholder="Daftar langkah pengecekan teknisi..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Tanggal Target</label>
                <input
                  type="date"
                  required
                  value={pmDueDate}
                  onChange={(e) => setPmDueDate(e.target.value)}
                  className="w-48 px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowPmModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={pmSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
                >
                  {pmSaving ? 'Menyimpan...' : 'Simpan Jadwal PM'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
