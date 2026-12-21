import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "sonner";
import Field, { invalid } from "../components/reception/Field";
import ImagePicker from "../components/ui/ImagePicker";
import PageHeader from "../components/ui/PageHeader";
import { authService } from "../services/auth";
import { IRootState } from "../store";
import { updateUser } from "../store/authSlice";
import { errorMessage, fieldErrors } from "../utils/apiError";

const roleLabel = (n?: string) => (n ? n.charAt(0).toUpperCase() + n.slice(1) : "Staff");

/** The signed-in user's own account: picture, name, phone, email and password. */
const Profile = () => {
    const user = useSelector((s: IRootState) => s.auth.user);
    const dispatch = useDispatch();
    const qc = useQueryClient();
    const refreshMe = () => qc.invalidateQueries({ queryKey: ["auth", "me"] });

    // Picture
    const [image, setImage] = useState<File | null>(null);
    const uploadImage = useMutation({
        mutationFn: (file: File) => authService.updateProfilePicture(file),
        onSuccess: (res) => {
            if (user) dispatch(updateUser({ ...user, profile_image: res.data.profile_image }));
            setImage(null);
            toast.success("Picture updated");
            refreshMe();
        },
        onError: (e) => toast.error(Object.values(fieldErrors(e))[0] || errorMessage(e)),
    });

    // Details
    const [details, setDetails] = useState({ name: "", phone: "", email: "" });
    const [detailErrors, setDetailErrors] = useState<Record<string, string>>({});
    useEffect(() => {
        if (user) setDetails({ name: user.name ?? "", phone: user.phone ?? "", email: user.email ?? "" });
    }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const saveDetails = useMutation({
        mutationFn: () => authService.updateProfile({ name: details.name.trim(), email: details.email.trim(), phone: details.phone.trim() || undefined }),
        onSuccess: () => {
            if (user) dispatch(updateUser({ ...user, name: details.name.trim(), email: details.email.trim(), phone: details.phone.trim() || null }));
            toast.success("Profile saved");
            refreshMe();
        },
        onError: (e) => {
            const f = fieldErrors(e);
            setDetailErrors(f);
            if (!Object.keys(f).length) toast.error(errorMessage(e));
        },
    });

    // Password
    const emptyPw = { current_password: "", new_password: "", new_password_confirmation: "" };
    const [pw, setPw] = useState(emptyPw);
    const [pwErrors, setPwErrors] = useState<Record<string, string>>({});
    const changePassword = useMutation({
        mutationFn: () => authService.changePassword(pw),
        onSuccess: () => {
            setPw(emptyPw);
            toast.success("Password changed");
        },
        onError: (e) => {
            const f = fieldErrors(e);
            const msg = errorMessage(e);
            if (!Object.keys(f).length && /current password/i.test(msg)) f.current_password = msg;
            setPwErrors(f);
            if (!Object.keys(f).length) toast.error(msg);
        },
    });

    const submitDetails = (e: FormEvent) => {
        e.preventDefault();
        const errs: Record<string, string> = {};
        if (!details.name.trim()) errs.name = "Enter your name.";
        if (!details.email.trim()) errs.email = "Enter your email.";
        setDetailErrors(errs);
        if (!Object.keys(errs).length) saveDetails.mutate();
    };

    const submitPassword = (e: FormEvent) => {
        e.preventDefault();
        const errs: Record<string, string> = {};
        if (!pw.current_password) errs.current_password = "Enter your current password.";
        if (pw.new_password.length < 8) errs.new_password = "Use at least 8 characters.";
        if (pw.new_password !== pw.new_password_confirmation) errs.new_password_confirmation = "The passwords do not match.";
        setPwErrors(errs);
        if (!Object.keys(errs).length) changePassword.mutate();
    };

    if (!user) return null;

    return (
        <>
            <PageHeader title="My Profile" crumbs={["My Profile"]} />
            <div className="row">
                <div className="col-xl-4">
                    <div className="card">
                        <div className="card-header">
                            <h5 className="card-title mb-0">Picture</h5>
                        </div>
                        <div className="card-body">
                            <ImagePicker name={user.name} current={user.profile_image} file={image} onFile={setImage} busy={uploadImage.isPending} size={88} />
                            {image && (
                                <button type="button" className="btn btn-primary mt-3" disabled={uploadImage.isPending} onClick={() => uploadImage.mutate(image)}>
                                    {uploadImage.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                                    Save Picture
                                </button>
                            )}
                            <div className="border-top mt-3 pt-3 fs-14">
                                <span className="d-block fs-12 text-muted">Role</span>
                                <span className="badge badge-soft-info">{roleLabel(user.roles?.[0]?.name)}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="col-xl-8">
                    <form className="card" onSubmit={submitDetails} noValidate>
                        <div className="card-header">
                            <h5 className="card-title mb-0">Account Details</h5>
                        </div>
                        <div className="card-body">
                            <div className="row">
                                <Field label="Full name" required error={detailErrors.name} className="col-md-6 mb-3" htmlFor="pr-name">
                                    <input id="pr-name" className={`form-control${invalid(detailErrors.name)}`} maxLength={255} value={details.name} onChange={(e) => setDetails((d) => ({ ...d, name: e.target.value }))} />
                                </Field>
                                <Field label="Phone" error={detailErrors.phone} className="col-md-6 mb-3" htmlFor="pr-phone">
                                    <input id="pr-phone" type="tel" className={`form-control${invalid(detailErrors.phone)}`} maxLength={20} value={details.phone} onChange={(e) => setDetails((d) => ({ ...d, phone: e.target.value }))} />
                                </Field>
                                <Field label="Email" required error={detailErrors.email} className="col-md-6 mb-3" htmlFor="pr-email">
                                    <input id="pr-email" type="email" className={`form-control${invalid(detailErrors.email)}`} maxLength={255} value={details.email} onChange={(e) => setDetails((d) => ({ ...d, email: e.target.value }))} />
                                </Field>
                            </div>
                            <div className="text-end">
                                <button type="submit" className="btn btn-primary" disabled={saveDetails.isPending}>
                                    {saveDetails.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                                    Save Details
                                </button>
                            </div>
                        </div>
                    </form>

                    <form className="card" onSubmit={submitPassword} noValidate>
                        <div className="card-header">
                            <h5 className="card-title mb-0">Change Password</h5>
                        </div>
                        <div className="card-body">
                            <div className="row">
                                <Field label="Current password" required error={pwErrors.current_password} className="col-md-4 mb-3" htmlFor="pr-cur">
                                    <input id="pr-cur" type="password" autoComplete="current-password" className={`form-control${invalid(pwErrors.current_password)}`} value={pw.current_password} onChange={(e) => setPw((p) => ({ ...p, current_password: e.target.value }))} />
                                </Field>
                                <Field label="New password" required error={pwErrors.new_password} className="col-md-4 mb-3" htmlFor="pr-new" hint="At least 8 characters">
                                    <input id="pr-new" type="password" autoComplete="new-password" className={`form-control${invalid(pwErrors.new_password)}`} value={pw.new_password} onChange={(e) => setPw((p) => ({ ...p, new_password: e.target.value }))} />
                                </Field>
                                <Field label="Confirm new password" required error={pwErrors.new_password_confirmation} className="col-md-4 mb-3" htmlFor="pr-new2">
                                    <input id="pr-new2" type="password" autoComplete="new-password" className={`form-control${invalid(pwErrors.new_password_confirmation)}`} value={pw.new_password_confirmation} onChange={(e) => setPw((p) => ({ ...p, new_password_confirmation: e.target.value }))} />
                                </Field>
                            </div>
                            <div className="text-end">
                                <button type="submit" className="btn btn-primary" disabled={changePassword.isPending}>
                                    {changePassword.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                                    Change Password
                                </button>
                            </div>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
};

export default Profile;
