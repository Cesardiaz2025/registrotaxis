import type { Timestamp } from 'firebase/firestore';

export type VerificationStatus = 'verificado' | 'pendiente' | 'vencido' | 'suspendido';

export type DisciplinaryStatus =
  | 'sin_antecedentes'
  | 'amonestacion_leve'
  | 'en_investigacion'
  | 'sancionado';

export type RideStatus = 'en_curso' | 'finalizado' | 'cancelado';

export interface DriverPublic {
  id: string;
  driverCode: string;
  ownerUid?: string;
  fullName: string;
  photoUrl?: string;
  plate: string;
  internalNumber: string;
  vehicleBrand: string;
  vehicleModel: string;
  vehicleYear: number;
  vehicleColor: string;
  company: string;
  verificationStatus: VerificationStatus;
  disciplinaryStatus: DisciplinaryStatus;
  licenseExpiry: string;
  soatExpiry: string;
  rtmExpiry: string;
  operationCardExpiry: string;
  insuranceExpiry: string;
  avgRating: number;
  totalRatings: number;
  totalRides: number;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface DriverPrivate {
  driverCode: string;
  ownerUid?: string;
  documentId: string;
  phone: string;
  email: string;
  address: string;
  birthDate?: string;
  emergencyContact?: string;
  licenseNumber: string;
  licenseCategory: string;
  soatPolicy: string;
  rtmCertificate: string;
  operationCardNumber: string;
  disciplinaryCertNumber: string;
  disciplinaryNotes?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface DriverFullRecord {
  publicData: DriverPublic;
  privateData: DriverPrivate;
}

export interface RideRecord {
  id: string;
  ticketCode: string;
  driverId: string;
  driverName: string;
  driverPlate: string;
  internalNumber: string;
  passengerName?: string;
  pickupLabel: string;
  pickupLat: number;
  pickupLng: number;
  destinationLabel: string;
  currentLat: number;
  currentLng: number;
  fareAmount: number;
  departureTimeLabel: string;
  status: RideStatus;
  rating?: number;
  ratingTags?: string[];
  ratingComment?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface RegistrationFormValues {
  fullName: string;
  documentId: string;
  phone: string;
  email: string;
  address: string;
  birthDate: string;
  emergencyContact: string;
  photoUrl: string;
  plate: string;
  internalNumber: string;
  vehicleBrand: string;
  vehicleModel: string;
  vehicleYear: number;
  vehicleColor: string;
  company: string;
  licenseNumber: string;
  licenseCategory: string;
  licenseExpiry: string;
  soatPolicy: string;
  soatExpiry: string;
  rtmCertificate: string;
  rtmExpiry: string;
  operationCardNumber: string;
  operationCardExpiry: string;
  insuranceExpiry: string;
  disciplinaryStatus: DisciplinaryStatus;
  disciplinaryCertNumber: string;
  disciplinaryNotes: string;
}

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  verificado: 'Verificado',
  pendiente: 'Pendiente',
  vencido: 'Vencido',
  suspendido: 'Suspendido',
};

export const DISCIPLINARY_LABELS: Record<DisciplinaryStatus, string> = {
  sin_antecedentes: 'Sin antecedentes',
  amonestacion_leve: 'Amonestación leve',
  en_investigacion: 'En investigación',
  sancionado: 'Sancionado',
};

export const RIDE_STATUS_LABELS: Record<RideStatus, string> = {
  en_curso: 'En curso',
  finalizado: 'Finalizado',
  cancelado: 'Cancelado',
};

export const RATING_TAG_OPTIONS = [
  'Puntual',
  'Vehículo limpio',
  'Conducción segura',
  'Trato amable',
  'Ruta correcta',
  'Tarifa justa',
];
