import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Testimonial } from "@kindwall/shared";
import { Field, TextInput } from "../design";
import { StarRating } from "../features/collect/StarRating";
import { TestimonialCard } from "../features/inbox/TestimonialCard";

afterEach(cleanup);

const testimonial: Testimonial = {
  id: "t1",
  spaceId: "s1",
  spaceName: "Acme",
  status: "pending",
  origin: "import",
  source: "linkedin",
  sourceUrl: "https://linkedin.com/posts/1",
  body: "Saved us an afternoon every week.",
  bodyEdited: true,
  rating: 4,
  authorName: "Dana Scully",
  authorTitle: "Agent",
  authorCompany: "FBI",
  authorEmail: "dana@example.com",
  authorUrl: null,
  avatarUrl: null,
  video: null,
  featured: true,
  tags: ["support"],
  consentText: null,
  consentedAt: null,
  date: "2026-11-30T10:00:00.000Z",
  approvedAt: null,
  createdAt: "2026-11-30T10:00:00.000Z",
};

describe("TestimonialCard", () => {
  it("shows the testimonial with its markers and private email, and approves", () => {
    const setStatus = vi.fn();
    render(
      <TestimonialCard
        t={testimonial}
        selected={false}
        onSelect={() => {}}
        busy={false}
        actions={{ setStatus, toggleFeatured: () => {}, edit: () => {} }}
      />,
    );
    const card = screen.getByRole("article", { name: "Dana Scully" });
    expect(card.textContent).toContain("Saved us an afternoon every week.");
    expect(screen.getByText("Agent, FBI")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Rated 4 out of 5" })).toBeTruthy();
    expect(screen.getByText("Edited")).toBeTruthy();
    expect(screen.getByText("Imported from LinkedIn")).toBeTruthy();
    expect(screen.getByText("dana@example.com")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(setStatus).toHaveBeenCalledWith("approved");
  });
});

describe("StarRating", () => {
  it("is a group of radios named for screen readers", () => {
    const onChange = vi.fn();
    render(<StarRating legend="Your rating (optional)" value={null} onChange={onChange} />);
    fireEvent.click(screen.getByRole("radio", { name: "5 stars" }));
    expect(onChange).toHaveBeenCalledWith(5);
    expect(screen.getByRole("radio", { name: "1 star" })).toBeTruthy();
  });
});

describe("Field", () => {
  it("connects the label, hint and error to the input", () => {
    render(
      <Field label="Name" hint="Customers see it." error="Name the space.">
        {(w) => <TextInput {...w} />}
      </Field>,
    );
    const input = screen.getByLabelText("Name");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const described = input.getAttribute("aria-describedby")!.split(" ");
    expect(described.map((id) => document.getElementById(id)?.textContent)).toEqual([
      "Customers see it.",
      "Name the space.",
    ]);
  });
});
