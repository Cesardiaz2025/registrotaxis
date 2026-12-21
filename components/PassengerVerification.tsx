'use client';

import React, { useEffect, useState } from 'react';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  MapPin,
  MessageCircle,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { db } from '@/lib/firebase';
import { handleFirestoreError, OperationType } from '@/lib/firestore-errors';
import {
  DISCIPLINARY_LABELS,
  RATING_TAG_OPTIONS,
  RIDE_STATUS_LABELS,
  VERIFICATION_LABELS,
  type DriverPublic,
  type RideRecord,
} from '@/lib/types';
import {
  buildVerificationUrl,
  buildWhatsAppTicketUrl,
  daysUntilExpiry,
  formatCOP,
  formatShortDate,
  generateTicketCode,
  rideCreateSchema,
} from '@/lib/validation';
import { downloadRideTicketPDF } from '@/lib/pdf-reports';

interface PassengerVerificationProps {
  drivers: DriverPublic[];
  initialDriverId: string | null;
  onDriverUpdated: (driverId: string, patch: Partial<DriverPublic>) => void;
}

const DEFAULT_COORDS = { lat: 4.4389, lng: -75.2322 }; // Ibagué, Tolima center

export default function PassengerVerification({
  drivers,
  initialDriverId,
  onDriverUpdated,
}: PassengerVerificationProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDriver, setSelectedDriver] = useState<DriverPublic | null>(null);
  const [loadingDriver, setLoadingDriver] = useState(false);

  // Camera QR scan modal state
  const [scannerActive, setScannerActive] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);

  // Trip start form
  const [passengerName, setPassengerName] = useState('');
  const [pickupLabel, setPickupLabel] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>(DEFAULT_COORDS);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [destinationLabel, setDestinationLabel] = useState('');
  const [fareAmount, setFareAmount] = useState('12000');
  const [startingRide, setStartingRide] = useState(false);
  const [rideError, setRideError] = useState<string | null>(null);

  // Active ticket state
  const [activeRide, setActiveRide] = useState<RideRecord | null>(null);
  const [finishingRide, setFinishingRide] = useState(false);

  // Rating state
  const [ratingValue, setRatingValue] = useState(5);
  const [ratingTags, setRatingTags] = useState<string[]>(['Puntual', 'Conducción segura']);
  const [ratingComment, setRatingComment] = useState('');
  const [savingRating, setSavingRating] = useState(false);
  const [ratingSubmitted, setRatingSubmitted] = useState(false);

  // Load initial driver from URL param (?view=verify&driver=...) if not already in drivers list
  useEffect(() => {
    if (!initialDriverId) return;
    if (drivers.some((d) => d.id === initialDriverId)) return;

    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) setLoadingDriver(true);
    });
    getDoc(doc(db, 'drivers', initialDriverId))
      .then((snap) => {
        if (!cancelled && snap.exists()) {
          setSelectedDriver({ id: snap.id, ...(snap.data() as Omit<DriverPublic, 'id'>) });
        }
      })
      .catch((err) => {
        handleFirestoreError(err, OperationType.GET, `drivers/${initialDriverId}`);
      })
      .finally(() => {
        if (!cancelled) setLoadingDriver(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialDriverId, drivers]);

  const effectiveDriver =
    selectedDriver ||
    (initialDriverId ? drivers.find((d) => d.id === initialDriverId) || null : null);

  // Restore last passenger ticket from localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedId = window.localStorage.getItem('tolitecno_last_ride_id');
    if (!savedId) return;
    getDoc(doc(db, 'rides', savedId))
      .then((snap) => {
        if (snap.exists()) {
          const r = { id: snap.id, ...(snap.data() as Omit<RideRecord, 'id'>) };
          setActiveRide(r);
          if (r.rating && r.rating > 0) setRatingSubmitted(true);
        }
      })
      .catch(() => {});
  }, []);

  const captureGPS = () => {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      return;
    }
    setGpsStatus('loading');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setCoords({ lat, lng });
        setGpsStatus('ready');
        if (!pickupLabel.trim()) {
          setPickupLabel(`Ubicación GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
        }
      },
      () => {
        setGpsStatus('error');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleOpenScanner = async () => {
    setScannerError(null);
    if (typeof window === 'undefined' || !('BarcodeDetector' in window)) {
      setScannerError(
        'Tu navegador no incluye escáner QR nativo. Ingresa la placa o código del taxi manualmente.'
      );
      return;
    }
    setScannerActive(true);
  };

  useEffect(() => {
    if (!scannerActive) return;
    let stream: MediaStream | null = null;
    let rafId = 0;
    const videoEl = document.getElementById('tolitecno-qr-video') as HTMLVideoElement | null;

    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (!videoEl) return;
        videoEl.srcObject = stream;
        await videoEl.play();

        const DetectorCtor = (window as unknown as {
          BarcodeDetector: new (opts: { formats: string[] }) => {
            detect: (el: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
          };
        }).BarcodeDetector;
        const detector = new DetectorCtor({ formats: ['qr_code'] });

        const scanFrame = async () => {
          if (!videoEl) return;
          try {
            const codes = await detector.detect(videoEl);
            if (codes.length > 0) {
              const raw = codes[0].rawValue;
              let extractedId = raw.trim();
              try {
                const parsedUrl = new URL(raw);
                const param = parsedUrl.searchParams.get('driver');
                if (param) extractedId = param;
              } catch {
                // plain code
              }
              const match = drivers.find(
                (d) =>
                  d.id === extractedId ||
                  d.driverCode === extractedId ||
                  d.plate === extractedId.toUpperCase()
              );
              if (match) {
                setSelectedDriver(match);
                setScannerActive(false);
                return;
              }
            }
          } catch {
            // keep scanning
          }
          rafId = requestAnimationFrame(() => void scanFrame());
        };
        rafId = requestAnimationFrame(() => void scanFrame());
      } catch {
        setScannerError('No se pudo acceder a la cámara. Verifica permisos o busca por placa.');
        setScannerActive(false);
      }
    }

    void startCamera();
    return () => {
      cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [scannerActive, drivers]);

  const filteredDrivers = drivers.filter((d) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      d.plate.toLowerCase().includes(q) ||
      d.driverCode.toLowerCase().includes(q) ||
      d.fullName.toLowerCase().includes(q) ||
      d.internalNumber.toLowerCase().includes(q)
    );
  });

  const handleStartRide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveDriver) return;
    setRideError(null);

    const parsed = rideCreateSchema.safeParse({
      driverId: effectiveDriver.id,
      passengerName,
      pickupLabel:
        pickupLabel.trim() || `Punto GPS (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
      pickupLat: coords.lat,
      pickupLng: coords.lng,
      destinationLabel,
      fareAmount,
    });

    if (!parsed.success) {
      setRideError('Completa el destino y verifica la tarifa estimada.');
      return;
    }

    const ticketCode = generateTicketCode();
    const departureTimeLabel = new Date().toLocaleTimeString('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
    });

    setStartingRide(true);
    try {
      const payload = {
        ticketCode,
        driverId: effectiveDriver.id,
        driverName: effectiveDriver.fullName,
        driverPlate: effectiveDriver.plate,
        internalNumber: effectiveDriver.internalNumber,
        passengerName: parsed.data.passengerName || '',
        pickupLabel: parsed.data.pickupLabel,
        pickupLat: parsed.data.pickupLat,
        pickupLng: parsed.data.pickupLng,
        destinationLabel: parsed.data.destinationLabel,
        currentLat: parsed.data.pickupLat,
        currentLng: parsed.data.pickupLng,
        fareAmount: parsed.data.fareAmount,
        departureTimeLabel,
        status: 'en_curso',
        rating: 0,
        ratingTags: [],
        ratingComment: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'rides', ticketCode), payload);

      // Increment totalRides on driver public card safely
      try {
        await updateDoc(doc(db, 'drivers', effectiveDriver.id), {
          totalRides: (effectiveDriver.totalRides || 0) + 1,
          updatedAt: serverTimestamp(),
        });
        onDriverUpdated(effectiveDriver.id, {
          totalRides: (effectiveDriver.totalRides || 0) + 1,
        });
      } catch {
        // Non-blocking if concurrent increment
      }

      const created: RideRecord = {
        id: ticketCode,
        ticketCode,
        driverId: effectiveDriver.id,
        driverName: effectiveDriver.fullName,
        driverPlate: effectiveDriver.plate,
        internalNumber: effectiveDriver.internalNumber,
        passengerName: parsed.data.passengerName || '',
        pickupLabel: parsed.data.pickupLabel,
        pickupLat: parsed.data.pickupLat,
        pickupLng: parsed.data.pickupLng,
        destinationLabel: parsed.data.destinationLabel,
        currentLat: parsed.data.pickupLat,
        currentLng: parsed.data.pickupLng,
        fareAmount: parsed.data.fareAmount,
        departureTimeLabel,
        status: 'en_curso',
        rating: 0,
        ratingTags: [],
        ratingComment: '',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      setActiveRide(created);
      setRatingSubmitted(false);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('tolitecno_last_ride_id', ticketCode);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `rides/${ticketCode}`);
      setRideError('No se pudo registrar el viaje. Intenta nuevamente.');
    } finally {
      setStartingRide(false);
    }
  };

  const handleFinishRide = async () => {
    if (!activeRide) return;
    setFinishingRide(true);
    try {
      await updateDoc(doc(db, 'rides', activeRide.id), {
        status: 'finalizado',
        updatedAt: serverTimestamp(),
      });
      setActiveRide({ ...activeRide, status: 'finalizado' });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rides/${activeRide.id}`);
    } finally {
      setFinishingRide(false);
    }
  };

  const toggleTag = (tag: string) => {
    setRatingTags((prev) =>
      prev.includes(tag)
        ? prev.filter((t) => t !== tag)
        : prev.length < 6
          ? [...prev, tag]
          : prev
    );
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRide) return;
    setSavingRating(true);
    try {
      await updateDoc(doc(db, 'rides', activeRide.id), {
        rating: ratingValue,
        ratingTags: ratingTags.slice(0, 6),
        ratingComment: ratingComment.trim().slice(0, 400),
        updatedAt: serverTimestamp(),
      });

      const targetDriver =
        drivers.find((d) => d.id === activeRide.driverId) || effectiveDriver;
      if (targetDriver) {
        const nextTotalRatings = (targetDriver.totalRatings || 0) + 1;
        const nextAvg = Number(
          (
            ((targetDriver.avgRating || 0) * (targetDriver.totalRatings || 0) +
              ratingValue) /
            nextTotalRatings
          ).toFixed(2)
        );
        try {
          await updateDoc(doc(db, 'drivers', targetDriver.id), {
            avgRating: nextAvg,
            totalRatings: nextTotalRatings,
            updatedAt: serverTimestamp(),
          });
          onDriverUpdated(targetDriver.id, {
            avgRating: nextAvg,
            totalRatings: nextTotalRatings,
          });
        } catch {
          // non-blocking
        }
      }

      setActiveRide({
        ...activeRide,
        rating: ratingValue,
        ratingTags,
        ratingComment: ratingComment.trim(),
      });
      setRatingSubmitted(true);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rides/${activeRide.id}`);
    } finally {
      setSavingRating(false);
    }
  };

  const docRows = effectiveDriver
    ? [
        { label: 'Licencia de conducción', date: effectiveDriver.licenseExpiry },
        { label: 'SOAT', date: effectiveDriver.soatExpiry },
        { label: 'Revisión Técnico-Mecánica', date: effectiveDriver.rtmExpiry },
        { label: 'Tarjeta de operación', date: effectiveDriver.operationCardExpiry },
        { label: 'Seguro RCC / RCE', date: effectiveDriver.insuranceExpiry },
      ]
    : [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold text-amber-700">Verificación del pasajero</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">
            Verifica tu taxi y genera tu ticket por WhatsApp
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            Escanea la calcomanía de la puerta o busca por placa para confirmar que el conductor
            está verificado, registrar tu hora de salida y ubicación GPS, y calificar el viaje.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleOpenScanner()}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
        >
          <Camera className="h-4 w-4" />
          Escanear QR con cámara
        </button>
      </div>

      {scannerError && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {scannerError}
        </div>
      )}

      {scannerActive && (
        <div className="mb-6 overflow-hidden rounded-xl border border-slate-300 bg-slate-950 p-4 text-white">
          <div className="flex items-center justify-between pb-3">
            <p className="text-sm font-semibold">Apunta al código QR de la puerta del taxi</p>
            <button
              type="button"
              onClick={() => setScannerActive(false)}
              className="rounded-lg p-1.5 hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <video id="tolitecno-qr-video" className="mx-auto max-h-72 w-full rounded-lg object-cover" />
        </div>
      )}

      {/* Search & Selector */}
      {!activeRide && (
        <div className="mb-8 rounded-xl border border-slate-200 bg-white p-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por placa (ej. WMK-482), número interno, nombre o código..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>

          {filteredDrivers.length > 0 && (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {filteredDrivers.slice(0, 8).map((d) => {
                const active = effectiveDriver?.id === d.id;
                const verified = d.verificationStatus === 'verificado';
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedDriver(d)}
                    className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-500 bg-amber-50/60'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                        {d.plate}
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          verified ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {VERIFICATION_LABELS[d.verificationStatus]}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs font-medium text-slate-700">
                      {d.fullName}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Interno #{d.internalNumber} ·{' '}
                      {d.totalRatings > 0 ? `${d.avgRating.toFixed(1)} ★` : 'Nuevo'}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {!loadingDriver && filteredDrivers.length === 0 && (
            <p className="mt-4 text-sm text-slate-500">
              No se encontraron taxis con ese criterio.
            </p>
          )}
        </div>
      )}

      {/* Active Ticket + WhatsApp + Finish + Rating */}
      {activeRide && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold text-emerald-700">
                  {activeRide.status === 'en_curso'
                    ? 'Viaje registrado en curso'
                    : 'Viaje finalizado'}
                </p>
                <h2 className="mt-0.5 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
                  {activeRide.ticketCode}
                </h2>
              </div>
              <span className="text-xs font-semibold text-slate-600 tabular-nums">
                {RIDE_STATUS_LABELS[activeRide.status]} · {activeRide.departureTimeLabel}
              </span>
            </div>

            <dl className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">Conductor</dt>
                <dd className="font-semibold text-slate-900">{activeRide.driverName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Placa y número interno</dt>
                <dd className="font-mono font-bold text-slate-900 tabular-nums">
                  {activeRide.driverPlate} · #{activeRide.internalNumber}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Ubicación de recogida</dt>
                <dd className="font-medium text-slate-900">{activeRide.pickupLabel}</dd>
                <dd className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {activeRide.pickupLat.toFixed(5)}, {activeRide.pickupLng.toFixed(5)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Destino</dt>
                <dd className="font-medium text-slate-900">{activeRide.destinationLabel}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Pasajero</dt>
                <dd className="font-medium text-slate-900">
                  {activeRide.passengerName || 'Anónimo'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Tarifa</dt>
                <dd className="font-mono text-base font-extrabold text-slate-900 tabular-nums">
                  {formatCOP(activeRide.fareAmount)}
                </dd>
              </div>
            </dl>

            <div className="mt-7 flex flex-wrap gap-3">
              <a
                href={buildWhatsAppTicketUrl({
                  ticketCode: activeRide.ticketCode,
                  driverName: activeRide.driverName,
                  driverPlate: activeRide.driverPlate,
                  internalNumber: activeRide.internalNumber,
                  pickupLabel: activeRide.pickupLabel,
                  pickupLat: activeRide.pickupLat,
                  pickupLng: activeRide.pickupLng,
                  destinationLabel: activeRide.destinationLabel,
                  departureTimeLabel: activeRide.departureTimeLabel,
                  fareAmount: activeRide.fareAmount,
                  statusLabel: RIDE_STATUS_LABELS[activeRide.status],
                  verifyUrl: buildVerificationUrl(activeRide.driverId),
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
              >
                <MessageCircle className="h-4 w-4" />
                Enviar ticket por WhatsApp
              </a>

              <button
                type="button"
                onClick={() => void downloadRideTicketPDF(activeRide)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Descargar PDF
              </button>

              {activeRide.status === 'en_curso' && (
                <button
                  type="button"
                  onClick={() => void handleFinishRide()}
                  disabled={finishingRide}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  {finishingRide && <Loader2 className="h-4 w-4 animate-spin" />}
                  Finalizar viaje
                </button>
              )}
            </div>

            <div className="mt-6 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => {
                  setActiveRide(null);
                  setRatingSubmitted(false);
                  if (typeof window !== 'undefined') {
                    window.localStorage.removeItem('tolitecno_last_ride_id');
                  }
                }}
                className="text-xs font-semibold text-amber-700 hover:text-amber-800 cursor-pointer"
              >
                Iniciar otro viaje o verificar otro vehículo
              </button>
            </div>
          </div>

          {/* Rating Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h3 className="text-lg font-bold text-slate-900">Califica tu viaje</h3>
            <p className="mt-1 text-xs text-slate-600">
              {activeRide.status === 'en_curso'
                ? 'Finaliza el viaje al llegar a tu destino para enviar tu calificación.'
                : 'Tu opinión ayuda a mantener la calidad y seguridad de TOLITECNO.'}
            </p>

            {ratingSubmitted ? (
              <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-5 text-center">
                <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
                <p className="mt-2 text-sm font-bold text-emerald-900">
                  ¡Gracias por tu calificación!
                </p>
                <p className="mt-1 text-xs text-emerald-800 tabular-nums">
                  Registraste {activeRide.rating || ratingValue} / 5 estrellas para{' '}
                  {activeRide.driverPlate}.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitRating} className="mt-5 space-y-4">
                <div>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRatingValue(star)}
                        className="p-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded"
                        aria-label={`${star} estrellas`}
                      >
                        <Star
                          className={`h-8 w-8 transition-colors ${
                            star <= ratingValue
                              ? 'fill-amber-400 text-amber-500'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="ml-2 font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {ratingValue}/5
                    </span>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold text-slate-700">Aspectos destacados</p>
                  <div className="flex flex-wrap gap-2">
                    {RATING_TAG_OPTIONS.map((tag) => {
                      const selected = ratingTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            selected
                              ? 'border-amber-500 bg-amber-50 text-amber-900'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Comentario (opcional)
                  </label>
                  <textarea
                    rows={3}
                    value={ratingComment}
                    onChange={(e) => setRatingComment(e.target.value)}
                    placeholder="¿Cómo fue tu experiencia con el conductor?"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>

                <button
                  type="submit"
                  disabled={activeRide.status === 'en_curso' || savingRating}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer"
                >
                  {savingRating && <Loader2 className="h-4 w-4 animate-spin" />}
                  {activeRide.status === 'en_curso'
                    ? 'Finaliza el viaje para calificar'
                    : 'Enviar calificación'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Selected Driver Verification + Ride Form */}
      {!activeRide && effectiveDriver && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Verification Summary */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
            <div className="flex items-start gap-4">
              {effectiveDriver.photoUrl ? (
                <img
                  src={effectiveDriver.photoUrl}
                  alt={effectiveDriver.fullName}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 rounded-xl border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xl font-bold text-amber-400">
                  {effectiveDriver.fullName
                    .split(' ')
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join('')}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {effectiveDriver.verificationStatus === 'verificado' ? (
                    <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0" />
                  ) : (
                    <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0" />
                  )}
                  <span
                    className={`text-xs font-bold ${
                      effectiveDriver.verificationStatus === 'verificado'
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    Conductor {VERIFICATION_LABELS[effectiveDriver.verificationStatus]}
                  </span>
                </div>
                <h2 className="mt-1 truncate text-xl font-extrabold text-slate-900">
                  {effectiveDriver.fullName}
                </h2>
                <p className="text-xs text-slate-600 tabular-nums">
                  {effectiveDriver.vehicleBrand} {effectiveDriver.vehicleModel} (
                  {effectiveDriver.vehicleYear}) · {effectiveDriver.company}
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-4 border-y border-slate-200 py-4 text-sm tabular-nums">
              <div className="rounded-md bg-amber-400 px-3 py-1 font-mono text-lg font-extrabold text-slate-950">
                {effectiveDriver.plate}
              </div>
              <span className="text-slate-700 font-medium">
                Interno #{effectiveDriver.internalNumber}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                {effectiveDriver.totalRatings > 0
                  ? `${effectiveDriver.avgRating.toFixed(1)} (${effectiveDriver.totalRatings})`
                  : 'Sin calificaciones'}
              </span>
            </div>

            <div className="mt-5">
              <h3 className="text-xs font-bold text-slate-900">Estado de documentos y antecedentes</h3>
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                <li className="flex items-center justify-between py-2.5">
                  <span className="text-slate-600">Antecedentes disciplinarios</span>
                  <span
                    className={`font-semibold ${
                      effectiveDriver.disciplinaryStatus === 'sin_antecedentes'
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {DISCIPLINARY_LABELS[effectiveDriver.disciplinaryStatus]}
                  </span>
                </li>
                {docRows.map((row) => {
                  const days = daysUntilExpiry(row.date);
                  const isExp = days < 0;
                  const isSoon = days >= 0 && days <= 30;
                  return (
                    <li key={row.label} className="flex items-center justify-between py-2.5">
                      <span className="text-slate-600">{row.label}</span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums">
                        {isExp ? (
                          <span className="text-red-700">
                            Vencido ({formatShortDate(row.date)})
                          </span>
                        ) : isSoon ? (
                          <span className="inline-flex items-center gap-1 text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Por vencer ({formatShortDate(row.date)})
                          </span>
                        ) : (
                          <span className="text-emerald-700">
                            Al día ({formatShortDate(row.date)})
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* Start Ride Form */}
          <form
            onSubmit={handleStartRide}
            className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6"
          >
            <h3 className="text-lg font-bold text-slate-900">Registrar inicio de viaje</h3>
            <p className="mt-1 text-xs text-slate-600">
              Guarda la hora de salida y tu ubicación GPS para generar el ticket compartible por
              WhatsApp.
            </p>

            {rideError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {rideError}
              </div>
            )}

            <div className="mt-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Nombre del pasajero (opcional)
                </label>
                <input
                  type="text"
                  value={passengerName}
                  onChange={(e) => setPassengerName(e.target.value)}
                  placeholder="Tu nombre"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Ubicación donde se toma el servicio *
                  </label>
                  <button
                    type="button"
                    onClick={captureGPS}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800 cursor-pointer"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {gpsStatus === 'loading' ? 'Obteniendo GPS...' : 'Usar mi ubicación GPS'}
                  </button>
                </div>
                <input
                  type="text"
                  value={pickupLabel}
                  onChange={(e) => setPickupLabel(e.target.value)}
                  placeholder="Ej. Centro Comercial La Estación, Calle 60"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
                <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                  GPS: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                  {gpsStatus === 'ready' && ' · Ubicación capturada'}
                  {gpsStatus === 'error' && ' · Usando coordenada base editable'}
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Destino *</label>
                <input
                  type="text"
                  required
                  value={destinationLabel}
                  onChange={(e) => setDestinationLabel(e.target.value)}
                  placeholder="Ej. Aeropuerto Perales / Terminal de Transporte"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Tarifa estimada (COP) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5000000}
                    step={500}
                    value={fareAmount}
                    onChange={(e) => setFareAmount(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Hora de salida</label>
                  <div className="mt-1 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-700 tabular-nums">
                    <Clock className="h-4 w-4 text-slate-400" />
                    Automática al iniciar
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={startingRide}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60 cursor-pointer"
              >
                {startingRide && <Loader2 className="h-4 w-4 animate-spin" />}
                {startingRide ? 'Generando ticket...' : 'Iniciar viaje y generar ticket WhatsApp'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
