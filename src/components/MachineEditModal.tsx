import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { clampText, Machine, MachineStatus } from '../types/cmms';

interface MachineEditModalProps {
  machine: Machine | null;
  onClose: () => void;
  onUpdate: (machineId: string, updatedData: Partial<Machine>) => Promise<void>;
}

export function MachineEditModal({ machine, onClose, onUpdate }: MachineEditModalProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [line, setLine] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<MachineStatus>('normal');
  const [monthlyOperatingHours, setMonthlyOperatingHours] = useState(480);
  const [pmIntervalDays, setPmIntervalDays] = useState(30);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (machine) {
      setCode(machine.code);
      setName(machine.name);
      setLine(machine.line);
      setCategory(machine.category);
      setStatus(machine.status);
      setMonthlyOperatingHours(machine.monthlyOperatingHours);
      setPmIntervalDays(machine.pmIntervalDays);
      setErrorMsg(null);
    }
  }, [machine]);

  if (!machine) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanCode = clampText(code.toUpperCase(), 32);
    const cleanName = clampText(name, 120);
    const cleanLine = clampText(line, 80);
    const cleanCat = clampText(category, 60);

    if (cleanCode.length < 2 || cleanName.length < 2) {
      setErrorMsg('Kode dan nama mesin minimal 2 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      await onUpdate(machine.id, {
        code: cleanCode,
        name: cleanName,
        line: cleanLine || 'Line Utama',
        category: cleanCat || 'Umum',
        status,
        monthlyOperatingHours: Math.max(1, Math.min(744, Math.round(Number(monthlyOperatingHours) || 480))),
        pmIntervalDays: Math.max(1, Math.min(365, Math.round(Number(pmIntervalDays) || 30))),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui data mesin.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-edit-mesin"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="modal-edit-mesin" className="text-base font-semibold text-slate-900">
              Edit Data Mesin — {machine.code}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbarui spesifikasi, line produksi, atau status operasional mesin.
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">Kode Mesin</label>
              <input
                type="text"
                required
                maxLength={32}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div className="sm:col-span-2 space-y-1">
              <label className="block text-xs font-semibold text-slate-700">Nama Mesin</label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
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
                value={line}
                onChange={(e) => setLine(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">Kategori</label>
              <input
                type="text"
                required
                maxLength={60}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">Status Mesin</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as MachineStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
              >
                <option value="normal">Normal</option>
                <option value="trobel">Trobel</option>
                <option value="perbaikan">Perbaikan</option>
                <option value="maintenance">Maintenance</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">Jam Operasi/Bln</label>
              <input
                type="number"
                min={1}
                max={744}
                value={monthlyOperatingHours}
                onChange={(e) => setMonthlyOperatingHours(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">Interval PM (Hari)</label>
              <input
                type="number"
                min={1}
                max={365}
                value={pmIntervalDays}
                onChange={(e) => setPmIntervalDays(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
