import { ReactNode, useEffect } from "react";
import Logo from "../ui/Logo";
import heroIllustration from "../../assets/img/authentication/login-illustration.png";

interface AuthLayoutProps {
    title: string;
    subtitle: string;
    children: ReactNode;
}

const FEATURES = ["Reception", "Doctors", "Dental", "Pharmacy", "Billing"];

/** Sign-in layout: form on the left, branded panel on the right (equal halves). */
const AuthLayout = ({ title, subtitle, children }: AuthLayoutProps) => {
    useEffect(() => {
        document.body.classList.add("bg-white", "pc-auth-open");
        document.title = `${title} · PolyClinic`;
        return () => document.body.classList.remove("bg-white", "pc-auth-open");
    }, [title]);

    return (
        <div className="pc-auth">
            <section className="pc-auth-left">
                <header className="pc-auth-header">
                    <Logo to="/auth/login" />
                </header>

                <main className="pc-auth-main auth-content">
                    <div className="pc-auth-head">
                        <span className="pc-auth-welcome">Welcome back</span>
                        <h2>{title}</h2>
                        <p>{subtitle}</p>
                    </div>
                    {children}
                </main>

                <footer className="pc-auth-footer">
                    <i className="icon-lock" /> Secure staff access · © {new Date().getFullYear()} PolyClinic
                </footer>
            </section>

            <aside className="pc-auth-hero" aria-label="About Polyclinic Management">
                <div className="pc-auth-hero-inner">
                    <p className="pc-auth-eyebrow">Built for how you care</p>
                    <h1 className="pc-auth-title">
                        Polyclinic <span>Management</span>
                    </h1>
                    <p className="pc-auth-tagline">
                        One patient record shared by reception, doctors, dental and pharmacy: from registration to billing.
                    </p>

                    <div className="pc-auth-card">
                        <img src={heroIllustration} alt="Polyclinic building with dental, pharmacy and clinical records" />
                    </div>

                    <ul className="pc-auth-chips">
                        {FEATURES.map((f) => (
                            <li key={f}>{f}</li>
                        ))}
                    </ul>
                </div>
            </aside>
        </div>
    );
};

export default AuthLayout;
