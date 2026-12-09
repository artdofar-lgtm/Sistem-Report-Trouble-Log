import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BarChart3,
  Bell,
  Cog,
  DollarSign,
  History,
  LogOut,
  Menu,
  Plus,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  clampText,
  Machine,
  NavSection,
  PLANT_ID,
  PreventiveSchedule,
  RepairCost,
  ROLE_LABELS,
  ShiftName,
  STATUS_LABELS,
  TroubleReport,
  UserProfile,
  UserRole,
} from './types/cmms';
import { getElapsedMinutesFromIso } from './lib/formatters';
import { seedPlantSampleData } from './lib/seedData';
import { LoginScreen } from './components/LoginScreen';
import { NotificationDashboard } from './components/NotificationDashboard';
import { NewTroublePayload, TroubleReportModal } from './components/TroubleReportModal';
import { RepairResolveModal, ResolveRepairData } from './components/RepairResolveModal';
import { TroubleEditModal } from './components/TroubleEditModal';
import { MachineEditModal } from './components/MachineEditModal';
import { MonthlyPerformanceView } from './components/MonthlyPerformanceView';
import { MachineHistoryView } from './components/MachineHistoryView';
import { ManagementCostView, SaveRepairCostPayload } from './components/ManagementCostView';
import {
  CreateMachinePayload,
  CreatePmPayload,
  MachinesAndPmView,
} from './components/MachinesAndPmView';
import { UserAccessView } from './components/UserAccessView';

interface LiveBanner {
  id: string;
  message: string;
  tone: 'alert' | 'info' | 'success';
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  // Management preview mode so managers can inspect Operator/Technician screens
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Live Firestore collections
  const [machines, setMachines] = useState<Machine[]>([]);
  const [reports, setReports] = useState<TroubleReport[]>([]);
  const [schedules, setSchedules] = useState<PreventiveSchedule[]>([]);
  const [repairCosts, setRepairCosts] = useState<RepairCost[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  // Modals & Cross-view deep links
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [preselectedMachineId, setPreselectedMachineId] = useState<string | undefined>(undefined);
  const [resolvingReport, setResolvingReport] = useState<TroubleReport | null>(null);
  const [editingReport, setEditingReport] = useState<TroubleReport | null>(null);
  const [editingMachine, setEditingMachine] = useState<Machine | null>(null);
  const [pendingCostReportId, setPendingCostReportId] = useState<string | null>(null);
  const [liveBanner, setLiveBanner] = useState<LiveBanner | null>(null);

  // Track previous trouble report state for live notification banners
  const knownReportStatusRef = useRef<Map<string, string> | null>(null);

  const realRole: UserRole = userProfile?.role || 'operator';
  const effectiveRole: UserRole =
    realRole === 'manajemen' && previewRole ? previewRole : realRole;

  const showBanner = useCallback((message: string, tone: LiveBanner['tone']) => {
    const id = `${Date.now()}`;
    setLiveBanner({ id, message, tone });
  }, []);

  useEffect(() => {
    if (!liveBanner) return;
    const t = window.setTimeout(() => setLiveBanner(null), 7000);
    return () => window.clearTimeout(t);
  }, [liveBanner]);

  // 1. Firebase Auth Listener & Profile Initialization
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      if (!user) {
        setUserProfile(null);
        setPreviewRole(null);
        setMachines([]);
        setReports([]);
        setSchedules([]);
        setRepairCosts([]);
        setAllUsers([]);
        knownReportStatusRef.current = null;
        setAuthReady(true);
        return;
      }

      if (!user.emailVerified) {
        setAuthError('Email akun Google Anda belum terverifikasi.');
        setAuthReady(true);
        return;
      }

      try {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);

        if (!snap.exists()) {
          const isAdminBootstrap =
            user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
          const initialRole: UserRole = isAdminBootstrap ? 'manajemen' : 'operator';
          const displayName = clampText(user.displayName || user.email?.split('@')[0] || 'Staf Pabrik', 100);

          await setDoc(userRef, {
            uid: user.uid,
            displayName,
            role: initialRole,
            department: isAdminBootstrap ? 'Manajemen Pabrik' : 'Produksi',
            shift: isAdminBootstrap ? 'Non-Shift' : 'Shift 1',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          // Store isolated PII contact document
          await setDoc(doc(db, 'users', user.uid, 'private', 'contact'), {
            email: clampText(user.email || '', 150),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  // 2. Live Profile Listener
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) return;
    const profilePath = `users/${firebaseUser.uid}`;
    const unsub = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, profilePath)
    );
    return () => unsub();
  }, [authReady, firebaseUser]);

  // 3. Operational Real-Time Listeners (Machines, Trouble Reports, Preventive Schedules)
  useEffect(() => {
    if (!authReady || !firebaseUser || !userProfile) return;
    setDataLoading(true);

    let loadedMachines = false;
    let loadedReports = false;
    const checkDone = () => {
      if (loadedMachines && loadedReports) setDataLoading(false);
    };

    const unsubMachines = onSnapshot(
      query(collection(db, 'machines'), where('plantId', '==', PLANT_ID)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Machine)
          .sort((a, b) => a.code.localeCompare(b.code));
        setMachines(list);
        loadedMachines = true;
        checkDone();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'machines')
    );

    const unsubReports = onSnapshot(
      query(collection(db, 'troubleReports'), where('plantId', '==', PLANT_ID)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as TroubleReport);
        setReports(list);
        loadedReports = true;
        checkDone();

        // Trigger real-time notification banner for new or updated tickets after initial load
        if (knownReportStatusRef.current === null) {
          const initialMap = new Map<string, string>();
          for (const r of list) initialMap.set(r.id, r.status);
          knownReportStatusRef.current = initialMap;
        } else {
          const prevMap = knownReportStatusRef.current;
          for (const r of list) {
            const oldStatus = prevMap.get(r.id);
            if (!oldStatus) {
              showBanner(
                `Notifikasi Trobel Baru: ${r.machineCode} — ${r.title} (${r.reportedByName})`,
                'alert'
              );
            } else if (oldStatus !== r.status) {
              showBanner(
                `Pembaruan Status ${r.machineCode}: ${STATUS_LABELS[r.status]}`,
                r.status === 'selesai' ? 'success' : 'info'
              );
            }
          }
          const nextMap = new Map<string, string>();
          for (const r of list) nextMap.set(r.id, r.status);
          knownReportStatusRef.current = nextMap;
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'troubleReports')
    );

    const unsubSchedules = onSnapshot(
      query(collection(db, 'preventiveSchedules'), where('plantId', '==', PLANT_ID)),
      (snap) => {
        setSchedules(snap.docs.map((d) => d.data() as PreventiveSchedule));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'preventiveSchedules')
    );

    return () => {
      unsubMachines();
      unsubReports();
      unsubSchedules();
    };
  }, [authReady, firebaseUser, userProfile, showBanner]);

  // 4. Confidential Management-Only Listeners (Repair Costs & User Directory)
  useEffect(() => {
    if (!authReady || !firebaseUser || userProfile?.role !== 'manajemen') {
      setRepairCosts([]);
      setAllUsers([]);
      return;
    }

    const unsubCosts = onSnapshot(
      query(collection(db, 'repairCosts'), where('plantId', '==', PLANT_ID)),
      (snap) => {
        setRepairCosts(snap.docs.map((d) => d.data() as RepairCost));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'repairCosts')
    );

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        setAllUsers(
          snap.docs
            .map((d) => d.data() as UserProfile)
            .sort((a, b) => a.displayName.localeCompare(b.displayName))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    return () => {
      unsubCosts();
      unsubUsers();
    };
  }, [authReady, firebaseUser, userProfile?.role]);

  // Enforce navigation bounds when switching role / preview mode
  useEffect(() => {
    if (effectiveRole === 'operator' && ['performance', 'history', 'costs', 'users'].includes(activeNav)) {
      setActiveNav('dashboard');
    }
    if (effectiveRole === 'teknisi' && ['costs', 'users'].includes(activeNav)) {
      setActiveNav('dashboard');
    }
  }, [effectiveRole, activeNav]);

  // Auth Actions
  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? `Gagal masuk dengan Google: ${err.message}`
          : 'Gagal masuk dengan Google.'
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  // Trouble Report Mutations
  const handleCreateTrouble = async (payload: NewTroublePayload) => {
    try {
      await setDoc(doc(db, 'troubleReports', payload.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'machines', payload.machineId), {
        status: 'trobel',
        updatedAt: serverTimestamp(),
      });
      showBanner(`Laporan trobel ${payload.machineCode} berhasil dikirim.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `troubleReports/${payload.id}`);
    }
  };

  const handleUpdateTrouble = async (reportId: string, updatedData: Partial<TroubleReport>) => {
    try {
      await updateDoc(doc(db, 'troubleReports', reportId), {
        ...updatedData,
        updatedAt: serverTimestamp(),
      });
      showBanner('Laporan trobel berhasil diperbarui.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `troubleReports/${reportId}`);
    }
  };

  const handleDeleteTrouble = async (report: TroubleReport) => {
    if (realRole !== 'manajemen') {
      showBanner('Hanya Manajemen yang memiliki izin menghapus laporan trobel.', 'alert');
      return;
    }
    try {
      await deleteDoc(doc(db, 'troubleReports', report.id));
      const otherActive = reports.some(
        (r) => r.machineId === report.machineId && r.id !== report.id && r.status !== 'selesai'
      );
      if (!otherActive) {
        await updateDoc(doc(db, 'machines', report.machineId), {
          status: 'normal',
          updatedAt: serverTimestamp(),
        });
      }
      showBanner(`Laporan trobel ${report.machineCode} berhasil dihapus.`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `troubleReports/${report.id}`);
    }
  };

  const handleClaimTrouble = async (report: TroubleReport) => {
    if (!userProfile) return;
    const nowIso = new Date().toISOString();
    const responseMins =
      report.responseMinutes > 0
        ? report.responseMinutes
        : getElapsedMinutesFromIso(report.occurredAtIso);

    try {
      await updateDoc(doc(db, 'troubleReports', report.id), {
        status: 'ditangani',
        assignedTechUid: userProfile.uid,
        assignedTechName: clampText(userProfile.displayName, 100),
        respondedAtIso: report.respondedAtIso || nowIso,
        responseMinutes: responseMins,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'machines', report.machineId), {
        status: 'perbaikan',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `troubleReports/${report.id}`);
    }
  };

  const handleMarkWaitingPart = async (report: TroubleReport) => {
    try {
      await updateDoc(doc(db, 'troubleReports', report.id), {
        status: 'menunggu_part',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `troubleReports/${report.id}`);
    }
  };

  const handleResolveTrouble = async (report: TroubleReport, data: ResolveRepairData) => {
    if (!userProfile) return;
    const nowIso = new Date().toISOString();
    const responseMins =
      report.responseMinutes > 0
        ? report.responseMinutes
        : getElapsedMinutesFromIso(report.occurredAtIso);

    const existingCost = repairCosts.find((c) => c.reportId === report.id);
    const shouldCreateCost = data.includeCostRecord && !existingCost && !report.hasCostRecord;
    const shouldUpdateCost =
      data.includeCostRecord && Boolean(existingCost) && realRole === 'manajemen';
    const finalHasCostRecord = report.hasCostRecord || shouldCreateCost || shouldUpdateCost;

    try {
      const batch = writeBatch(db);

      batch.update(doc(db, 'troubleReports', report.id), {
        status: 'selesai',
        assignedTechUid: report.assignedTechUid || userProfile.uid,
        assignedTechName: report.assignedTechName || clampText(userProfile.displayName, 100),
        respondedAtIso: report.respondedAtIso || nowIso,
        responseMinutes: responseMins,
        rootCause: data.rootCause,
        repairAction: data.repairAction,
        replacedPartsNote: data.replacedPartsNote,
        resolvedAtIso: nowIso,
        downtimeMinutes: data.downtimeMinutes,
        hasCostRecord: finalHasCostRecord,
        updatedAt: serverTimestamp(),
      });

      const totalCost = data.sparePartCost + data.technicianFee + data.externalVendorFee;

      if (shouldCreateCost) {
        batch.set(doc(db, 'repairCosts', report.id), {
          id: report.id,
          plantId: PLANT_ID,
          reportId: report.id,
          machineId: report.machineId,
          machineCode: clampText(report.machineCode, 32),
          machineName: clampText(report.machineName, 120),
          monthKey: report.monthKey,
          partsReplaced: data.partsReplaced,
          partsQuantity: data.partsQuantity,
          sparePartCost: data.sparePartCost,
          technicianFee: data.technicianFee,
          externalVendorFee: data.externalVendorFee,
          totalCost,
          invoiceNumber: data.invoiceNumber,
          notes: data.costNotes,
          recordedByUid: userProfile.uid,
          recordedByName: clampText(userProfile.displayName, 100),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (shouldUpdateCost) {
        batch.update(doc(db, 'repairCosts', report.id), {
          partsReplaced: data.partsReplaced,
          partsQuantity: data.partsQuantity,
          sparePartCost: data.sparePartCost,
          technicianFee: data.technicianFee,
          externalVendorFee: data.externalVendorFee,
          totalCost,
          invoiceNumber: data.invoiceNumber,
          notes: data.costNotes,
          recordedByName: clampText(userProfile.displayName, 100),
          updatedAt: serverTimestamp(),
        });
      }

      const otherOpenForMachine = reports.some(
        (r) => r.machineId === report.machineId && r.id !== report.id && r.status !== 'selesai'
      );
      if (!otherOpenForMachine) {
        batch.update(doc(db, 'machines', report.machineId), {
          status: 'normal',
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();

      showBanner(
        data.includeCostRecord
          ? `Perbaikan ${report.machineCode} selesai & data sparepart/biaya tersimpan ke History Servis.`
          : `Perbaikan ${report.machineCode} berhasil diselesaikan dan masuk ke History Servis.`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `troubleReports/${report.id}`);
    }
  };

  // Confidential Management Cost Mutations
  const handleSaveRepairCost = async (payload: SaveRepairCostPayload, isEdit: boolean) => {
    try {
      if (isEdit) {
        await updateDoc(doc(db, 'repairCosts', payload.id), {
          partsReplaced: payload.partsReplaced,
          partsQuantity: payload.partsQuantity,
          sparePartCost: payload.sparePartCost,
          technicianFee: payload.technicianFee,
          externalVendorFee: payload.externalVendorFee,
          totalCost: payload.totalCost,
          invoiceNumber: payload.invoiceNumber,
          notes: payload.notes,
          recordedByName: payload.recordedByName,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'repairCosts', payload.id), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'troubleReports', payload.reportId), {
          hasCostRecord: true,
          updatedAt: serverTimestamp(),
        });
      }
      showBanner(`Biaya perbaikan ${payload.machineCode} berhasil disimpan ke Buku Besar Manajemen.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `repairCosts/${payload.id}`);
    }
  };

  const handleDeleteRepairCost = async (cost: RepairCost) => {
    try {
      await deleteDoc(doc(db, 'repairCosts', cost.id));
      await updateDoc(doc(db, 'troubleReports', cost.reportId), {
        hasCostRecord: false,
        updatedAt: serverTimestamp(),
      });
      showBanner(`Catatan biaya ${cost.machineCode} dihapus dari buku besar.`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `repairCosts/${cost.id}`);
    }
  };

  // Machine & PM Mutations
  const handleCreateMachine = async (payload: CreateMachinePayload) => {
    try {
      await setDoc(doc(db, 'machines', payload.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showBanner(`Mesin ${payload.code} berhasil ditambahkan ke Master Data.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `machines/${payload.id}`);
    }
  };

  const handleUpdateMachine = async (machineId: string, updatedData: Partial<Machine>) => {
    try {
      await updateDoc(doc(db, 'machines', machineId), {
        ...updatedData,
        updatedAt: serverTimestamp(),
      });
      showBanner('Data mesin berhasil diperbarui.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `machines/${machineId}`);
    }
  };

  const handleDeleteMachine = async (machine: Machine) => {
    try {
      await deleteDoc(doc(db, 'machines', machine.id));
      showBanner(`Mesin ${machine.code} dihapus dari daftar aset.`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `machines/${machine.id}`);
    }
  };

  const handleCreatePm = async (payload: CreatePmPayload) => {
    try {
      await setDoc(doc(db, 'preventiveSchedules', payload.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showBanner(`Jadwal PM untuk ${payload.machineCode} telah dibuat.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `preventiveSchedules/${payload.id}`);
    }
  };

  const handleCompletePm = async (schedule: PreventiveSchedule) => {
    if (!userProfile) return;
    const nowIso = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'preventiveSchedules', schedule.id), {
        status: 'selesai',
        completedByName: clampText(userProfile.displayName, 100),
        completedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'machines', schedule.machineId), {
        lastMaintenanceDate: nowIso.slice(0, 10),
        updatedAt: serverTimestamp(),
      });
      showBanner(`Preventive Maintenance ${schedule.machineCode} selesai dicatat.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `preventiveSchedules/${schedule.id}`);
    }
  };

  const handleDeletePm = async (schedule: PreventiveSchedule) => {
    try {
      await deleteDoc(doc(db, 'preventiveSchedules', schedule.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `preventiveSchedules/${schedule.id}`);
    }
  };

  // User Role Mutation (Management Only)
  const handleUpdateUserRole = async (
    targetUser: UserProfile,
    role: UserRole,
    department: string,
    shift: ShiftName
  ) => {
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        role,
        department: clampText(department || 'Produksi', 80),
        shift,
        updatedAt: serverTimestamp(),
      });
      showBanner(`Hak akses ${targetUser.displayName} diperbarui.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
    }
  };

  // Management Sample Data Seeder
  const handleSeedSampleData = async () => {
    if (!userProfile) return;
    setSeeding(true);
    try {
      await seedPlantSampleData(userProfile.uid, userProfile.displayName);
      showBanner('Data simulasi pabrik berhasil dimuat ke database real-time.', 'success');
    } finally {
      setSeeding(false);
    }
  };

  const openReportModalFor = (machineId?: string) => {
    setPreselectedMachineId(machineId);
    setReportModalOpen(true);
  };

  const activeTroubleCount = useMemo(
    () => reports.filter((r) => r.status !== 'selesai').length,
    [reports]
  );

  const pendingCostCount = useMemo(
    () => reports.filter((r) => r.status === 'selesai' && !r.hasCostRecord).length,
    [reports]
  );

  const navItems = useMemo(() => {
    const items: {
      id: NavSection;
      label: string;
      icon: typeof Bell;
      count?: number;
      restricted?: boolean;
    }[] = [
      {
        id: 'dashboard',
        label: 'Dasbor Notifikasi',
        icon: Bell,
        count: activeTroubleCount,
      },
    ];

    if (effectiveRole === 'teknisi' || effectiveRole === 'manajemen') {
      items.push({
        id: 'performance',
        label: 'Performa Bulanan',
        icon: BarChart3,
      });
      items.push({
        id: 'history',
        label: 'History Servis Mesin',
        icon: History,
      });
    }

    if (effectiveRole === 'manajemen' && realRole === 'manajemen') {
      items.push({
        id: 'costs',
        label: 'Biaya & Suku Cadang',
        icon: DollarSign,
        count: pendingCostCount,
        restricted: true,
      });
    }

    items.push({
      id: 'machines',
      label: 'Mesin & Jadwal PM',
      icon: Cog,
    });

    if (effectiveRole === 'manajemen' && realRole === 'manajemen') {
      items.push({
        id: 'users',
        label: 'Pengguna & Akses',
        icon: Users,
        restricted: true,
      });
    }

    return items;
  }, [effectiveRole, realRole, activeTroubleCount, pendingCostCount]);

  const currentNavLabel =
    navItems.find((item) => item.id === activeNav)?.label || 'Dasbor Notifikasi';

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600 font-medium">Memuat sistem Report &amp; Trouble Log...</div>
      </div>
    );
  }

  if (!firebaseUser || !userProfile) {
    return <LoginScreen onSignIn={handleSignIn} authError={authError} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-slate-900 text-slate-200 border-r border-slate-800">
        <div className="h-16 px-6 flex items-center border-b border-slate-800">
          <span className="text-base font-bold tracking-tight text-white whitespace-nowrap">
            Report &amp; Trouble Log
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Menu utama">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0 text-slate-400" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className="font-mono tabular-nums text-xs text-slate-300 shrink-0">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-white truncate">
              {userProfile.displayName}
            </p>
            <p className="text-xs text-slate-400 truncate">
              {ROLE_LABELS[realRole]} · {userProfile.shift}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 bg-slate-800/80 rounded-md hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar Akun
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] bg-slate-900 text-slate-200 flex flex-col h-full z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
              <span className="text-base font-bold tracking-tight text-white whitespace-nowrap">Report &amp; Trouble Log</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-400 hover:text-white"
                aria-label="Tutup navigasi"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-md ${
                      isActive ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 text-slate-400" />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && item.count > 0 && (
                      <span className="font-mono tabular-nums text-xs text-slate-300">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800 space-y-3">
              <div>
                <p className="text-sm font-semibold text-white truncate">{userProfile.displayName}</p>
                <p className="text-xs text-slate-400">{ROLE_LABELS[realRole]}</p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 bg-slate-800 rounded-md"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar Akun
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb Left — Single Primary CTA Right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                Plant Utama
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">{currentNavLabel}</h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openReportModalFor()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Lapor Trobel
          </button>
        </header>

        {/* Workspace Toolbar: Role Context & Management View Switcher */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="text-slate-600">
            Mode Akses Aktif:{' '}
            <strong className="font-semibold text-slate-900">
              {ROLE_LABELS[effectiveRole]}
            </strong>
            {previewRole && previewRole !== realRole && (
              <span className="text-amber-700 ml-2">
                (Pratinjau tampilan terbatas — menu biaya manajemen disembunyikan)
              </span>
            )}
          </div>

          {realRole === 'manajemen' && (
            <div className="flex items-center gap-2">
              <span className="text-slate-500 whitespace-nowrap">Simulasi Tampilan:</span>
              <div className="flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-md">
                {(['manajemen', 'teknisi', 'operator'] as UserRole[]).map((roleOption) => {
                  const isSelected = effectiveRole === roleOption;
                  return (
                    <button
                      key={roleOption}
                      type="button"
                      onClick={() =>
                        setPreviewRole(roleOption === 'manajemen' ? null : roleOption)
                      }
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                        isSelected
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {roleOption === 'manajemen'
                        ? 'Manajemen'
                        : roleOption === 'teknisi'
                        ? 'Teknisi'
                        : 'Operator'}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Live Real-Time Event Notification Banner */}
        {liveBanner && (
          <div className="px-4 sm:px-6 lg:px-8 pt-4">
            <div
              className={`px-4 py-3 rounded-md border flex items-center justify-between gap-3 text-xs font-medium ${
                liveBanner.tone === 'alert'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : liveBanner.tone === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-blue-50 border-blue-200 text-blue-900'
              }`}
            >
              <span>{liveBanner.message}</span>
              <button
                type="button"
                onClick={() => setLiveBanner(null)}
                className="p-1 opacity-70 hover:opacity-100"
                aria-label="Tutup notifikasi"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeNav === 'dashboard' && (
            <NotificationDashboard
              reports={reports}
              machines={machines}
              effectiveRole={effectiveRole}
              realRole={realRole}
              currentUserUid={userProfile.uid}
              loading={dataLoading}
              seeding={seeding}
              onOpenReportModal={openReportModalFor}
              onEditReport={(r) => setEditingReport(r)}
              onDeleteReport={handleDeleteTrouble}
              onClaimTrouble={handleClaimTrouble}
              onMarkWaitingPart={handleMarkWaitingPart}
              onOpenResolveModal={(r) => setResolvingReport(r)}
              onSeedSampleData={handleSeedSampleData}
              onNavigateToCosts={(reportId) => {
                setPendingCostReportId(reportId);
                setActiveNav('costs');
              }}
            />
          )}

          {activeNav === 'performance' &&
            (effectiveRole === 'teknisi' || effectiveRole === 'manajemen') && (
              <MonthlyPerformanceView reports={reports} machines={machines} />
            )}

          {activeNav === 'history' &&
            (effectiveRole === 'teknisi' || effectiveRole === 'manajemen') && (
              <MachineHistoryView
                machines={machines}
                reports={reports}
                repairCosts={repairCosts}
                schedules={schedules}
                effectiveRole={effectiveRole}
                realRole={realRole}
                onEditReport={(r) => setEditingReport(r)}
                onQuickReport={openReportModalFor}
                onNavigateToCosts={(reportId) => {
                  setPendingCostReportId(reportId);
                  setActiveNav('costs');
                }}
              />
            )}

          {activeNav === 'costs' &&
            effectiveRole === 'manajemen' &&
            realRole === 'manajemen' && (
              <ManagementCostView
                reports={reports}
                repairCosts={repairCosts}
                userProfile={userProfile}
                initialReportIdToRecord={pendingCostReportId}
                onClearInitialReportId={() => setPendingCostReportId(null)}
                onSaveCost={handleSaveRepairCost}
                onDeleteCost={handleDeleteRepairCost}
              />
            )}

          {activeNav === 'machines' && (
            <MachinesAndPmView
              machines={machines}
              schedules={schedules}
              effectiveRole={effectiveRole}
              realRole={realRole}
              userProfile={userProfile}
              onCreateMachine={handleCreateMachine}
              onEditMachine={(m) => setEditingMachine(m)}
              onDeleteMachine={handleDeleteMachine}
              onCreatePm={handleCreatePm}
              onCompletePm={handleCompletePm}
              onDeletePm={handleDeletePm}
              onQuickReport={openReportModalFor}
            />
          )}

          {activeNav === 'users' &&
            effectiveRole === 'manajemen' &&
            realRole === 'manajemen' && (
              <UserAccessView
                users={allUsers}
                currentUid={userProfile.uid}
                onUpdateUserRole={handleUpdateUserRole}
              />
            )}
        </main>
      </div>

      {/* Global Modals */}
      <TroubleReportModal
        isOpen={reportModalOpen}
        onClose={() => {
          setReportModalOpen(false);
          setPreselectedMachineId(undefined);
        }}
        machines={machines}
        userProfile={userProfile}
        preselectedMachineId={preselectedMachineId}
        onSubmit={handleCreateTrouble}
      />

      <RepairResolveModal
        report={resolvingReport}
        onClose={() => setResolvingReport(null)}
        onConfirmResolve={handleResolveTrouble}
      />

      <TroubleEditModal
        report={editingReport}
        effectiveRole={effectiveRole}
        realRole={realRole}
        onClose={() => setEditingReport(null)}
        onUpdate={handleUpdateTrouble}
      />

      <MachineEditModal
        machine={editingMachine}
        onClose={() => setEditingMachine(null)}
        onUpdate={handleUpdateMachine}
      />
    </div>
  );
}
