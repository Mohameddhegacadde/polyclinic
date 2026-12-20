import { ReactNode, useEffect } from "react";
import Logo from "../ui/Logo";

interface AuthLayoutProps {
    title: string;
    subtitle: string;
    children: ReactNode;
}

/** DreamPOS sign-in page layout: form on the left, branded panel on the right. */
const AuthLayout = ({ title, subtitle, children }: AuthLayoutProps) => {
    useEffect(() => {
        document.body.classList.add("bg-white");
        document.title = `${title} · PolyClinic`;
        return () => document.body.classList.remove("bg-white");
    }, [title]);

    return (
        <div className="main-wrapper">
            <div className="container-fuild">
                <div className="w-100 overflow-hidden position-relative flex-wrap d-block vh-100">
                    <div className="row g-2">
                        <div className="col-lg-8 col-md-12 col-sm-12 p-3">
                            <div className="row justify-content-center align-items-center overflow-auto flex-wrap auth-vh vh-100 position-relative py-5">
                                <div className="col-xl-6 col-lg-10 col-md-8 col-sm-10 mx-auto">
                                    <div className="d-flex text-center justify-content-center auth-content">
                                        <div className="auth-logo">
                                            <Logo to="/auth/login" />
                                        </div>
                                        <div>
                                            <div className="mb-4">
                                                <h2 className="mb-2">{title}</h2>
                                                <p className="mb-0">{subtitle}</p>
                                            </div>
                                            {children}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="col-lg-4 p-0">
                            <div className="position-relative d-lg-flex align-items-center justify-content-center d-none flex-wrap vh-100 ps-0">
                                <div className="w-100 position-relative h-100 z-1 overflow-hidden">
                                    <div className="px-4 h-100 d-flex flex-column align-items-center justify-content-center auth-wrap">
                                        <div className="text-center z-2">
                                            <h1 className="text-white mb-2 px-xl-3">Polyclinic Management</h1>
                                            <p className="text-white mb-0">
                                                Reception, doctors and pharmacy working from one patient record:
                                                registration, consultations, prescriptions, dispensing and billing.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AuthLayout;
