import React, { lazy } from "react";
import { Navigate } from "react-router-dom";
import Login from "../pages/Login";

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
    { path: "/", element: <Navigate to="/dashboard" replace />, layout: "default" },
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
    { path: "/logs", element: <ActivityLogs />, layout: "default", title: "Activity Logs", permissions: ["view logs"] },
    { path: "/unauthorized", element: <Unauthorized />, layout: "default", title: "Unauthorized" },
    { path: "*", element: <NotFound />, layout: "default", title: "Not Found" },
];

export const routes: RouteConfig[] = [...publicRoutes, ...protectedRoutes];
