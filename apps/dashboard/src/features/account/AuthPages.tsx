import { useMutation } from "@tanstack/react-query";
import { useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import type { Account } from "@kindwall/shared";
import { Button, Field, Mark, Notice, Stars, TextInput } from "../../design";
import { ApiError, errorMessage, request } from "../../lib/api";
import { safeNextPath } from "../../lib/format";
import { useAccount, useReplaceAccount, useServerConfig } from "../../lib/queries";
import { Wordmark } from "../shell/Brand";

const NOTES = [
  { text: "Setup took an afternoon.", who: "Mara, Fieldnote", rating: 5, tilt: -2.5 },
  {
    text: "Our customers actually record the videos now.",
    who: "Jonas, Brightdesk",
    rating: 5,
    tilt: 1.8,
  },
  {
    text: "The wall looks like it was made for our site.",
    who: "Ines, Lumen",
    rating: 4,
    tilt: -1,
  },
];

function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="entry">
      <main className="entry__main" id="main">
        <Link to="/" className="entry__brand" aria-label="Kindwall home">
          <Wordmark />
        </Link>
        {children}
      </main>
      <aside className="entry__side" aria-hidden="true">
        <p className="entry__side-title">
          Kind words, <Mark>kept</Mark> and shown.
        </p>
        <div className="entry__notes">
          {NOTES.map((note) => (
            <figure key={note.who} className="note" style={{ rotate: `${note.tilt}deg` }}>
              <Stars rating={note.rating} />
              <blockquote>{note.text}</blockquote>
              <figcaption>{note.who}</figcaption>
            </figure>
          ))}
        </div>
      </aside>
    </div>
  );
}

function useAuthSubmit(path: string) {
  const replaceAccount = useReplaceAccount();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNextPath(params.get("next"));
  return useMutation({
    mutationFn: (body: Record<string, string>) => request<Account>(path, { json: body }),
    onSuccess: (account) => {
      replaceAccount(account);
      navigate(next, { replace: true });
    },
  });
}

export function LoginPage() {
  const account = useAccount();
  const [params] = useSearchParams();
  const server = useServerConfig();
  const submit = useAuthSubmit("/api/account/login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  if (account.data) return <Navigate to={safeNextPath(params.get("next"))} replace />;
  const fields = submit.error instanceof ApiError ? submit.error.fields : {};

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit.mutate({ email, password });
  };

  return (
    <AuthLayout>
      <form className="entry__form" onSubmit={onSubmit} noValidate>
        <h1 className="entry__title">Sign in</h1>
        <p className="entry__lede">Your inbox of testimonials is waiting.</p>
        {submit.error && !Object.keys(fields).length ? (
          <Notice tone="error">{errorMessage(submit.error)}</Notice>
        ) : null}
        <Field label="Email" error={fields.email}>
          {(wiring) => (
            <TextInput
              {...wiring}
              type="email"
              autoComplete="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Field>
        <Field label="Password" error={fields.password}>
          {(wiring) => (
            <TextInput
              {...wiring}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
        <Button type="submit" tone="primary" busy={submit.isPending}>
          Sign in
        </Button>
        {server.data?.allowSignup !== false ? (
          <p className="entry__switch">
            New here? <Link to={`/signup${window.location.search}`}>Create an account</Link>
          </p>
        ) : null}
      </form>
    </AuthLayout>
  );
}

export function SignupPage() {
  const account = useAccount();
  const [params] = useSearchParams();
  const server = useServerConfig();
  const submit = useAuthSubmit("/api/account/signup");
  const [details, setDetails] = useState({ name: "", email: "", password: "" });

  if (account.data) return <Navigate to={safeNextPath(params.get("next"))} replace />;
  const fields = submit.error instanceof ApiError ? submit.error.fields : {};
  const update = (field: keyof typeof details) => (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    setDetails((current) => ({ ...current, [field]: value }));
  };

  if (server.data && !server.data.allowSignup) {
    return (
      <AuthLayout>
        <div className="entry__form">
          <h1 className="entry__title">Sign-up is closed</h1>
          <p className="entry__lede">
            This server isn't taking new accounts. Ask whoever runs it to add you, or{" "}
            <Link to="/login">sign in</Link> if you already have an account.
          </p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <form
        className="entry__form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit.mutate(details);
        }}
      >
        <h1 className="entry__title">Create your account</h1>
        <p className="entry__lede">
          You'll get a workspace of your own. Make a collection page, send the link, and approve
          what comes back.
        </p>
        {submit.error && !Object.keys(fields).length ? (
          <Notice tone="error">{errorMessage(submit.error)}</Notice>
        ) : null}
        <Field label="Name" error={fields.name}>
          {(wiring) => (
            <TextInput
              {...wiring}
              autoComplete="name"
              required
              autoFocus
              value={details.name}
              onChange={update("name")}
            />
          )}
        </Field>
        <Field label="Email" error={fields.email}>
          {(wiring) => (
            <TextInput
              {...wiring}
              type="email"
              autoComplete="email"
              required
              value={details.email}
              onChange={update("email")}
            />
          )}
        </Field>
        <Field label="Password" hint="At least 10 characters." error={fields.password}>
          {(wiring) => (
            <TextInput
              {...wiring}
              type="password"
              autoComplete="new-password"
              required
              value={details.password}
              onChange={update("password")}
            />
          )}
        </Field>
        <Button type="submit" tone="primary" busy={submit.isPending}>
          Create account
        </Button>
        <p className="entry__switch">
          Already have an account? <Link to={`/login${window.location.search}`}>Sign in</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
