"use client";

import { useEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";

type Patient = { id: string; mrn: string; uhid: string | null; firstName: string; lastName: string | null; dob: string | null; age: number | null; sex: string | null; phone: string };
type Doctor = { id: string; name: string };
type Visit = { id: string; tokenNumber: number; stage: string; visitDate: string; patient: Patient; doctor: Doctor | null };
type Complaint = { id: string; code: string; name: string };
type Medicine = { id: string; code: string; name: string; salt: string | null };
type VisionEye = { unaidedDistance?: string; pinholeDistance?: string; glassesDistance?: string; bcvaDistance?: string; unaidedNear?: string; pinholeNear?: string; glassesNear?: string; bcvaNear?: string };
type RxEye = { sph?: string; cyl?: string; axis?: number; add?: string; nearSph?: string };
type Reading = VisionEye & RxEye & { eye: "RE" | "LE"; nearSphCalculated?: boolean };
type ComplaintEntry = { complaintId: string; durationValue: number; durationUnit: "D" | "W" | "M" | "Y"; eye: "RE" | "LE" | "BE" | "RE>LE" | "LE>RE" | "NA" };

function calculateNearSph(sph?: string, add?: string) {
  if (!sph || !add) return "";
  const value = (Number(sph.replace("+", "")) + Number(add.replace("+", "")));
  if (!Number.isFinite(value)) return "";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}`;
}

function calculateCorrected(iop: number, cct: number) {
  if (!Number.isFinite(iop) || !Number.isFinite(cct)) return "";
  return (Math.round((iop + (545 - cct) * 0.05) * 10) / 10).toFixed(1);
}

export function OptometristConsole() {
  const [queue, setQueue] = useState<Visit[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [selected, setSelected] = useState<Visit | null>(null);
  const [locked, setLocked] = useState(false);
  const [complaintEntries, setComplaintEntries] = useState<ComplaintEntry[]>([]);
  const [history, setHistory] = useState({ ocularHistory: "", systemicHistory: "", familyHistory: "", familyRelationship: "" });
  const [allergies, setAllergies] = useState({ nkda: false, allergies: [] as Array<{ medicineId?: string; medicineName: string; medicineSalt?: string; severity?: string }> });
  const [vision, setVision] = useState<{ RE: VisionEye; LE: VisionEye }>({ RE: {}, LE: {} });
  const [glassRx, setGlassRx] = useState<{ RE: RxEye; LE: RxEye }>({ RE: {}, LE: {} });
  const [iop, setIop] = useState({ iopMethod: "GAT", reIop: "", leIop: "", reCct: "", leCct: "" });
  const [saveStatus, setSaveStatus] = useState("");
  const [error, setError] = useState("");
  const [handoffMessage, setHandoffMessage] = useState("");
  const loadedVisit = useRef("");
  const autosaveRequest = useRef(0);
  const handoffLock = useRef(false);

  async function refreshQueue() {
    const response = await fetch("/api/optometrist/queue");
    if (response.ok) setQueue((await response.json()).visits);
  }

  useEffect(() => {
    refreshQueue();
    Promise.all([fetch("/api/complaints"), fetch("/api/medicines")]).then(async ([complaintResponse, medicineResponse]) => {
      if (complaintResponse.ok) setComplaints((await complaintResponse.json()).complaints);
      if (medicineResponse.ok) setMedicines((await medicineResponse.json()).medicines);
    });
    const timer = window.setInterval(refreshQueue, 5000);
    return () => window.clearInterval(timer);
  }, []);

  async function selectVisit(visit: Visit) {
    setSelected(visit);
    setError("");
    setHandoffMessage("");
    const response = await fetch(`/api/optometrist/examination/${visit.id}`);
    if (!response.ok) {
      setError("Could not load patient examination");
      return;
    }
    const body = await response.json();
    setLocked(body.visit.stage !== "OPTOM");
    setComplaintEntries(body.visit.complaints.map((item: { complaintId: string; durationValue: number | null; durationUnit: "D" | "W" | "M" | "Y" | null; eye: string | null }) => ({
      complaintId: item.complaintId,
      durationValue: item.durationValue || 1,
      durationUnit: item.durationUnit || "D",
      eye: item.eye === "RE_GT_LE" ? "RE>LE" : item.eye === "LE_GT_RE" ? "LE>RE" : item.eye || "NA",
    })));

    const exam = body.visit.optometryExamination;
    const previous = body.previousHistory;
    setHistory({
      ocularHistory: exam?.ocularHistory ?? previous?.ocularHistory ?? "",
      systemicHistory: exam?.systemicHistory ?? previous?.systemicHistory ?? "",
      familyHistory: exam?.familyHistory ?? previous?.familyHistory ?? "",
      familyRelationship: exam?.familyRelationship ?? previous?.familyRelationship ?? "",
    });
    setAllergies({
      nkda: exam?.nkda ?? false,
      allergies: (exam?.allergies?.length ? exam.allergies : previous?.allergies)?.map((item: { medicineId: string | null; medicineName: string; medicineSalt: string | null; severity: string | null }) => ({
        medicineId: item.medicineId || undefined,
        medicineName: item.medicineName,
        medicineSalt: item.medicineSalt || undefined,
        severity: item.severity || undefined,
      })) ?? [],
    });

    const readingMap = new Map<string, Reading>(body.visit.optometry.map((reading: Reading) => [reading.eye, reading]));
    for (const eye of ["RE", "LE"] as const) {
      const reading = readingMap.get(eye);
      if (reading) {
        setVision((current) => ({ ...current, [eye]: {
          unaidedDistance: reading.unaidedDistance || "",
          pinholeDistance: reading.pinholeDistance || "",
          glassesDistance: reading.glassesDistance || "",
          bcvaDistance: reading.bcvaDistance || "",
          unaidedNear: reading.unaidedNear || "",
          pinholeNear: reading.pinholeNear || "",
          glassesNear: reading.glassesNear || "",
          bcvaNear: reading.bcvaNear || "",
        } }));
        setGlassRx((current) => ({ ...current, [eye]: {
          sph: reading.sph || "",
          cyl: reading.cyl || "",
          axis: reading.axis ?? undefined,
          add: reading.add || "",
          nearSph: reading.nearSphCalculated ? "" : reading.nearSph || "",
        } }));
      }
    }
    setIop({
      iopMethod: exam?.iopMethod || "GAT",
      reIop: exam?.reIop?.toString() || "",
      leIop: exam?.leIop?.toString() || "",
      reCct: exam?.reCct?.toString() || "",
      leCct: exam?.leCct?.toString() || "",
    });
    loadedVisit.current = visit.id;
  }

  async function autosave(section: string, payload: unknown) {
    if (!selected || locked) return;
    const requestId = ++autosaveRequest.current;
    setSaveStatus("Saving...");
    try {
      const response = await fetch("/api/optometrist/autosave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitId: selected.id, section, payload }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Autosave failed");
      if (requestId !== autosaveRequest.current) return;
      setSaveStatus("Saved");
      setError("");
    } catch (caught) {
      setSaveStatus("Error");
      setError(caught instanceof Error ? caught.message : "Autosave failed");
    }
  }

  useEffect(() => {
    if (!selected || loadedVisit.current !== selected.id) return;
    const timer = window.setTimeout(() => autosave("complaints", { complaints: complaintEntries }), 1000);
    return () => window.clearTimeout(timer);
  }, [complaintEntries]);

  useEffect(() => {
    if (!selected || loadedVisit.current !== selected.id) return;
    const timer = window.setTimeout(() => autosave("history", history), 1000);
    return () => window.clearTimeout(timer);
  }, [history]);

  useEffect(() => {
    if (!selected || loadedVisit.current !== selected.id) return;
    const timer = window.setTimeout(() => autosave("allergies", allergies), 1000);
    return () => window.clearTimeout(timer);
  }, [allergies]);

  useEffect(() => {
    if (!selected || loadedVisit.current !== selected.id) return;
    const timer = window.setTimeout(() => autosave("vision", vision), 1000);
    return () => window.clearTimeout(timer);
  }, [vision]);

  useEffect(() => {
    if (!selected || loadedVisit.current !== selected.id) return;
    const timer = window.setTimeout(() => autosave("glassRx", glassRx), 1000);
    return () => window.clearTimeout(timer);
  }, [glassRx]);

  useEffect(() => {
    if (!selected || loadedVisit.current !== selected.id) return;
    const timer = window.setTimeout(() => {
      if (!iop.reIop || !iop.leIop || !iop.reCct || !iop.leCct) return;
      autosave("iop", {
        iopMethod: iop.iopMethod,
        reIop: Number(iop.reIop),
        leIop: Number(iop.leIop),
        reCct: Number(iop.reCct),
        leCct: Number(iop.leCct),
      });
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [iop]);

  async function handoff() {
    if (!selected || handoffLock.current) return;
    handoffLock.current = true;
    setSaveStatus("Saving...");
    setError("");
    setHandoffMessage("");
    const response = await fetch("/api/optometrist/handoff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visitId: selected.id }),
    });
    const body = await response.json();
    if (!response.ok) {
      setSaveStatus("Error");
      setError(body.error || "Handoff failed");
      handoffLock.current = false;
      return;
    }
    setSaveStatus("Saved");
    setHandoffMessage("Examination completed successfully and sent to Doctor.");
    setSelected(null);
    setLocked(false);
    setComplaintEntries([]);
    setHistory({ ocularHistory: "", systemicHistory: "", familyHistory: "", familyRelationship: "" });
    setAllergies({ nkda: false, allergies: [] });
    setVision({ RE: {}, LE: {} });
    setGlassRx({ RE: {}, LE: {} });
    setIop({ iopMethod: "GAT", reIop: "", leIop: "", reCct: "", leCct: "" });
    loadedVisit.current = "";
    handoffLock.current = false;
    await refreshQueue();
  }

  function addComplaint() {
    setComplaintEntries((current) => [...current, { complaintId: "", durationValue: 1, durationUnit: "D", eye: "BE" }]);
  }

  function addAllergy(medicine: Medicine) {
    setAllergies((current) => ({
      nkda: false,
      allergies: [...current.allergies, { medicineId: medicine.id, medicineName: medicine.name, medicineSalt: medicine.salt || undefined }],
    }));
  }

  const reNear = calculateNearSph(glassRx.RE.sph, glassRx.RE.add);
  const leNear = calculateNearSph(glassRx.LE.sph, glassRx.LE.add);

  return (
    <main className="min-h-screen bg-slate-100">
      <div className="mx-auto grid max-w-[1500px] gap-5 px-5 py-5 xl:grid-cols-[300px_1fr]">
        <aside className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">OPTOM queue</h2><span className="text-xs text-slate-500">{queue.length}</span></div>
          <div className="max-h-[calc(100vh-180px)] space-y-2 overflow-auto">
            {queue.map((visit) => (
              <button type="button" key={visit.id} onClick={() => selectVisit(visit)} className={`w-full rounded-lg border p-3 text-left ${selected?.id === visit.id ? "border-cyan-600 bg-cyan-50" : "border-slate-200 hover:border-cyan-400"}`}>
                <p className="font-semibold">{visit.patient.firstName} {visit.patient.lastName || ""}</p>
                <p className="text-xs text-slate-500">{visit.patient.uhid || visit.patient.mrn} · Token #{visit.tokenNumber}</p>
                <p className="mt-1 text-xs text-slate-600">Age {visit.patient.age ?? (visit.patient.dob ? Math.max(0, new Date().getFullYear() - new Date(visit.patient.dob).getFullYear()) : "-")} · {visit.patient.sex || "-"}</p>
                <p className="text-xs text-slate-600">{visit.patient.phone} · Dr. {visit.doctor?.name || "Unassigned"}</p>
                <p className="mt-1 text-xs text-slate-500">{new Date(visit.visitDate).toLocaleDateString()}</p>
              </button>
            ))}
          </div>
        </aside>

        <section className="min-w-0 space-y-4">
          {handoffMessage && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{handoffMessage}</div>}
          {!selected && <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">Select a patient from the OPTOM queue.</div>}
          {selected && (
            <>
              <article className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><p className="text-xs uppercase text-slate-500">Patient examination</p><h2 className="text-xl font-bold">{selected.patient.firstName} {selected.patient.lastName || ""}</h2><p className="text-sm text-slate-600">{selected.patient.uhid || selected.patient.mrn} · {selected.patient.phone} · Dr. {selected.doctor?.name || "Unassigned"}</p></div>
                  <div className="text-right"><StatusBadge status={selected.stage} /><p className={`mt-2 text-xs ${saveStatus === "Error" ? "text-red-600" : "text-slate-500"}`}>{saveStatus}</p></div>
                </div>
              </article>
              {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
              {handoffMessage && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{handoffMessage}</div>}

              <fieldset disabled={locked} className="space-y-4">
                <article className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="mb-3 font-bold">Complaints</h3>
                  {complaintEntries.map((entry, index) => (
                    <div key={index} className="mb-2 grid gap-2 md:grid-cols-[2fr_1fr_1fr_1fr_auto]">
                      <select value={entry.complaintId} onChange={(event) => setComplaintEntries((current) => current.map((item, i) => i === index ? { ...item, complaintId: event.target.value } : item))} className="rounded-lg border border-slate-300 px-3 py-2"><option value="">Complaint</option>{complaints.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
                      <input type="number" min="1" value={entry.durationValue} onChange={(event) => setComplaintEntries((current) => current.map((item, i) => i === index ? { ...item, durationValue: Number(event.target.value) } : item))} className="rounded-lg border border-slate-300 px-3 py-2" />
                      <select value={entry.durationUnit} onChange={(event) => setComplaintEntries((current) => current.map((item, i) => i === index ? { ...item, durationUnit: event.target.value as ComplaintEntry["durationUnit"] } : item))} className="rounded-lg border border-slate-300 px-3 py-2"><option>D</option><option>W</option><option>M</option><option>Y</option></select>
                      <select value={entry.eye} onChange={(event) => setComplaintEntries((current) => current.map((item, i) => i === index ? { ...item, eye: event.target.value as ComplaintEntry["eye"] } : item))} className="rounded-lg border border-slate-300 px-3 py-2"><option>RE</option><option>LE</option><option>BE</option><option>RE&gt;LE</option><option>LE&gt;RE</option><option>NA</option></select>
                      <button type="button" onClick={() => setComplaintEntries((current) => current.filter((_, i) => i !== index))} className="rounded-lg border border-red-200 px-3 text-red-600">Remove</button>
                    </div>
                  ))}
                  <button type="button" onClick={addComplaint} className="mt-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">Add complaint</button>
                </article>

                <article className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="mb-3 font-bold">Patient history</h3>
                  <div className="grid gap-3 md:grid-cols-2">
                    {(["ocularHistory", "systemicHistory", "familyHistory", "familyRelationship"] as const).map((field) => (
                      <label key={field} className="text-sm font-medium text-slate-700">{field.replace(/([A-Z])/g, " $1").replace(/^./, (value) => value.toUpperCase())}
                        <textarea value={history[field]} onChange={(event) => setHistory((current) => ({ ...current, [field]: event.target.value }))} className="mt-1 min-h-20 w-full rounded-lg border border-slate-300 px-3 py-2" />
                      </label>
                    ))}
                  </div>
                </article>

                <article className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="mb-3 font-bold">Drug allergies</h3>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={allergies.nkda} onChange={(event) => setAllergies({ nkda: event.target.checked, allergies: event.target.checked ? [] : allergies.allergies })} /> NKDA (No Known Drug Allergies)</label>
                  {!allergies.nkda && <div className="mt-3"><div className="mb-2 flex flex-wrap gap-2">{medicines.map((medicine) => <button type="button" key={medicine.id} onClick={() => addAllergy(medicine)} className="rounded-lg border border-slate-300 px-2 py-1 text-xs">{medicine.name}</button>)}</div>
                    {allergies.allergies.map((allergy, index) => <div key={`${allergy.medicineName}-${index}`} className="mb-2 flex items-center gap-2"><span className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm">{allergy.medicineName}</span><input value={allergy.severity || ""} onChange={(event) => setAllergies((current) => ({ ...current, allergies: current.allergies.map((item, i) => i === index ? { ...item, severity: event.target.value } : item) }))} placeholder="Severity" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><button type="button" onClick={() => setAllergies((current) => ({ ...current, allergies: current.allergies.filter((_, i) => i !== index) }))} className="text-sm text-red-600">Remove</button></div>)}
                  </div>}
                </article>

                <article className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="mb-3 font-bold">Vision examination</h3>
                  <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm"><thead><tr><th className="text-left"></th>{["Unaided distance","Pinhole distance","With glasses distance","BCVA distance","Unaided near","Pinhole near","With glasses near","BCVA near"].map((label) => <th key={label} className="px-1 pb-2 text-left text-xs">{label}</th>)}</tr></thead><tbody>{(["RE","LE"] as const).map((eye) => <tr key={eye}><th className="pr-2 text-left">{eye}</th>{(["unaidedDistance","pinholeDistance","glassesDistance","bcvaDistance","unaidedNear","pinholeNear","glassesNear","bcvaNear"] as const).map((field) => <td key={field} className="px-1 py-1"><input value={vision[eye][field] || ""} onChange={(event) => setVision((current) => ({ ...current, [eye]: { ...current[eye], [field]: event.target.value } }))} className="w-24 rounded border border-slate-300 px-2 py-1.5" /></td>)}</tr>)}</tbody></table></div>
                </article>

                <article className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="mb-3 font-bold">Glass prescription</h3>
                  <div className="grid gap-4 md:grid-cols-2">
                    {(["RE","LE"] as const).map((eye) => (
                      <div key={eye} className="rounded-lg border border-slate-200 p-4"><h4 className="mb-3 font-semibold">{eye}</h4><div className="grid grid-cols-2 gap-2">
                        {(["sph","cyl","axis","add"] as const).map((field) => <label key={field} className="text-xs font-medium uppercase">{field}<input type={field === "axis" ? "number" : "text"} min={field === "axis" ? 0 : undefined} max={field === "axis" ? 180 : undefined} value={glassRx[eye][field] ?? ""} onChange={(event) => setGlassRx((current) => ({ ...current, [eye]: { ...current[eye], [field]: field === "axis" ? (event.target.value ? Number(event.target.value) : undefined) : event.target.value } }))} className="mt-1 w-full rounded border border-slate-300 px-2 py-2" /></label>)}
                        <label className="col-span-2 text-xs font-medium uppercase">Near Sph {(!glassRx[eye].nearSph && (eye === "RE" ? reNear : leNear)) ? "(AUTO)" : "(MANUAL)"}
                          <input value={glassRx[eye].nearSph || (eye === "RE" ? reNear : leNear)} onChange={(event) => setGlassRx((current) => ({ ...current, [eye]: { ...current[eye], nearSph: event.target.value } }))} className="mt-1 w-full rounded border border-slate-300 px-2 py-2" />
                        </label>
                        <p className="col-span-2 text-xs text-slate-500">Calculated near Cyl/Axis remain unchanged: {glassRx[eye].cyl || "-"} / {glassRx[eye].axis ?? "-"}</p>
                      </div></div>
                    ))}
                  </div>
                </article>

                <article className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="mb-3 font-bold">IOP examination</h3>
                  <div className="grid gap-3 md:grid-cols-5">
                    <label className="text-sm">Method<select value={iop.iopMethod} onChange={(event) => setIop((current) => ({ ...current, iopMethod: event.target.value }))} className="mt-1 w-full rounded border border-slate-300 px-2 py-2"><option>GAT</option><option>NCT</option><option>I-Care</option><option>Tonopen</option></select></label>
                    {(["reIop","leIop","reCct","leCct"] as const).map((field) => <label key={field} className="text-sm">{field.replace(/([A-Z])/g," $1").toUpperCase()}<input type="number" step="0.1" value={iop[field]} onChange={(event) => setIop((current) => ({ ...current, [field]: event.target.value }))} className="mt-1 w-full rounded border border-slate-300 px-2 py-2" /></label>)}
                  </div>
                  <div className="mt-3 grid gap-3 md:grid-cols-2 text-sm"><p>Corrected RE IOP: <strong>{iop.reIop && iop.reCct ? calculateCorrected(Number(iop.reIop), Number(iop.reCct)) : "-"}</strong></p><p>Corrected LE IOP: <strong>{iop.leIop && iop.leCct ? calculateCorrected(Number(iop.leIop), Number(iop.leCct)) : "-"}</strong></p></div>
                </article>
              </fieldset>

              <div className="flex justify-end">
                <button type="button" disabled={locked || handoffLock.current} onClick={handoff} className="rounded-lg bg-cyan-700 px-5 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
                  {handoffLock.current ? "Completing Examination..." : locked ? "Examination completed" : "Complete Examination & Send to Doctor"}
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
