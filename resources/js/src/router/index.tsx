import React, { Suspense } from "react";
import { createBrowserRouter } from "react-router-dom";
import AppShell from "../components/AppShell";
import PrivateRoute from "../components/PrivateRoute";
import PageLoader from "../components/ui/PageLoader";
import { routes } from "./routes";

const finalRoutes = routes.map((route) => {
    const page = <Suspense fallback={<PageLoader />}>{route.element}</Suspense>;

    const content =
        route.layout === "blank" ? (
            <Suspense fallback={<PageLoader full />}>{route.element}</Suspense>
        ) : (
            <AppShell title={route.title}>{page}</AppShell>
        );

    return {
        path: route.path,
        element: route.isPublic ? content : <PrivateRoute permissions={route.permissions}>{content}</PrivateRoute>,
    };
});

const router = createBrowserRouter(finalRoutes);

export default router;
