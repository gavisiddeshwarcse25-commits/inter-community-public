import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import HomePage from "@/app/page";
import { Navbar } from "@/components/ui/navbar";
import { Footer } from "@/components/ui/footer";

describe("Application Shell & Navigation", () => {
  it("renders the Navbar with branding and community mode badge", () => {
    render(<Navbar />);
    expect(screen.getByText("CivicTrack")).toBeInTheDocument();
    expect(screen.getByText("Public Infrastructure Monitor")).toBeInTheDocument();
    expect(screen.getByText("Independent / Community Mode")).toBeInTheDocument();
  });

  it("renders Navbar navigation links with functional routes", () => {
    render(<Navbar />);
    expect(screen.getByRole("link", { name: /overview/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: /report issue/i })).toHaveAttribute("href", "/report");
    expect(screen.getByRole("link", { name: /track report/i })).toHaveAttribute("href", "/track");
    expect(screen.getByRole("link", { name: /admin triage/i })).toHaveAttribute("href", "/admin");
  });

  it("renders the Footer with disclaimer and assistive civic-tech notice", () => {
    render(<Footer />);
    expect(screen.getByText(/assistive civic-tech platform/i)).toBeInTheDocument();
    expect(
      screen.getByText(/without claims of official government endorsement/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Homingo Hack Days 2026/i)).toBeInTheDocument();
  });

  it("renders HomePage hero, workflow CTAs, and exhibition scope notice", () => {
    render(<HomePage />);
    expect(
      screen.getByRole("heading", { name: /Public Infrastructure Asset Monitoring System/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Exhibition MVP — End-to-End Citizen & Authority Workflow/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Independent \/ Community Mode:/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /report an issue/i })).toHaveAttribute(
      "href",
      "/report"
    );
    expect(
      screen.getAllByRole("link", { name: /track report/i })[0]
    ).toHaveAttribute("href", "/track");
    expect(screen.getByRole("link", { name: /authority dashboard/i })).toHaveAttribute(
      "href",
      "/admin"
    );
    expect(screen.getByText(/Architecture Guardrails & Exhibition Scope/i)).toBeInTheDocument();
  });
});
