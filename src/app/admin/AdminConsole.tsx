"use client";

import { useEffect, useState } from "react";
import { LogoutButton } from "@/components/LogoutButton";

export function AdminConsole() {
  const [tab, setTab] = useState<"services" | "rates" | "complaints" | "medicines" | "packages" | "lookups">("services");
  const [search, setSearch] = useState("");
  const [services, setServices] = useState<any[]>([]);
  const [rates, setRates] = useState<any[]>([]);
  const [clinical, setClinical] = useState<any[]>([]);
  const [clinicalForm, setClinicalForm] = useState({ code: "", name: "", extra: "" });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [cache, setCache] = useState("");
  const [serviceForm, setServiceForm] = useState({
    code: "", name: "", department: "", category: "", type: "OPD",
    eyeRelated: false, rateEditable: true, maxDiscountPct: 10, active: true,
  });
  const [rateForm, setRateForm] = useState({
    serviceId: "", branch: "MAIN", bedCategory: "GENERAL", amountPaise: 0,
  });

  async function loadServices() {
    const response = await fetch(`/api/admin/services?q=${encodeURIComponent(search)}`);
    setCache(response.headers.get("X-Cache") || "");
    if (!response.ok) {
      setError("Could not load services");
      return;
    }
    setServices((await response.json()).services);
  }

  async function loadRates() {
    const response = await fetch("/api/admin/rates");
    setCache(response.headers.get("X-Cache") || "");
    if (!response.ok) {
      setError("Could not load rates");
      return;
    }
    setRates((await response.json()).rates);
  }

  async function loadClinical(section: typeof tab) {
    const response = await fetch(`/api/admin/clinical?section=${section}`);
    setCache(response.headers.get("X-Cache") || "");
    if (!response.ok) {
      setError("Could not load clinical masters");
      return;
    }
    setClinical((await response.json()).data);
  }

  useEffect(() => {
    if (tab === "services") loadServices();
    else if (tab === "rates") loadRates();
    else loadClinical(tab);
  }, [tab]);

  async function postJson(url: string, method: string, body: any) {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: method === "DELETE" ? undefined : JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Request failed");
    return data;
  }

  async function createService() {
    setError("");
    setSuccess("");
    try {
      await postJson("/api/admin/services", "POST", serviceForm);
      setSuccess("Service created");
      setServiceForm({ code: "", name: "", department: "", category: "", type: "OPD", eyeRelated: false, rateEditable: true, maxDiscountPct: 10, active: true });
      await loadServices();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not create service"); }
  }

  async function updateService(service: any) {
    setError("");
    try {
      await postJson(`/api/admin/services/${service.id}`, "PATCH", { ...service, active: !service.active });
      setSuccess("Service activated/deactivated");
      await loadServices();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not update service"); }
  }

  async function saveRate() {
    setError("");
    setSuccess("");
    try {
      await postJson("/api/admin/rates", "PUT", rateForm);
      setSuccess("Service rate updated; existing bill snapshots remain unchanged");
      await loadRates();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not update rate"); }
  }

  async function createClinical() {
    setError("");
    setSuccess("");
    try {
      let data: any = { code: clinicalForm.code, name: clinicalForm.name, active: true };
      if (tab === "medicines") data = { ...data, salt: clinicalForm.extra || undefined, form: "EYE_DROPS", strength: undefined };
      else if (tab === "packages") data = { ...data, operationType: clinicalForm.extra || "OTHER", eyeRelated: true, maxDiscountPct: 10 };
      else if (tab === "lookups") data = { type: clinicalForm.extra || "OTHER", code: clinicalForm.code, name: clinicalForm.name, active: true };
      await postJson("/api/admin/clinical", "POST", { section: tab, data });
      setSuccess("Clinical master record created");
      setClinicalForm({ code: "", name: "", extra: "" });
      await loadClinical(tab);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not create clinical master"); }
  }

  async function deactivateClinical(item: any) {
    setError("");
    setSuccess("");
    try {
      await postJson(`/api/admin/clinical/${tab}/${item.id}`, "DELETE", {});
      setSuccess("Clinical master record deactivated");
      await loadClinical(tab);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not deactivate clinical master"); }
  }

  function switchTab(next: typeof tab) {
    setTab(next);
    setError("");
    setSuccess("");
  }

  return (
    <main className="min-h-screen bg-slate-100">
      <header className="border-b border-slate-200 bg-white px-5 py-4">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between">
          <div><p className="text-xs font-bold uppercase tracking-widest text-cyan-700">Eye Hospital EMR</p><h1 className="text-2xl font-bold">Admin Console</h1></div>
          <div className="flex gap-3"><a href="/dashboard" className="self-center text-sm font-semibold text-cyan-700">Dashboard</a><LogoutButton /></div>
        </div>
      </header>
      <div className="mx-auto max-w-[1500px] px-5 py-5">
        <nav className="mb-5 flex flex-wrap gap-2">
          {([
            ["services", "Services"],
            ["rates", "Rates"],
            ["complaints", "Complaints"],
            ["medicines", "Medicines"],
            ["packages", "Surgery packages"],
            ["lookups", "Lookups"],
          ] as const).map(([key, label]) => (
            <button type="button" key={key} onClick={() => switchTab(key)} className={`rounded-lg border px-3 py-2 text-sm ${tab === key ? "border-cyan-700 bg-cyan-700 text-white" : "border-slate-300 bg-white"}`}>{label}</button>
          ))}
          {cache && <span className="ml-auto self-center rounded-full bg-slate-200 px-3 py-1 text-xs font-bold">X-Cache: {cache}</span>}
        </nav>
        {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {success && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</div>}

        {tab === "services" && (
          <section className="grid gap-5 lg:grid-cols-[360px_1fr]">
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="mb-3 font-bold">Create service</h2>
              <div className="space-y-2">
                {(["code","name","department","category"] as const).map((field) => <label key={field} className="block text-sm capitalize">{field}<input value={(serviceForm as any)[field]} onChange={(event) => setServiceForm({ ...serviceForm, [field]: event.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2" /></label>)}
                <label className="block text-sm">Type<select value={serviceForm.type} onChange={(event) => setServiceForm({ ...serviceForm, type: event.target.value })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2"><option>OPD</option><option>IPD</option><option>ALL</option></select></label>
                <label className="block text-sm">Maximum discount %<input type="number" min="0" max="100" value={serviceForm.maxDiscountPct} onChange={(event) => setServiceForm({ ...serviceForm, maxDiscountPct: Number(event.target.value) })} className="mt-1 w-full rounded border border-slate-300 px-3 py-2" /></label>
                <label className="flex gap-2 text-sm"><input type="checkbox" checked={serviceForm.eyeRelated} onChange={(event) => setServiceForm({ ...serviceForm, eyeRelated: event.target.checked })} /> Eye related</label>
                <label className="flex gap-2 text-sm"><input type="checkbox" checked={serviceForm.rateEditable} onChange={(event) => setServiceForm({ ...serviceForm, rateEditable: event.target.checked })} /> Rate editable</label>
                <button type="button" onClick={createService} className="w-full rounded bg-cyan-700 px-3 py-2 text-sm font-semibold text-white">Create service</button>
              </div>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex gap-2"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search code, name or department" className="flex-1 rounded border border-slate-300 px-3 py-2" /><button type="button" onClick={loadServices} className="rounded border border-slate-300 px-3 py-2">Search</button></div>
              <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th>Code</th><th>Name</th><th>Department</th><th>Type</th><th>Status</th><th></th></tr></thead><tbody>{services.map((service) => <tr key={service.id} className="border-b"><td className="py-2">{service.code}</td><td>{service.name}</td><td>{service.department}</td><td>{service.type}</td><td>{service.active ? "Active" : "Inactive"}</td><td><button type="button" onClick={() => updateService(service)} className="text-cyan-700">{service.active ? "Deactivate" : "Activate"}</button></td></tr>)}</tbody></table></div>
            </article>
          </section>
        )}

        {tab === "rates" && (
          <section className="grid gap-5 lg:grid-cols-[360px_1fr]">
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="mb-3 font-bold">Update service rate</h2>
              <div className="space-y-2">
                <select value={rateForm.serviceId} onChange={(event) => setRateForm({ ...rateForm, serviceId: event.target.value })} className="w-full rounded border border-slate-300 px-3 py-2"><option value="">Select service</option>{services.map((service) => <option key={service.id} value={service.id}>{service.code} - {service.name}</option>)}</select>
                <input value={rateForm.branch} onChange={(event) => setRateForm({ ...rateForm, branch: event.target.value })} placeholder="Branch" className="w-full rounded border border-slate-300 px-3 py-2" />
                <select value={rateForm.bedCategory} onChange={(event) => setRateForm({ ...rateForm, bedCategory: event.target.value })} className="w-full rounded border border-slate-300 px-3 py-2"><option>GENERAL</option><option>SEMI_PRIVATE</option><option>PRIVATE</option><option>SEMI_DELUXE</option><option>DELUXE</option></select>
                <input type="number" min="0" value={rateForm.amountPaise} onChange={(event) => setRateForm({ ...rateForm, amountPaise: Number(event.target.value) })} placeholder="Amount in paise" className="w-full rounded border border-slate-300 px-3 py-2" />
                <button type="button" onClick={saveRate} className="w-full rounded bg-cyan-700 px-3 py-2 text-sm font-semibold text-white">Save rate</button>
              </div>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="mb-3 font-bold">Service rates</h2><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th>Service</th><th>Branch</th><th>Bed</th><th>Paise</th><th>Cap</th></tr></thead><tbody>{rates.map((rate) => <tr key={rate.id} className="border-b"><td className="py-2">{rate.service.code}</td><td>{rate.branch}</td><td>{rate.bedCategory}</td><td>{rate.amountPaise}</td><td>{rate.service.maxDiscountPct}%</td></tr>)}</tbody></table></div></article>
          </section>
        )}

        {["complaints","medicines","packages","lookups"].includes(tab) && (
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 font-bold capitalize">{tab}</h2>
            <div className="mb-4 grid gap-2 md:grid-cols-[1fr_2fr_2fr_auto]">
              <input value={clinicalForm.code} onChange={(event) => setClinicalForm({ ...clinicalForm, code: event.target.value })} placeholder="Code" className="rounded border border-slate-300 px-3 py-2" />
              <input value={clinicalForm.name} onChange={(event) => setClinicalForm({ ...clinicalForm, name: event.target.value })} placeholder="Name" className="rounded border border-slate-300 px-3 py-2" />
              <input value={clinicalForm.extra} onChange={(event) => setClinicalForm({ ...clinicalForm, extra: event.target.value })} placeholder={tab === "medicines" ? "Active salt" : tab === "packages" ? "Operation type" : tab === "lookups" ? "Lookup type" : "Optional detail"} className="rounded border border-slate-300 px-3 py-2" />
              <button type="button" onClick={createClinical} className="rounded bg-cyan-700 px-3 py-2 text-sm font-semibold text-white">Create</button>
            </div>
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th>Code</th><th>Name</th><th>Details</th><th>Status</th></tr></thead><tbody>{clinical.map((item) => <tr key={item.id} className="border-b"><td className="py-2">{item.code}</td><td>{item.name}</td><td>{item.salt || item.operationType || item.type || "-"}</td><td>{item.active ? "Active" : "Inactive"}{item.active && <button type="button" onClick={() => deactivateClinical(item)} className="ml-2 text-red-600">Deactivate</button>}</td></tr>)}</tbody></table></div>
          </section>
        )}
      </div>
    </main>
  );
}
