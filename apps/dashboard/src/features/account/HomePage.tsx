import { ArrowRight } from "lucide-react";
import { ButtonLink, Mark } from "../../design";
import { useAccount, useServerConfig } from "../../lib/queries";
import { Wordmark } from "../shell/Brand";

const REPO_URL = "https://github.com/patchyard/kindwall";

/** What someone sees at the server's root address. */
export function HomePage() {
  const account = useAccount();
  const server = useServerConfig();

  return (
    <div className="home">
      <main className="home__card" id="main">
        <Wordmark />
        <h1 className="home__title">This is a Kindwall server</h1>
        <p className="home__lede">
          Kindwall collects testimonials from customers and shows the <Mark>approved</Mark> ones on
          websites. If someone sent you a link to share your experience, open that link: it starts
          with this address and <code>/c/</code>.
        </p>
        <div className="home__actions">
          {account.data ? (
            <ButtonLink to="/inbox" tone="primary">
              Open the inbox <ArrowRight aria-hidden="true" />
            </ButtonLink>
          ) : (
            <>
              <ButtonLink to="/login" tone="primary">
                Sign in
              </ButtonLink>
              {server.data?.allowSignup !== false ? (
                <ButtonLink to="/signup">Create an account</ButtonLink>
              ) : null}
            </>
          )}
        </div>
        <p className="home__foot">
          Kindwall is open source and self-hosted. <a href={REPO_URL}>Run your own</a>.
        </p>
      </main>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="home">
      <main className="home__card" id="main">
        <Wordmark />
        <h1 className="home__title">Nothing here</h1>
        <p className="home__lede">
          This address doesn't lead anywhere. Check the link, or go back to the start.
        </p>
        <div className="home__actions">
          <ButtonLink to="/">Go to the start</ButtonLink>
        </div>
      </main>
    </div>
  );
}
