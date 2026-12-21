import React, { lazy } from "react";
import { Navigate } from "react-router-dom";
import Login from "../pages/Login";
import HomeRedirect from "../components/HomeRedirect";

const Dashboard = lazy(() => import("../pages/Dashboard"));
const ActivityLogs = lazy(() => import("../pages/logs/ActivityLogs"));
const PatientList = lazy(() => import("../pages/patients/PatientList"));
const PatientProfile = lazy(() => import("../pages/patients/PatientProfile"));
const VisitList = lazy(() => import("../pages/visits/VisitList"));
const VisitDetail = lazy(() => import("../pages/visits/VisitDetail"));
const WaitingQueue = lazy(() => import("../pages/visits/WaitingQueue"));
const Appointments = lazy(() => import("../pages/appointments/Appointments"));
const MyQueue = lazy(() => import("../pages/clinical/MyQueue"));
const ConsultationList = lazy(() => import("../pages/clinical/ConsultationList"));
const ConsultationWorkspace = lazy(() => import("../pages/clinical/ConsultationWorkspace"));
const PrescriptionList = lazy(() => import("../pages/clinical/PrescriptionList"));
const Doctors = lazy(() => import("../pages/clinical/Doctors"));
const PrescriptionQueue = lazy(() => import("../pages/pharmacy/PrescriptionQueue"));
const DispensePrescription = lazy(() => import("../pages/pharmacy/DispensePrescription"));
const Medicines = lazy(() => import("../pages/pharmacy/Medicines"));
const Inventory = lazy(() => import("../pages/pharmacy/Inventory"));
const StockMovements = lazy(() => import("../pages/pharmacy/StockMovements"));
const Suppliers = lazy(() => import("../pages/pharmacy/Suppliers"));
const CategoriesUnits = lazy(() => import("../pages/pharmacy/CategoriesUnits"));
const Purchases = lazy(() => import("../pages/pharmacy/Purchases"));
const PharmacySales = lazy(() => import("../pages/pharmacy/PharmacySales"));
const Users = lazy(() => import("../pages/admin/Users"));
const Roles = lazy(() => import("../pages/admin/Roles"));
const Settings = lazy(() => import("../pages/admin/Settings"));
const Trash = lazy(() => import("../pages/admin/Trash"));
const Invoices = lazy(() => import("../pages/finance/Invoices"));
const Payments = lazy(() => import("../pages/finance/Payments"));
const Expenses = lazy(() => import("../pages/finance/Expenses"));
const Reports = lazy(() => import("../pages/finance/Reports"));
const Profile = lazy(() => import("../pages/Profile"));
const SettingsHome = lazy(() => import("../components/layout/SettingsTabs").then((m) => ({ default: m.SettingsHome })));
const LockScreen = lazy(() => import("../pages/LockScreen"));
const NotFound = lazy(() => import("../pages/NotFound"));
const Unauthorized = lazy(() => import("../pages/Unauthorized"));

export type RouteConfig = {
    path: string;
    element: React.ReactNode;
    layout: "default" | "blank";
    title?: string;
    isPublic?: boolean;
    /** User needs ALL of these permissions (the API enforces them too). */
    permissions?: string[];
};

export const publicRoutes: RouteConfig[] = [
    { path: "/auth/login", element: <Login />, layout: "blank", isPublic: true, title: "Sign In" },
    { path: "/auth/lock-screen", element: <LockScreen />, layout: "blank", isPublic: true, title: "Locked" },
];

export const protectedRoutes: RouteConfig[] = [
    { path: "/", element: <HomeRedirect />, layout: "default" },
    { path: "/dashboard", element: <Dashboard />, layout: "default", title: "Dashboard", permissions: ["view dashboard"] },
    { path: "/patients", element: <PatientList />, layout: "default", title: "Patients", permissions: ["view patients"] },
    { path: "/patients/:id", element: <PatientProfile />, layout: "default", title: "Patient", permissions: ["view patients"] },
    { path: "/queue", element: <WaitingQueue />, layout: "default", title: "Waiting Queue", permissions: ["view visits"] },
    { path: "/visits", element: <VisitList />, layout: "default", title: "Patient Visits", permissions: ["view visits"] },
    { path: "/visits/:id", element: <VisitDetail />, layout: "default", title: "Visit", permissions: ["view visits"] },
    { path: "/appointments", element: <Appointments />, layout: "default", title: "Appointments", permissions: ["view appointments"] },
    { path: "/my-queue", element: <MyQueue />, layout: "default", title: "My Queue", permissions: ["manage consultations"] },
    { path: "/consultations", element: <ConsultationList />, layout: "default", title: "Consultations", permissions: ["view consultations"] },
    { path: "/consultations/:id", element: <ConsultationWorkspace />, layout: "default", title: "Consultation", permissions: ["view consultations"] },
    { path: "/prescriptions", element: <PrescriptionList />, layout: "default", title: "Prescriptions", permissions: ["view prescriptions"] },
    { path: "/doctors", element: <Doctors />, layout: "default", title: "Doctors", permissions: ["view doctors"] },
    { path: "/pharmacy/queue", element: <PrescriptionQueue />, layout: "default", title: "Prescription Queue", permissions: ["dispense prescriptions"] },
    { path: "/pharmacy/queue/:id", element: <DispensePrescription />, layout: "default", title: "Dispense", permissions: ["dispense prescriptions"] },
    { path: "/medicines", element: <Medicines />, layout: "default", title: "Medicines", permissions: ["view medicines"] },
    { path: "/inventory", element: <Inventory />, layout: "default", title: "Inventory", permissions: ["view inventory"] },
    { path: "/stock-movements", element: <StockMovements />, layout: "default", title: "Stock Movements", permissions: ["view inventory"] },
    { path: "/medicine-setup", element: <CategoriesUnits />, layout: "default", title: "Categories & Units", permissions: ["manage medicines"] },
    // Settings: one menu item, each administration page is a tab (/settings opens the first allowed tab).
    { path: "/settings", element: <SettingsHome />, layout: "default", title: "Settings" },
    { path: "/settings/users", element: <Users />, layout: "default", title: "Settings", permissions: ["view users"] },
    { path: "/settings/roles", element: <Roles />, layout: "default", title: "Settings", permissions: ["view roles"] },
    { path: "/settings/logs", element: <ActivityLogs />, layout: "default", title: "Settings", permissions: ["view logs"] },
    { path: "/settings/trash", element: <Trash />, layout: "default", title: "Settings", permissions: ["view trash items"] },
    { path: "/settings/clinic", element: <Settings />, layout: "default", title: "Settings", permissions: ["manage settings"] },
    { path: "/settings/email", element: <Navigate to="/settings/clinic" replace />, layout: "default" },
    // Old addresses keep working.
    { path: "/users", element: <Navigate to="/settings/users" replace />, layout: "default" },
    { path: "/roles", element: <Navigate to="/settings/roles" replace />, layout: "default" },
    { path: "/trash", element: <Navigate to="/settings/trash" replace />, layout: "default" },
    { path: "/logs", element: <Navigate to="/settings/logs" replace />, layout: "default" },
    { path: "/profile", element: <Profile />, layout: "default", title: "My Profile" },
    { path: "/invoices", element: <Invoices />, layout: "default", title: "Invoices", permissions: ["view invoices"] },
    { path: "/payments", element: <Payments />, layout: "default", title: "Payments", permissions: ["record payments", "view invoices"] },
    { path: "/expenses", element: <Expenses />, layout: "default", title: "Expenses", permissions: ["view expenses"] },
    { path: "/reports", element: <Reports />, layout: "default", title: "Financial Reports", permissions: ["view reports"] },
    { path: "/suppliers", element: <Suppliers />, layout: "default", title: "Suppliers", permissions: ["manage suppliers"] },
    { path: "/purchases", element: <Purchases />, layout: "default", title: "Purchases", permissions: ["manage purchases"] },
    { path: "/pharmacy-sales", element: <PharmacySales />, layout: "default", title: "Pharmacy Sales", permissions: ["manage pharmacy sales"] },
    { path: "/unauthorized", element: <Unauthorized />, layout: "default", title: "Unauthorized" },
    { path: "*", element: <NotFound />, layout: "default", title: "Not Found" },
];

export const routes: RouteConfig[] = [...publicRoutes, ...protectedRoutes];
