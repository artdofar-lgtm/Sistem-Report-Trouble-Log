import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { Machine, TroubleReport } from '../types/cmms';
import {
  downloadCsv,
  formatMinutes,
  formatMonthLabel,
  getCurrentMonthKey,
} from '../lib/formatters';

interface MonthlyPerformanceViewProps {
  reports: TroubleReport[];
  machines: Machine[];
}

export function MonthlyPerformanceView({
  reports,
  machines,
}: MonthlyPerformanceViewProps) {
  const availableMonths = useMemo(() => {
    const set = new Set<string>([getCurrentMonthKey()]);
    for (const r of reports) {
      if (r.monthKey) set.add(r.monthKey);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [reports]);

  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');

  const filteredReports = useMemo(() => {
    if (selectedMonth === 'ALL') return reports;
    return reports.filter((r) => r.monthKey === selectedMonth);
  }, [reports, selectedMonth]);

  const monthCountFactor = useMemo(() => {
    if (selectedMonth !== 'ALL') return 1;
    const months = new Set(reports.map((r) => r.monthKey));
    return Math.max(1, months.size);
  }, [reports, selectedMonth]);

  const kpis = useMemo(() => {
    const totalIncidents = filteredReports.length;
    const resolved = filteredReports.filter((r) => r.status === 'selesai');
    const totalDowntimeMins = resolved.reduce((acc, r) => acc + (r.downtimeMinutes || 0), 0);
    const mttrMins =
      resolved.length > 0 ? Math.round(totalDowntimeMins / resolved.length) : 0;

    const responded = filteredReports.filter((r) => r.responseMinutes > 0);
    const mttaMins =
      responded.length > 0
        ? Math.round(
            responded.reduce((acc, r) => acc + r.responseMinutes, 0) / responded.length
          )
        : 0;

    const totalPlannedHours =
      machines.reduce((acc, m) => acc + (m.monthlyOperatingHours || 480), 0) * monthCountFactor;
    const totalDowntimeHours = totalDowntimeMins / 60;
    const availabilityPct =
      totalPlannedHours > 0
        ? Math.max(0, Math.min(100, ((totalPlannedHours - totalDowntimeHours) / totalPlannedHours) * 100))
        : 100;
    const mtbfHours =
      totalIncidents > 0
        ? Math.max(0, (totalPlannedHours - totalDowntimeHours) / totalIncidents)
        : totalPlannedHours;

    return {
      totalIncidents,
      resolvedCount: resolved.length,
      totalDowntimeMins,
      mttrMins,
      mttaMins,
      availabilityPct,
      mtbfHours,
    };
  }, [filteredReports, machines, monthCountFactor]);

  const machineScorecards = useMemo(() => {
    return machines
      .map((m) => {
        const mReports = filteredReports.filter((r) => r.machineId === m.id);
        const mResolved = mReports.filter((r) => r.status === 'selesai');
        const downtimeMins = mResolved.reduce((acc, r) => acc + (r.downtimeMinutes || 0), 0);
        const mttrMins = mResolved.length > 0 ? Math.round(downtimeMins / mResolved.length) : 0;
        const plannedHours = (m.monthlyOperatingHours || 480) * monthCountFactor;
        const downtimeHours = downtimeMins / 60;
        const availability =
          plannedHours > 0
            ? Math.max(0, Math.min(100, ((plannedHours - downtimeHours) / plannedHours) * 100))
            : 100;
        const mtbfHours =
          mReports.length > 0
            ? Math.max(0, (plannedHours - downtimeHours) / mReports.length)
            : plannedHours;

        return {
          id: m.id,
          code: m.code,
          name: m.name,
          line: m.line,
          incidents: mReports.length,
          downtimeMins,
          downtimeHours: Number(downtimeHours.toFixed(1)),
          mttrMins,
          mtbfHours: Number(mtbfHours.toFixed(1)),
          availability: Number(availability.toFixed(2)),
        };
      })
      .sort((a, b) => b.downtimeMins - a.downtimeMins || b.incidents - a.incidents);
  }, [machines, filteredReports, monthCountFactor]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { category: string; count: number; downtimeMins: number }>();
    for (const r of filteredReports) {
      const current = map.get(r.category) || {
        category: r.category,
        count: 0,
        downtimeMins: 0,
      };
      current.count += 1;
      current.downtimeMins += r.downtimeMinutes || 0;
      map.set(r.category, current);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [filteredReports]);

  const monthlyTrend = useMemo(() => {
    const map = new Map<string, { monthKey: string; label: string; incidents: number; downtimeHours: number }>();
    for (const r of reports) {
      const cur = map.get(r.monthKey) || {
        monthKey: r.monthKey,
        label: formatMonthLabel(r.monthKey),
        incidents: 0,
        downtimeHours: 0,
      };
      cur.incidents += 1;
      cur.downtimeHours += (r.downtimeMinutes || 0) / 60;
      map.set(r.monthKey, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
      .map((item) => ({
        ...item,
        downtimeHours: Number(item.downtimeHours.toFixed(1)),
      }));
  }, [reports]);

  const handleExportCsv = () => {
    const headers = [
      'Periode',
      'Kode Mesin',
      'Nama Mesin',
      'Line',
      'Jumlah Trobel',
      'Total Downtime (Menit)',
      'MTTR (Menit)',
      'MTBF (Jam)',
      'Ketersediaan (%)',
    ];
    const rows = machineScorecards.map((row) => [
      formatMonthLabel(selectedMonth),
      row.code,
      row.name,
      row.line,
      row.incidents,
      row.downtimeMins,
      row.mttrMins,
      row.mtbfHours,
      row.availability,
    ]);
    downloadCsv(`laporan-performa-mesin-${selectedMonth}.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Laporan Performa Mesin Bulanan Otomatis
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Dihitung langsung dari database pelaporan trobel untuk evaluasi keandalan mesin (MTTR, MTTA, MTBF, dan Availability).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            aria-label="Pilih periode bulan laporan"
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

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={machineScorecards.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh CSV
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Total Kejadian Trobel</p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-900">
            {kpis.totalIncidents}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {kpis.resolvedCount} kasus selesai diperbaiki
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Total Downtime Terukur</p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-red-700">
            {formatMinutes(kpis.totalDowntimeMins)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            MTTR rata-rata {formatMinutes(kpis.mttrMins)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Ketersediaan Mesin (Availability)</p>
          <p
            className={`mt-2 text-3xl font-bold font-mono tabular-nums ${
              kpis.availabilityPct >= 97
                ? 'text-emerald-700'
                : kpis.availabilityPct >= 93
                ? 'text-amber-700'
                : 'text-red-700'
            }`}
          >
            {kpis.availabilityPct.toFixed(2)}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Target standar operasi ≥ 97.00%
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Estimasi MTBF / Respon MTTA</p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-900">
            {kpis.mtbfHours.toFixed(0)} <span className="text-base font-normal text-slate-500">jam</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Rata-rata respon teknisi {formatMinutes(kpis.mttaMins)}
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Pareto Downtime per Machine */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Pareto Downtime per Unit Mesin (Menit)
            </h3>
            <p className="text-xs text-slate-500">
              Identifikasi mesin dengan kontribusi waktu henti tertinggi pada periode {formatMonthLabel(selectedMonth)}.
            </p>
          </div>
          <div className="h-72 w-full">
            {machineScorecards.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Belum ada data mesin untuk ditampilkan.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={machineScorecards}
                  margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    formatter={(value) => [`${value ?? 0} menit`, 'Total Downtime']}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                    }}
                  />
                  <Bar dataKey="downtimeMins" fill="#1d4ed8" radius={[4, 4, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Multi-Month Trend */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Tren Downtime Bulanan (Jam)
            </h3>
            <p className="text-xs text-slate-500">
              Perbandingan akumulasi jam henti mesin antar bulan.
            </p>
          </div>
          <div className="h-72 w-full">
            {monthlyTrend.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Belum ada histori bulanan.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={monthlyTrend}
                  margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    formatter={(value) => [`${value ?? 0} jam`, 'Downtime']}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="downtimeHours"
                    stroke="#dc2626"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#dc2626' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Category Distribution & Machine Scorecard Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Distribusi Kategori Kerusakan
            </h3>
            <p className="text-xs text-slate-500">
              Proporsi akar gangguan berdasarkan disiplin teknik.
            </p>
          </div>
          {categoryBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">Belum ada data kerusakan.</p>
          ) : (
            <div className="space-y-3">
              {categoryBreakdown.map((item) => {
                const pct =
                  kpis.totalIncidents > 0
                    ? Math.round((item.count / kpis.totalIncidents) * 100)
                    : 0;
                return (
                  <div key={item.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">{item.category}</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {item.count} kasus ({pct}%) · {formatMinutes(item.downtimeMins)}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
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

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              Rekapitulasi Indeks Performa per Mesin
            </h3>
            <p className="text-xs text-slate-500">
              Periode {formatMonthLabel(selectedMonth)} — diurutkan dari downtime tertinggi.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Kode</th>
                  <th className="py-2.5 px-4">Mesin &amp; Line</th>
                  <th className="py-2.5 px-4 text-right">Trobel</th>
                  <th className="py-2.5 px-4 text-right">Downtime</th>
                  <th className="py-2.5 px-4 text-right">MTTR</th>
                  <th className="py-2.5 px-4 text-right">MTBF</th>
                  <th className="py-2.5 px-4 text-right">Availability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {machineScorecards.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      Belum ada data performa mesin.
                    </td>
                  </tr>
                ) : (
                  machineScorecards.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {row.code}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{row.name}</div>
                        <div className="text-[11px] text-slate-500">{row.line}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {row.incidents}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatMinutes(row.downtimeMins)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {row.mttrMins > 0 ? formatMinutes(row.mttrMins) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {row.mtbfHours} jam
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                          row.availability >= 97
                            ? 'text-emerald-700'
                            : row.availability >= 93
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {row.availability.toFixed(2)}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
