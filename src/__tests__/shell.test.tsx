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

  it("renders Navbar navigation links", () => {
    render(<Navbar />);
    expect(screen.getByRole("link", { name: /overview/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /track report/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /admin triage/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /field tasks/i })).toBeInTheDocument();
  });

  it("renders the Footer with disclaimer and assistive civic-tech notice", () => {
    render(<Footer />);
    expect(screen.getByText(/assistive civic-tech platform/i)).toBeInTheDocument();
    expect(
      screen.getByText(/without claims of official government endorsement/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Homingo Hack Days 2026/i)).toBeInTheDocument();
  });

  it("renders HomePage shell banner and stage guardrails", () => {
    render(<HomePage />);
    expect(
      screen.getByRole("heading", { name: /Public Infrastructure Asset Monitoring System/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Stage 01 — Application Shell & Foundation/i)).toBeInTheDocument();
    expect(screen.getByText(/Architecture Guardrails & Stage Discipline/i)).toBeInTheDocument();
  });
});
