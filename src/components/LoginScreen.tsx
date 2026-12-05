import { useState } from 'react';
import { Factory, Lock, ShieldCheck, Wrench } from 'lucide-react';

interface LoginScreenProps {
  onSignIn: () => Promise<void>;
  authError: string | null;
}

export function LoginScreen({ onSignIn, authError }: LoginScreenProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Left Split: Industrial Floor Visual */}
      <div className="relative lg:col-span-7 bg-slate-900 overflow-hidden flex flex-col justify-between p-8 lg:p-14 min-h-[340px]">
        {!imgFailed ? (
          <img
            src="/src/assets/images/login_factory_floor_1796388470885.jpg"
            alt="Lantai produksi manufaktur modern dengan mesin CNC"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
            <Factory className="w-24 h-24 text-slate-700" />
          </div>
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/55 to-slate-950/40"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <span className="text-xl font-bold tracking-tight text-white">Report &amp; Trouble Log</span>
        </div>

        <div className="relative z-10 max-w-xl space-y-6 mt-12">
          <h1 className="text-3xl lg:text-4xl font-bold text-white leading-tight [text-wrap:balance]">
            Pelaporan Trobel Mesin Real-Time &amp; Analisis Performa Bulanan
          </h1>
          <p className="text-sm lg:text-base text-slate-200 leading-relaxed">
            Satu sistem terintegrasi untuk pelaporan cepat operator, pemantauan tindak lanjut tim teknisi secara langsung, laporan MTTR/MTBF bulanan otomatis, dan buku besar biaya perbaikan khusus manajemen.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-white/15">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-white font-semibold text-sm">
                <Wrench className="w-4 h-4 text-sky-400 shrink-0" />
                <span>Respon Real-Time</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Notifikasi instan dari operator ke tim teknisi lengkap dengan durasi respon.
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-white font-semibold text-sm">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Performa Otomatis</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Perhitungan MTTR, MTBF, downtime, dan ketersediaan mesin tiap bulan.
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-white font-semibold text-sm">
                <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Privasi Biaya</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Data suku cadang &amp; ongkos teknisi terisolasi khusus level manajemen.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Split: Authentication Panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-8 lg:p-14 bg-slate-50">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-8 space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
              Masuk ke Portal Pabrik
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Gunakan akun Google terverifikasi Anda. Tampilan menu dan hak akses data akan menyesuaikan peran akun secara otomatis.
            </p>
          </div>

          {authError && (
            <div className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={handleLogin}
            disabled={signingIn}
            className="w-full flex items-center justify-center gap-3 px-4 py-3 text-sm font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.24-.92 2.29-1.97 3v2.49h3.18c1.86-1.71 2.93-4.24 2.93-7.23 0-.4-.04-.79-.23-1.18z"
              />
              <path
                fill="currentColor"
                d="M12.17 22c2.65 0 4.88-.88 6.51-2.38l-3.18-2.49c-.88.59-2.01.95-3.33.95-2.56 0-4.73-1.73-5.51-4.05H3.38v2.56C5.01 19.83 8.33 22 12.17 22z"
              />
              <path
                fill="currentColor"
                d="M6.66 14.03a5.88 5.88 0 0 1 0-3.78V7.69H3.38a9.89 9.89 0 0 0 0 8.9l3.28-2.56z"
              />
              <path
                fill="currentColor"
                d="M12.17 6.19c1.44 0 2.74.5 3.76 1.47l2.82-2.82C17.04 3.25 14.82 2.27 12.17 2.27 8.33 2.27 5.01 4.44 3.38 7.69l3.28 2.56c.78-2.32 2.95-4.06 5.51-4.06z"
              />
            </svg>
            <span className="whitespace-nowrap">
              {signingIn ? 'Memverifikasi akun...' : 'Masuk dengan Google'}
            </span>
          </button>

          <div className="pt-4 border-t border-slate-200 space-y-3">
            <p className="text-xs font-semibold text-slate-700">
              Pemisahan Hak Akses Pengguna
            </p>
            <dl className="space-y-2.5 text-xs text-slate-600">
              <div className="flex justify-between gap-4">
                <dt className="font-medium text-slate-800 whitespace-nowrap">Operator Produksi</dt>
                <dd className="text-right">Lapor trobel &amp; pantau status perbaikan</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="font-medium text-slate-800 whitespace-nowrap">Tim Teknisi</dt>
                <dd className="text-right">Tindak lanjut perbaikan &amp; jadwal PM</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="font-medium text-slate-800 whitespace-nowrap">Manajemen</dt>
                <dd className="text-right">Akses penuh, performa bulanan &amp; biaya</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
