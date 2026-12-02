import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, UserPlus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import {
  MEMBER_ROLE_LABELS,
  MEMBER_ROLES,
  type Account,
  type ActivityItem,
  type Member,
  type MemberRole,
  type Page,
} from "@kindwall/shared";
import {
  Avatar,
  Button,
  ButtonAnchor,
  ConfirmDialog,
  Field,
  Mark,
  Notice,
  Panel,
  Pill,
  Select,
  Skeleton,
  Switch,
  TextInput,
  useToast,
} from "../../design";
import { ApiError, errorMessage, request } from "../../lib/api";
import { describeAction, formatDateTime } from "../../lib/format";
import {
  canManage,
  keys,
  useReplaceAccount,
  useServerConfig,
  useSignedIn,
} from "../../lib/queries";
import { PageHead } from "../shell/Brand";

export function SettingsPage() {
  const account = useSignedIn();
  const admin = canManage(account.workspace.role);
  return (
    <div className="page page--narrow">
      <PageHead
        title={
          <>
            <Mark>Settings</Mark>
          </>
        }
        description={
          <>
            For you, and for the <strong>{account.workspace.name}</strong> workspace, where you're{" "}
            {account.workspace.role === "member"
              ? "a member"
              : `an ${MEMBER_ROLE_LABELS[account.workspace.role].toLowerCase()}`}
            .
          </>
        }
      />
      <Profile account={account} />
      <Members account={account} />
      {admin ? <Activity /> : null}
      {admin ? <Export /> : null}
    </div>
  );
}

function Profile({ account }: { account: Account }) {
  const client = useQueryClient();
  const server = useServerConfig();
  const toast = useToast();
  const [name, setName] = useState(account.user.name);

  const update = useMutation({
    mutationFn: (changes: { name?: string; notifyNewTestimonials?: boolean }) =>
      request<Account>("/api/account", { method: "PATCH", json: changes }),
    onSuccess: (next, changes) => {
      client.setQueryData(keys.account, next);
      toast.ok(changes.name !== undefined ? "Name saved." : "Notification setting saved.");
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const nameError = update.error instanceof ApiError ? update.error.field("name") : undefined;

  return (
    <Panel title="You" description={account.user.email}>
      <form
        className="inline-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          update.mutate({ name });
        }}
      >
        <Field label="Your name" hint="Shown to your team in the activity log." error={nameError}>
          {(w) => (
            <TextInput
              {...w}
              value={name}
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        <Button
          type="submit"
          disabled={!name.trim() || name === account.user.name}
          busy={update.isPending}
        >
          Save name
        </Button>
      </form>
      <Switch
        title="Email me when a testimonial arrives"
        hint={
          server.data && !server.data.emailEnabled
            ? "Email isn't set up on this server yet, so nothing is sent."
            : "For spaces that have email notifications on."
        }
        checked={account.user.notifyNewTestimonials}
        disabled={update.isPending}
        onChange={(v) => update.mutate({ notifyNewTestimonials: v })}
      />
    </Panel>
  );
}

function Members({ account }: { account: Account }) {
  const admin = canManage(account.workspace.role);
  const client = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const replaceAccount = useReplaceAccount();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [removing, setRemoving] = useState<Member | null>(null);

  const members = useQuery({
    queryKey: keys.members,
    queryFn: () => request<{ items: Member[] }>("/api/workspace/members"),
    select: (data) => data.items,
  });

  const add = useMutation({
    mutationFn: () => request<Member>("/api/workspace/members", { json: { email, role } }),
    onSuccess: (member) => {
      setEmail("");
      void client.invalidateQueries({ queryKey: keys.members });
      toast.ok(`${member.name} can now use this workspace.`);
    },
  });

  const changeRole = useMutation({
    mutationFn: ({ userId, next }: { userId: string; next: MemberRole }) =>
      request<Member>(`/api/workspace/members/${userId}`, {
        method: "PATCH",
        json: { role: next },
      }),
    onSuccess: (member) => {
      void client.invalidateQueries({ queryKey: keys.members });
      if (member.userId === account.user.id)
        void client.invalidateQueries({ queryKey: keys.account });
      toast.ok(
        `${member.name} is now ${member.role === "admin" ? "an admin" : `a ${member.role}`}.`,
      );
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (member: Member) =>
      request<void>(`/api/workspace/members/${member.userId}`, { method: "DELETE" }),
    onSuccess: async (_data, member) => {
      setRemoving(null);
      if (member.userId === account.user.id) {
        // Left the workspace: the server moves us to another one.
        const next = await request<Account>("/api/account").catch(() => null);
        replaceAccount(next);
        navigate(next ? "/inbox" : "/login");
        return;
      }
      void client.invalidateQueries({ queryKey: keys.members });
      toast.ok(`Removed ${member.name}.`);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const addFields = add.error instanceof ApiError ? add.error.fields : {};
  const roleOptions =
    account.workspace.role === "owner" ? MEMBER_ROLES : MEMBER_ROLES.filter((r) => r !== "owner");

  return (
    <Panel
      title="Members"
      description="Everyone here can moderate testimonials and build walls. Owners and admins also manage spaces, members and data."
    >
      {members.isPending ? (
        <Skeleton height={60} />
      ) : members.isError ? (
        <Notice tone="error">{errorMessage(members.error)}</Notice>
      ) : (
        <ul className="members">
          {members.data.map((member) => {
            const self = member.userId === account.user.id;
            return (
              <li key={member.userId} className="members__row">
                <Avatar name={member.name} size={34} />
                <div className="members__who">
                  <span className="members__name">
                    {member.name} {self ? <Pill>You</Pill> : null}
                  </span>
                  <span className="members__email">{member.email}</span>
                </div>
                {admin &&
                !self &&
                (member.role !== "owner" || account.workspace.role === "owner") ? (
                  <Select
                    aria-label={`Role for ${member.name}`}
                    value={member.role}
                    disabled={changeRole.isPending}
                    onChange={(e) =>
                      changeRole.mutate({
                        userId: member.userId,
                        next: e.target.value as MemberRole,
                      })
                    }
                  >
                    {roleOptions.map((r) => (
                      <option key={r} value={r}>
                        {MEMBER_ROLE_LABELS[r]}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <span className="members__role">{MEMBER_ROLE_LABELS[member.role]}</span>
                )}
                {self ||
                (admin && (member.role !== "owner" || account.workspace.role === "owner")) ? (
                  <Button size="sm" tone="quiet" onClick={() => setRemoving(member)}>
                    {self ? "Leave" : "Remove"}
                  </Button>
                ) : (
                  <span />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {admin ? (
        <form
          className="inline-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate();
          }}
        >
          <Field
            label="Add by email"
            hint="They need an account on this server first."
            error={addFields.email}
          >
            {(w) => (
              <TextInput
                {...w}
                type="email"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
          </Field>
          <Field label="Role" error={addFields.role}>
            {(w) => (
              <Select
                {...w}
                value={role}
                onChange={(e) => setRole(e.target.value as "member" | "admin")}
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </Select>
            )}
          </Field>
          <Button type="submit" busy={add.isPending} disabled={!email.trim()}>
            <UserPlus aria-hidden="true" /> Add member
          </Button>
        </form>
      ) : null}
      {add.error && !Object.keys(addFields).length ? (
        <Notice tone="error">{errorMessage(add.error)}</Notice>
      ) : null}

      {removing ? (
        <ConfirmDialog
          title={
            removing.userId === account.user.id
              ? `Leave ${account.workspace.name}?`
              : `Remove ${removing.name}?`
          }
          confirmLabel={removing.userId === account.user.id ? "Leave" : "Remove"}
          busy={remove.isPending}
          onConfirm={() => remove.mutate(removing)}
          onClose={() => setRemoving(null)}
        >
          {removing.userId === account.user.id
            ? "You'll lose access to its spaces, testimonials and walls until someone adds you again."
            : `${removing.name} loses access to this workspace. Their account stays.`}
        </ConfirmDialog>
      ) : null}
    </Panel>
  );
}

function Activity() {
  const activity = useInfiniteQuery({
    queryKey: keys.activity,
    queryFn: ({ pageParam }) =>
      request<Page<ActivityItem>>("/api/workspace/activity", { query: { before: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = activity.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Panel title="Activity" description="Who changed what in this workspace.">
      {activity.isPending ? (
        <Skeleton height={80} />
      ) : activity.isError ? (
        <Notice tone="error">{errorMessage(activity.error)}</Notice>
      ) : items.length ? (
        <ol className="activity">
          {items.map((item) => (
            <li key={item.id} className="activity__row">
              <span>
                <strong>{item.actorName ?? "Someone"}</strong> {describeAction(item.action)}
                {typeof item.details.name === "string" ? <> · {item.details.name}</> : null}
              </span>
              <time dateTime={item.createdAt}>{formatDateTime(item.createdAt)}</time>
            </li>
          ))}
        </ol>
      ) : (
        <p className="k-field__hint">Nothing yet.</p>
      )}
      {activity.hasNextPage ? (
        <Button
          size="sm"
          busy={activity.isFetchingNextPage}
          onClick={() => void activity.fetchNextPage()}
        >
          Show older
        </Button>
      ) : null}
    </Panel>
  );
}

function Export() {
  return (
    <Panel
      title="Export your data"
      description="Every testimonial in this workspace, with authors, ratings, consent and links to photos and videos."
    >
      <div className="row">
        <ButtonAnchor href="/api/workspace/export?format=json" newTab={false} download>
          <Download aria-hidden="true" /> Download JSON
        </ButtonAnchor>
        <ButtonAnchor href="/api/workspace/export?format=csv" newTab={false} download>
          <Download aria-hidden="true" /> Download CSV
        </ButtonAnchor>
      </div>
    </Panel>
  );
}
