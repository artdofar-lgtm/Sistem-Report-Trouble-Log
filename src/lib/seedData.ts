import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { clampText, PLANT_ID } from '../types/cmms';

function shiftMonths(baseDate: Date, deltaMonths: number): { monthKey: string; year: number; month: number } {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth() + deltaMonths, 1);
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  return {
    monthKey: `${year}-${String(month).padStart(2, '0')}`,
    year,
    month,
  };
}

function makeIso(year: number, month: number, day: number, hour: number, minute: number): string {
  const d = new Date(year, month - 1, day, hour, minute, 0);
  return d.toISOString();
}

function makeDateOnly(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export async function seedPlantSampleData(adminUid: string, adminName: string): Promise<void> {
  const now = new Date();
  const cur = shiftMonths(now, 0);
  const prev1 = shiftMonths(now, -1);
  const prev2 = shiftMonths(now, -2);

  // 1. Seed Master Machines first (must exist before troubleReports & schedules reference them)
  const machines = [
    {
      id: 'msn_cnc_01',
      code: 'CNC-01',
      name: 'CNC Milling Center Mazak VCN-530C',
      line: 'Line Machining A',
      category: 'CNC Machining',
      status: 'trobel',
      monthlyOperatingHours: 480,
      pmIntervalDays: 30,
      lastMaintenanceDate: makeDateOnly(prev1.year, prev1.month, 18),
    },
    {
      id: 'msn_inj_02',
      code: 'INJ-02',
      name: 'Injection Molding Sumitomo 220T',
      line: 'Line Molding B',
      category: 'Injection Molding',
      status: 'perbaikan',
      monthlyOperatingHours: 520,
      pmIntervalDays: 30,
      lastMaintenanceDate: makeDateOnly(prev1.year, prev1.month, 22),
    },
    {
      id: 'msn_prs_03',
      code: 'PRS-03',
      name: 'Press Hidrolik Aida 150 Ton',
      line: 'Line Stamping A',
      category: 'Press & Stamping',
      status: 'normal',
      monthlyOperatingHours: 440,
      pmIntervalDays: 45,
      lastMaintenanceDate: makeDateOnly(cur.year, cur.month, 1),
    },
    {
      id: 'msn_pkg_04',
      code: 'PKG-04',
      name: 'Auto Carton Sealer & Conveyor Line 4',
      line: 'Line Packaging C',
      category: 'Packaging Otomatis',
      status: 'normal',
      monthlyOperatingHours: 500,
      pmIntervalDays: 14,
      lastMaintenanceDate: makeDateOnly(cur.year, cur.month, 2),
    },
    {
      id: 'msn_cmp_05',
      code: 'CMP-05',
      name: 'Kompresor Screw Atlas Copco GA55',
      line: 'Area Utilitas',
      category: 'Utilitas Udara',
      status: 'normal',
      monthlyOperatingHours: 640,
      pmIntervalDays: 60,
      lastMaintenanceDate: makeDateOnly(prev1.year, prev1.month, 10),
    },
    {
      id: 'msn_wld_06',
      code: 'WLD-06',
      name: 'Robot Welding Fanuc ArcMate 100iD',
      line: 'Line Welding B',
      category: 'Robotik Welding',
      status: 'normal',
      monthlyOperatingHours: 460,
      pmIntervalDays: 30,
      lastMaintenanceDate: makeDateOnly(prev1.year, prev1.month, 25),
    },
  ];

  try {
    const machineBatch = writeBatch(db);
    let machineWrites = 0;
    for (const m of machines) {
      const ref = doc(db, 'machines', m.id);
      const existingSnap = await getDoc(ref);
      if (!existingSnap.exists()) {
        machineBatch.set(ref, {
          ...m,
          plantId: PLANT_ID,
          createdByUid: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        machineWrites += 1;
      }
    }
    if (machineWrites > 0) {
      await machineBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'machines');
  }

  // 2. Seed Trouble Reports across 3 months + 2 live active reports
  const twentyFiveMinsAgo = new Date(now.getTime() - 25 * 60000).toISOString();
  const fiftyMinsAgo = new Date(now.getTime() - 50 * 60000).toISOString();
  const thirtyFiveMinsAgo = new Date(now.getTime() - 35 * 60000).toISOString();

  const reports = [
    // Active Open (Waiting Technician)
    {
      id: 'trb_live_01',
      machineId: 'msn_cnc_01',
      machineCode: 'CNC-01',
      machineName: 'CNC Milling Center Mazak VCN-530C',
      line: 'Line Machining A',
      title: 'Alarm Spindle Overheat & Getaran Tinggi pada RPM 6000',
      description:
        'Suhu spindle naik di atas 68°C saat proses roughing blok aluminium. Muncul alarm kode E-402 dan mesin berhenti otomatis.',
      category: 'Mekanik',
      severity: 'kritis',
      shift: 'Shift 1',
      status: 'dilaporkan',
      reportedByName: 'Budi Santoso (Operator)',
      assignedTechUid: '',
      assignedTechName: '',
      rootCause: '',
      repairAction: '',
      replacedPartsNote: '',
      responseMinutes: 0,
      downtimeMinutes: 0,
      monthKey: cur.monthKey,
      occurredAtIso: twentyFiveMinsAgo,
      respondedAtIso: '',
      resolvedAtIso: '',
      hasCostRecord: false,
    },
    // Active In Progress (Technician working)
    {
      id: 'trb_live_02',
      machineId: 'msn_inj_02',
      machineCode: 'INJ-02',
      machineName: 'Injection Molding Sumitomo 220T',
      line: 'Line Molding B',
      title: 'Tekanan Hidrolik Clamping Drop di Bawah 95 Bar',
      description:
        'Unit clamping gagal mengunci penuh pada siklus injeksi ke-140. Terdeteksi rembesan oli tipis di area manifold valve.',
      category: 'Pneumatik/Hidrolik',
      severity: 'tinggi',
      shift: 'Shift 1',
      status: 'ditangani',
      reportedByName: 'Siti Rahmawati (Operator)',
      assignedTechUid: adminUid,
      assignedTechName: 'Hendra Wijaya (Teknisi Senior)',
      rootCause: '',
      repairAction: 'Pengecekan pressure relief valve dan persiapan penggantian O-ring manifold.',
      replacedPartsNote: '',
      responseMinutes: 15,
      downtimeMinutes: 0,
      monthKey: cur.monthKey,
      occurredAtIso: fiftyMinsAgo,
      respondedAtIso: thirtyFiveMinsAgo,
      resolvedAtIso: '',
      hasCostRecord: false,
    },
    // Completed this month (awaiting cost entry by Management!)
    {
      id: 'trb_cur_03',
      machineId: 'msn_pkg_04',
      machineCode: 'PKG-04',
      machineName: 'Auto Carton Sealer & Conveyor Line 4',
      line: 'Line Packaging C',
      title: 'Sensor Photoelectric Pintu Karton Tidak Membaca',
      description:
        'Conveyor berhenti mendadak karena sensor deteksi karton tidak mengirim sinyal ke PLC walau karton sudah masuk zona.',
      category: 'Sensor/PLC',
      severity: 'sedang',
      shift: 'Shift 2',
      status: 'selesai',
      reportedByName: 'Agus Prasetyo (Operator)',
      assignedTechUid: adminUid,
      assignedTechName: 'Rizal Mahendra (Teknisi Elektrik)',
      rootCause: 'Kabel sensor Omron E3Z putus internal akibat gesekan bracket.',
      repairAction: 'Penggantian unit sensor photoelectric baru dan perapihan jalur kabel fleksibel.',
      replacedPartsNote: 'Sensor Photoelectric Omron E3Z-D61 (1 unit), Cable Tie & Conduit 1m',
      responseMinutes: 12,
      downtimeMinutes: 55,
      monthKey: cur.monthKey,
      occurredAtIso: makeIso(cur.year, cur.month, Math.max(1, now.getDate() - 1), 14, 10),
      respondedAtIso: makeIso(cur.year, cur.month, Math.max(1, now.getDate() - 1), 14, 22),
      resolvedAtIso: makeIso(cur.year, cur.month, Math.max(1, now.getDate() - 1), 15, 5),
      hasCostRecord: false,
    },
    // Completed this month (with cost record)
    {
      id: 'trb_cur_04',
      machineId: 'msn_prs_03',
      machineCode: 'PRS-03',
      machineName: 'Press Hidrolik Aida 150 Ton',
      line: 'Line Stamping A',
      title: 'Kebocoran Seal Silinder Utama & Penurunan Kecepatan Ram',
      description:
        'Terjadi tetesan oli hidrolik di batang piston utama saat beban 120 ton. Cycle time melambat 3 detik per stroke.',
      category: 'Pneumatik/Hidrolik',
      severity: 'tinggi',
      shift: 'Shift 1',
      status: 'selesai',
      reportedByName: 'Dedi Kurniawan (Operator)',
      assignedTechUid: adminUid,
      assignedTechName: 'Hendra Wijaya (Teknisi Senior)',
      rootCause: 'Seal kit silinder utama aus melewati batas umur pakai 4000 jam.',
      repairAction: 'Bongkar silinder, ganti full seal kit NOK, flushing oli hidrolik, dan uji beban 150T.',
      replacedPartsNote: 'Hydraulic Seal Kit NOK 150T (1 set), Oli Hidrolik ISO VG 46 (40 liter)',
      responseMinutes: 18,
      downtimeMinutes: 210,
      monthKey: cur.monthKey,
      occurredAtIso: makeIso(cur.year, cur.month, Math.max(1, now.getDate() - 2), 8, 20),
      respondedAtIso: makeIso(cur.year, cur.month, Math.max(1, now.getDate() - 2), 8, 38),
      resolvedAtIso: makeIso(cur.year, cur.month, Math.max(1, now.getDate() - 2), 11, 50),
      hasCostRecord: true,
    },
    // Previous Month 1 reports (4 records)
    {
      id: 'trb_p1_01',
      machineId: 'msn_cnc_01',
      machineCode: 'CNC-01',
      machineName: 'CNC Milling Center Mazak VCN-530C',
      line: 'Line Machining A',
      title: 'Servo Drive Axis X Trip Overcurrent',
      description: 'Mesin berhenti di tengah siklus finishing dengan alarm Servo Axis X Overcurrent.',
      category: 'Elektrik',
      severity: 'kritis',
      shift: 'Shift 2',
      status: 'selesai',
      reportedByName: 'Budi Santoso (Operator)',
      assignedTechUid: adminUid,
      assignedTechName: 'Rizal Mahendra (Teknisi Elektrik)',
      rootCause: 'Modul kapasitor power servo melemah dan bearing ballscrew kering.',
      repairAction: 'Penggantian unit power module servo + pelumasan ulang ballscrew Axis X.',
      replacedPartsNote: 'Servo Amplifier Module Mitsubishi MR-J4 (1 unit), Grease NLGI-2 (2 tube)',
      responseMinutes: 14,
      downtimeMinutes: 285,
      monthKey: prev1.monthKey,
      occurredAtIso: makeIso(prev1.year, prev1.month, 9, 15, 30),
      respondedAtIso: makeIso(prev1.year, prev1.month, 9, 15, 44),
      resolvedAtIso: makeIso(prev1.year, prev1.month, 9, 20, 15),
      hasCostRecord: true,
    },
    {
      id: 'trb_p1_02',
      machineId: 'msn_inj_02',
      machineCode: 'INJ-02',
      machineName: 'Injection Molding Sumitomo 220T',
      line: 'Line Molding B',
      title: 'Heater Band Zona 3 Barrel Tidak Mencapai Setpoint 230°C',
      description: 'Temperatur zona 3 tertahan di 185°C sehingga resin ABS tidak leleh sempurna.',
      category: 'Elektrik',
      severity: 'tinggi',
      shift: 'Shift 3',
      status: 'selesai',
      reportedByName: 'Siti Rahmawati (Operator)',
      assignedTechUid: adminUid,
      assignedTechName: 'Rizal Mahendra (Teknisi Elektrik)',
      rootCause: 'Elemen ceramic heater band zona 3 putus dan thermocouple menyimpang.',
      repairAction: 'Ganti ceramic heater band 2.5kW dan kalibrasi ulang thermocouple tipe K.',
      replacedPartsNote: 'Ceramic Heater Band 220V 2.5kW (2 pcs), Thermocouple Type K (1 pcs)',
      responseMinutes: 20,
      downtimeMinutes: 135,
      monthKey: prev1.monthKey,
      occurredAtIso: makeIso(prev1.year, prev1.month, 16, 23, 15),
      respondedAtIso: makeIso(prev1.year, prev1.month, 16, 23, 35),
      resolvedAtIso: makeIso(prev1.year, prev1.month, 17, 1, 30),
      hasCostRecord: true,
    },
    {
      id: 'trb_p1_03',
      machineId: 'msn_cmp_05',
      machineCode: 'CMP-05',
      machineName: 'Kompresor Screw Atlas Copco GA55',
      line: 'Area Utilitas',
      title: 'Tekanan Udara Pabrik Fluktuatif & Filter Separator Tersumbat',
      description: 'Differential pressure filter melewati 1.2 bar dan muncul peringatan suhu discharge tinggi.',
      category: 'Mekanik',
      severity: 'sedang',
      shift: 'Shift 1',
      status: 'selesai',
      reportedByName: 'Wahyu Hidayat (Operator)',
      assignedTechUid: adminUid,
      assignedTechName: 'Hendra Wijaya (Teknisi Senior)',
      rootCause: 'Oil separator cartridge dan air filter jenuh oleh debu halus.',
      repairAction: 'Penggantian kit air filter, oil filter, dan oil separator cartridge.',
      replacedPartsNote: 'Atlas Copco Separator Kit 2901-0566 (1 set), Oli Kompresor Roto-Inject (20L)',
      responseMinutes: 10,
      downtimeMinutes: 95,
      monthKey: prev1.monthKey,
      occurredAtIso: makeIso(prev1.year, prev1.month, 21, 9, 0),
      respondedAtIso: makeIso(prev1.year, prev1.month, 21, 9, 10),
      resolvedAtIso: makeIso(prev1.year, prev1.month, 21, 10, 35),
      hasCostRecord: true,
    },
    {
      id: 'trb_p1_04',
      machineId: 'msn_wld_06',
      machineCode: 'WLD-06',
      machineName: 'Robot Welding Fanuc ArcMate 100iD',
      line: 'Line Welding B',
      title: 'Wire Feeder Tersendat Menyebabkan Porosity Las',
      description: 'Kawat las CO2 sering macet di torch liner sehingga hasil sambungan rangka tidak lolos QC.',
      category: 'Kualitas/Kalibrasi',
      severity: 'sedang',
      shift: 'Shift 1',
      status: 'selesai',
      reportedByName: 'Eko Nugroho (Operator)',
      assignedTechUid: adminUid,
      assignedTechName: 'Hendra Wijaya (Teknisi Senior)',
      rootCause: 'Liner torch aus dan contact tip tersumbat spatter.',
      repairAction: 'Penggantian teflon liner, contact tip 1.2mm, dan penyetelan roller tension.',
      replacedPartsNote: 'Torch Liner 4m (1 pcs), Contact Tip CuCrZr 1.2mm (10 pcs), Nozzle (2 pcs)',
      responseMinutes: 16,
      downtimeMinutes: 70,
      monthKey: prev1.monthKey,
      occurredAtIso: makeIso(prev1.year, prev1.month, 26, 10, 15),
      respondedAtIso: makeIso(prev1.year, prev1.month, 26, 10, 31),
      resolvedAtIso: makeIso(prev1.year, prev1.month, 26, 11, 25),
      hasCostRecord: true,
    },
    // Previous Month 2 reports (2 records for 3-month trend)
    {
      id: 'trb_p2_01',
      machineId: 'msn_cnc_01',
      machineCode: 'CNC-01',
      machineName: 'CNC Milling Center Mazak VCN-530C',
      line: 'Line Machining A',
      title: 'Pompa Coolant Tekanan Tinggi Tidak Menyembur',
      description: 'Aliran coolant ke tool holder melemah drastis sehingga pahat carbide cepat panas.',
      category: 'Mekanik',
      severity: 'tinggi',
      shift: 'Shift 2',
      status: 'selesai',
      reportedByName: 'Budi Santoso (Operator)',
      assignedTechUid: adminUid,
      assignedTechName: 'Hendra Wijaya (Teknisi Senior)',
      rootCause: 'Impeller pompa coolant retak akibat serpihan gram logam masuk saringan.',
      repairAction: 'Penggantian unit pompa coolant centrifugal + pembersihan tangki coolant.',
      replacedPartsNote: 'Coolant Pump Grundfos MTH 2-50 (1 unit), Filter Bag 50 Micron (4 pcs)',
      responseMinutes: 15,
      downtimeMinutes: 160,
      monthKey: prev2.monthKey,
      occurredAtIso: makeIso(prev2.year, prev2.month, 12, 16, 0),
      respondedAtIso: makeIso(prev2.year, prev2.month, 12, 16, 15),
      resolvedAtIso: makeIso(prev2.year, prev2.month, 12, 18, 40),
      hasCostRecord: true,
    },
    {
      id: 'trb_p2_02',
      machineId: 'msn_inj_02',
      machineCode: 'INJ-02',
      machineName: 'Injection Molding Sumitomo 220T',
      line: 'Line Molding B',
      title: 'PLC HMI Layar Sentuh Freeze & Komunikasi Modul I/O Putus',
      description: 'Layar operator tidak merespon input parameter injeksi dan indikator komunikasi berkedip merah.',
      category: 'Sensor/PLC',
      severity: 'kritis',
      shift: 'Shift 1',
      status: 'selesai',
      reportedByName: 'Siti Rahmawati (Operator)',
      assignedTechUid: adminUid,
      assignedTechName: 'Rizal Mahendra (Teknisi Elektrik)',
      rootCause: 'Power supply 24VDC panel kontrol drop tegangan menjadi 19.4V.',
      repairAction: 'Penggantian power supply MeanWell 24V 10A dan verifikasi logika PLC.',
      replacedPartsNote: 'Switching Power Supply MeanWell NDR-240-24 (1 unit)',
      responseMinutes: 11,
      downtimeMinutes: 120,
      monthKey: prev2.monthKey,
      occurredAtIso: makeIso(prev2.year, prev2.month, 23, 8, 45),
      respondedAtIso: makeIso(prev2.year, prev2.month, 23, 8, 56),
      resolvedAtIso: makeIso(prev2.year, prev2.month, 23, 10, 45),
      hasCostRecord: true,
    },
  ];

  try {
    const reportBatch = writeBatch(db);
    let reportWrites = 0;
    for (const r of reports) {
      const ref = doc(db, 'troubleReports', r.id);
      const existingSnap = await getDoc(ref);
      if (!existingSnap.exists()) {
        reportBatch.set(ref, {
          ...r,
          plantId: PLANT_ID,
          reportedByUid: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        reportWrites += 1;
      }
    }
    if (reportWrites > 0) {
      await reportBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'troubleReports');
  }

  // 3. Seed Confidential Repair Costs (Management Only!) + Preventive Maintenance Schedules
  const repairCosts = [
    {
      id: 'trb_cur_04',
      reportId: 'trb_cur_04',
      machineId: 'msn_prs_03',
      machineCode: 'PRS-03',
      machineName: 'Press Hidrolik Aida 150 Ton',
      monthKey: cur.monthKey,
      partsReplaced: 'Hydraulic Seal Kit NOK 150T (1 set), Oli Hidrolik ISO VG 46 (40L)',
      partsQuantity: 2,
      sparePartCost: 4850000,
      technicianFee: 750000,
      externalVendorFee: 0,
      totalCost: 5600000,
      invoiceNumber: 'INV-MT-2026-104',
      notes: 'Suku cadang diambil dari stok gudang teknik + lembur 2 teknisi.',
    },
    {
      id: 'trb_p1_01',
      reportId: 'trb_p1_01',
      machineId: 'msn_cnc_01',
      machineCode: 'CNC-01',
      machineName: 'CNC Milling Center Mazak VCN-530C',
      monthKey: prev1.monthKey,
      partsReplaced: 'Servo Amplifier Module Mitsubishi MR-J4 (1 unit), Grease NLGI-2 (2 tube)',
      partsQuantity: 3,
      sparePartCost: 14200000,
      technicianFee: 900000,
      externalVendorFee: 2500000,
      totalCost: 17600000,
      invoiceNumber: 'INV-MT-2026-089',
      notes: 'Termasuk jasa kalibrasi parameter servo oleh vendor resmi CNC.',
    },
    {
      id: 'trb_p1_02',
      reportId: 'trb_p1_02',
      machineId: 'msn_inj_02',
      machineCode: 'INJ-02',
      machineName: 'Injection Molding Sumitomo 220T',
      monthKey: prev1.monthKey,
      partsReplaced: 'Ceramic Heater Band 220V 2.5kW (2 pcs), Thermocouple Type K (1 pcs)',
      partsQuantity: 3,
      sparePartCost: 1950000,
      technicianFee: 450000,
      externalVendorFee: 0,
      totalCost: 2400000,
      invoiceNumber: 'INV-MT-2026-092',
      notes: 'Perbaikan shift malam oleh tim elektrik internal.',
    },
    {
      id: 'trb_p1_03',
      reportId: 'trb_p1_03',
      machineId: 'msn_cmp_05',
      machineCode: 'CMP-05',
      machineName: 'Kompresor Screw Atlas Copco GA55',
      monthKey: prev1.monthKey,
      partsReplaced: 'Atlas Copco Separator Kit 2901-0566 (1 set), Oli Roto-Inject (20L)',
      partsQuantity: 2,
      sparePartCost: 6100000,
      technicianFee: 400000,
      externalVendorFee: 0,
      totalCost: 6500000,
      invoiceNumber: 'INV-MT-2026-095',
      notes: 'Penggantian komponen original untuk menjaga efisiensi kompresor.',
    },
    {
      id: 'trb_p1_04',
      reportId: 'trb_p1_04',
      machineId: 'msn_wld_06',
      machineCode: 'WLD-06',
      machineName: 'Robot Welding Fanuc ArcMate 100iD',
      monthKey: prev1.monthKey,
      partsReplaced: 'Torch Liner 4m (1 pcs), Contact Tip 1.2mm (10 pcs), Nozzle (2 pcs)',
      partsQuantity: 13,
      sparePartCost: 1180000,
      technicianFee: 300000,
      externalVendorFee: 0,
      totalCost: 1480000,
      invoiceNumber: 'INV-MT-2026-098',
      notes: 'Consumable rutin line welding.',
    },
    {
      id: 'trb_p2_01',
      reportId: 'trb_p2_01',
      machineId: 'msn_cnc_01',
      machineCode: 'CNC-01',
      machineName: 'CNC Milling Center Mazak VCN-530C',
      monthKey: prev2.monthKey,
      partsReplaced: 'Coolant Pump Grundfos MTH 2-50 (1 unit), Filter Bag 50 Micron (4 pcs)',
      partsQuantity: 5,
      sparePartCost: 5400000,
      technicianFee: 500000,
      externalVendorFee: 0,
      totalCost: 5900000,
      invoiceNumber: 'INV-MT-2026-071',
      notes: 'Disarankan jadwal pembersihan gram tangki coolant lebih rutin.',
    },
    {
      id: 'trb_p2_02',
      reportId: 'trb_p2_02',
      machineId: 'msn_inj_02',
      machineCode: 'INJ-02',
      machineName: 'Injection Molding Sumitomo 220T',
      monthKey: prev2.monthKey,
      partsReplaced: 'Switching Power Supply MeanWell NDR-240-24 (1 unit)',
      partsQuantity: 1,
      sparePartCost: 920000,
      technicianFee: 350000,
      externalVendorFee: 0,
      totalCost: 1270000,
      invoiceNumber: 'INV-MT-2026-076',
      notes: 'Penggantian cepat dari stok komponen panel elektrik.',
    },
  ];

  const pmSchedules = [
    {
      id: 'pm_01',
      machineId: 'msn_cnc_01',
      machineCode: 'CNC-01',
      machineName: 'CNC Milling Center Mazak VCN-530C',
      taskTitle: 'Inspeksi Bearing Spindle & Kalibrasi Backlash Axis X/Y/Z',
      checklist: 'Cek getaran spindle dengan vibrometer, bersihkan filter coolant, periksa level oli pelumas guideway.',
      dueDateIso: makeDateOnly(cur.year, cur.month, Math.min(28, now.getDate() + 3)),
      status: 'terjadwal',
      completedByName: '',
      completedAtIso: '',
    },
    {
      id: 'pm_02',
      machineId: 'msn_cmp_05',
      machineCode: 'CMP-05',
      machineName: 'Kompresor Screw Atlas Copco GA55',
      taskTitle: 'Pembersihan Cooler & Cek Auto Drain Kondensat',
      checklist: 'Blowing radiator cooler, cek kebocoran pipa udara utama, catat tekanan & suhu oli.',
      dueDateIso: makeDateOnly(cur.year, cur.month, Math.min(28, now.getDate() + 6)),
      status: 'terjadwal',
      completedByName: '',
      completedAtIso: '',
    },
    {
      id: 'pm_03',
      machineId: 'msn_wld_06',
      machineCode: 'WLD-06',
      machineName: 'Robot Welding Fanuc ArcMate 100iD',
      taskTitle: 'Cek Grease Reducer Axis 1-6 & Kalibrasi TCP Torch',
      checklist: 'Periksa kebocoran grease, uji posisi home zero point, bersihkan nozzle reamer station.',
      dueDateIso: makeDateOnly(cur.year, cur.month, Math.min(28, now.getDate() + 10)),
      status: 'terjadwal',
      completedByName: '',
      completedAtIso: '',
    },
    {
      id: 'pm_04',
      machineId: 'msn_pkg_04',
      machineCode: 'PKG-04',
      machineName: 'Auto Carton Sealer & Conveyor Line 4',
      taskTitle: 'Inspeksi Ketegangan Belt Conveyor & Pembersihan Sensor',
      checklist: 'Bersihkan lensa sensor photoelectric, cek ketegangan V-belt motor penggerak, lumasi rantai.',
      dueDateIso: makeDateOnly(cur.year, cur.month, Math.max(1, now.getDate() - 2)),
      status: 'selesai',
      completedByName: 'Hendra Wijaya (Teknisi Senior)',
      completedAtIso: makeIso(cur.year, cur.month, Math.max(1, now.getDate() - 2), 11, 0),
    },
  ];

  try {
    const safeAdminName = clampText(adminName || 'Manajemen', 100);
    const finPmBatch = writeBatch(db);
    let finPmWrites = 0;
    for (const c of repairCosts) {
      const ref = doc(db, 'repairCosts', c.id);
      const existingSnap = await getDoc(ref);
      if (!existingSnap.exists()) {
        finPmBatch.set(ref, {
          ...c,
          plantId: PLANT_ID,
          recordedByUid: adminUid,
          recordedByName: safeAdminName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        finPmWrites += 1;
      }
    }
    for (const pm of pmSchedules) {
      const ref = doc(db, 'preventiveSchedules', pm.id);
      const existingSnap = await getDoc(ref);
      if (!existingSnap.exists()) {
        finPmBatch.set(ref, {
          ...pm,
          plantId: PLANT_ID,
          createdByUid: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        finPmWrites += 1;
      }
    }
    if (finPmWrites > 0) {
      await finPmBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'repairCosts/preventiveSchedules');
  }
}
