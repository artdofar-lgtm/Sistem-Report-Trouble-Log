import { useState } from 'react';
import { Shield } from 'lucide-react';
import { ROLE_LABELS, ShiftName, UserProfile, UserRole } from '../types/cmms';

interface UserAccessViewProps {
  users: UserProfile[];
  currentUid: string;
  onUpdateUserRole: (
    targetUser: UserProfile,
    role: UserRole,
    department: string,
    shift: ShiftName
  ) => Promise<void>;
}

export function UserAccessView({
  users,
  currentUid,
  onUpdateUserRole,
}: UserAccessViewProps) {
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleRoleChange = async (user: UserProfile, nextRole: UserRole) => {
    setBusyUid(user.uid);
    setSavedNotice(null);
    try {
      await onUpdateUserRole(user, nextRole, user.department, user.shift);
      setSavedNotice(`Hak akses ${user.displayName} diperbarui menjadi ${ROLE_LABELS[nextRole]}.`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleShiftChange = async (user: UserProfile, nextShift: ShiftName) => {
    setBusyUid(user.uid);
    setSavedNotice(null);
    try {
      await onUpdateUserRole(user, user.role, user.department, nextShift);
      setSavedNotice(`Shift ${user.displayName} diperbarui ke ${nextShift}.`);
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex items-start gap-3">
        <Shield className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Manajemen Pengguna &amp; Matriks Hak Akses
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Setiap pengguna baru yang masuk pertama kali otomatis diberi peran Operator Produksi. Hanya Manajemen yang dapat menaikkan peran menjadi Tim Teknisi atau Manajemen Pabrik.
          </p>
        </div>
      </div>

      {savedNotice && (
        <div className="p-3.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
          {savedNotice}
        </div>
      )}

      {/* User Directory Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Daftar Akun Terdaftar ({users.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">Nama Pengguna</th>
                <th className="py-2.5 px-4">Departemen</th>
                <th className="py-2.5 px-4">Shift</th>
                <th className="py-2.5 px-4">Level Akses</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {users.map((u) => {
                const isSelf = u.uid === currentUid;
                return (
                  <tr key={u.uid} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">
                        {u.displayName} {isSelf && <span className="text-slate-500 font-normal">(Anda)</span>}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">{u.uid}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{u.department || 'Produksi'}</td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Shift untuk ${u.displayName}`}
                        disabled={busyUid === u.uid}
                        value={u.shift}
                        onChange={(e) => handleShiftChange(u, e.target.value as ShiftName)}
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                      >
                        <option value="Shift 1">Shift 1</option>
                        <option value="Shift 2">Shift 2</option>
                        <option value="Shift 3">Shift 3</option>
                        <option value="Non-Shift">Non-Shift</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Peran untuk ${u.displayName}`}
                        disabled={busyUid === u.uid || isSelf}
                        value={u.role}
                        onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                        className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md disabled:bg-slate-100 disabled:text-slate-500"
                      >
                        <option value="operator">Operator Produksi</option>
                        <option value="teknisi">Tim Teknisi</option>
                        <option value="manajemen">Manajemen Pabrik</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Access Matrix */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Matriks Isolasi Akses &amp; Kerahasiaan Data
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <th className="py-2.5 px-4">Modul / Fitur Sistem</th>
                <th className="py-2.5 px-4">Operator Produksi</th>
                <th className="py-2.5 px-4">Tim Teknisi</th>
                <th className="py-2.5 px-4">Manajemen Pabrik</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="py-3 px-4 font-medium text-slate-900">Pelaporan Trobel &amp; Dasbor Notifikasi Real-Time</td>
                <td className="py-3 px-4 text-emerald-700 font-medium">Lapor &amp; Pantau</td>
                <td className="py-3 px-4 text-emerald-700 font-medium">Lapor, Pantau &amp; Tangani</td>
                <td className="py-3 px-4 text-emerald-700 font-medium">Akses Penuh</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-slate-900">Tindak Lanjut Perbaikan &amp; Jadwal Preventive Maintenance</td>
                <td className="py-3 px-4 text-slate-500">Hanya Lihat Status</td>
                <td className="py-3 px-4 text-emerald-700 font-medium">Klaim &amp; Selesaikan</td>
                <td className="py-3 px-4 text-emerald-700 font-medium">Kelola &amp; Selesaikan</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-slate-900">Laporan Performa Mesin Bulanan (MTTR / MTBF / Availability)</td>
                <td className="py-3 px-4 text-slate-500">Tidak Ditampilkan</td>
                <td className="py-3 px-4 text-emerald-700 font-medium">Lihat Analitik Teknis</td>
                <td className="py-3 px-4 text-emerald-700 font-medium">Akses Penuh + Ekspor CSV</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-slate-900">Biaya Suku Cadang, Ongkos Teknisi &amp; Vendor Eksternal</td>
                <td className="py-3 px-4 text-red-700 font-semibold">Diblokir (DB &amp; UI)</td>
                <td className="py-3 px-4 text-red-700 font-semibold">Diblokir (DB &amp; UI)</td>
                <td className="py-3 px-4 text-emerald-700 font-semibold">Eksklusif Manajemen</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-slate-900">Master Data Mesin &amp; Pengaturan Peran Pengguna</td>
                <td className="py-3 px-4 text-slate-500">Hanya Lihat Mesin</td>
                <td className="py-3 px-4 text-slate-500">Hanya Lihat Mesin</td>
                <td className="py-3 px-4 text-emerald-700 font-medium">Kelola Penuh</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
