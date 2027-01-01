"use client";

import { useEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";

type Visit = any;

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function CounselorConsole() {
  const [queue, setQueue] = useState<Visit[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [visit, setVisit] = useState<Visit | null>(null);
  const [masters, setMasters] = useState<any>(null);
  const [estimate, setEstimate] = useState<any>(null);
  const [form, setForm] = useState({
    surgeryPackageId: "", surgeonId: "", date: "", theatreId: "", slot: "",
    operationType: "CATARACT", anaesthesiaType: "LOCAL", eye: "BE",
    bedCategory: "GENERAL", payor: "SELF", clinicalNotes: "", followUpDate: "",
    discountPct: 0, serviceIds: [] as string[],
  });
  const [statusReason, setStatusReason] = useState("");
  const [approvalReason, setApprovalReason] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const statusLock = useRef(false);
  const bookingLock = useRef(false);

  async function refreshQueue() {
    const response = await fetch("/api/counselor/queue");
    if (response.ok) setQueue((await response.json()).visits);
  }

  useEffect(() => {
    refreshQueue();
    Promise.all([fetch("/api/counselor/masters"), refreshQueue()]).then(async ([response]) => {
      if (response.ok) {
        const body = await response.json();
        setMasters(body);
        setForm((current) => ({ ...current, date: body.defaultDate, followUpDate: body.defaultDate }));
      }
    });
    const timer = window.setInterval(refreshQueue, 5000);
    return () => window.clearInterval(timer);
  }, []);

  async function loadVisit(visitId: string) {
    setSelectedId(visitId);
    setError("");
    setSuccess("");
    const response = await fetch(`/api/counselor/booking/${visitId}`);
    if (!response.ok) {
      setError("Could not load counseling details");
      return;
    }
    const body = await response.json();
    setVisit(body.visit);
    const advice = body.visit.surgeryAdvice?.[0];
    const booking = body.visit.surgeryBookings?.[0];
    setForm({
      surgeryPackageId: booking?.surgeryPackageId || advice?.surgeryPackageId || "",
      surgeonId: booking?.surgeonId || "",
      date: booking?.date?.slice(0, 10) || masters?.defaultDate || "",
      theatreId: booking?.theatreId || "",
      slot: booking?.slot || "",
      operationType: booking?.operationType || "CATARACT",
      anaesthesiaType: booking?.anaesthesiaType || advice?.anaesthesiaType || "LOCAL",
      eye: booking?.eye || advice?.eye || "BE",
      bedCategory: booking?.bedCategory || advice?.bedCategory || "GENERAL",
      payor: booking?.payor || advice?.payor || "SELF",
      clinicalNotes: booking?.clinicalNotes || advice?.notes || "",
      followUpDate: booking?.followUpDate?.slice(0, 10) || masters?.defaultDate || "",
      discountPct: booking?.discountPct || 0,
      serviceIds: [],
    });
  }

  useEffect(() => {
    if (!form.surgeryPackageId || !form.bedCategory) return;
    const timer = window.setTimeout(async () => {
      const response = await fetch("/api/counselor/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          surgeryPackageId: form.surgeryPackageId,
          bedCategory: form.bedCategory,
          serviceIds: form.serviceIds,
          discountPct: form.discountPct,
        }),
      });
      if (response.ok) setEstimate((await response.json()).estimate);
      else setEstimate(null);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [form.surgeryPackageId, form.bedCategory, form.discountPct, form.serviceIds]);

  async function post(url: string, body: any) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || data.error || "Request failed");
    return data;
  }

  async function saveBooking() {
    if (!selectedId || bookingLock.current) return;
    bookingLock.current = true;
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      await post(`/api/counselor/booking/${selectedId}`, form);
      setSuccess("Surgery booking details saved");
      await loadVisit(selectedId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save booking");
    } finally {
      bookingLock.current = false;
      setLoading(false);
    }
  }

  async function setSurgeryStatus(status: "PENDING" | "CONFIRMED" | "POSTPONED" | "CANCELLED") {
    if (!selectedId || statusLock.current) return;
    statusLock.current = true;
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      const data = await post(`/api/counselor/status/${selectedId}`, {
        status,
        reason: statusReason || undefined,
        followUpDate: form.followUpDate || undefined,
      });
      setSuccess(status === "CONFIRMED" ? "Surgery confirmed and visit routed to Billing" : `Surgery status changed to ${status}`);
      setSelectedId("");
      setVisit(null);
      setStatusReason("");
      setApprovalReason("");
      setForm({
        surgeryPackageId: "", surgeonId: "", date: "", theatreId: "", slot: "",
        operationType: "CATARACT", anaesthesiaType: "LOCAL", eye: "BE",
        bedCategory: "GENERAL", payor: "SELF", clinicalNotes: "", followUpDate: "",
        discountPct: 0, serviceIds: [],
      });
      await refreshQueue();
      void data;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not change surgery status");
    } finally {
      statusLock.current = false;
      setLoading(false);
    }
  }

  async function approveDiscount() {
    const bookingId = visit?.surgeryBookings?.[0]?.id;
    if (!bookingId) {
      setError("Save the booking before requesting discount approval.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await post(`/api/counselor/discount-approval/${bookingId}`, { reason: approvalReason });
      setSuccess("Discount approved");
      await loadVisit(selectedId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not approve discount");
    } finally {
      setLoading(false);
    }
  }

  const currentBooking = visit?.surgeryBookings?.[0];
  const surgeryAdvice = visit?.surgeryAdvice?.[0];

  return (
    <main className="min-h-screen bg-slate-100">

      <div className="mx-auto grid max-w-[1500px] gap-5 px-5 py-5 lg:grid-cols-[280px_1fr]">
        <aside className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex justify-between"><h2 className="font-bold">COUNSELOR queue</h2><span className="text-xs text-slate-500">{queue.length}</span></div>
          <div className="space-y-2">
            {queue.map((item) => (
              <button type="button" key={item.id} onClick={() => loadVisit(item.id)} className={`w-full rounded-lg border p-3 text-left ${selectedId === item.id ? "border-cyan-600 bg-cyan-50" : "border-slate-200"}`}>
                <p className="font-semibold">{item.patient.firstName} {item.patient.lastName || ""}</p>
                <p className="text-xs text-slate-500">{item.patient.uhid || item.patient.mrn}</p>
                <p className="mt-1 text-xs">Dr. {item.doctor?.name || "-"}</p>
                <p className="mt-1 text-xs text-slate-500">{item.surgeryBookings?.[0]?.status || "PENDING"}</p>
              </button>
            ))}
          </div>
        </aside>

        <section className="min-w-0 space-y-4">
          {!visit && <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">Select a patient from the COUNSELOR queue.</div>}
          {visit && (
            <>
              {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
              {success && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</div>}

              <article className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap justify-between gap-3">
                  <div><p className="text-xs font-bold uppercase text-cyan-700">Patient</p><h2 className="text-xl font-bold">{visit.patient.firstName} {visit.patient.lastName || ""}</h2><p className="text-sm text-slate-600">{visit.patient.uhid || visit.patient.mrn} · {visit.patient.phone}</p></div>
                  <div className="text-right"><StatusBadge status={visit.stage} /><p className="mt-2 text-sm">Dr. {visit.doctor?.name}</p></div>
                </div>
              </article>

              <article className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="mb-3 font-bold">Signed doctor advice - read only</h3>
                {surgeryAdvice ? (
                  <div className="grid gap-2 md:grid-cols-3 text-sm"><p><strong>Package:</strong> {surgeryAdvice.surgeryPackage.name}</p><p><strong>Eye:</strong> {surgeryAdvice.eye}</p><p><strong>Priority:</strong> {surgeryAdvice.priority}</p><p className="md:col-span-3"><strong>Clinical note:</strong> {surgeryAdvice.notes || "-"}</p></div>
                ) : <p className="text-sm text-slate-500">No surgery advice is recorded.</p>}
              </article>

              <article className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="mb-3 font-bold">Surgery booking</h3>
                <div className="grid gap-3 md:grid-cols-3">
                  <label className="text-sm">Surgery package<select value={form.surgeryPackageId} onChange={(event) => setForm({ ...form, surgeryPackageId: event.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2"><option value="">Select package</option>{masters?.packages.map((item: any) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                  <label className="text-sm">Surgeon<select value={form.surgeonId} onChange={(event) => setForm({ ...form, surgeonId: event.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2"><option value="">Select surgeon</option>{masters?.surgeons.map((item: any) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                  <label className="text-sm">Surgery date<input type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2" /></label>
                  <label className="text-sm">Theatre<select value={form.theatreId} onChange={(event) => setForm({ ...form, theatreId: event.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2"><option value="">Select theatre</option>{masters?.theatres.map((item: any) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                  <label className="text-sm">OT slot<select value={form.slot} onChange={(event) => setForm({ ...form, slot: event.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2"><option value="">Select slot</option>{masters?.otSlots.map((slot: string) => <option key={slot}>{slot}</option>)}</select></label>
                  <label className="text-sm">Operation type<select value={form.operationType} onChange={(event) => setForm({ ...form, operationType: event.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2"><option>CATARACT</option><option>GLAUCOMA</option><option>RETINA</option><option>CORNEA</option><option>OCULOPLASTICS</option><option>OTHER</option></select></label>
                  <label className="text-sm">Anaesthesia<select value={form.anaesthesiaType} onChange={(event) => setForm({ ...form, anaesthesiaType: event.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2"><option>TOPICAL</option><option>LOCAL</option><option>GENERAL</option></select></label>
                  <label className="text-sm">Eye<select value={form.eye} onChange={(event) => setForm({ ...form, eye: event.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2"><option>RE</option><option>LE</option><option>BE</option></select></label>
                  <label className="text-sm">Bed category<select value={form.bedCategory} onChange={(event) => setForm({ ...form, bedCategory: event.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2"><option>GENERAL</option><option>SEMI_PRIVATE</option><option>PRIVATE</option><option>SEMI_DELUXE</option><option>DELUXE</option></select></label>
                  <label className="text-sm">Payor<select value={form.payor} onChange={(event) => setForm({ ...form, payor: event.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2"><option>SELF</option><option>INSURANCE</option><option>CORPORATE</option></select></label>
                  <label className="text-sm">Follow-up date<input type="date" value={form.followUpDate} onChange={(event) => setForm({ ...form, followUpDate: event.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2" /></label>
                  <label className="text-sm">Discount %<input type="number" min="0" max="100" value={form.discountPct} onChange={(event) => setForm({ ...form, discountPct: Number(event.target.value) })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2" /></label>
                  <label className="text-sm md:col-span-3">Clinical notes<textarea value={form.clinicalNotes} onChange={(event) => setForm({ ...form, clinicalNotes: event.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2" /></label>
                </div>

                {masters?.services && <div className="mt-4"><p className="mb-2 text-sm font-semibold">Applicable services</p><div className="flex flex-wrap gap-2">{masters.services.map((service: any) => <button type="button" key={service.id} onClick={() => setForm((current) => ({ ...current, serviceIds: current.serviceIds.includes(service.id) ? current.serviceIds.filter((id) => id !== service.id) : [...current.serviceIds, service.id] }))} className={`rounded border px-3 py-1.5 text-xs ${form.serviceIds.includes(service.id) ? "border-cyan-600 bg-cyan-50" : "border-slate-300"}`}>{service.name}</button>)}</div></div>}

                {estimate && <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-4 text-sm md:grid-cols-5"><p>Package: <strong>{rupees(estimate.packagePaise)}</strong></p><p>Services: <strong>{rupees(estimate.servicePaise)}</strong></p><p>Subtotal: <strong>{rupees(estimate.subtotalPaise)}</strong></p><p>Discount: <strong>{rupees(estimate.discountPaise)}</strong></p><p>Final: <strong>{rupees(estimate.estimatePaise)}</strong></p>{estimate.discountPct > estimate.maxDiscountPct && <p className="col-span-full text-red-700">Discount exceeds {estimate.maxDiscountPct}% cap; approval required.</p>}</div>}

                {form.discountPct > (estimate?.maxDiscountPct ?? 0) && <div className="mt-3 rounded border border-amber-300 bg-amber-50 p-3"><p className="text-sm font-semibold text-amber-900">Discount approval required</p><input value={approvalReason} onChange={(event) => setApprovalReason(event.target.value)} placeholder="Approval reason (minimum 5 characters)" className="mt-2 w-full rounded border border-amber-300 px-3 py-2" /><button type="button" disabled={!approvalReason.trim()} onClick={approveDiscount} className="mt-2 rounded bg-amber-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Approve discount</button></div>}

                <button type="button" disabled={loading || bookingLock.current} onClick={saveBooking} className="mt-4 rounded-lg bg-cyan-700 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{bookingLock.current ? "Saving Booking..." : "Save surgery booking"}</button>
              </article>

              <article className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="mb-3 font-bold">Surgery status</h3>
                <div className="flex flex-wrap items-end gap-2"><StatusBadge status={currentBooking?.status || "PENDING"} /><input value={statusReason} onChange={(event) => setStatusReason(event.target.value)} placeholder="Reason for postpone/cancel" className="min-w-64 flex-1 rounded border border-slate-300 px-3 py-2" /><button type="button" disabled={loading} onClick={() => setSurgeryStatus("PENDING")} className="rounded border border-slate-300 px-3 py-2">Pending</button><button type="button" disabled={loading} onClick={() => setSurgeryStatus("CONFIRMED")} className="rounded bg-emerald-700 px-3 py-2 text-white">Confirm surgery</button><button type="button" disabled={loading} onClick={() => setSurgeryStatus("POSTPONED")} className="rounded bg-amber-700 px-3 py-2 text-white">Postpone</button><button type="button" disabled={loading} onClick={() => setSurgeryStatus("CANCELLED")} className="rounded bg-red-700 px-3 py-2 text-white">Cancel</button></div>
              </article>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
