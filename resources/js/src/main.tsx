import React, { Suspense } from "react";
import ReactDOM from "react-dom/client";
import { Toaster } from "sonner";

// DreamPOS theme (CSS only; behaviour is implemented in React)
import "./assets/theme/bootstrap.min.css";
import "./assets/theme/lucide.css";
import "./assets/theme/style.css";
import "./assets/theme/theme.css";
import PageLoader from "./components/ui/PageLoader";

import { RouterProvider } from "react-router-dom";
import router from "./router/index";

import { Provider } from "react-redux";
import store from "./store/index";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { OrganizationProvider } from "./contexts/OrganizationContext";

import { setReduxStoreGetter } from "./utils/axios";

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            refetchOnWindowFocus: false,
            retry: 1,
        },
    },
});

setReduxStoreGetter(() => store.getState());

const root = ReactDOM.createRoot(document.getElementById("app")!);
root.render(
    <React.StrictMode>
        <Suspense fallback={<PageLoader full />}>
            <Provider store={store}>
                <QueryClientProvider client={queryClient}>
                    <OrganizationProvider>
                        <RouterProvider router={router} />
                        <Toaster richColors position="top-right" />
                    </OrganizationProvider>
                </QueryClientProvider>
            </Provider>
        </Suspense>
    </React.StrictMode>
);
