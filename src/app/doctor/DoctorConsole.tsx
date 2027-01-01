"use client";

import { useEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";

type Visit = any;

export function DoctorConsole() {
  const [queue, setQueue] = useState<Visit[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [consultation, setConsultation] = useState<Visit | null>(null);
  const [masters, setMasters] = useState({ medicines: [], services: [], surgeryPackages: [] } as any);
  const [diagnosis, setDiagnosis] = useState({ name: "", eye: "BE", clinicalNotes: "", primary: true });
  const [prescription, setPrescription] = useState({ medicineId: "", dosage: "", frequency: "", duration: "", instructions: "", allergyOverrideReason: "" });
  const [allergyConflicts, setAllergyConflicts] = useState<any[]>([]);
  const [investigation, setInvestigation] = useState({ serviceId: "", eye: "BE", clinicalNotes: "", justification: "" });
  const [advice, setAdvice] = useState({ surgeryPackageId: "", eye: "BE", priority: "ROUTINE", clinicalNotes: "", anaesthesiaType: "LOCAL", payor: "SELF", bedCategory: "GENERAL" });
  const [reviewDate, setReviewDate] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [locked, setLocked] = useState(false);
  const [signLoading, setSignLoading] = useState(false);
  const signLock = useRef(false);

  async function refreshQueue() {
    const response = await fetch("/api/doctor/queue");
    if (response.ok) setQueue((await response.json()).visits);
  }

  async function loadConsultation(visitId: string) {
    setSelectedId(visitId);
    setError("");
    setSuccess("");
    const response = await fetch(`/api/doctor/consultation/${visitId}`);
    if (!response.ok) {
      setError("Could not load consultation");
      return;
    }
    const body = await response.json();
    setConsultation(body.visit);
    setLocked(body.locked);
    if (body.visit.reviewDate) setReviewDate(body.visit.reviewDate.slice(0, 10));
    else {
      const date = new Date();
      date.setDate(date.getDate() + 7);
      setReviewDate(date.toISOString().slice(0, 10));
    }
  }

  useEffect(() => {
    refreshQueue();
    fetch("/api/doctor/masters").then(async (response) => {
      if (response.ok) setMasters(await response.json());
    });
    const timer = window.setInterval(refreshQueue, 5000);
    return () => window.clearInterval(timer);
  }, []);

  async function postJson(url: string, body: any) {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error === "ALLERGY_CONFLICT" ? "Allergy conflict blocked this action" : data.error || "Request failed");
    return data;
  }

  async function addDiagnosis() {
    if (!consultation) return;
    setError("");
    setSuccess("");
    try {
      await postJson("/api/doctor/diagnoses", { visitId: consultation.id, diagnosis });
      setSuccess("Diagnosis saved");
      await loadConsultation(consultation.id);
      setDiagnosis({ name: "", eye: "BE", clinicalNotes: "", primary: true });
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not save diagnosis"); }
  }

  async function checkAndSaveMedicine() {
    if (!consultation) return;
    setError("");
    setSuccess("");
    try {
      const check = await postJson("/api/doctor/allergy-conflicts", {
        visitId: consultation.id,
        medicineIds: [prescription.medicineId],
      });
      setAllergyConflicts(check.conflicts);
      const result = await postJson("/api/doctor/prescriptions", {
        visitId: consultation.id,
        medicines: [{
          medicineId: prescription.medicineId,
          dosage: prescription.dosage,
          frequency: prescription.frequency,
          duration: prescription.duration,
          instructions: prescription.instructions || undefined,
          allergyOverrideReason: prescription.allergyOverrideReason || undefined,
        }],
      });
      setSuccess("Medicine prescription saved");
      setPrescription({ medicineId: "", dosage: "", frequency: "", duration: "", instructions: "", allergyOverrideReason: "" });
      await loadConsultation(consultation.id);
      void result;
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not save prescription"); }
  }

  async function addInvestigation() {
    if (!consultation) return;
    setError("");
    try {
      await postJson("/api/doctor/investigations", { visitId: consultation.id, order: investigation });
      setSuccess("Investigation ordered");
      await loadConsultation(consultation.id);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not order investigation"); }
  }

  async function saveSurgeryAdvice() {
    if (!consultation) return;
    setError("");
    try {
      await postJson("/api/doctor/surgery-advice", { visitId: consultation.id, advice });
      setSuccess("Surgery advice saved");
      await loadConsultation(consultation.id);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not save surgery advice"); }
  }

  async function saveFollowUp() {
    if (!consultation) return;
    setError("");
    try {
      await postJson("/api/doctor/follow-up", { visitId: consultation.id, reviewDate });
      setSuccess("Follow-up date saved");
      await loadConsultation(consultation.id);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not save follow-up"); }
  }

  async function signConsultation() {
    if (!consultation || signLock.current) return;
    signLock.current = true;
    setSignLoading(true);
    setError("");
    setSuccess("");
    try {
      const result = await postJson("/api/doctor/sign", { visitId: consultation.id });
      setSuccess(`Consultation signed. Patient routed to ${result.nextStage}.`);
      setConsultation(null);
      setSelectedId("");
      setLocked(false);
      setDiagnosis({ name: "", eye: "BE", clinicalNotes: "", primary: true });
      setPrescription({ medicineId: "", dosage: "", frequency: "", duration: "", instructions: "", allergyOverrideReason: "" });
      setInvestigation({ serviceId: "", eye: "BE", clinicalNotes: "", justification: "" });
      setAdvice({ surgeryPackageId: "", eye: "BE", priority: "ROUTINE", clinicalNotes: "", anaesthesiaType: "LOCAL", payor: "SELF", bedCategory: "GENERAL" });
      setReviewDate("");
      await refreshQueue();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign consultation");
    } finally {
      signLock.current = false;
      setSignLoading(false);
    }
  }

  function printPrescription() {
    window.print();
  }

  const eyeLabel = (eye: string) => eye === "RE_GT_LE" ? "RE>LE" : eye === "LE_GT_RE" ? "LE>RE" : eye;

  return (
    <main className="min-h-screen bg-slate-100 print:bg-white">

      <div className="mx-auto grid max-w-[1500px] gap-5 px-5 py-5 lg:grid-cols-[280px_1fr] print:block print:p-0">
        <aside className="rounded-xl border border-slate-200 bg-white p-4 print:hidden">
          <div className="mb-3 flex justify-between"><h2 className="font-bold">DOCTOR queue</h2><span className="text-xs text-slate-500">{queue.length}</span></div>
          <div className="space-y-2">
            {queue.map((visit) => (
              <button key={visit.id} type="button" onClick={() => loadConsultation(visit.id)} className={`w-full rounded-lg border p-3 text-left ${selectedId === visit.id ? "border-cyan-600 bg-cyan-50" : "border-slate-200"}`}>
                <p className="font-semibold">{visit.patient.firstName} {visit.patient.lastName || ""}</p>
                <p className="text-xs text-slate-500">{visit.patient.uhid || visit.patient.mrn}</p>
                <p className="mt-1 text-xs">Dr. {visit.doctor?.name || "Unassigned"}</p>
                <p className="mt-1 text-xs text-slate-500">{visit.optometryExamination?.lockedAt ? "Optometrist complete" : "Optometry pending"}</p>
              </button>
            ))}
          </div>
        </aside>

        <section className="min-w-0 space-y-4">
          {!consultation && <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500 print:hidden">Select a patient from the DOCTOR queue.</div>}
          {consultation && (
            <>
              <article className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap justify-between gap-3">
                  <div><p className="text-xs font-bold uppercase text-cyan-700">Patient</p><h2 className="text-xl font-bold">{consultation.patient.firstName} {consultation.patient.lastName || ""}</h2><p className="text-sm text-slate-600">{consultation.patient.uhid || consultation.patient.mrn} · {consultation.patient.phone}</p></div>
                  <div className="text-right"><StatusBadge status={consultation.stage} /><p className="mt-2 text-sm text-slate-600">Dr. {consultation.doctor?.name}</p></div>
                </div>
              </article>
              {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 print:hidden">{error}</div>}
              {success && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 print:hidden">{success}</div>}

              <fieldset disabled={locked} className="space-y-4 print:hidden">
                <article className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="mb-3 font-bold">Optometrist examination - read only</h3>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div><p className="text-xs font-semibold uppercase text-slate-500">Complaints</p>{consultation.complaints.map((item: any) => <p key={item.complaintId} className="mt-1 text-sm">{item.complaint.name} · {item.durationValue} {item.durationUnit} · {eyeLabel(item.eye)}</p>)}</div>
                    <div><p className="text-xs font-semibold uppercase text-slate-500">History</p><p className="mt-1 text-sm">Ocular: {consultation.optometryExamination?.ocularHistory || "-"}</p><p className="text-sm">Systemic: {consultation.optometryExamination?.systemicHistory || "-"}</p><p className="text-sm">Family: {consultation.optometryExamination?.familyHistory || "-"}</p></div>
                    <div><p className="text-xs font-semibold uppercase text-slate-500">Glasses Rx / Vision</p>{consultation.optometry.map((reading: any) => <p key={reading.id} className="mt-1 text-sm">{reading.eye}: Sph {reading.sph || "-"} Cyl {reading.cyl || "-"} Axis {reading.axis ?? "-"} Add {reading.add || "-"} · Near {reading.nearSph || "-"} · VA {reading.bcvaDistance || "-"}</p>)}</div>
                    <div><p className="text-xs font-semibold uppercase text-slate-500">IOP</p><p className="mt-1 text-sm">Method: {consultation.optometryExamination?.iopMethod || "-"}</p><p className="text-sm">RE {consultation.optometryExamination?.reIop ?? "-"} / corrected {consultation.optometryExamination?.reCorrectedIop ?? "-"} · CCT {consultation.optometryExamination?.reCct ?? "-"}</p><p className="text-sm">LE {consultation.optometryExamination?.leIop ?? "-"} / corrected {consultation.optometryExamination?.leCorrectedIop ?? "-"} · CCT {consultation.optometryExamination?.leCct ?? "-"}</p></div>
                  </div>
                  <p className="mt-3 text-sm"><strong>Allergies:</strong> {consultation.optometryExamination?.nkda ? "NKDA" : consultation.optometryExamination?.allergies?.map((item: any) => `${item.medicineName} (${item.medicineSalt || "-"})`).join(", ") || "-"}</p>
                </article>

                <article className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="mb-3 font-bold">Diagnosis</h3>
                  <div className="grid gap-2 md:grid-cols-[2fr_1fr_2fr_auto]"><input placeholder="Diagnosis name" value={diagnosis.name} onChange={(event) => setDiagnosis({ ...diagnosis, name: event.target.value })} className="rounded border border-slate-300 px-3 py-2" /><select value={diagnosis.eye} onChange={(event) => setDiagnosis({ ...diagnosis, eye: event.target.value })} className="rounded border border-slate-300 px-3 py-2"><option>RE</option><option>LE</option><option>BE</option><option>NA</option></select><input placeholder="Clinical notes" value={diagnosis.clinicalNotes} onChange={(event) => setDiagnosis({ ...diagnosis, clinicalNotes: event.target.value })} className="rounded border border-slate-300 px-3 py-2" /><button type="button" onClick={addDiagnosis} className="rounded bg-cyan-700 px-3 py-2 text-white">Add</button></div>
                  <div className="mt-3 space-y-1">{consultation.diagnoses.map((item: any) => <p key={item.id} className="text-sm">{item.name} · {eyeLabel(item.eye)} {item.clinicalNotes ? `· ${item.clinicalNotes}` : ""}</p>)}</div>
                </article>

                <article className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="mb-3 font-bold">Medicine prescription</h3>
                  {allergyConflicts.length > 0 && <div className="mb-3 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700">{allergyConflicts.map((item) => <p key={item.medicineId}>Allergy conflict: {item.medicineName} ({item.medicineSalt || "active ingredient"})</p>)}</div>}
                  <div className="grid gap-2 md:grid-cols-3"><select value={prescription.medicineId} onChange={(event) => { setPrescription({ ...prescription, medicineId: event.target.value, allergyOverrideReason: "" }); setAllergyConflicts([]); }} className="rounded border border-slate-300 px-3 py-2"><option value="">Select medicine</option>{masters.medicines.map((item: any) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><input placeholder="Dosage" value={prescription.dosage} onChange={(event) => setPrescription({ ...prescription, dosage: event.target.value })} className="rounded border border-slate-300 px-3 py-2" /><input placeholder="Frequency" value={prescription.frequency} onChange={(event) => setPrescription({ ...prescription, frequency: event.target.value })} className="rounded border border-slate-300 px-3 py-2" /><input placeholder="Duration" value={prescription.duration} onChange={(event) => setPrescription({ ...prescription, duration: event.target.value })} className="rounded border border-slate-300 px-3 py-2" /><input placeholder="Instructions" value={prescription.instructions} onChange={(event) => setPrescription({ ...prescription, instructions: event.target.value })} className="rounded border border-slate-300 px-3 py-2 md:col-span-2" /><textarea placeholder="Mandatory allergy override reason" value={prescription.allergyOverrideReason} onChange={(event) => setPrescription({ ...prescription, allergyOverrideReason: event.target.value })} className="rounded border border-slate-300 px-3 py-2 md:col-span-3" /><button type="button" onClick={checkAndSaveMedicine} className="rounded bg-cyan-700 px-3 py-2 text-white md:col-span-3">Save / Revalidate medicine</button></div>
                  <div className="mt-3">{consultation.prescriptions.flatMap((item: any) => item.lines).map((line: any) => <p key={line.id} className="text-sm">{line.medicine.name} · {line.dosage} · {line.frequency} · {line.duration} {line.instructions ? `· ${line.instructions}` : ""}{line.allergyOverrideReason ? ` · Override: ${line.allergyOverrideReason}` : ""}</p>)}</div>
                </article>

                <article className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="mb-3 font-bold">Investigations</h3>
                  <div className="grid gap-2 md:grid-cols-4"><select value={investigation.serviceId} onChange={(event) => setInvestigation({ ...investigation, serviceId: event.target.value })} className="rounded border border-slate-300 px-3 py-2"><option value="">Select service</option>{masters.services.map((item: any) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><select value={investigation.eye} onChange={(event) => setInvestigation({ ...investigation, eye: event.target.value })} className="rounded border border-slate-300 px-3 py-2"><option>RE</option><option>LE</option><option>BE</option></select><input placeholder="Clinical notes" value={investigation.clinicalNotes} onChange={(event) => setInvestigation({ ...investigation, clinicalNotes: event.target.value })} className="rounded border border-slate-300 px-3 py-2" /><button type="button" onClick={addInvestigation} className="rounded bg-cyan-700 px-3 py-2 text-white">Order</button></div>
                  <input placeholder="Duplicate-order justification (if needed)" value={investigation.justification} onChange={(event) => setInvestigation({ ...investigation, justification: event.target.value })} className="mt-2 w-full rounded border border-slate-300 px-3 py-2" />
                  <div className="mt-3">{consultation.investigations.map((item: any) => <p key={item.id} className="text-sm">{item.service.name} · {item.eye} · {item.status}</p>)}</div>
                </article>

                <article className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="mb-3 font-bold">Surgery advice</h3>
                  <div className="grid gap-2 md:grid-cols-4"><select value={advice.surgeryPackageId} onChange={(event) => setAdvice({ ...advice, surgeryPackageId: event.target.value })} className="rounded border border-slate-300 px-3 py-2"><option value="">Select package</option>{masters.surgeryPackages.map((item: any) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><select value={advice.eye} onChange={(event) => setAdvice({ ...advice, eye: event.target.value })} className="rounded border border-slate-300 px-3 py-2"><option>RE</option><option>LE</option><option>BE</option></select><select value={advice.priority} onChange={(event) => setAdvice({ ...advice, priority: event.target.value })} className="rounded border border-slate-300 px-3 py-2"><option>ROUTINE</option><option>URGENT</option></select><button type="button" onClick={saveSurgeryAdvice} className="rounded bg-cyan-700 px-3 py-2 text-white">Save advice</button></div>
                  <input placeholder="Clinical note" value={advice.clinicalNotes} onChange={(event) => setAdvice({ ...advice, clinicalNotes: event.target.value })} className="mt-2 w-full rounded border border-slate-300 px-3 py-2" />
                  <div className="mt-3">{consultation.surgeryAdvice.map((item: any) => <p key={item.id} className="text-sm">{item.surgeryPackage.name} · {item.eye} · {item.priority}</p>)}</div>
                </article>

                <article className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="mb-3 font-bold">Follow-up</h3>
                  <div className="flex gap-2"><input type="date" value={reviewDate} onChange={(event) => setReviewDate(event.target.value)} className="rounded border border-slate-300 px-3 py-2" /><button type="button" onClick={saveFollowUp} className="rounded border border-slate-300 px-3 py-2">Save follow-up</button></div>
                </article>
              </fieldset>

              <div className="flex justify-end gap-2 print:hidden"><button type="button" onClick={printPrescription} className="rounded-lg border border-slate-300 bg-white px-4 py-3 font-semibold">Print Prescription</button><button type="button" disabled={locked || signLoading} onClick={signConsultation} className="rounded-lg bg-cyan-700 px-5 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{signLoading ? "Signing Consultation..." : "Sign Consultation"}</button></div>

              <article className="hidden rounded border bg-white p-8 print:block">
                <h2 className="text-center text-xl font-bold">Eye Hospital EMR</h2>
                <h3 className="mt-6 font-bold">{consultation.patient.firstName} {consultation.patient.lastName || ""}</h3>
                <p>UHID: {consultation.patient.uhid || consultation.patient.mrn}</p>
                <p>Consultation date: {new Date(consultation.visitDate).toLocaleDateString()}</p>
                <p>Doctor: {consultation.doctor?.name}</p>
                <h4 className="mt-5 font-bold">Diagnosis</h4>{consultation.diagnoses.map((item: any) => <p key={item.id}>{item.name} · {eyeLabel(item.eye)}</p>)}
                <h4 className="mt-5 font-bold">Medicines</h4>{consultation.prescriptions.flatMap((item: any) => item.lines).map((line: any) => <p key={line.id}>{line.medicine.name} - {line.dosage}, {line.frequency}, {line.duration}. {line.instructions || ""}</p>)}
                <p className="mt-6">Follow-up: {reviewDate}</p>
              </article>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
