'use client';

import React, { useState } from 'react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  CheckCircle2,
  Copy,
  Download,
  Mail,
  QrCode,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { db } from '@/lib/firebase';
import { handleFirestoreError, OperationType } from '@/lib/firestore-errors';
import {
  DISCIPLINARY_LABELS,
  type DisciplinaryStatus,
  type DriverPrivate,
  type DriverPublic,
} from '@/lib/types';
import {
  buildMailtoDispatchUrl,
  generateDriverCode,
  normalizePlate,
  registrationSchema,
} from '@/lib/validation';
import { downloadDriverRegistrationPDF } from '@/lib/pdf-reports';
import { useFirebaseAuth } from './FirebaseProvider';

interface DriverRegistrationFormProps {
  onDriverCreated: (driver: DriverPublic) => void;
  onOpenCredentials: (driver: DriverPublic) => void;
}

function defaultExpiry(daysAhead: number): string {
  return new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export default function DriverRegistrationForm({
  onDriverCreated,
  onOpenCredentials,
}: DriverRegistrationFormProps) {
  const { user, isAdmin } = useFirebaseAuth();

  const [form, setForm] = useState({
    fullName: '',
    documentId: '',
    phone: '',
    email: '',
    address: '',
    birthDate: '',
    emergencyContact: '',
    photoUrl: '',
    plate: '',
    internalNumber: '',
    vehicleBrand: '',
    vehicleModel: '',
    vehicleYear: String(new Date().getFullYear() - 2),
    vehicleColor: 'Amarillo',
    company: 'Taxis Tolitecno S.A.S.',
    licenseNumber: '',
    licenseCategory: 'C1',
    licenseExpiry: defaultExpiry(365),
    soatPolicy: '',
    soatExpiry: defaultExpiry(240),
    rtmCertificate: '',
    rtmExpiry: defaultExpiry(210),
    operationCardNumber: '',
    operationCardExpiry: defaultExpiry(180),
    insuranceExpiry: defaultExpiry(240),
    disciplinaryStatus: 'sin_antecedentes' as DisciplinaryStatus,
    disciplinaryCertNumber: '',
    disciplinaryNotes: '',
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [createdDriver, setCreatedDriver] = useState<DriverPublic | null>(null);
  const [createdPrivate, setCreatedPrivate] = useState<DriverPrivate | null>(null);
  const [emailStatus, setEmailStatus] = useState<{ sent: boolean; message: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const updateField = (name: string, value: string) => {
    setForm((prev) => ({
      ...prev,
      [name]: name === 'plate' ? normalizePlate(value) : value,
    }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setFieldErrors({});

    const parsed = registrationSchema.safeParse(form);
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      const errors: Record<string, string> = {};
      Object.entries(flat).forEach(([k, msgs]) => {
        if (msgs && msgs[0]) errors[k] = msgs[0];
      });
      setFieldErrors(errors);
      setSubmitError('Revisa los campos marcados antes de guardar el registro.');
      return;
    }

    const data = parsed.data;
    const driverCode = generateDriverCode(data.plate);
    const ownerUid = user?.uid || '';
    const initialStatus = isAdmin ? 'verificado' : 'pendiente';

    setSubmitting(true);
    try {
      const batch = writeBatch(db);
      const pubRef = doc(db, 'drivers', driverCode);
      const privRef = doc(db, 'drivers', driverCode, 'private', 'dossier');

      const publicPayload = {
        driverCode,
        ownerUid,
        fullName: data.fullName,
        photoUrl: data.photoUrl || '',
        plate: data.plate,
        internalNumber: data.internalNumber,
        vehicleBrand: data.vehicleBrand,
        vehicleModel: data.vehicleModel,
        vehicleYear: data.vehicleYear,
        vehicleColor: data.vehicleColor,
        company: data.company,
        verificationStatus: initialStatus,
        disciplinaryStatus: data.disciplinaryStatus,
        licenseExpiry: data.licenseExpiry,
        soatExpiry: data.soatExpiry,
        rtmExpiry: data.rtmExpiry,
        operationCardExpiry: data.operationCardExpiry,
        insuranceExpiry: data.insuranceExpiry,
        avgRating: 0,
        totalRatings: 0,
        totalRides: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const privatePayload = {
        driverCode,
        ownerUid,
        documentId: data.documentId,
        phone: data.phone,
        email: data.email,
        address: data.address,
        birthDate: data.birthDate || '',
        emergencyContact: data.emergencyContact || '',
        licenseNumber: data.licenseNumber,
        licenseCategory: data.licenseCategory,
        soatPolicy: data.soatPolicy,
        rtmCertificate: data.rtmCertificate,
        operationCardNumber: data.operationCardNumber,
        disciplinaryCertNumber: data.disciplinaryCertNumber,
        disciplinaryNotes: data.disciplinaryNotes || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      batch.set(pubRef, publicPayload);
      batch.set(privRef, privatePayload);

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `drivers/${driverCode}`);
      }

      const driverObj: DriverPublic = {
        id: driverCode,
        driverCode,
        ownerUid,
        fullName: data.fullName,
        photoUrl: data.photoUrl || '',
        plate: data.plate,
        internalNumber: data.internalNumber,
        vehicleBrand: data.vehicleBrand,
        vehicleModel: data.vehicleModel,
        vehicleYear: data.vehicleYear,
        vehicleColor: data.vehicleColor,
        company: data.company,
        verificationStatus: initialStatus,
        disciplinaryStatus: data.disciplinaryStatus,
        licenseExpiry: data.licenseExpiry,
        soatExpiry: data.soatExpiry,
        rtmExpiry: data.rtmExpiry,
        operationCardExpiry: data.operationCardExpiry,
        insuranceExpiry: data.insuranceExpiry,
        avgRating: 0,
        totalRatings: 0,
        totalRides: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const privObj: DriverPrivate = {
        driverCode,
        ownerUid,
        documentId: data.documentId,
        phone: data.phone,
        email: data.email,
        address: data.address,
        birthDate: data.birthDate || '',
        emergencyContact: data.emergencyContact || '',
        licenseNumber: data.licenseNumber,
        licenseCategory: data.licenseCategory,
        soatPolicy: data.soatPolicy,
        rtmCertificate: data.rtmCertificate,
        operationCardNumber: data.operationCardNumber,
        disciplinaryCertNumber: data.disciplinaryCertNumber,
        disciplinaryNotes: data.disciplinaryNotes || '',
      };

      setCreatedDriver(driverObj);
      setCreatedPrivate(privObj);
      onDriverCreated(driverObj);

      // Dispatch notification to backend route for info@tolitecno.com
      try {
        const res = await fetch('/api/notify-registration', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            driverCode,
            fullName: data.fullName,
            documentId: data.documentId,
            phone: data.phone,
            email: data.email,
            plate: data.plate,
            internalNumber: data.internalNumber,
            vehicleSummary: `${data.vehicleBrand} ${data.vehicleModel} ${data.vehicleYear} (${data.vehicleColor})`,
            company: data.company,
            licenseExpiry: data.licenseExpiry,
            soatExpiry: data.soatExpiry,
            rtmExpiry: data.rtmExpiry,
            operationCardExpiry: data.operationCardExpiry,
            insuranceExpiry: data.insuranceExpiry,
            disciplinaryStatus: DISCIPLINARY_LABELS[data.disciplinaryStatus],
            disciplinaryCertNumber: data.disciplinaryCertNumber,
            disciplinaryNotes: data.disciplinaryNotes || '',
          }),
        });
        const json = (await res.json()) as { sent?: boolean; message?: string };
        setEmailStatus({
          sent: Boolean(json.sent),
          message:
            json.message ||
            'Usa el botón de correo para enviar el expediente a info@tolitecno.com.',
        });
      } catch {
        setEmailStatus({
          sent: false,
          message:
            'El registro quedó guardado. Usa el botón de correo directo para enviarlo a info@tolitecno.com.',
        });
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Ocurrió un error al guardar el registro.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (createdDriver && createdPrivate) {
    const mailtoUrl = buildMailtoDispatchUrl({
      driverCode: createdDriver.driverCode,
      fullName: createdDriver.fullName,
      documentId: createdPrivate.documentId,
      phone: createdPrivate.phone,
      email: createdPrivate.email,
      plate: createdDriver.plate,
      internalNumber: createdDriver.internalNumber,
      vehicleSummary: `${createdDriver.vehicleBrand} ${createdDriver.vehicleModel} ${createdDriver.vehicleYear}`,
      company: createdDriver.company,
      disciplinaryLabel: DISCIPLINARY_LABELS[createdDriver.disciplinaryStatus],
      licenseExpiry: createdDriver.licenseExpiry,
      soatExpiry: createdDriver.soatExpiry,
      rtmExpiry: createdDriver.rtmExpiry,
      operationCardExpiry: createdDriver.operationCardExpiry,
      insuranceExpiry: createdDriver.insuranceExpiry,
    });

    const handleCopySummary = async () => {
      const text = `TOLITECNO | ${createdDriver.driverCode}\nConductor: ${createdDriver.fullName}\nPlaca: ${createdDriver.plate} (#${createdDriver.internalNumber})\nCédula: ${createdPrivate.documentId}\nTel: ${createdPrivate.phone}\nCorreo destino: info@tolitecno.com`;
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    };

    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-slate-200 bg-white p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900">
                Conductor registrado en TOLITECNO
              </h2>
              <p className="mt-1 text-sm text-slate-600 tabular-nums">
                Código único: <span className="font-mono font-semibold text-slate-900">{createdDriver.driverCode}</span>{' '}
                · Placa <span className="font-mono font-semibold text-slate-900">{createdDriver.plate}</span>{' '}
                · Estado: {createdDriver.verificationStatus === 'verificado' ? 'Verificado' : 'Pendiente de revisión'}
              </p>
            </div>
          </div>

          {emailStatus && (
            <div
              className={`mt-6 rounded-lg border p-4 text-sm ${
                emailStatus.sent
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <p className="font-semibold">
                {emailStatus.sent
                  ? 'Correo enviado a info@tolitecno.com'
                  : 'Envío de respaldo a info@tolitecno.com'}
              </p>
              <p className="mt-1 text-xs leading-relaxed">{emailStatus.message}</p>
            </div>
          )}

          <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void downloadDriverRegistrationPDF(createdDriver, createdPrivate)}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              Descargar reporte PDF
            </button>

            <button
              type="button"
              onClick={() => onOpenCredentials(createdDriver)}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
            >
              <QrCode className="h-4 w-4" />
              Ver carnet, QR y calcomanía
            </button>

            <a
              href={mailtoUrl}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50"
            >
              <Mail className="h-4 w-4" />
              Enviar a info@tolitecno.com
            </a>

            <button
              type="button"
              onClick={() => void handleCopySummary()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 cursor-pointer"
            >
              <Copy className="h-4 w-4" />
              {copied ? 'Resumen copiado' : 'Copiar resumen'}
            </button>
          </div>

          <div className="mt-6 border-t border-slate-200 pt-5 flex justify-between items-center">
            <p className="text-xs text-slate-500">
              Los datos privados (cédula, teléfono, dirección y pólizas) quedaron protegidos.
            </p>
            <button
              type="button"
              onClick={() => {
                setCreatedDriver(null);
                setCreatedPrivate(null);
                setEmailStatus(null);
              }}
              className="text-xs font-semibold text-amber-700 hover:text-amber-800 cursor-pointer whitespace-nowrap"
            >
              Registrar otro conductor
            </button>
          </div>
        </div>
      </div>
    );
  }

  const inputClass = (name: string) =>
    `mt-1.5 block w-full rounded-lg border px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 ${
      fieldErrors[name] ? 'border-red-400 bg-red-50/30' : 'border-slate-300 bg-white'
    }`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8">
        <p className="text-xs font-semibold text-amber-700">Registro oficial TOLITECNO</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">
          Alta de conductor y vehículo
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600">
          Completa los datos del conductor, el taxi, sus documentos al día y antecedentes
          disciplinarios. Al guardar se genera el reporte PDF, el código QR personal y la notificación
          para info@tolitecno.com.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8 rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        {submitError && (
          <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Section 1: Driver */}
        <section>
          <h2 className="border-b border-slate-200 pb-2 text-base font-bold text-slate-900">
            01. Datos del conductor
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold text-slate-700">Nombre completo *</label>
              <input
                type="text"
                value={form.fullName}
                onChange={(e) => updateField('fullName', e.target.value)}
                placeholder="Ej. Carlos Andrés Ramírez"
                className={inputClass('fullName')}
              />
              {fieldErrors.fullName && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.fullName}</p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Cédula / Documento *</label>
              <input
                type="text"
                value={form.documentId}
                onChange={(e) => updateField('documentId', e.target.value)}
                placeholder="Ej. 1110482913"
                className={`${inputClass('documentId')} font-mono tabular-nums`}
              />
              {fieldErrors.documentId && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.documentId}</p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Teléfono / WhatsApp *</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => updateField('phone', e.target.value)}
                placeholder="Ej. +57 315 842 1920"
                className={`${inputClass('phone')} font-mono tabular-nums`}
              />
              {fieldErrors.phone && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Correo electrónico *</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => updateField('email', e.target.value)}
                placeholder="conductor@correo.com"
                className={inputClass('email')}
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Fecha de nacimiento</label>
              <input
                type="date"
                value={form.birthDate}
                onChange={(e) => updateField('birthDate', e.target.value)}
                className={inputClass('birthDate')}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-xs font-semibold text-slate-700">Dirección de residencia *</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => updateField('address', e.target.value)}
                placeholder="Ej. Cra 5 # 37-18, Barrio Cádiz, Ibagué"
                className={inputClass('address')}
              />
              {fieldErrors.address && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.address}</p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Contacto de emergencia</label>
              <input
                type="text"
                value={form.emergencyContact}
                onChange={(e) => updateField('emergencyContact', e.target.value)}
                placeholder="Nombre y teléfono"
                className={inputClass('emergencyContact')}
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">URL de fotografía (opcional)</label>
              <input
                type="text"
                value={form.photoUrl}
                onChange={(e) => updateField('photoUrl', e.target.value)}
                placeholder="https://... o vacío para iniciales"
                className={inputClass('photoUrl')}
              />
            </div>
          </div>
        </section>

        {/* Section 2: Vehicle */}
        <section>
          <h2 className="border-b border-slate-200 pb-2 text-base font-bold text-slate-900">
            02. Datos del vehículo
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-semibold text-slate-700">Placa *</label>
              <input
                type="text"
                value={form.plate}
                onChange={(e) => updateField('plate', e.target.value)}
                placeholder="WMK-482"
                className={`${inputClass('plate')} font-mono font-bold uppercase tracking-wider`}
              />
              {fieldErrors.plate && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.plate}</p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Número interno *</label>
              <input
                type="text"
                value={form.internalNumber}
                onChange={(e) => updateField('internalNumber', e.target.value)}
                placeholder="1041"
                className={`${inputClass('internalNumber')} font-mono tabular-nums`}
              />
              {fieldErrors.internalNumber && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.internalNumber}</p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Año modelo *</label>
              <input
                type="number"
                value={form.vehicleYear}
                onChange={(e) => updateField('vehicleYear', e.target.value)}
                min={1990}
                max={2035}
                className={`${inputClass('vehicleYear')} font-mono tabular-nums`}
              />
              {fieldErrors.vehicleYear && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.vehicleYear}</p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Marca *</label>
              <input
                type="text"
                value={form.vehicleBrand}
                onChange={(e) => updateField('vehicleBrand', e.target.value)}
                placeholder="Hyundai, Kia, Chevrolet..."
                className={inputClass('vehicleBrand')}
              />
              {fieldErrors.vehicleBrand && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.vehicleBrand}</p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Línea / Modelo *</label>
              <input
                type="text"
                value={form.vehicleModel}
                onChange={(e) => updateField('vehicleModel', e.target.value)}
                placeholder="Grand i10, Picanto..."
                className={inputClass('vehicleModel')}
              />
              {fieldErrors.vehicleModel && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.vehicleModel}</p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Color *</label>
              <input
                type="text"
                value={form.vehicleColor}
                onChange={(e) => updateField('vehicleColor', e.target.value)}
                placeholder="Amarillo"
                className={inputClass('vehicleColor')}
              />
            </div>

            <div className="sm:col-span-3">
              <label className="text-xs font-semibold text-slate-700">Empresa afiliada *</label>
              <input
                type="text"
                value={form.company}
                onChange={(e) => updateField('company', e.target.value)}
                placeholder="Taxis Tolitecno S.A.S."
                className={inputClass('company')}
              />
            </div>
          </div>
        </section>

        {/* Section 3: Documents */}
        <section>
          <h2 className="border-b border-slate-200 pb-2 text-base font-bold text-slate-900">
            03. Documentos al día y vencimientos
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-semibold text-slate-700">Número de licencia *</label>
              <input
                type="text"
                value={form.licenseNumber}
                onChange={(e) => updateField('licenseNumber', e.target.value)}
                placeholder="N.° licencia"
                className={`${inputClass('licenseNumber')} font-mono`}
              />
              {fieldErrors.licenseNumber && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.licenseNumber}</p>
              )}
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Categoría *</label>
              <select
                value={form.licenseCategory}
                onChange={(e) => updateField('licenseCategory', e.target.value)}
                className={inputClass('licenseCategory')}
              >
                <option value="C1">C1 (Servicio público)</option>
                <option value="C2">C2 (Servicio público)</option>
                <option value="C3">C3 (Servicio público)</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Vencimiento licencia *</label>
              <input
                type="date"
                value={form.licenseExpiry}
                onChange={(e) => updateField('licenseExpiry', e.target.value)}
                className={inputClass('licenseExpiry')}
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Póliza SOAT *</label>
              <input
                type="text"
                value={form.soatPolicy}
                onChange={(e) => updateField('soatPolicy', e.target.value)}
                placeholder="SOAT-2026-0000"
                className={`${inputClass('soatPolicy')} font-mono`}
              />
              {fieldErrors.soatPolicy && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.soatPolicy}</p>
              )}
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Vencimiento SOAT *</label>
              <input
                type="date"
                value={form.soatExpiry}
                onChange={(e) => updateField('soatExpiry', e.target.value)}
                className={inputClass('soatExpiry')}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Vencimiento seguro RCC/RCE *</label>
              <input
                type="date"
                value={form.insuranceExpiry}
                onChange={(e) => updateField('insuranceExpiry', e.target.value)}
                className={inputClass('insuranceExpiry')}
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Certificado RTM *</label>
              <input
                type="text"
                value={form.rtmCertificate}
                onChange={(e) => updateField('rtmCertificate', e.target.value)}
                placeholder="RTM-IBG-0000"
                className={`${inputClass('rtmCertificate')} font-mono`}
              />
              {fieldErrors.rtmCertificate && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.rtmCertificate}</p>
              )}
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Vencimiento RTM *</label>
              <input
                type="date"
                value={form.rtmExpiry}
                onChange={(e) => updateField('rtmExpiry', e.target.value)}
                className={inputClass('rtmExpiry')}
              />
            </div>
            <div />

            <div>
              <label className="text-xs font-semibold text-slate-700">Tarjeta de operación *</label>
              <input
                type="text"
                value={form.operationCardNumber}
                onChange={(e) => updateField('operationCardNumber', e.target.value)}
                placeholder="TO-TOL-0000"
                className={`${inputClass('operationCardNumber')} font-mono`}
              />
              {fieldErrors.operationCardNumber && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.operationCardNumber}</p>
              )}
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Vencimiento tarjeta *</label>
              <input
                type="date"
                value={form.operationCardExpiry}
                onChange={(e) => updateField('operationCardExpiry', e.target.value)}
                className={inputClass('operationCardExpiry')}
              />
            </div>
          </div>
        </section>

        {/* Section 4: Disciplinary */}
        <section>
          <h2 className="border-b border-slate-200 pb-2 text-base font-bold text-slate-900">
            04. Antecedentes disciplinarios
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700">Estado disciplinario *</label>
              <select
                value={form.disciplinaryStatus}
                onChange={(e) => updateField('disciplinaryStatus', e.target.value)}
                className={inputClass('disciplinaryStatus')}
              >
                <option value="sin_antecedentes">Sin antecedentes</option>
                <option value="amonestacion_leve">Amonestación leve</option>
                <option value="en_investigacion">En investigación</option>
                <option value="sancionado">Sancionado</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">
                N.° certificado de antecedentes *
              </label>
              <input
                type="text"
                value={form.disciplinaryCertNumber}
                onChange={(e) => updateField('disciplinaryCertNumber', e.target.value)}
                placeholder="PRO-2026-00000"
                className={`${inputClass('disciplinaryCertNumber')} font-mono`}
              />
              {fieldErrors.disciplinaryCertNumber && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.disciplinaryCertNumber}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="text-xs font-semibold text-slate-700">Observaciones</label>
              <textarea
                rows={3}
                value={form.disciplinaryNotes}
                onChange={(e) => updateField('disciplinaryNotes', e.target.value)}
                placeholder="Detalle de verificación de antecedentes, comparendos o novedades..."
                className={inputClass('disciplinaryNotes')}
              />
            </div>
          </div>
        </section>

        <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            Al guardar, el expediente se envía para registro y notificación a{' '}
            <span className="font-semibold text-slate-700">info@tolitecno.com</span>.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-6 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? 'Registrando...' : 'Registrar conductor y generar PDF'}
          </button>
        </div>
      </form>
    </div>
  );
}
