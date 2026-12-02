import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useParams } from "react-router";
import type { PublicWall } from "@kindwall/shared";
import { renderWall } from "@kindwall/widget";
import { Skeleton, useFollowSystemTheme, useSystemScheme } from "../../design";
import { ApiError, errorMessage, request } from "../../lib/api";

/** A wall on a page of its own (/w/:slug), for people who'd rather link than embed. */
export function HostedWallPage() {
  useFollowSystemTheme();
  const { slug = "" } = useParams();
  const system = useSystemScheme();
  const host = useRef<HTMLDivElement>(null);
  const wall = useQuery({
    queryKey: ["public-wall", slug],
    queryFn: () => request<PublicWall>(`/api/public/walls/${encodeURIComponent(slug)}`),
    retry: false,
  });
  const data = wall.data;
  // The page follows the wall's theme, so the cards never sit on a clashing background.
  const theme = data && data.display.theme !== "auto" ? data.display.theme : system;
  const fallbackHeading = data ? `What people say about ${data.space.name}` : "";

  useEffect(() => {
    if (!data || !host.current) return;
    renderWall(host.current, data, { autoTheme: system });
  }, [data, system]);

  useEffect(() => {
    if (data) document.title = data.display.heading || fallbackHeading;
  }, [data, fallbackHeading]);

  const missing = wall.error instanceof ApiError && wall.error.status === 404;

  return (
    <div className="hosted" data-scheme={theme}>
      <main className="hosted__inner" id="main">
        {wall.isPending ? (
          <Skeleton height={260} />
        ) : wall.isError || !data ? (
          <div className="hosted__state">
            <h1>{missing ? "This wall doesn't exist" : "This wall didn't load"}</h1>
            <p>
              {missing
                ? "Check the link. It may have been renamed or deleted."
                : errorMessage(wall.error)}
            </p>
          </div>
        ) : (
          <>
            <header className="hosted__head">
              {data.space.logoUrl ? (
                <img className="hosted__logo" src={data.space.logoUrl} alt={data.space.name} />
              ) : null}
              {data.display.heading ? null : <h1>{fallbackHeading}</h1>}
            </header>
            <div ref={host} />
          </>
        )}
      </main>
    </div>
  );
}
