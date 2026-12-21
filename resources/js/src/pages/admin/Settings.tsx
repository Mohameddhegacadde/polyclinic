import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import Field, { invalid } from "../../components/reception/Field";
import PageHeader from "../../components/ui/PageHeader";
import SettingsTabs from "../../components/layout/SettingsTabs";
import PageLoader from "../../components/ui/PageLoader";
import { useOrganization } from "../../contexts/OrganizationContext";
import { usePermission } from "../../hooks/usePermission";
import { organizationApi } from "../../services/organization";
import { errorMessage, fieldErrors } from "../../utils/apiError";

const Settings = () => (
    <>
        <PageHeader title="Settings" crumbs={["Settings", "Clinic Profile"]} />
        <SettingsTabs />
        <ClinicProfile />
    </>
);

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
                    <Field label="Address" error={errors.address} className="col-12 mb-3"><input className="form-control" placeholder="Street and building" value={f.address ?? ""} onChange={set("address")} /></Field>
                    <Field label="City" className="col-md-6 mb-3"><input className="form-control" placeholder="e.g. Mogadishu" value={f.city ?? ""} onChange={set("city")} /></Field>
                    <Field label="Country" className="col-md-6 mb-3"><input className="form-control" placeholder="e.g. Somalia" value={f.country ?? ""} onChange={set("country")} /></Field>
                </fieldset>
            </div>
            {canEdit && <div className="card-footer text-end"><button type="submit" className="btn btn-primary" disabled={save.isPending || !f.name}>{save.isPending && <span className="spinner-border spinner-border-sm me-2" />}Save changes</button></div>}
        </form>
    );
};

export default Settings;
