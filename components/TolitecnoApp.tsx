'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { handleFirestoreError, OperationType } from '@/lib/firestore-errors';
import type { DriverPublic } from '@/lib/types';
import Navbar, { type AppView } from './Navbar';
import LandingHero from './LandingHero';

function ViewLoader() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-slate-500">
      Cargando módulo...
    </div>
  );
}

const DriverRegistrationForm = dynamic(() => import('./DriverRegistrationForm'), {
  ssr: false,
  loading: () => <ViewLoader />,
});

const CredentialsStudio = dynamic(() => import('./CredentialsStudio'), {
  ssr: false,
  loading: () => <ViewLoader />,
});

const PassengerVerification = dynamic(() => import('./PassengerVerification'), {
  ssr: false,
  loading: () => <ViewLoader />,
});

const AdminDashboard = dynamic(() => import('./AdminDashboard'), {
  ssr: false,
  loading: () => <ViewLoader />,
});

export default function TolitecnoApp() {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [drivers, setDrivers] = useState<DriverPublic[]>([]);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);

  // Sync initial view from QR URL params (?view=verify&driver=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view');
    const driverParam = params.get('driver');

    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      if (driverParam) {
        setSelectedDriverId(driverParam);
      }
      if (
        viewParam === 'verify' ||
        viewParam === 'register' ||
        viewParam === 'credentials' ||
        viewParam === 'admin'
      ) {
        setActiveView(viewParam);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  // Bounded public driver list fetch for lookup/credentials/hero stats
  useEffect(() => {
    let active = true;
    const q = query(
      collection(db, 'drivers'),
      where('verificationStatus', 'in', ['verificado', 'pendiente', 'vencido', 'suspendido']),
      limit(60)
    );
    getDocs(q)
      .then((snap) => {
        if (!active) return;
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DriverPublic, 'id'>),
        }));
        setDrivers(list);
      })
      .catch((err) => {
        handleFirestoreError(err, OperationType.LIST, 'drivers');
      });

    return () => {
      active = false;
    };
  }, []);

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleDriverCreated = (driver: DriverPublic) => {
    setDrivers((prev) => [driver, ...prev.filter((d) => d.id !== driver.id)]);
    setSelectedDriverId(driver.id);
  };

  const handleOpenCredentials = (driver: DriverPublic) => {
    setSelectedDriverId(driver.id);
    handleNavigate('credentials');
  };

  const handleVerifyDriver = (driver: DriverPublic) => {
    setSelectedDriverId(driver.id);
    handleNavigate('verify');
  };

  const handleDriverUpdated = (driverId: string, patch: Partial<DriverPublic>) => {
    setDrivers((prev) =>
      prev.map((d) => (d.id === driverId ? { ...d, ...patch } : d))
    );
  };

  const verifiedCount = drivers.filter((d) => d.verificationStatus === 'verificado').length;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar activeView={activeView} onNavigate={handleNavigate} />

      <main className="flex-1">
        {activeView === 'home' && (
          <LandingHero
            onNavigate={handleNavigate}
            driverCount={drivers.length}
            verifiedCount={verifiedCount}
          />
        )}

        {activeView === 'register' && (
          <DriverRegistrationForm
            onDriverCreated={handleDriverCreated}
            onOpenCredentials={handleOpenCredentials}
          />
        )}

        {activeView === 'credentials' && (
          <CredentialsStudio
            drivers={drivers}
            selectedDriverId={selectedDriverId}
            onSelectDriver={setSelectedDriverId}
            onVerifyDriver={handleVerifyDriver}
            onGoRegister={() => handleNavigate('register')}
          />
        )}

        {activeView === 'verify' && (
          <PassengerVerification
            drivers={drivers}
            initialDriverId={selectedDriverId}
            onDriverUpdated={handleDriverUpdated}
          />
        )}

        {activeView === 'admin' && (
          <AdminDashboard onOpenCredentials={handleOpenCredentials} />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white no-print">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-extrabold tracking-tight text-slate-900">TOLITECNO</span>
            <span aria-hidden="true">·</span>
            <span>Registro y verificación de taxis</span>
            <span aria-hidden="true">·</span>
            <a
              href="mailto:info@tolitecno.com"
              className="font-medium text-slate-700 hover:text-amber-700"
            >
              info@tolitecno.com
            </a>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => handleNavigate('register')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Registro
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('credentials')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Carnet y QR
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('verify')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Verificar Viaje
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('admin')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Administración
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
