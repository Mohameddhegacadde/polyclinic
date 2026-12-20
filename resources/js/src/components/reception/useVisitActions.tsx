import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { usePermission } from "../../hooks/usePermission";
import { visitsApi } from "../../services/reception";
import { Visit } from "../../types/reception";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import AssignDoctorModal from "./AssignDoctorModal";
import ReasonModal from "./ReasonModal";
import VitalsModal from "./VitalsModal";

/**
 * Vitals / assign doctor / cancel for a visit, shared by the queue, the visit
 * list and the visit page. Only offers what the user's permissions and the
 * visit's status allow (the API enforces the same rules).
 */
export const useVisitActions = () => {
    const queryClient = useQueryClient();
    const { hasPermission } = usePermission();
    const [vitalsFor, setVitalsFor] = useState<Visit | null>(null);
    const [assignFor, setAssignFor] = useState<Visit | null>(null);
    const [cancelFor, setCancelFor] = useState<Visit | null>(null);
    const [cancelError, setCancelError] = useState<string>();

    const cancel = useMutation({
        mutationFn: (reason: string) => visitsApi.cancel(cancelFor!.id, reason),
        onSuccess: (v) => {
            toast.success(`Visit ${v.visit_number} cancelled`);
            queryClient.invalidateQueries({ queryKey: ["visits"] });
            queryClient.invalidateQueries({ queryKey: ["patients"] });
            setCancelFor(null);
        },
        onError: (err) => {
            const f = fieldErrors(err);
            setCancelError(f.reason);
            if (!f.reason) toast.error(errorMessage(err));
        },
    });

    const editable = (v: Visit) => v.status === "waiting" || v.status === "assigned";
    const can = {
        vitals: (v: Visit) => hasPermission("manage visits") && !["completed", "cancelled"].includes(v.status),
        assign: (v: Visit) => hasPermission("assign doctors") && editable(v),
        cancel: (v: Visit) => hasPermission("manage visits") && editable(v),
    };

    const modals = (
        <>
            <VitalsModal visit={vitalsFor} onClose={() => setVitalsFor(null)} />
            <AssignDoctorModal visit={assignFor} onClose={() => setAssignFor(null)} />
            <ReasonModal
                open={!!cancelFor}
                title="Cancel Visit"
                description={cancelFor ? `Cancel visit ${cancelFor.visit_number} for ${cancelFor.patient?.full_name}? The patient leaves the queue.` : undefined}
                confirmLabel="Cancel Visit"
                submitting={cancel.isPending}
                error={cancelError}
                onClose={() => setCancelFor(null)}
                onConfirm={(reason) => {
                    setCancelError(undefined);
                    cancel.mutate(reason);
                }}
            />
        </>
    );

    return {
        can,
        openVitals: setVitalsFor,
        openAssign: setAssignFor,
        openCancel: (v: Visit) => {
            setCancelError(undefined);
            setCancelFor(v);
        },
        modals,
    };
};

interface VisitActionButtonsProps {
    visit: Visit;
    actions: ReturnType<typeof useVisitActions>;
}

/** Compact icon buttons for table rows (clicks do not open the row). */
export const VisitActionButtons = ({ visit, actions }: VisitActionButtonsProps) => {
    const hasDoctor = visit.current_assignment?.status === "assigned";
    return (
        <div className="d-flex gap-1 justify-content-end" onClick={(e) => e.stopPropagation()}>
            {actions.can.vitals(visit) && (
                <button type="button" className="btn btn-sm btn-white" onClick={() => actions.openVitals(visit)} title="Record vital signs">
                    <i className="icon-heart-pulse" />
                    <span className="d-none d-xxl-inline ms-1">Vitals</span>
                </button>
            )}
            {actions.can.assign(visit) && (
                <button type="button" className={`btn btn-sm ${hasDoctor ? "btn-white" : "btn-primary"}`} onClick={() => actions.openAssign(visit)} title={hasDoctor ? "Change doctor" : "Assign doctor"}>
                    <i className={hasDoctor ? "icon-arrow-right-left" : "icon-stethoscope"} />
                    <span className="d-none d-xxl-inline ms-1">{hasDoctor ? "Change" : "Assign"}</span>
                </button>
            )}
            {actions.can.cancel(visit) && (
                <button type="button" className="btn btn-sm btn-white text-danger" onClick={() => actions.openCancel(visit)} title="Cancel visit" aria-label="Cancel visit">
                    <i className="icon-circle-x" />
                </button>
            )}
        </div>
    );
};
