"use client";
import { Plus, X } from "lucide-react";
import { t } from "@/i18n";
import { uid, type DataState, type FilterOp } from "@/lib/chart/types";
import { Choice, Select, type Option } from "../ui/fields";
import { useWork } from "./work";

const OPS: Option<FilterOp>[] = [
  { value: "contains", label: "contains" },
  { value: "notContains", label: "does not contain" },
  { value: "eq", label: "equals" },
  { value: "neq", label: "is not" },
  { value: "gt", label: "greater than" },
  { value: "gte", label: "at least" },
  { value: "lt", label: "less than" },
  { value: "lte", label: "at most" },
  { value: "empty", label: "is empty" },
  { value: "notEmpty", label: "is not empty" },
];

/** Which rows are used, and in which order. The table itself stays as it is. */
export function SortFilter() {
  const { doc, ds, edit } = useWork();
  const { data } = doc;
  const change = (next: (data: DataState) => DataState, label?: string) => edit((now) => ({ ...now, data: next(now.data) }), label);
  const columns: Option<string>[] = ds.columns.map((col) => ({ value: String(col.index), label: col.name, own: true }));
  return (
    <div className="sort-filter" data-stay="">
      <Select
        label="Sort rows by"
        value={data.sort ? String(data.sort.col) : "none"}
        options={[{ value: "none", label: "Keep the original order" }, ...columns]}
        onChange={(col) => change((now) => ({ ...now, sort: col === "none" ? null : { col: Number(col), dir: now.sort?.dir ?? "asc" } }))}
      />
      <Choice
        label="Sort direction"
        hideLabel
        disabled={!data.sort}
        value={data.sort?.dir ?? "asc"}
        options={[
          { value: "asc", label: "Ascending" },
          { value: "desc", label: "Descending" },
        ]}
        onChange={(dir) => change((now) => (now.sort ? { ...now, sort: { ...now.sort, dir } } : now))}
      />
      {data.filters.map((filter) => {
        const set = (patch: Partial<typeof filter>, label?: string) => change((now) => ({ ...now, filters: now.filters.map((one) => (one.id === filter.id ? { ...one, ...patch } : one)) }), label);
        return (
          <fieldset key={filter.id} className="filter">
            <legend className="sr">Filter</legend>
            <select className="select" aria-label="Filter column" value={String(filter.col)} onChange={(event) => set({ col: Number(event.currentTarget.value) })}>
              {columns.map((column) => (
                <option key={column.value} value={column.value} translate="no">
                  {column.label}
                </option>
              ))}
            </select>
            <button type="button" className="icon" aria-label="Remove filter" onClick={() => change((now) => ({ ...now, filters: now.filters.filter((one) => one.id !== filter.id) }))}>
              <X size={18} strokeWidth={2} aria-hidden="true" />
            </button>
            <select className="select" aria-label="Filter condition" value={filter.op} onChange={(event) => set({ op: event.currentTarget.value as FilterOp })}>
              {OPS.map((op) => (
                <option key={op.value} value={op.value}>
                  {op.label}
                </option>
              ))}
            </select>
            {filter.op === "empty" || filter.op === "notEmpty" ? null : (
              <input className="input" dir="auto" autoComplete="off" aria-label="Filter value" placeholder="Value" value={filter.value} onChange={(event) => set({ value: event.currentTarget.value }, `filter-${filter.id}`)} />
            )}
          </fieldset>
        );
      })}
      <button type="button" className="btn small" onClick={() => change((now) => ({ ...now, filters: [...now.filters, { id: uid(), col: ds.columns[0]?.index ?? 0, op: "contains", value: "" }] }))}>
        <Plus size={16} strokeWidth={2} aria-hidden="true" />
        Add filter
      </button>
      {data.filters.length > 0 ? (
        <p className="hint" role="status" translate="no">
          {t("Showing {visible} of {total} rows.", { visible: ds.rowCount, total: ds.totalRows })}
        </p>
      ) : null}
    </div>
  );
}
