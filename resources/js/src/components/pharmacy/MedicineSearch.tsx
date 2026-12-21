import LookupInput from "../clinical/LookupInput";
import { medicineLabel, stockOf } from "../clinical/labels";
import { medicinesApi } from "../../services/clinical";
import { MedicineOption } from "../../types/clinical";

/** Search-and-pick a medicine by name, brand or code. */
const MedicineSearch = ({ onPick, placeholder = "Search medicine by name, brand or code…", error }: { onPick: (m: MedicineOption) => void; placeholder?: string; error?: string }) => (
    <LookupInput
        queryKey="medicine-search"
        fetcher={medicinesApi.lookup}
        itemKey={(m) => m.id}
        minLength={1}
        placeholder={placeholder}
        error={error}
        renderItem={(m) => (
            <span className="d-flex justify-content-between gap-3 w-100">
                <span>
                    {medicineLabel(m)} <span className="text-muted fs-12">{m.medicine_code}</span>
                </span>
                <span className="text-muted fs-12 pc-nowrap">{stockOf(m)} in stock</span>
            </span>
        )}
        onPick={onPick}
    />
);

export default MedicineSearch;
