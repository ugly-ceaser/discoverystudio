import { describe, expect, it } from "vitest";
import { categories } from "./categories";
import { master, sectionOf, sectionsFor } from "./master";

/** As the client approved them on 2026-12-24. */
const approved = `Document information and version history
Table of contents
Executive summary
Product overview
Background and problem statement
Product vision and objectives
Business goals and success metrics
Target audience and user personas
Stakeholders and user roles
Product scope
MVP scope and future releases
Out-of-scope requirements
User journeys and use cases
User flows and navigation
Information architecture
Design and brand direction
Content requirements
Product features and modules
Detailed functional requirements
User stories
Business rules and workflows
Data and information requirements
Notifications and communications
Search, filtering and reporting
Administration and management
Third-party integrations and external services
Authentication and authorisation
Security and privacy
Performance and scalability
Accessibility and usability
Compatibility and platform requirements
Availability, reliability and error handling
Backup, recovery and data retention
Acceptance criteria
Testing and quality assurance requirements
Dependencies and constraints
Assumptions and unresolved questions
Risks and considerations
Implementation priorities
Release considerations and milestones`.split("\n");

describe("the master structure", () => {
  it("has the 40 approved sections and 3 appendices, in order", () => {
    const common = master.filter(({ types }) => !types);
    expect(common.map(({ number, title }) => `${number} ${title}`)).toEqual([
      ...approved.map((title, index) => `${index + 1} ${title}`),
      "A Glossary and terminology",
      "B Supporting references and assets",
      "C Requirements traceability",
    ]);
  });

  it("numbers every section of a product once", () => {
    for (const type of ["web_app", "mobile_app", "website", null]) {
      const sections = sectionsFor(type);
      expect(new Set(sections.map(({ number }) => number)).size).toBe(sections.length);
      expect(new Set(sections.map(({ key }) => key)).size).toBe(sections.length);
    }
  });

  it("has exactly one place for everything we ask about", () => {
    const items = categories.flatMap(({ items }) => items.map(({ key }) => key)).sort();
    expect(master.flatMap(({ items }) => items).sort()).toEqual(items);
    // An answer about phones keeps a place when the client changes to a website.
    expect(sectionOf("functionality.phone", "website").key).toBe("platforms");
  });

  it("can fill every section from the client, from us or from the app", () => {
    for (const { items, block, suggest } of master)
      expect(items.length > 0 || block !== undefined || suggest !== undefined).toBe(true);
  });
});
