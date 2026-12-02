import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { Check, Download, RotateCcw, Search, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import type { Page, Testimonial, TestimonialStatus } from "@kindwall/shared";
import {
  Button,
  ButtonLink,
  ConfirmDialog,
  CopyField,
  Empty,
  Mark,
  Notice,
  Select,
  Skeleton,
  Tabs,
  TextInput,
  useToast,
} from "../../design";
import { errorMessage, request } from "../../lib/api";
import { plural } from "../../lib/format";
import {
  canManage,
  keys,
  useOverview,
  useRefreshInbox,
  useSignedIn,
  useSpaces,
} from "../../lib/queries";
import { PageHead } from "../shell/Brand";
import { EditDialog, ImportDialog } from "./InboxDialogs";
import { TestimonialCard } from "./TestimonialCard";

const STATUSES: TestimonialStatus[] = ["pending", "approved", "rejected"];
const STATUS_TAB_LABELS: Record<TestimonialStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
};

type BulkAction = "approve" | "reject" | "pending" | "delete";

export function InboxPage() {
  const account = useSignedIn();
  const admin = canManage(account.workspace.role);
  const toast = useToast();
  const refresh = useRefreshInbox();
  const [params, setParams] = useSearchParams();
  const status = (STATUSES as string[]).includes(params.get("status") ?? "")
    ? (params.get("status") as TestimonialStatus)
    : "pending";
  const spaceId = params.get("space") ?? "";
  const q = params.get("q") ?? "";
  const [search, setSearch] = useState(q);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Testimonial | null>(null);
  const [deleting, setDeleting] = useState<string[] | null>(null);
  const [importing, setImporting] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  const overview = useOverview();
  const spaces = useSpaces();

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  // Search as you type, without a request per keystroke.
  useEffect(() => {
    if (search === q) return;
    const id = window.setTimeout(() => {
      const next = new URLSearchParams(params);
      if (search.trim()) next.set("q", search.trim());
      else next.delete("q");
      setParams(next, { replace: true });
    }, 300);
    return () => window.clearTimeout(id);
  }, [search, q, params, setParams]);

  useEffect(() => setSelected(new Set()), [status, spaceId, q]);

  const list = useInfiniteQuery({
    queryKey: [...keys.testimonials, { status, spaceId, q }],
    queryFn: ({ pageParam, signal }) =>
      request<Page<Testimonial>>("/api/testimonials", {
        query: { status, spaceId, q, before: pageParam },
        signal,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);

  const markBusy = (ids: string[], busy: boolean) =>
    setBusyIds((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (busy) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  const patch = useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: Record<string, unknown> }) =>
      request<Testimonial>(`/api/testimonials/${id}`, { method: "PATCH", json: changes }),
    onMutate: ({ id }) => markBusy([id], true),
    onSettled: (_data, _error, { id }) => markBusy([id], false),
    onSuccess: (_t, { changes }) => {
      refresh();
      if (changes.status === "approved") toast.ok("Approved. It can now appear on your walls.");
      else if (changes.status === "rejected") toast.ok("Rejected.");
      else if (changes.status === "pending") toast.ok("Moved back to pending.");
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const bulk = useMutation({
    mutationFn: ({ ids, action }: { ids: string[]; action: BulkAction }) =>
      request<{ updated: number }>("/api/testimonials/bulk", { json: { ids, action } }),
    onMutate: ({ ids }) => markBusy(ids, true),
    onSettled: (_data, _error, { ids }) => markBusy(ids, false),
    onSuccess: (result, { action }) => {
      const verb = {
        approve: "Approved",
        reject: "Rejected",
        pending: "Moved back to pending:",
        delete: "Deleted",
      }[action];
      toast.ok(`${verb} ${plural(result.updated, "testimonial")}.`);
      setSelected(new Set());
      setDeleting(null);
      refresh();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => request<void>(`/api/testimonials/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.ok("Deleted, with its photo and video.");
      setDeleting(null);
      refresh();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const confirmDelete = () => {
    if (!deleting) return;
    if (deleting.length === 1 && deleting[0]) remove.mutate(deleting[0]);
    else bulk.mutate({ ids: deleting, action: "delete" });
  };

  const allSelected = items.length > 0 && items.every((t) => selected.has(t.id));
  const firstSpace = spaces.data?.[0];
  const filtered = Boolean(spaceId || q);

  return (
    <div className="page">
      <PageHead
        title={
          <>
            <Mark>Inbox</Mark>
          </>
        }
        description="Everything people send arrives here first. Nothing appears on a wall until it's approved."
        actions={
          spaces.data?.length ? (
            <Button onClick={() => setImporting(true)}>
              <Download aria-hidden="true" /> Import
            </Button>
          ) : null
        }
      />

      <div className="inbox-bar">
        <Tabs<TestimonialStatus>
          label="Status"
          value={status}
          onChange={(value) => setParam("status", value === "pending" ? null : value)}
          items={STATUSES.map((s) => ({
            value: s,
            label: STATUS_TAB_LABELS[s],
            count: overview.data ? overview.data[s] : undefined,
          }))}
        />
        <div className="inbox-bar__filters">
          <label className="search">
            <Search aria-hidden="true" />
            <TextInput
              type="search"
              aria-label="Search testimonials"
              placeholder="Search text, names, companies"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          {spaces.data && spaces.data.length > 1 ? (
            <Select
              aria-label="Space"
              value={spaceId}
              onChange={(e) => setParam("space", e.target.value || null)}
            >
              <option value="">All spaces</option>
              {spaces.data.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          ) : null}
        </div>
      </div>

      {items.length ? (
        <div className="bulk" data-active={selected.size > 0 || undefined}>
          <label className="bulk__all">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={(e) =>
                setSelected(e.target.checked ? new Set(items.map((t) => t.id)) : new Set())
              }
            />
            {selected.size ? `${selected.size} selected` : "Select all"}
          </label>
          {selected.size ? (
            <div className="bulk__actions">
              {status !== "approved" ? (
                <Button
                  size="sm"
                  tone="good"
                  busy={bulk.isPending}
                  onClick={() => bulk.mutate({ ids: [...selected], action: "approve" })}
                >
                  <Check aria-hidden="true" /> Approve selected
                </Button>
              ) : null}
              {status !== "rejected" ? (
                <Button
                  size="sm"
                  onClick={() => bulk.mutate({ ids: [...selected], action: "reject" })}
                >
                  <X aria-hidden="true" /> Reject selected
                </Button>
              ) : null}
              {status !== "pending" ? (
                <Button
                  size="sm"
                  onClick={() => bulk.mutate({ ids: [...selected], action: "pending" })}
                >
                  <RotateCcw aria-hidden="true" /> Back to pending
                </Button>
              ) : null}
              {admin ? (
                <Button size="sm" tone="danger" onClick={() => setDeleting([...selected])}>
                  <Trash2 aria-hidden="true" /> Delete selected
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <section
        className="inbox-list"
        aria-label="Testimonials"
        aria-busy={list.isFetching || undefined}
      >
        {list.isPending ? (
          <>
            <Skeleton height={150} />
            <Skeleton height={150} />
          </>
        ) : list.isError ? (
          <Notice tone="error">
            {errorMessage(list.error)}{" "}
            <Button size="sm" onClick={() => void list.refetch()}>
              Try again
            </Button>
          </Notice>
        ) : items.length ? (
          items.map((t) => (
            <TestimonialCard
              key={t.id}
              t={t}
              busy={busyIds.has(t.id)}
              selected={selected.has(t.id)}
              onSelect={(on) =>
                setSelected((current) => {
                  const next = new Set(current);
                  if (on) next.add(t.id);
                  else next.delete(t.id);
                  return next;
                })
              }
              actions={{
                setStatus: (next) => patch.mutate({ id: t.id, changes: { status: next } }),
                toggleFeatured: () =>
                  patch.mutate({ id: t.id, changes: { featured: !t.featured } }),
                edit: () => setEditing(t),
                remove: admin ? () => setDeleting([t.id]) : undefined,
              }}
            />
          ))
        ) : filtered ? (
          <Empty title="Nothing matches">
            <p>Try another search, or show every space.</p>
          </Empty>
        ) : status === "pending" ? (
          <Empty
            title="You're all caught up"
            action={
              firstSpace ? null : (
                <ButtonLink to="/spaces" tone="primary">
                  Create a space
                </ButtonLink>
              )
            }
          >
            {firstSpace ? (
              <div className="stack">
                <p>
                  New testimonials will wait here for you. Send your collection link to a happy
                  customer:
                </p>
                <CopyField
                  label="Collection link"
                  value={firstSpace.collectUrl}
                  className="empty-copy"
                />
              </div>
            ) : (
              <p>Create a space to get a collection link you can send to customers.</p>
            )}
          </Empty>
        ) : (
          <Empty title={status === "approved" ? "Nothing approved yet" : "Nothing rejected"}>
            <p>
              {status === "approved"
                ? "Approve testimonials from the Pending tab and they'll show up here, ready for your walls."
                : "Testimonials you reject stay here, out of sight, until you delete them."}
            </p>
          </Empty>
        )}
        {list.hasNextPage ? (
          <Button
            className="load-more"
            busy={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            Load more
          </Button>
        ) : null}
      </section>

      {editing ? <EditDialog t={editing} onClose={() => setEditing(null)} /> : null}
      {importing && spaces.data ? (
        <ImportDialog spaces={spaces.data} onClose={() => setImporting(false)} />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title={
            deleting.length === 1
              ? "Delete this testimonial?"
              : `Delete ${deleting.length} testimonials?`
          }
          confirmLabel="Delete"
          busy={remove.isPending || bulk.isPending}
          onConfirm={confirmDelete}
          onClose={() => setDeleting(null)}
        >
          It's removed from every wall, with its photo and video. This can't be undone.
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
