"use client";

import { FormEvent, useEffect, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { LogoutButton } from "@/components/LogoutButton";

type Patient = {
  id: string;
  mrn: string;
  uhid: string | null;
  firstName: string;
  lastName: string | null;
  dob: string | null;
  sex: string | null;
  phone: string;
};

type Doctor = {
  id: string;
  name: string;
  email: string;
};

type Visit = {
  id: string;
  tokenNumber: number;
  stage: "OPTOM" | "DOCTOR" | "COUNSELOR" | "BILLING" | "DONE";
  patient: Patient;
  doctor: Doctor | null;
};

const stages = ["OPTOM", "DOCTOR", "COUNSELOR", "BILLING", "DONE"] as const;

export function FrontOfficeDashboard() {
  const [form, setForm] = useState({ firstName: "", lastName: "", gender: "", dob: "", mobile: "" });
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<Patient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [duplicates, setDuplicates] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [doctorId, setDoctorId] = useState("");
  const [queue, setQueue] = useState<Visit[]>([]);
  const [overviewVisit, setOverviewVisit] = useState<Visit | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function refreshQueue() {
    const response = await fetch("/api/visits");
    if (response.ok) setQueue((await response.json()).visits);
  }

  useEffect(() => {
    refreshQueue();
    fetch("/api/doctors")
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Could not load doctors")))
      .then((body) => setDoctors(body.doctors))
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Could not load doctors"));

    const timer = window.setInterval(refreshQueue, 5000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(async () => {
      if (!form.firstName.trim() || !/^[6-9]\d{9}$/.test(form.mobile)) {
        setDuplicates([]);
        return;
      }
      const params = new URLSearchParams({ firstName: form.firstName, mobile: form.mobile });
      const response = await fetch(`/api/patients/duplicates?${params}`);
      if (response.ok) setDuplicates((await response.json()).patients);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [form.firstName, form.mobile]);

  async function runSearch() {
    setLoading(true);
    setError("");
    setSelectedPatient(null);
    try {
      const response = await fetch(`/api/patients?q=${encodeURIComponent(search)}`);
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Search failed");
      setSearchResults(body.patients);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Search failed");
    } finally {
      setLoading(false);
    }
  }

  async function registerPatient(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: form.firstName,
          lastName: form.lastName || undefined,
          gender: form.gender || undefined,
          dob: form.dob || undefined,
          mobile: form.mobile,
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        if (body.duplicateWarning) setDuplicates(body.patients);
        throw new Error(body.error || "Registration failed");
      }
      setSuccess(`Patient registered with UHID ${body.patient.uhid}`);
      setSelectedPatient(body.patient);
      setDuplicates([]);
      setForm({ firstName: "", lastName: "", gender: "", dob: "", mobile: "" });
      await runSearch();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  async function createVisit() {
    if (!selectedPatient) return;
    if (!doctorId) {
      setError("Select a doctor before creating the visit.");
      return;
    }
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patientId: selectedPatient.id, doctorId }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not create visit");
      setSuccess(body.reused ? "Existing OPD visit returned" : "OPD visit created in OPTOM queue");
      await refreshQueue();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create visit");
    } finally {
      setLoading(false);
    }
  }

  function selectPatient(patient: Patient) {
    setSelectedPatient(patient);
    setError("");
    setSuccess("");
  }

  return (
    <main className="min-h-screen bg-slate-100">
      <header className="border-b border-slate-200 bg-white px-5 py-4">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-cyan-700">Eye Hospital EMR</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Front Office Console</h1>
          </div>
          <a href="/dashboard" className="text-sm font-semibold text-cyan-700">Dashboard</a>
          <LogoutButton />
        </div>
      </header>

      <div className="mx-auto grid max-w-[1500px] gap-5 px-5 py-5 xl:grid-cols-[330px_1fr]">
        <aside className="space-y-5">
          <form onSubmit={registerPatient} className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 font-bold text-slate-900">Patient registration</h2>
            <div className="space-y-3">
              {[
                ["firstName", "First name", "text"],
                ["lastName", "Last name", "text"],
                ["dob", "Date of birth", "date"],
                ["mobile", "Mobile number", "tel"],
              ].map(([field, label, type]) => (
                <label key={field} className="block text-sm font-medium text-slate-700">
                  {label}{field === "firstName" || field === "mobile" ? " *" : ""}
                  <input
                    type={type}
                    required={field === "firstName" || field === "mobile"}
                    inputMode={field === "mobile" ? "numeric" : undefined}
                    pattern={field === "mobile" ? "[6-9][0-9]{9}" : undefined}
                    maxLength={field === "mobile" ? 10 : undefined}
                    value={form[field as keyof typeof form]}
                    onChange={(event) => setForm({
                      ...form,
                      [field]: field === "mobile" ? event.target.value.replace(/\D/g, "") : event.target.value,
                    })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </label>
              ))}
              <label className="block text-sm font-medium text-slate-700">
                Gender
                <select
                  value={form.gender}
                  onChange={(event) => setForm({ ...form, gender: event.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="">Select</option>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
              </label>
            </div>

            {duplicates.length > 0 && (
              <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <p className="font-semibold">Possible duplicate patient</p>
                {duplicates.map((patient) => (
                  <button type="button" key={patient.id} onClick={() => selectPatient(patient)} className="mt-2 block w-full rounded-md bg-white px-3 py-2 text-left">
                    {patient.firstName} {patient.lastName || ""} · {patient.uhid || patient.mrn} · {patient.phone}
                  </button>
                ))}
              </div>
            )}
            <button type="submit" disabled={loading || duplicates.length > 0} className="mt-4 w-full rounded-lg bg-cyan-700 px-4 py-2.5 font-semibold text-white disabled:opacity-50">
              {loading ? "Saving..." : "Register patient"}
            </button>
          </form>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 font-bold text-slate-900">Patient search</h2>
            <div className="flex gap-2">
              <input value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => event.key === "Enter" && runSearch()} placeholder="Name, mobile or UHID" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2" />
              <button type="button" onClick={runSearch} className="rounded-lg border border-slate-300 px-3 text-sm font-semibold">Search</button>
            </div>
            <div className="mt-3 max-h-56 space-y-2 overflow-auto">
              {searchResults.map((patient) => (
                <button type="button" key={patient.id} onClick={() => selectPatient(patient)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-left text-sm hover:border-cyan-500">
                  <span className="block font-semibold">{patient.firstName} {patient.lastName || ""}</span>
                  <span className="text-slate-500">{patient.uhid || patient.mrn} · {patient.phone}</span>
                </button>
              ))}
            </div>
          </section>
        </aside>

        <section className="min-w-0 space-y-5">
          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {success && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</div>}

          {selectedPatient && (
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500">Selected patient</p>
                  <h2 className="text-xl font-bold">{selectedPatient.firstName} {selectedPatient.lastName || ""}</h2>
                  <p className="text-sm text-slate-600">{selectedPatient.uhid || selectedPatient.mrn} · {selectedPatient.phone}</p>
                </div>
                <div className="flex items-end gap-2">
                  <label className="text-sm font-medium text-slate-700">
                    Doctor *
                    <select value={doctorId} onChange={(event) => setDoctorId(event.target.value)} className="mt-1 block min-w-52 rounded-lg border border-slate-300 px-3 py-2">
                      <option value="">Select doctor</option>
                      {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}
                    </select>
                  </label>
                  <button type="button" disabled={loading} onClick={createVisit} className="rounded-lg bg-cyan-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                    Create OPD visit
                  </button>
                </div>
              </div>
            </article>
          )}

          <section className="overflow-x-auto">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-bold text-slate-900">Today's patient queue</h2>
              <span className="text-xs text-slate-500">Auto-refreshes every 5 seconds</span>
            </div>
            <div className="grid min-w-[940px] grid-cols-5 gap-3">
              {stages.map((stage) => {
                const visits = queue.filter((visit) => visit.stage === stage);
                return (
                  <article key={stage} className="min-h-72 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="mb-3 flex items-center justify-between">
                      <StatusBadge status={stage} />
                      <span className="text-xs text-slate-500">{visits.length}</span>
                    </div>
                    <div className="space-y-2">
                      {visits.map((visit) => (
                        <button type="button" key={visit.id} onClick={() => setOverviewVisit(visit)} className="w-full rounded-lg border border-slate-200 bg-white p-3 text-left shadow-sm hover:border-cyan-500">
                          <p className="font-semibold text-slate-900">#{visit.tokenNumber} {visit.patient.firstName} {visit.patient.lastName || ""}</p>
                          <p className="mt-1 text-xs text-slate-500">{visit.patient.uhid || visit.patient.mrn}</p>
                          <p className="mt-1 text-xs text-slate-600">Dr. {visit.doctor?.name || "Unassigned"}</p>
                        </button>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </section>
      </div>

      {overviewVisit && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/30" onMouseDown={(event) => event.target === event.currentTarget && setOverviewVisit(null)}>
          <aside className="h-full w-full max-w-md bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-700">Patient overview</p>
                <h2 className="mt-1 text-xl font-bold">{overviewVisit.patient.firstName} {overviewVisit.patient.lastName || ""}</h2>
                <p className="text-sm text-slate-500">{overviewVisit.patient.uhid || overviewVisit.patient.mrn}</p>
              </div>
              <button type="button" onClick={() => setOverviewVisit(null)} className="rounded-md border border-slate-300 px-3 py-1.5">Close</button>
            </div>
            <div className="mt-6">
              {["Registration", "Optometrist", "Doctor", "Counselor", "Billing"].map((step, index) => (
                <div key={step} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <div className={`h-7 w-7 rounded-full text-center text-sm leading-7 ${index === 0 || (step === "Optometrist" && overviewVisit.stage !== "DONE") ? "bg-cyan-700 text-white" : "border border-slate-300 bg-white text-slate-400"}`}>{index + 1}</div>
                    {index < 4 && <div className="h-10 w-px bg-slate-200" />}
                  </div>
                  <div className="pt-1"><p className="text-sm font-semibold">{step}</p></div>
                </div>
              ))}
            </div>
            <div className="mt-6 rounded-lg bg-slate-50 p-4 text-sm">
              <p><span className="text-slate-500">Doctor:</span> {overviewVisit.doctor?.name || "Unassigned"}</p>
              <p className="mt-2"><span className="text-slate-500">Queue stage:</span> {overviewVisit.stage}</p>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
