'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Printer,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import {
  DISCIPLINARY_LABELS,
  VERIFICATION_LABELS,
  type DriverPublic,
} from '@/lib/types';
import { buildVerificationUrl, formatShortDate } from '@/lib/validation';
import {
  downloadDigitalIdCardPNG,
  downloadDoorStickerPNG,
} from '@/lib/canvas-assets';
import {
  downloadDigitalIdCardPDF,
  downloadDoorStickerPDF,
  downloadDriverRegistrationPDF,
} from '@/lib/pdf-reports';

interface CredentialsStudioProps {
  drivers: DriverPublic[];
  selectedDriverId: string | null;
  onSelectDriver: (id: string) => void;
  onVerifyDriver: (driver: DriverPublic) => void;
  onGoRegister: () => void;
}

type AssetTab = 'carnet' | 'calcomania' | 'ticket';

export default function CredentialsStudio({
  drivers,
  selectedDriverId,
  onSelectDriver,
  onVerifyDriver,
  onGoRegister,
}: CredentialsStudioProps) {
  const [tab, setTab] = useState<AssetTab>('carnet');
  const [qrUrl, setQrUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const driver =
    drivers.find((d) => d.id === selectedDriverId) || drivers[0] || null;

  const verifyLink = driver ? buildVerificationUrl(driver.id) : '';

  useEffect(() => {
    if (!driver) return;
    let active = true;
    import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(buildVerificationUrl(driver.id), {
          width: 360,
          margin: 1,
          errorCorrectionLevel: 'H',
          color: { dark: '#0F172A', light: '#FFFFFF' },
        })
      )
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [driver]);

  if (!driver) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6">
        <h1 className="text-2xl font-bold text-slate-900">
          Aún no hay conductores registrados
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Registra el primer conductor para generar su carnet digital, ticket QR personal y
          calcomanía para las puertas del taxi.
        </p>
        <button
          type="button"
          onClick={onGoRegister}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
        >
          Ir al registro
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  const handleCopy = async () => {
    await navigator.clipboard.writeText(verifyLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isVerified = driver.verificationStatus === 'verificado';

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold text-amber-700">Kit de identificación vehicular</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">
            Carnet digital, QR personal y calcomanía
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Descarga e imprime las credenciales oficiales para el conductor y las puertas del taxi.
          </p>
        </div>

        <div className="w-full md:w-80">
          <label className="text-xs font-semibold text-slate-700">Seleccionar conductor</label>
          <select
            value={driver.id}
            onChange={(e) => onSelectDriver(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
          >
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.plate} · {d.fullName} (#{d.internalNumber})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Segmented control */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="inline-flex rounded-lg bg-slate-200/70 p-1">
          {[
            { id: 'carnet', label: 'Carnet digital' },
            { id: 'calcomania', label: 'Calcomanía puertas' },
            { id: 'ticket', label: 'Ticket QR personal' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as AssetTab)}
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

        <button
          type="button"
          onClick={() => onVerifyDriver(driver)}
          className="inline-flex items-center gap-2 text-xs font-semibold text-amber-700 hover:text-amber-800 cursor-pointer whitespace-nowrap"
        >
          Simular escaneo del pasajero
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Live Preview Canvas */}
        <div className="flex justify-center rounded-xl border border-slate-200 bg-slate-100/80 p-6 sm:p-10 lg:col-span-8">
          {tab === 'carnet' && (
            <div className="w-full max-w-[540px] overflow-hidden rounded-xl bg-slate-900 text-white shadow-lg">
              <div className="flex items-center justify-between bg-amber-500 px-6 py-4 text-slate-950">
                <span className="text-xl font-extrabold tracking-tight">TOLITECNO</span>
                <span className="text-[11px] font-bold tracking-wider">
                  CARNET DIGITAL DE CONDUCTOR
                </span>
              </div>
              <div className="grid grid-cols-1 gap-6 p-6 sm:grid-cols-12 sm:items-center">
                <div className="sm:col-span-7">
                  <div className="flex items-center gap-3">
                    {driver.photoUrl ? (
                      <img
                        src={driver.photoUrl}
                        alt={driver.fullName}
                        referrerPolicy="no-referrer"
                        className="h-14 w-14 rounded-lg border border-slate-700 object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-lg font-bold text-amber-400">
                        {driver.fullName
                          .split(' ')
                          .slice(0, 2)
                          .map((p) => p[0])
                          .join('')}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-bold text-white">{driver.fullName}</h2>
                      <p className="truncate text-xs text-slate-300">
                        {driver.vehicleBrand} {driver.vehicleModel} · {driver.vehicleYear}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center gap-3">
                    <div className="rounded-md bg-amber-400 px-3.5 py-1.5 font-mono text-xl font-extrabold tracking-wider text-slate-950 tabular-nums">
                      {driver.plate}
                    </div>
                    <div className="text-xs leading-snug">
                      <p className="font-mono font-semibold text-slate-200">
                        Interno #{driver.internalNumber}
                      </p>
                      <p
                        className={`font-semibold ${
                          isVerified ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {VERIFICATION_LABELS[driver.verificationStatus]}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 space-y-1 text-[11px] text-slate-300 tabular-nums">
                    <p>Código: {driver.driverCode}</p>
                    <p>Antecedentes: {DISCIPLINARY_LABELS[driver.disciplinaryStatus]}</p>
                    <p>
                      SOAT: {formatShortDate(driver.soatExpiry)} · Licencia:{' '}
                      {formatShortDate(driver.licenseExpiry)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-center sm:col-span-5">
                  <div className="rounded-lg bg-white p-2.5">
                    {qrUrl ? (
                      <img
                        src={qrUrl}
                        alt={`QR personal de ${driver.fullName}`}
                        className="h-36 w-36"
                      />
                    ) : (
                      <div className="h-36 w-36 bg-slate-200" />
                    )}
                  </div>
                  <p className="mt-2 text-center text-[10px] font-medium text-slate-300">
                    Escanea para verificar identidad y registrar viaje
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === 'calcomania' && (
            <div className="w-full max-w-[380px] border-[10px] border-slate-950 bg-amber-400 text-center text-slate-950 shadow-xl">
              <div className="bg-slate-950 px-5 py-5 text-white">
                <p className="text-3xl font-extrabold tracking-tight">TOLITECNO</p>
                <p className="mt-1 text-[11px] font-bold tracking-wider text-amber-300">
                  CONDUCTOR Y VEHÍCULO VERIFICADO
                </p>
              </div>
              <div className="px-6 py-6">
                <div className="mx-auto inline-block rounded-xl bg-white p-3.5 shadow-sm">
                  {qrUrl ? (
                    <img
                      src={qrUrl}
                      alt={`QR calcomanía de puerta ${driver.plate}`}
                      className="h-52 w-52"
                    />
                  ) : (
                    <div className="h-52 w-52 bg-slate-100" />
                  )}
                </div>
                <p className="mt-5 text-lg font-extrabold">ESCANEA ANTES DE ABORDAR</p>
                <p className="mt-1 text-xs font-medium text-slate-800">
                  Verifica documentos al día, antecedentes y registra tu hora de salida
                </p>
                <div className="mt-5 rounded-lg bg-slate-950 px-4 py-3 font-mono text-2xl font-extrabold tracking-wider text-amber-300 tabular-nums">
                  {driver.plate} · #{driver.internalNumber}
                </div>
                <p className="mt-3 text-xs font-bold text-slate-900">{driver.fullName}</p>
                <p className="text-[11px] text-slate-800 tabular-nums">
                  {driver.driverCode} · info@tolitecno.com
                </p>
              </div>
            </div>
          )}

          {tab === 'ticket' && (
            <div className="w-full max-w-[320px] rounded-lg border border-dashed border-slate-400 bg-white p-6 text-center text-slate-900 shadow-sm">
              <p className="text-lg font-extrabold tracking-tight">TOLITECNO</p>
              <p className="text-[11px] font-semibold text-slate-500">TICKET QR PERSONAL</p>
              <div className="my-4 border-t border-dashed border-slate-300" />
              <div className="mx-auto inline-block rounded-lg border border-slate-200 p-2.5">
                {qrUrl ? (
                  <img src={qrUrl} alt="Ticket QR personal" className="h-44 w-44" />
                ) : (
                  <div className="h-44 w-44 bg-slate-100" />
                )}
              </div>
              <p className="mt-4 font-mono text-xl font-extrabold tabular-nums">{driver.plate}</p>
              <p className="text-sm font-bold">{driver.fullName}</p>
              <p className="mt-1 text-xs text-slate-600">
                Interno #{driver.internalNumber} · {driver.company}
              </p>
              <div className="my-4 border-t border-dashed border-slate-300" />
              <div className="space-y-1 text-left text-xs text-slate-600 tabular-nums">
                <p>
                  <span className="font-semibold text-slate-900">Código:</span> {driver.driverCode}
                </p>
                <p>
                  <span className="font-semibold text-slate-900">Estado:</span>{' '}
                  {VERIFICATION_LABELS[driver.verificationStatus]}
                </p>
                <p>
                  <span className="font-semibold text-slate-900">SOAT:</span>{' '}
                  {formatShortDate(driver.soatExpiry)}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Action Sidebar */}
        <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4 no-print">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-amber-600" />
            Acciones de descarga
          </div>

          <p className="text-xs leading-relaxed text-slate-600">
            Cada código QR abre la verificación oficial del conductor con el estado actualizado en
            tiempo real desde Firebase Firestore.
          </p>

          <div className="space-y-2.5 pt-2">
            {tab === 'carnet' && (
              <>
                <button
                  type="button"
                  onClick={() => void downloadDigitalIdCardPNG(driver)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  Descargar carnet PNG
                </button>
                <button
                  type="button"
                  onClick={() => void downloadDigitalIdCardPDF(driver)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <FileText className="h-4 w-4" />
                  Descargar carnet PDF
                </button>
              </>
            )}

            {tab === 'calcomania' && (
              <>
                <button
                  type="button"
                  onClick={() => void downloadDoorStickerPNG(driver)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  Descargar calcomanía PNG
                </button>
                <button
                  type="button"
                  onClick={() => void downloadDoorStickerPDF(driver)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <FileText className="h-4 w-4" />
                  Descargar calcomanía PDF
                </button>
              </>
            )}

            {tab === 'ticket' && (
              <button
                type="button"
                onClick={() => void downloadDriverRegistrationPDF(driver)}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                <FileText className="h-4 w-4" />
                Descargar ficha y QR PDF
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Imprimir vista actual
            </button>

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Enlace QR copiado' : 'Copiar enlace de verificación'}
            </button>
          </div>

          <div className="border-t border-slate-200 pt-4 text-xs text-slate-500">
            <p className="font-semibold text-slate-700">Ubicación recomendada en el taxi</p>
            <p className="mt-1 leading-relaxed">
              Imprime la calcomanía en vinilo resistente al agua (18 × 24 cm) y colócala en las
              puertas traseras exteriores e interior del espaldar delantero.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
