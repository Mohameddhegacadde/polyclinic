import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import Field, { invalid } from "../../components/reception/Field";
import PageHeader from "../../components/ui/PageHeader";
import PageLoader from "../../components/ui/PageLoader";
import { useOrganization } from "../../contexts/OrganizationContext";
import { usePermission } from "../../hooks/usePermission";
import { mailApi } from "../../services/mail";
import { organizationApi } from "../../services/organization";
import { errorMessage, fieldErrors } from "../../utils/apiError";

type Tab = "clinic" | "email";

const Settings = () => {
    const [tab, setTab] = useState<Tab>("clinic");
    return (
        <>
            <PageHeader title="Settings" crumbs={["Administration", "Settings"]} />
            <ul className="nav pc-tabs mb-3" role="tablist">
                <li><button type="button" className={`pc-tab${tab === "clinic" ? " active" : ""}`} onClick={() => setTab("clinic")}><i className="icon-building-2" />Clinic profile</button></li>
                <li><button type="button" className={`pc-tab${tab === "email" ? " active" : ""}`} onClick={() => setTab("email")}><i className="icon-mail" />Email (SMTP)</button></li>
            </ul>
            {tab === "clinic" ? <ClinicProfile /> : <EmailSettings />}
        </>
    );
};

const ClinicProfile = () => {
    const { hasPermission } = usePermission();
    const canEdit = hasPermission("edit organizations");
    const { setOrganization } = useOrganization();
    const { data, isLoading } = useQuery({ queryKey: ["admin", "org"], queryFn: () => organizationApi.getProfile() });
    const [f, setF] = useState<Record<string, string>>({});
    const [errors, setErrors] = useState<Record<string, string>>({});
    useEffect(() => {
        if (data) setF({ name: data.name ?? "", email: data.email ?? "", phone: data.phone ?? "", website_url: data.website_url ?? "", address: data.address ?? "", city: data.city ?? "", postal_code: data.postal_code ?? "", country: data.country ?? "" });
    }, [data]);

    const save = useMutation({
        mutationFn: () => organizationApi.updateProfile(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === "" && k !== "name" ? null : v])) as never),
        onSuccess: (org) => { toast.success("Clinic profile saved"); setOrganization({ ...data, ...org } as never); },
        onError: (e) => { const x = fieldErrors(e); setErrors(x); if (!Object.keys(x).length) toast.error(errorMessage(e)); },
    });
    const set = (k: string) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
    const submit = (e: FormEvent) => { e.preventDefault(); setErrors({}); save.mutate(); };
    if (isLoading) return <PageLoader />;

    return (
        <form className="card" onSubmit={submit} noValidate>
            <div className="card-header"><h5 className="card-title mb-0">Clinic profile</h5><span className="fs-12 text-muted">Shown in the app header, receipts and printed documents.</span></div>
            <div className="card-body">
                <fieldset disabled={!canEdit} className="row">
                    <Field label="Clinic name" required error={errors.name} className="col-md-6 mb-3"><input className={`form-control${invalid(errors.name)}`} placeholder="e.g. PolyClinic" value={f.name ?? ""} onChange={set("name")} /></Field>
                    <Field label="Email" error={errors.email} className="col-md-6 mb-3"><input type="email" className={`form-control${invalid(errors.email)}`} placeholder="info@clinic.com" value={f.email ?? ""} onChange={set("email")} /></Field>
                    <Field label="Phone" error={errors.phone} className="col-md-6 mb-3"><input type="tel" className={`form-control${invalid(errors.phone)}`} placeholder="e.g. +252 61 000 0000" value={f.phone ?? ""} onChange={set("phone")} /></Field>
                    <Field label="Website" error={errors.website_url} className="col-md-6 mb-3"><input className={`form-control${invalid(errors.website_url)}`} placeholder="https://www.clinic.com" value={f.website_url ?? ""} onChange={set("website_url")} /></Field>
                    <Field label="Address" error={errors.address} className="col-12 mb-3"><input className="form-control" placeholder="Street and building" value={f.address ?? ""} onChange={set("address")} /></Field>
                    <Field label="City" className="col-md-4 mb-3"><input className="form-control" placeholder="e.g. Mogadishu" value={f.city ?? ""} onChange={set("city")} /></Field>
                    <Field label="Postal code" className="col-md-4 mb-3"><input className="form-control" placeholder="Optional" value={f.postal_code ?? ""} onChange={set("postal_code")} /></Field>
                    <Field label="Country" className="col-md-4 mb-3"><input className="form-control" placeholder="e.g. Somalia" value={f.country ?? ""} onChange={set("country")} /></Field>
                </fieldset>
            </div>
            {canEdit && <div className="card-footer text-end"><button type="submit" className="btn btn-primary" disabled={save.isPending || !f.name}>{save.isPending && <span className="spinner-border spinner-border-sm me-2" />}Save changes</button></div>}
        </form>
    );
};

const EmailSettings = () => {
    const qc = useQueryClient();
    const { data, isLoading } = useQuery({ queryKey: ["admin", "mail"], queryFn: () => mailApi.getConfig() });
    const [f, setF] = useState<Record<string, string>>({ from_name: "", from_email: "", host: "", port: "587", encryption: "tls", username: "", password: "" });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [testTo, setTestTo] = useState("");
    useEffect(() => { if (data) setF({ from_name: data.from_name ?? "", from_email: data.from_email ?? "", host: data.host ?? "", port: String(data.port ?? 587), encryption: data.encryption ?? "tls", username: data.username ?? "", password: "" }); }, [data]);

    const save = useMutation({
        mutationFn: () => mailApi.updateConfig(f as never),
        onSuccess: () => { toast.success("Email settings saved"); qc.invalidateQueries({ queryKey: ["admin", "mail"] }); },
        onError: (e) => { const x = fieldErrors(e); setErrors(x); if (!Object.keys(x).length) toast.error(errorMessage(e)); },
    });
    const test = useMutation({
        mutationFn: () => mailApi.sendTestEmail({ test_email: testTo }),
        onSuccess: () => toast.success(`Test email sent to ${testTo}`),
        onError: (e) => toast.error(errorMessage(e)),
    });
    const set = (k: string) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
    if (isLoading) return <PageLoader />;

    return (
        <div className="row">
            <form className="col-lg-8" onSubmit={(e) => { e.preventDefault(); setErrors({}); save.mutate(); }} noValidate>
                <div className="card">
                    <div className="card-header"><h5 className="card-title mb-0">Outgoing email</h5><span className="fs-12 text-muted">Used for password resets and notifications.</span></div>
                    <div className="card-body row">
                        <Field label="From name" required error={errors.from_name} className="col-md-6 mb-3"><input className={`form-control${invalid(errors.from_name)}`} placeholder="e.g. PolyClinic" value={f.from_name} onChange={set("from_name")} /></Field>
                        <Field label="From email" required error={errors.from_email} className="col-md-6 mb-3"><input type="email" className={`form-control${invalid(errors.from_email)}`} placeholder="no-reply@clinic.com" value={f.from_email} onChange={set("from_email")} /></Field>
                        <Field label="SMTP host" required error={errors.host} className="col-md-6 mb-3"><input className={`form-control${invalid(errors.host)}`} placeholder="smtp.gmail.com" value={f.host} onChange={set("host")} /></Field>
                        <Field label="Port" required error={errors.port} className="col-md-3 mb-3"><input type="number" min={1} className={`form-control${invalid(errors.port)}`} placeholder="587" value={f.port} onChange={set("port")} /></Field>
                        <Field label="Encryption" required error={errors.encryption} className="col-md-3 mb-3">
                            <select className="form-select" value={f.encryption} onChange={set("encryption")}><option value="tls">TLS</option><option value="ssl">SSL</option><option value="none">None</option></select>
                        </Field>
                        <Field label="Username" required error={errors.username} className="col-md-6 mb-3"><input className={`form-control${invalid(errors.username)}`} placeholder="SMTP username" autoComplete="off" value={f.username} onChange={set("username")} /></Field>
                        <Field label="Password" error={errors.password} className="col-md-6 mb-3" hint="Leave blank to keep the saved password"><input type="password" autoComplete="new-password" className={`form-control${invalid(errors.password)}`} placeholder="SMTP password" value={f.password} onChange={set("password")} /></Field>
                    </div>
                    <div className="card-footer text-end"><button type="submit" className="btn btn-primary" disabled={save.isPending}>{save.isPending && <span className="spinner-border spinner-border-sm me-2" />}Save changes</button></div>
                </div>
            </form>
            <div className="col-lg-4">
                <div className="card">
                    <div className="card-header"><h5 className="card-title mb-0">Send a test email</h5><span className="fs-12 text-muted">Save the settings first, then check they work.</span></div>
                    <div className="card-body">
                        <Field label="Send to" className="mb-3"><input type="email" className="form-control" placeholder="you@example.com" value={testTo} onChange={(e) => setTestTo(e.target.value)} /></Field>
                        <button type="button" className="btn btn-outline-primary w-100" disabled={!testTo || test.isPending} onClick={() => test.mutate()}>{test.isPending && <span className="spinner-border spinner-border-sm me-2" />}<i className="icon-send me-1" />Send test</button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Settings;
