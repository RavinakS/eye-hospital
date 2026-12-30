"use client";

import { FormEvent, useEffect, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";

type Patient = {
  id: string;
  mrn: string;
  uhid: string | null;
  firstName: string;
  lastName: string | null;
  dob: string | null;
  age: number | null;
  sex: string | null;
  phone: string;
};

type Visit = {
  id: string;
  tokenNumber: number;
  stage: string;
  patient: Patient;
};

export function FrontOfficeDashboard() {
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    gender: "",
    dob: "",
    age: "",
    mobile: "",
  });
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<Patient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [duplicates, setDuplicates] = useState<Patient[]>([]);
  const [queue, setQueue] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function refreshQueue() {
    const response = await fetch("/api/visits");
    if (response.ok) {
      const body = await response.json();
      setQueue(body.visits);
    }
  }

  useEffect(() => {
    refreshQueue();
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(async () => {
      if (!form.firstName.trim() || !/^[6-9]\d{9}$/.test(form.mobile)) {
        setDuplicates([]);
        return;
      }
      const params = new URLSearchParams({ firstName: form.firstName, mobile: form.mobile });
      const response = await fetch(`/api/patients/duplicates?${params}`);
      if (response.ok) {
        const body = await response.json();
        setDuplicates(body.patients);
      }
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [form.firstName, form.mobile]);

  async function runSearch() {
    setLoading(true);
    setError("");
    setSelectedPatient(null);
    try {
      const params = new URLSearchParams({ q: search });
      const response = await fetch(`/api/patients?${params}`);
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
      const payload = {
        firstName: form.firstName,
        lastName: form.lastName || undefined,
        gender: form.gender || undefined,
        dob: form.dob || undefined,
        age: form.age ? Number(form.age) : undefined,
        mobile: form.mobile,
      };
      const response = await fetch("/api/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) {
        if (body.duplicateWarning) setDuplicates(body.patients);
        throw new Error(body.error || "Registration failed");
      }
      setSuccess(`Patient registered with UHID ${body.patient.uhid}`);
      setSelectedPatient(body.patient);
      setDuplicates([]);
      setForm({ firstName: "", lastName: "", gender: "", dob: "", age: "", mobile: "" });
      await runSearch();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  async function createVisit(patient: Patient) {
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patientId: patient.id }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not create visit");
      setSuccess(body.reused ? "Existing visit for today selected" : "Visit created successfully");
      setSelectedPatient(patient);
      await refreshQueue();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create visit");
    } finally {
      setLoading(false);
    }
  }

  function selectPatient(patient: Patient) {
    setSelectedPatient(patient);
    setSuccess("");
    setError("");
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-5 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-cyan-700">Eye Hospital EMR</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Front Office</h1>
          </div>
          <a href="/dashboard" className="text-sm font-semibold text-cyan-700">Dashboard</a>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 px-5 py-6 lg:grid-cols-[380px_1fr]">
        <section className="space-y-6">
          <form onSubmit={registerPatient} className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 font-bold text-slate-900">Register patient</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="col-span-2 text-sm font-medium text-slate-700">
                First name *
                <input
                  value={form.firstName}
                  onChange={(event) => setForm({ ...form, firstName: event.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  required
                />
              </label>
              <label className="col-span-2 text-sm font-medium text-slate-700">
                Last name
                <input
                  value={form.lastName}
                  onChange={(event) => setForm({ ...form, lastName: event.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="text-sm font-medium text-slate-700">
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
              <label className="text-sm font-medium text-slate-700">
                Age
                <input
                  type="number"
                  min="0"
                  max="130"
                  value={form.age}
                  onChange={(event) => setForm({ ...form, age: event.target.value, dob: event.target.value ? "" : form.dob })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="col-span-2 text-sm font-medium text-slate-700">
                Date of birth
                <input
                  type="date"
                  value={form.dob}
                  onChange={(event) => setForm({ ...form, dob: event.target.value, age: event.target.value ? "" : form.age })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="col-span-2 text-sm font-medium text-slate-700">
                Mobile number *
                <input
                  inputMode="numeric"
                  pattern="[6-9][0-9]{9}"
                  maxLength={10}
                  value={form.mobile}
                  onChange={(event) => setForm({ ...form, mobile: event.target.value.replace(/\D/g, "") })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  required
                />
              </label>
            </div>

            {duplicates.length > 0 && (
              <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <p className="font-semibold">Possible duplicate patient</p>
                {duplicates.map((patient) => (
                  <button
                    type="button"
                    key={patient.id}
                    onClick={() => selectPatient(patient)}
                    className="mt-2 block w-full rounded-md bg-white px-3 py-2 text-left hover:bg-amber-100"
                  >
                    {patient.firstName} {patient.lastName || ""} - {patient.uhid || patient.mrn} - {patient.phone}
                  </button>
                ))}
                <p className="mt-2 text-xs">Select the existing patient instead of registering a duplicate.</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || duplicates.length > 0}
              className="mt-4 w-full rounded-lg bg-cyan-700 px-4 py-2.5 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Saving..." : "Register patient"}
            </button>
          </form>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 font-bold text-slate-900">Patient search</h2>
            <div className="flex gap-2">
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && runSearch()}
                placeholder="Name, mobile or UHID"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2"
              />
              <button type="button" onClick={runSearch} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">
                Search
              </button>
            </div>
            <div className="mt-3 max-h-64 space-y-2 overflow-auto">
              {searchResults.map((patient) => (
                <button
                  type="button"
                  key={patient.id}
                  onClick={() => selectPatient(patient)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-left text-sm hover:border-cyan-500"
                >
                  <span className="block font-semibold text-slate-900">{patient.firstName} {patient.lastName || ""}</span>
                  <span className="text-slate-500">{patient.uhid || patient.mrn} · {patient.phone}</span>
                </button>
              ))}
              {!loading && search && searchResults.length === 0 && (
                <p className="text-sm text-slate-500">No patients found.</p>
              )}
            </div>
          </section>
        </section>

        <section className="space-y-6">
          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {success && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</div>}

          {selectedPatient && (
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Patient details</p>
                  <h2 className="mt-1 text-xl font-bold text-slate-900">
                    {selectedPatient.firstName} {selectedPatient.lastName || ""}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{selectedPatient.uhid || selectedPatient.mrn} · {selectedPatient.phone}</p>
                  {(selectedPatient.age || selectedPatient.dob) && (
                    <p className="text-sm text-slate-600">
                      {selectedPatient.age ? `${selectedPatient.age} years` : new Date(selectedPatient.dob!).toLocaleDateString()}
                      {selectedPatient.sex ? ` · ${selectedPatient.sex}` : ""}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => createVisit(selectedPatient)}
                  className="rounded-lg bg-cyan-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Create today's visit
                </button>
              </div>
            </article>
          )}

          <article className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-bold text-slate-900">Today's visit queue</h2>
              <span className="text-sm text-slate-500">{queue.length} visits</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2">Token</th>
                    <th className="py-2">Patient</th>
                    <th className="py-2">UHID</th>
                    <th className="py-2">Mobile</th>
                    <th className="py-2">Stage</th>
                  </tr>
                </thead>
                <tbody>
                  {queue.map((visit) => (
                    <tr key={visit.id} className="border-b border-slate-100 last:border-0">
                      <td className="py-3 font-semibold">{visit.tokenNumber}</td>
                      <td className="py-3">{visit.patient.firstName} {visit.patient.lastName || ""}</td>
                      <td className="py-3">{visit.patient.uhid || visit.patient.mrn}</td>
                      <td className="py-3">{visit.patient.phone}</td>
                      <td className="py-3"><StatusBadge status={visit.stage} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {queue.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No visits today.</p>}
            </div>
          </article>
        </section>
      </div>
    </main>
  );
}
