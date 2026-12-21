'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Database,
  Download,
  Eye,
  Loader2,
  Lock,
  QrCode,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '@/lib/firebase';
import { handleFirestoreError, OperationType } from '@/lib/firestore-errors';
import {
  DISCIPLINARY_LABELS,
  RIDE_STATUS_LABELS,
  VERIFICATION_LABELS,
  type DisciplinaryStatus,
  type DriverPrivate,
  type DriverPublic,
  type RideRecord,
  type VerificationStatus,
} from '@/lib/types';
import { daysUntilExpiry, formatCOP, formatShortDate } from '@/lib/validation';
import {
  downloadDriverRegistrationPDF,
  downloadFleetReportPDF,
  downloadRevenueReportPDF,
  downloadRideTicketPDF,
} from '@/lib/pdf-reports';
import { seedSampleFleet } from '@/lib/seed-data';
import dynamic from 'next/dynamic';
import { useFirebaseAuth } from './FirebaseProvider';

const LiveTrackingMap = dynamic(() => import('./LiveTrackingMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[420px] w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-xs text-slate-500">
      Cargando mapa...
    </div>
  ),
});

interface AdminDashboardProps {
  onOpenCredentials: (driver: DriverPublic) => void;
}

type AdminTab = 'analytics' | 'tracking' | 'drivers' | 'rides';

const STATUS_COLORS: Record<VerificationStatus, string> = {
  verificado: '#16A34A',
  pendiente: '#D97706',
  vencido: '#DC2626',
  suspendido: '#475569',
};

export default function AdminDashboard({ onOpenCredentials }: AdminDashboardProps) {
  const { user, authReady, isAdmin, signingIn, authError, signIn } = useFirebaseAuth();

  const [tab, setTab] = useState<AdminTab>('analytics');
  const [drivers, setDrivers] = useState<DriverPublic[]>([]);
  const [rides, setRides] = useState<RideRecord[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [driverSearch, setDriverSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | VerificationStatus>('all');

  // Private PII modal
  const [dossierDriver, setDossierDriver] = useState<DriverPublic | null>(null);
  const [dossierPrivate, setDossierPrivate] = useState<DriverPrivate | null>(null);
  const [loadingDossier, setLoadingDossier] = useState(false);

  useEffect(() => {
    if (!authReady || !isAdmin) return;

    const driversQ = query(
      collection(db, 'drivers'),
      where('verificationStatus', 'in', ['verificado', 'pendiente', 'vencido', 'suspendido']),
      limit(100)
    );
    const ridesQ = query(collection(db, 'rides'), limit(100));

    const unsubDrivers = onSnapshot(
      driversQ,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DriverPublic, 'id'>),
        }));
        setDrivers(list);
        setLoadingData(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'drivers');
      }
    );

    const unsubRides = onSnapshot(
      ridesQ,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RideRecord, 'id'>),
        }));
        list.sort((a, b) => {
          const ta = a.status === 'en_curso' ? 1 : 0;
          const tb = b.status === 'en_curso' ? 1 : 0;
          if (ta !== tb) return tb - ta;
          return b.ticketCode.localeCompare(a.ticketCode);
        });
        setRides(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'rides');
      }
    );

    return () => {
      unsubDrivers();
      unsubRides();
    };
  }, [authReady, isAdmin]);

  const kpis = useMemo(() => {
    const verified = drivers.filter((d) => d.verificationStatus === 'verificado').length;
    const activeRides = rides.filter((r) => r.status === 'en_curso').length;
    const completedRides = rides.filter((r) => r.status === 'finalizado');
    const totalRevenue = completedRides.reduce((acc, r) => acc + (r.fareAmount || 0), 0);
    const activeEstimate = rides
      .filter((r) => r.status === 'en_curso')
      .reduce((acc, r) => acc + (r.fareAmount || 0), 0);

    const ratedRides = rides.filter((r) => (r.rating || 0) > 0);
    const avgRating = ratedRides.length
      ? ratedRides.reduce((acc, r) => acc + (r.rating || 0), 0) / ratedRides.length
      : drivers.filter((d) => d.totalRatings > 0).length
        ? drivers
            .filter((d) => d.totalRatings > 0)
            .reduce((acc, d) => acc + d.avgRating, 0) /
          drivers.filter((d) => d.totalRatings > 0).length
        : 0;

    const expiringAlerts = drivers.filter((d) => {
      const dates = [
        d.licenseExpiry,
        d.soatExpiry,
        d.rtmExpiry,
        d.operationCardExpiry,
        d.insuranceExpiry,
      ];
      return dates.some((dt) => daysUntilExpiry(dt) <= 30);
    }).length;

    return {
      verified,
      activeRides,
      totalRevenue,
      activeEstimate,
      avgRating,
      expiringAlerts,
    };
  }, [drivers, rides]);

  const revenueByDriverData = useMemo(() => {
    const map = new Map<string, { plate: string; ingresos: number; viajes: number }>();
    rides.forEach((r) => {
      if (r.status === 'cancelado') return;
      const cur = map.get(r.driverPlate) || { plate: r.driverPlate, ingresos: 0, viajes: 0 };
      cur.ingresos += r.fareAmount || 0;
      cur.viajes += 1;
      map.set(r.driverPlate, cur);
    });
    return Array.from(map.values()).slice(0, 8);
  }, [rides]);

  const statusChartData = useMemo(() => {
    const counts: Record<VerificationStatus, number> = {
      verificado: 0,
      pendiente: 0,
      vencido: 0,
      suspendido: 0,
    };
    drivers.forEach((d) => {
      counts[d.verificationStatus] = (counts[d.verificationStatus] || 0) + 1;
    });
    return (Object.keys(counts) as VerificationStatus[]).map((k) => ({
      name: VERIFICATION_LABELS[k],
      key: k,
      total: counts[k],
    }));
  }, [drivers]);

  const filteredDrivers = useMemo(() => {
    return drivers.filter((d) => {
      if (statusFilter !== 'all' && d.verificationStatus !== statusFilter) return false;
      const q = driverSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        d.fullName.toLowerCase().includes(q) ||
        d.plate.toLowerCase().includes(q) ||
        d.driverCode.toLowerCase().includes(q) ||
        d.internalNumber.toLowerCase().includes(q)
      );
    });
  }, [drivers, driverSearch, statusFilter]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedSampleFleet();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'drivers');
    } finally {
      setSeeding(false);
    }
  };

  const handleUpdateDriverStatus = async (
    driverId: string,
    verificationStatus: VerificationStatus
  ) => {
    try {
      await updateDoc(doc(db, 'drivers', driverId), {
        verificationStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `drivers/${driverId}`);
    }
  };

  const handleUpdateDisciplinary = async (
    driverId: string,
    disciplinaryStatus: DisciplinaryStatus
  ) => {
    try {
      await updateDoc(doc(db, 'drivers', driverId), {
        disciplinaryStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `drivers/${driverId}`);
    }
  };

  const handleOpenDossier = async (driver: DriverPublic) => {
    setDossierDriver(driver);
    setDossierPrivate(null);
    setLoadingDossier(true);
    try {
      const snap = await getDoc(doc(db, 'drivers', driver.id, 'private', 'dossier'));
      if (snap.exists()) {
        setDossierPrivate(snap.data() as DriverPrivate);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `drivers/${driver.id}/private/dossier`);
    } finally {
      setLoadingDossier(false);
    }
  };

  const handleDeleteDriver = async (driverId: string) => {
    try {
      await deleteDoc(doc(db, 'drivers', driverId, 'private', 'dossier'));
      await deleteDoc(doc(db, 'drivers', driverId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `drivers/${driverId}`);
    }
  };

  const handleFinishRideAdmin = async (rideId: string) => {
    try {
      await updateDoc(doc(db, 'rides', rideId), {
        status: 'finalizado',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
    }
  };

  // Auth Gate
  if (!authReady) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-amber-600" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-xl border border-slate-200 bg-white p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-slate-900 text-amber-400">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            Acceso administrativo protegido
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {user
              ? `La cuenta ${user.email} no tiene permisos de administrador. Inicia sesión con una cuenta autorizada de TOLITECNO.`
              : 'Inicia sesión con tu cuenta autorizada de Google para gestionar conductores, ver expedientes privados, monitorear viajes activos y exportar reportes de ingresos en PDF.'}
          </p>
          {authError && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              {authError}
            </p>
          )}
          <button
            type="button"
            onClick={() => void signIn()}
            disabled={signingIn}
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-6 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {signingIn ? 'Ingresando...' : 'Iniciar sesión con Google'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header & PDF Actions */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold text-amber-700">
            Panel de control TOLITECNO · {user.email}
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">
            Analítica, seguimiento y gestión de flota
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {drivers.length === 0 && !loadingData && (
            <button
              type="button"
              onClick={() => void handleSeed()}
              disabled={seeding}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap"
            >
              <Database className="h-3.5 w-3.5" />
              {seeding ? 'Cargando...' : 'Cargar flota de ejemplo'}
            </button>
          )}
          <button
            type="button"
            onClick={() => downloadFleetReportPDF(drivers)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Reporte flota PDF
          </button>
          <button
            type="button"
            onClick={() => downloadRevenueReportPDF(rides)}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Reporte ingresos PDF
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Conductores verificados</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
            {kpis.verified}
            <span className="ml-1 text-sm font-normal text-slate-400">/{drivers.length}</span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Viajes activos</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-amber-600 tabular-nums">
            {kpis.activeRides}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Ingresos finalizados</p>
          <p className="mt-1 font-mono text-xl font-extrabold text-slate-900 tabular-nums">
            {formatCOP(kpis.totalRevenue)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Calificación promedio</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
            {kpis.avgRating > 0 ? kpis.avgRating.toFixed(1) : '—'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 col-span-2 lg:col-span-1">
          <p className="text-xs font-medium text-slate-500">Alertas documentos</p>
          <p
            className={`mt-1 font-mono text-2xl font-extrabold tabular-nums ${
              kpis.expiringAlerts > 0 ? 'text-red-600' : 'text-emerald-600'
            }`}
          >
            {kpis.expiringAlerts}
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="mt-6 flex overflow-x-auto pb-1">
        <div className="inline-flex rounded-lg bg-slate-200/70 p-1">
          {[
            { id: 'analytics', label: 'Analítica e ingresos' },
            { id: 'tracking', label: `Seguimiento en vivo (${kpis.activeRides})` },
            { id: 'drivers', label: `Conductores (${drivers.length})` },
            { id: 'rides', label: `Viajes (${rides.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as AdminTab)}
              className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      {loadingData ? (
        <div className="mt-8 flex items-center justify-center rounded-xl border border-slate-200 bg-white py-20">
          <Loader2 className="h-6 w-6 animate-spin text-amber-600" />
        </div>
      ) : (
        <>
          {tab === 'analytics' && (
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Ingresos por vehículo</h2>
                    <p className="text-xs text-slate-500">
                      Suma de tarifas registradas (activas y finalizadas) en COP
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                    En curso: {formatCOP(kpis.activeEstimate)}
                  </span>
                </div>
                <div className="mt-5 h-72 w-full">
                  {revenueByDriverData.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-sm text-slate-400">
                      No hay viajes registrados todavía.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={revenueByDriverData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="plate" tick={{ fontSize: 12, fill: '#475569' }} />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#475569' }}
                          tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                        />
                        <Tooltip
                          formatter={(val) => [formatCOP(Number(val)), 'Ingresos']}
                        />
                        <Bar dataKey="ingresos" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
                <h2 className="text-base font-bold text-slate-900">Estado de la flota</h2>
                <p className="text-xs text-slate-500">
                  Distribución por verificación de documentos y antecedentes
                </p>
                <div className="mt-5 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={statusChartData} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={90}
                        tick={{ fontSize: 12, fill: '#334155' }}
                      />
                      <Tooltip />
                      <Bar dataKey="total" radius={[0, 6, 6, 0]}>
                        {statusChartData.map((entry) => (
                          <Cell key={entry.key} fill={STATUS_COLORS[entry.key]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {tab === 'tracking' && (
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <LiveTrackingMap rides={rides} />
                <p className="mt-2 text-xs text-slate-500">
                  Los marcadores amarillos indican viajes activos en curso. Haz clic en cualquier
                  pin para ver conductor, placa, destino y tarifa.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
                <h2 className="text-sm font-bold text-slate-900">Servicios en tiempo real</h2>
                <div className="mt-4 max-h-[380px] space-y-3 overflow-y-auto pr-1">
                  {rides.length === 0 ? (
                    <p className="text-xs text-slate-500">No hay servicios activos.</p>
                  ) : (
                    rides.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-lg border border-slate-200 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-slate-900">
                            {r.driverPlate} · {r.ticketCode}
                          </span>
                          <span
                            className={`font-semibold ${
                              r.status === 'en_curso'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {RIDE_STATUS_LABELS[r.status]}
                          </span>
                        </div>
                        <p className="mt-1 font-medium text-slate-700">{r.driverName}</p>
                        <p className="text-slate-500">
                          {r.pickupLabel} → {r.destinationLabel}
                        </p>
                        <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-slate-600 tabular-nums">
                          <span>{r.departureTimeLabel}</span>
                          <span className="font-bold text-slate-900">
                            {formatCOP(r.fareAmount)}
                          </span>
                        </div>
                        {r.status === 'en_curso' && (
                          <button
                            type="button"
                            onClick={() => void handleFinishRideAdmin(r.id)}
                            className="mt-2 w-full rounded border border-slate-300 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                          >
                            Marcar como finalizado
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'drivers' && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative w-full sm:max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={driverSearch}
                    onChange={(e) => setDriverSearch(e.target.value)}
                    placeholder="Buscar conductor, placa o código..."
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | VerificationStatus)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                >
                  <option value="all">Todos los estados</option>
                  <option value="verificado">Verificados</option>
                  <option value="pendiente">Pendientes</option>
                  <option value="vencido">Vencidos</option>
                  <option value="suspendido">Suspendidos</option>
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Conductor / Placa</th>
                      <th className="px-4 py-3 font-semibold">Estado</th>
                      <th className="px-4 py-3 font-semibold">Antecedentes</th>
                      <th className="px-4 py-3 font-semibold">SOAT / Licencia</th>
                      <th className="px-4 py-3 font-semibold text-right">Calif.</th>
                      <th className="px-4 py-3 font-semibold text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDrivers.map((d) => {
                      const hasWarning = [
                        d.licenseExpiry,
                        d.soatExpiry,
                        d.rtmExpiry,
                        d.operationCardExpiry,
                        d.insuranceExpiry,
                      ].some((dt) => daysUntilExpiry(dt) <= 30);

                      return (
                        <tr key={d.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{d.fullName}</p>
                            <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                              {d.plate} · #{d.internalNumber} · {d.driverCode}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={d.verificationStatus}
                              onChange={(e) =>
                                void handleUpdateDriverStatus(
                                  d.id,
                                  e.target.value as VerificationStatus
                                )
                              }
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-900"
                            >
                              <option value="verificado">Verificado</option>
                              <option value="pendiente">Pendiente</option>
                              <option value="vencido">Vencido</option>
                              <option value="suspendido">Suspendido</option>
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={d.disciplinaryStatus}
                              onChange={(e) =>
                                void handleUpdateDisciplinary(
                                  d.id,
                                  e.target.value as DisciplinaryStatus
                                )
                              }
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800"
                            >
                              <option value="sin_antecedentes">Sin antecedentes</option>
                              <option value="amonestacion_leve">Amonestación leve</option>
                              <option value="en_investigacion">En investigación</option>
                              <option value="sancionado">Sancionado</option>
                            </select>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] tabular-nums">
                            <div className="flex items-center gap-1.5">
                              {hasWarning && (
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                              )}
                              <div>
                                <p>{formatShortDate(d.soatExpiry)}</p>
                                <p className="text-slate-400">
                                  {formatShortDate(d.licenseExpiry)}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                            {d.totalRatings > 0 ? d.avgRating.toFixed(1) : '—'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleOpenDossier(d)}
                                title="Ver expediente privado"
                                className="rounded p-1.5 text-slate-600 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenCredentials(d)}
                                title="Carnet, QR y calcomanía"
                                className="rounded p-1.5 text-slate-600 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                              >
                                <QrCode className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void downloadDriverRegistrationPDF(d)}
                                title="Descargar ficha PDF"
                                className="rounded p-1.5 text-slate-600 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                              >
                                <Download className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteDriver(d.id)}
                                title="Eliminar conductor"
                                className="rounded p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredDrivers.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                          No hay conductores que coincidan con el filtro.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'rides' && (
            <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Ticket</th>
                    <th className="px-4 py-3 font-semibold">Conductor / Placa</th>
                    <th className="px-4 py-3 font-semibold">Origen / Destino</th>
                    <th className="px-4 py-3 font-semibold">Salida</th>
                    <th className="px-4 py-3 font-semibold">Estado</th>
                    <th className="px-4 py-3 font-semibold text-right">Tarifa</th>
                    <th className="px-4 py-3 font-semibold text-right">Calif.</th>
                    <th className="px-4 py-3 font-semibold text-right">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rides.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">
                        {r.ticketCode}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{r.driverName}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {r.driverPlate} · #{r.internalNumber}
                        </p>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="truncate text-slate-800">{r.pickupLabel}</p>
                        <p className="truncate text-slate-500">→ {r.destinationLabel}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] tabular-nums">
                        {r.departureTimeLabel}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        <span
                          className={
                            r.status === 'en_curso'
                              ? 'text-amber-700'
                              : r.status === 'finalizado'
                                ? 'text-emerald-700'
                                : 'text-slate-500'
                          }
                        >
                          {RIDE_STATUS_LABELS[r.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                        {formatCOP(r.fareAmount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {r.rating ? `${r.rating}/5` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void downloadRideTicketPDF(r)}
                          className="rounded p-1.5 text-slate-600 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                          title="Descargar ticket PDF"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {rides.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                        Aún no se han registrado viajes.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Private Dossier Modal */}
      {dossierDriver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold text-amber-700">Expediente privado (Admin)</p>
                <h2 className="mt-0.5 text-xl font-bold text-slate-900">
                  {dossierDriver.fullName}
                </h2>
                <p className="font-mono text-xs text-slate-500">
                  {dossierDriver.plate} · {dossierDriver.driverCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDossierDriver(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingDossier ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-amber-600" />
              </div>
            ) : dossierPrivate ? (
              <div className="mt-5 space-y-5 text-sm">
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-slate-500">Cédula</dt>
                    <dd className="font-mono font-semibold text-slate-900">
                      {dossierPrivate.documentId}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Teléfono / WhatsApp</dt>
                    <dd className="font-mono font-semibold text-slate-900">
                      {dossierPrivate.phone}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Correo</dt>
                    <dd className="font-medium text-slate-900">{dossierPrivate.email}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Dirección</dt>
                    <dd className="font-medium text-slate-900">{dossierPrivate.address}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Licencia ({dossierPrivate.licenseCategory})</dt>
                    <dd className="font-mono text-slate-900">{dossierPrivate.licenseNumber}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Póliza SOAT</dt>
                    <dd className="font-mono text-slate-900">{dossierPrivate.soatPolicy}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Certificado RTM</dt>
                    <dd className="font-mono text-slate-900">{dossierPrivate.rtmCertificate}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Tarjeta de Operación</dt>
                    <dd className="font-mono text-slate-900">
                      {dossierPrivate.operationCardNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Cert. Antecedentes</dt>
                    <dd className="font-mono text-slate-900">
                      {dossierPrivate.disciplinaryCertNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Estado disciplinario</dt>
                    <dd className="font-semibold text-slate-900">
                      {DISCIPLINARY_LABELS[dossierDriver.disciplinaryStatus]}
                    </dd>
                  </div>
                </dl>

                {dossierPrivate.disciplinaryNotes && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                    <p className="font-semibold text-slate-900">Observaciones disciplinarias</p>
                    <p className="mt-1">{dossierPrivate.disciplinaryNotes}</p>
                  </div>
                )}

                <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                  <button
                    type="button"
                    onClick={() =>
                      void downloadDriverRegistrationPDF(dossierDriver, dossierPrivate)
                    }
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Descargar expediente PDF completo
                  </button>
                </div>
              </div>
            ) : (
              <p className="py-6 text-sm text-slate-500">
                No se encontró el dossier privado para este conductor.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
