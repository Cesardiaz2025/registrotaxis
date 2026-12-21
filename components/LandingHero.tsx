'use client';

import React from 'react';
import Image from 'next/image';
import { motion } from 'motion/react';
import { ArrowRight, QrCode, ShieldCheck, FileText, MapPin } from 'lucide-react';
import type { AppView } from './Navbar';

interface LandingHeroProps {
  onNavigate: (view: AppView) => void;
  driverCount: number;
  verifiedCount: number;
}

export default function LandingHero({
  onNavigate,
  driverCount,
  verifiedCount,
}: LandingHeroProps) {
  return (
    <div className="bg-slate-50">
      {/* Split Hero Section */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col justify-center lg:col-span-6"
            >
              <p className="text-xs font-semibold text-amber-700">
                Movilidad verificada · Ibagué, Tolima
              </p>
              <h1
                className="mt-3 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08]"
                style={{ textWrap: 'balance' }}
              >
                Registro oficial y verificación QR para taxis TOLITECNO
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
                Documenta conductores, vehículos, pólizas vigentes y antecedentes disciplinarios en
                un solo expediente. Genera carnet digital, calcomanía para puertas, tickets por
                WhatsApp y monitoreo administrativo en tiempo real.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer whitespace-nowrap"
                >
                  Registrar conductor
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('verify')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <QrCode className="h-4 w-4 text-slate-700" />
                  Verificar un taxi
                </button>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-4 text-xs text-slate-500 tabular-nums">
                <span>Despacho oficial a info@tolitecno.com</span>
                <span aria-hidden="true">·</span>
                <span>{driverCount} conductores registrados</span>
                <span aria-hidden="true">·</span>
                <span>{verifiedCount} verificados</span>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="relative min-h-[300px] overflow-hidden rounded-xl border border-slate-200 bg-slate-900 lg:col-span-6"
            >
              <Image
                src="/images/hero-taxi.jpg"
                alt="Taxi urbano verificado TOLITECNO circulando por la ciudad"
                fill
                priority
                referrerPolicy="no-referrer"
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 50vw"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/15 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                <p className="text-sm font-semibold">Seguridad comprobable en cada puerta</p>
                <p className="mt-1 text-xs text-slate-200">
                  El pasajero escanea el QR, confirma documentos al día y comparte su ticket por
                  WhatsApp con ubicación GPS.
                </p>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Full-width 4-column Workflow Strip */}
      <section className="border-b border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => onNavigate('register')}
              className="group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 text-amber-700">
                <FileText className="h-4 w-4" />
                <span className="text-xs font-semibold tabular-nums">01. Registro y PDF</span>
              </div>
              <h2 className="mt-2 text-base font-bold text-slate-900 group-hover:text-amber-700 transition-colors">
                Expediente completo
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Datos del conductor, vehículo, SOAT, RTM, licencia y antecedentes disciplinarios con
                envío a info@tolitecno.com.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('credentials')}
              className="group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 text-amber-700">
                <ShieldCheck className="h-4 w-4" />
                <span className="text-xs font-semibold tabular-nums">02. Carnet y puerta</span>
              </div>
              <h2 className="mt-2 text-base font-bold text-slate-900 group-hover:text-amber-700 transition-colors">
                QR, carnet y calcomanía
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Descarga el carnet digital en PNG o PDF y la calcomanía de alta visibilidad para las
                puertas del vehículo.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('verify')}
              className="group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 text-amber-700">
                <QrCode className="h-4 w-4" />
                <span className="text-xs font-semibold tabular-nums">03. Ticket WhatsApp</span>
              </div>
              <h2 className="mt-2 text-base font-bold text-slate-900 group-hover:text-amber-700 transition-colors">
                Verificación y calificación
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Registra hora de salida y ubicación GPS, comparte el ticket por WhatsApp y califica
                el servicio al llegar.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 text-amber-700">
                <MapPin className="h-4 w-4" />
                <span className="text-xs font-semibold tabular-nums">04. Panel en vivo</span>
              </div>
              <h2 className="mt-2 text-base font-bold text-slate-900 group-hover:text-amber-700 transition-colors">
                Control e ingresos PDF
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Supervisa viajes activos en el mapa, gestiona el estado de los conductores y exporta
                reportes de ingresos en PDF.
              </p>
            </button>
          </div>
        </div>
      </section>

      {/* Secondary Asymmetric Proof Section */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 bg-slate-200 lg:col-span-6">
            <Image
              src="/images/qr-verification.jpg"
              alt="Pasajera escaneando el código QR en la puerta de un taxi verificado"
              fill
              referrerPolicy="no-referrer"
              className="object-cover"
              sizes="(max-width: 1024px) 100vw, 50vw"
            />
          </div>
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold text-slate-500">Confianza inmediata para el usuario</p>
            <h2
              className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              Cada taxi lleva su calcomanía con código QR conectado a la base de datos oficial
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-600">
              Antes de abordar, el pasajero escanea el QR de la puerta para confirmar identidad del
              conductor, placa, número interno, estado disciplinario y vigencia de documentos. Sus
              datos sensibles como cédula, dirección y teléfono permanecen protegidos y solo son
              accesibles por la administración.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-6 border-t border-slate-200 pt-6">
              <div>
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums">100%</p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Documentos con control de fecha de vencimiento
                </p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums">GPS + WA</p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Ticket instantáneo con ubicación y hora de salida
                </p>
              </div>
            </div>
            <div className="mt-7">
              <button
                type="button"
                onClick={() => onNavigate('credentials')}
                className="inline-flex items-center gap-2 text-sm font-bold text-amber-700 hover:text-amber-800 cursor-pointer"
              >
                Abrir estudio de carnet y calcomanía
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
