import { z } from 'zod';

// Synchronized constraints matching firebase-blueprint.json & firestore.rules
export const DRIVER_CODE_REGEX = /^[A-Z0-9_\-]+$/;
export const PLATE_REGEX = /^[A-Z0-9\-]+$/;

export function normalizePlate(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9\-]/g, '').slice(0, 12);
}

export function generateDriverCode(plate: string): string {
  const cleanPlate = plate.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'TX';
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `TOL-${cleanPlate}-${rand}`;
}

export function generateTicketCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `TK-${mm}${dd}-${suffix}`;
}

export function isDateExpired(isoDate: string): boolean {
  if (!isoDate) return true;
  const target = new Date(`${isoDate}T23:59:59`);
  return Number.isNaN(target.getTime()) || target.getTime() < Date.now();
}

export function daysUntilExpiry(isoDate: string): number {
  if (!isoDate) return -999;
  const target = new Date(`${isoDate}T23:59:59`);
  if (Number.isNaN(target.getTime())) return -999;
  return Math.ceil((target.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

export function formatCOP(value: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parsed = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('es-CO', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function buildVerificationUrl(driverId: string): string {
  if (typeof window !== 'undefined') {
    return `${window.location.origin}/?view=verify&driver=${encodeURIComponent(driverId)}`;
  }
  return `https://tolitecno.com/?view=verify&driver=${encodeURIComponent(driverId)}`;
}

export const registrationSchema = z.object({
  fullName: z.string().trim().min(2, 'Ingresa el nombre completo').max(120),
  documentId: z.string().trim().min(5, 'Cédula inválida').max(30),
  phone: z.string().trim().min(7, 'Teléfono inválido').max(25),
  email: z.string().trim().email('Correo inválido').max(160),
  address: z.string().trim().min(4, 'Ingresa la dirección').max(200),
  birthDate: z.string().trim().max(20).optional().default(''),
  emergencyContact: z.string().trim().max(120).optional().default(''),
  photoUrl: z.string().trim().max(300).optional().default(''),
  plate: z
    .string()
    .trim()
    .transform((v) => normalizePlate(v))
    .refine((v) => v.length >= 5 && v.length <= 12 && PLATE_REGEX.test(v), {
      message: 'Placa inválida (ej. TOL-482)',
    }),
  internalNumber: z.string().trim().min(1, 'Ingresa el número interno').max(24),
  vehicleBrand: z.string().trim().min(2, 'Ingresa la marca').max(60),
  vehicleModel: z.string().trim().min(1, 'Ingresa el modelo / línea').max(60),
  vehicleYear: z.coerce.number().int().min(1990, 'Año >= 1990').max(2035, 'Año <= 2035'),
  vehicleColor: z.string().trim().min(2, 'Ingresa el color').max(40),
  company: z.string().trim().min(2, 'Ingresa la empresa afiliada').max(100),
  licenseNumber: z.string().trim().min(3, 'Número de licencia requerido').max(40),
  licenseCategory: z.string().trim().min(2, 'Categoría requerida').max(16),
  licenseExpiry: z.string().trim().min(8, 'Fecha requerida').max(20),
  soatPolicy: z.string().trim().min(3, 'Póliza SOAT requerida').max(60),
  soatExpiry: z.string().trim().min(8, 'Fecha requerida').max(20),
  rtmCertificate: z.string().trim().min(3, 'Certificado RTM requerido').max(60),
  rtmExpiry: z.string().trim().min(8, 'Fecha requerida').max(20),
  operationCardNumber: z.string().trim().min(3, 'Tarjeta de operación requerida').max(60),
  operationCardExpiry: z.string().trim().min(8, 'Fecha requerida').max(20),
  insuranceExpiry: z.string().trim().min(8, 'Fecha requerida').max(20),
  disciplinaryStatus: z.enum([
    'sin_antecedentes',
    'amonestacion_leve',
    'en_investigacion',
    'sancionado',
  ]),
  disciplinaryCertNumber: z.string().trim().min(3, 'Número de certificado requerido').max(60),
  disciplinaryNotes: z.string().trim().max(500).optional().default(''),
});

export const rideCreateSchema = z.object({
  driverId: z.string().trim().min(1).max(128),
  passengerName: z.string().trim().max(100).optional().default(''),
  pickupLabel: z.string().trim().min(2, 'Ingresa el lugar de salida').max(200),
  pickupLat: z.number().min(-90).max(90),
  pickupLng: z.number().min(-180).max(180),
  destinationLabel: z.string().trim().min(1, 'Ingresa el destino').max(200),
  fareAmount: z.coerce.number().min(0).max(5000000),
});

export function buildMailtoDispatchUrl(params: {
  driverCode: string;
  fullName: string;
  documentId: string;
  phone: string;
  email: string;
  plate: string;
  internalNumber: string;
  vehicleSummary: string;
  company: string;
  disciplinaryLabel: string;
  licenseExpiry: string;
  soatExpiry: string;
  rtmExpiry: string;
  operationCardExpiry: string;
  insuranceExpiry: string;
}): string {
  const subject = `[TOLITECNO] Nuevo Registro Conductor ${params.plate} (${params.driverCode})`;
  const body = [
    'REGISTRO DE CONDUCTOR DE TAXI - TOLITECNO',
    '=========================================',
    `Código único: ${params.driverCode}`,
    `Conductor: ${params.fullName}`,
    `Documento: ${params.documentId}`,
    `Teléfono / WhatsApp: ${params.phone}`,
    `Correo: ${params.email}`,
    '',
    'DATOS DEL VEHÍCULO',
    `Placa: ${params.plate}`,
    `Número Interno: ${params.internalNumber}`,
    `Vehículo: ${params.vehicleSummary}`,
    `Empresa Afiliada: ${params.company}`,
    '',
    'DOCUMENTOS Y VENCIMIENTOS',
    `Licencia: ${params.licenseExpiry}`,
    `SOAT: ${params.soatExpiry}`,
    `Técnico-Mecánica: ${params.rtmExpiry}`,
    `Tarjeta de Operación: ${params.operationCardExpiry}`,
    `Seguro RCC/RCE: ${params.insuranceExpiry}`,
    '',
    `Antecedentes Disciplinarios: ${params.disciplinaryLabel}`,
    '',
    'Adjuntar el PDF descargado desde la plataforma TOLITECNO.',
  ].join('\n');

  return `mailto:info@tolitecno.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildWhatsAppTicketUrl(params: {
  ticketCode: string;
  driverName: string;
  driverPlate: string;
  internalNumber: string;
  pickupLabel: string;
  pickupLat: number;
  pickupLng: number;
  destinationLabel: string;
  departureTimeLabel: string;
  fareAmount: number;
  statusLabel: string;
  verifyUrl: string;
}): string {
  const mapsLink = `https://www.google.com/maps?q=${params.pickupLat.toFixed(5)},${params.pickupLng.toFixed(5)}`;
  const lines = [
    '*TOLITECNO — Ticket de Viaje Verificado*',
    `Ticket: ${params.ticketCode}`,
    `Estado: ${params.statusLabel}`,
    `Conductor: ${params.driverName}`,
    `Placa: ${params.driverPlate} · Interno: #${params.internalNumber}`,
    `Hora de salida: ${params.departureTimeLabel}`,
    `Origen: ${params.pickupLabel}`,
    `Destino: ${params.destinationLabel}`,
    `Tarifa: ${formatCOP(params.fareAmount)}`,
    `Ubicación GPS: ${mapsLink}`,
    `Verificar conductor: ${params.verifyUrl}`,
  ];
  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
}
